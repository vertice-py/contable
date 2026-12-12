// Operaciones entre ambientes (Producción ↔ Sandbox) y copias de seguridad.
// Todas las corre un administrador desde su navegador: no hay servidor ni tokens guardados.
// Límites del plan gratuito de Firebase (Spark), por proyecto y por día: 50.000 lecturas y 20.000
// escrituras. Antes de copiar se estima cuánto se va a usar y se pide confirmación.
import { APP, COLECCIONES_EMPRESA } from "./config.js";
import { conectarOtroEntorno } from "./firebase-config.js";
import { ENTORNO } from "./entorno.js";

export const LIMITES_SPARK = { lecturas: 50000, escrituras: 20000 };
const CLAVE_PROGRESO = "p01:copiaSandbox";

// Lo que se copia de producción a sandbox. config/secretos (token del puente) nunca se copia.
const CONFIG_COPIABLE = ["general", "roles", "imagenes", "acceso"];
const GLOBALES = ["accesos", "profesionales", "imagenes", "imagenesMini", "integraciones"];
// Configuración que se puede pasar de sandbox a producción (nunca movimientos ni contadores).
const CONFIG_PROMOVIBLE = ["general", "roles", "imagenes"];
const CATALOGOS_EMPRESA = ["cuentas", "conceptos", "sucursales", "centros"];
const SELLOS = ["createdAt", "createdBy", "updatedAt", "updatedBy", "id"];

const sinSellos = (d) => Object.fromEntries(Object.entries(d || {}).filter(([k]) => !SELLOS.includes(k)));
const igual = (a, b) => JSON.stringify(ordenar(sinSellos(a))) === JSON.stringify(ordenar(sinSellos(b)));
function ordenar(v) {
  if (Array.isArray(v)) return v.map(ordenar);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])]));
  return v;
}

export async function sha256(texto) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function versionDe(url) {
  try {
    const r = await fetch(`${url}version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

// ---------- Lectura del otro ambiente ----------
async function leerColeccion(conn, ruta) {
  const { fsMod: f, firestore } = conn;
  const snap = await f.getDocs(f.collection(firestore, ruta));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

async function contar(conn, ruta) {
  const { fsMod: f, firestore } = conn;
  try {
    const r = await f.getCountFromServer(f.collection(firestore, ruta));
    return r.data().count;
  } catch {
    return 0;
  }
}

export async function conectarProduccion() {
  if (ENTORNO !== "sandbox") throw new Error("Esta operación se hace desde el sitio de Sandbox.");
  return conectarOtroEntorno("produccion");
}

/** Lista de empresas de producción (para elegir qué copiar). */
export async function empresasDe(conn) {
  return (await leerColeccion(conn, "empresas")).filter((e) => !e.eliminado).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
}

function rutasACopiar(empresaIds, { conAuditoria = false } = {}) {
  const rutas = [...GLOBALES];
  for (const id of empresaIds) for (const col of COLECCIONES_EMPRESA) if (col !== "auditoria" || conAuditoria) rutas.push(`empresas/${id}/${col}`);
  return rutas;
}

/** Estima lecturas (en producción) y escrituras (en sandbox) de una copia. */
export async function estimarCopia(conn, empresaIds, opciones = {}) {
  const rutas = rutasACopiar(empresaIds, opciones);
  let total = CONFIG_COPIABLE.length + empresaIds.length;
  const detalle = [];
  for (const r of rutas) {
    const n = await contar(conn, r);
    total += n;
    if (n) detalle.push({ ruta: r, n });
  }
  // Cada conteo cuesta como mínimo una lectura.
  return { lecturas: total + rutas.length, escrituras: total, detalle };
}

// ---------- Anonimización (datos personales de prueba) ----------
function anonimizador() {
  const nombres = new Map();
  let n = 0;
  const nombrePara = (clave, prefijo) => {
    const k = `${prefijo}:${clave}`;
    if (!nombres.has(k)) nombres.set(k, `${prefijo} ${++n}`);
    return nombres.get(k);
  };
  return (ruta, d) => {
    const col = ruta.split("/").pop();
    const x = { ...d };
    if (col === "personas" || col === "comprobantes" || col === "pagos") {
      if (x.razonSocial) x.razonSocial = nombrePara(x.ruc || x.razonSocial, "CONTRIBUYENTE");
      for (const k of ["telefono", "email", "direccion", "contacto", "observacion"]) if (k in x) x[k] = "";
      if ("lat" in x) x.lat = null;
      if ("lng" in x) x.lng = null;
    }
    if (col === "profesionales") {
      x.nombre = nombrePara(x.id, "PROFESIONAL");
      for (const k of ["ci", "telefono", "email", "registro"]) if (k in x) x[k] = "";
    }
    if (col === "accesos") x.nombre = "";
    return x;
  };
}

/**
 * Copia producción → sandbox (se ejecuta en sandbox). Reanudable: recuerda las colecciones ya copiadas.
 * @param ctx contexto de la app (sandbox)
 * @param conn conexión a producción (conectarProduccion)
 */
export async function copiarProduccionASandbox(ctx, conn, empresaIds, { anonimizar = true, conAuditoria = false, alProgreso = () => {} } = {}) {
  const progreso = JSON.parse(localStorage.getItem(CLAVE_PROGRESO) || "{}");
  const clave = JSON.stringify([...empresaIds].sort());
  const hechas = new Set(progreso.clave === clave ? progreso.hechas || [] : []);
  const guardarProgreso = () => localStorage.setItem(CLAVE_PROGRESO, JSON.stringify({ clave, hechas: [...hechas] }));
  const anon = anonimizar ? anonimizador() : (_, d) => d;
  const cuenta = { lecturas: 0, escrituras: 0 };

  // Configuración (sin secretos)
  if (!hechas.has("config")) {
    const docs = [];
    for (const id of CONFIG_COPIABLE) {
      const snap = await conn.fsMod.getDoc(conn.fsMod.doc(conn.firestore, "config", id));
      cuenta.lecturas++;
      if (snap.exists()) docs.push({ ...snap.data(), id });
    }
    if (docs.length) await ctx.db.guardarLote("config", docs, { conservarSellos: true });
    cuenta.escrituras += docs.length;
    hechas.add("config");
    guardarProgreso();
  }
  // Empresas elegidas
  if (!hechas.has("empresas")) {
    const docs = (await leerColeccion(conn, "empresas")).filter((e) => empresaIds.includes(e.id));
    cuenta.lecturas += docs.length;
    await ctx.db.guardarLote("empresas", docs, { conservarSellos: true });
    cuenta.escrituras += docs.length;
    hechas.add("empresas");
    guardarProgreso();
  }
  const rutas = rutasACopiar(empresaIds, { conAuditoria });
  for (const [i, ruta] of rutas.entries()) {
    if (hechas.has(ruta)) continue;
    alProgreso({ ruta, paso: i + 1, total: rutas.length, ...cuenta });
    let docs = await leerColeccion(conn, ruta);
    cuenta.lecturas += docs.length;
    if (anonimizar && ruta === "imagenes") docs = docs.filter((d) => d.tipo !== "firma"); // las firmas no se copian anonimizadas
    if (ruta === "integraciones") docs = docs.map((d) => ({ ...d, activa: false })); // nunca disparar destinos reales desde sandbox
    docs = docs.map((d) => anon(ruta, d));
    if (docs.length) await ctx.db.guardarLote(ruta, docs, { conservarSellos: true });
    cuenta.escrituras += docs.length;
    hechas.add(ruta);
    guardarProgreso();
  }
  localStorage.removeItem(CLAVE_PROGRESO);
  ctx.db.limpiarCache();
  alProgreso({ ruta: "", paso: rutas.length, total: rutas.length, ...cuenta, terminado: true });
  return cuenta;
}

export function hayCopiaPendiente() {
  try {
    return Boolean(JSON.parse(localStorage.getItem(CLAVE_PROGRESO) || "null")?.hechas?.length);
  } catch {
    return false;
  }
}

// ---------- Sandbox → Producción: sólo configuración ----------
/** Calcula qué configuración de sandbox difiere de producción. */
export async function diferenciasConfiguracion(ctx, conn) {
  const cambios = [];
  for (const id of CONFIG_PROMOVIBLE) {
    const sb = await ctx.db.leerDoc(`config/${id}`).catch(() => null);
    if (!sb) continue;
    const snap = await conn.fsMod.getDoc(conn.fsMod.doc(conn.firestore, "config", id));
    const prd = snap.exists() ? snap.data() : null;
    // config/general: la conexión SIFEN y el token del puente son de cada ambiente.
    const limpiar = (d) => (id === "general" && d ? { ...d, sifen: undefined } : d);
    if (!prd || !igual(limpiar(sb), limpiar(prd))) cambios.push({ ruta: `config/${id}`, tipo: prd ? "cambio" : "nuevo", datos: sinSellos(limpiar(sb)), conservar: id === "general" ? { sifen: prd?.sifen } : null });
  }
  const empresasPrd = new Map((await leerColeccion(conn, "empresas")).map((e) => [e.id, e]));
  for (const emp of ctx.estado.empresas) {
    const prd = empresasPrd.get(emp.id);
    if (!prd) continue; // sólo empresas que existen en producción (mismo identificador)
    if (!igual(emp.parametros || {}, prd.parametros || {})) cambios.push({ ruta: `empresas/${emp.id}`, tipo: "parametros", empresa: emp.nombre, datos: { parametros: emp.parametros || {} } });
    for (const col of CATALOGOS_EMPRESA) {
      const sb = await ctx.db.listar(`empresas/${emp.id}/${col}`, { fresco: true, incluirEliminados: true });
      const prdLista = new Map((await leerColeccion(conn, `empresas/${emp.id}/${col}`)).map((d) => [d.id, d]));
      for (const d of sb) {
        const p = prdLista.get(d.id);
        if (!p || !igual(d, p)) cambios.push({ ruta: `empresas/${emp.id}/${col}/${d.id}`, tipo: p ? "cambio" : "nuevo", empresa: emp.nombre, datos: sinSellos(d) });
      }
    }
  }
  return cambios;
}

/** Escribe en producción la configuración elegida, con sello y auditoría. */
export async function promoverConfiguracion(ctx, conn, cambios) {
  const { fsMod: f, firestore } = conn;
  const yo = String(conn.usuario?.email || ctx.usuario.email).toLowerCase();
  const ahora = new Date().toISOString();
  const empresasTocadas = new Set();
  for (let i = 0; i < cambios.length; i += 400) {
    const batch = f.writeBatch(firestore);
    for (const c of cambios.slice(i, i + 400)) {
      const ref = f.doc(firestore, c.ruta);
      if (c.tipo === "parametros") batch.set(ref, { ...c.datos, updatedAt: ahora, updatedBy: yo }, { merge: true });
      else {
        const datos = JSON.parse(JSON.stringify({ ...c.datos, ...(c.conservar || {}) }));
        batch.set(ref, { ...datos, ...(c.tipo === "nuevo" ? { createdAt: ahora, createdBy: yo } : {}), updatedAt: ahora, updatedBy: yo }, { merge: c.tipo !== "nuevo" });
      }
      const m = c.ruta.match(/^empresas\/([^/]+)/);
      if (m) empresasTocadas.add(m[1]);
    }
    await batch.commit();
  }
  for (const id of empresasTocadas) {
    await f.addDoc(f.collection(firestore, `empresas/${id}/auditoria`), {
      fecha: ahora,
      usuario: yo,
      coleccion: "configuracion",
      registro: "sandbox",
      operacion: "promoción desde sandbox",
      resumen: `${cambios.filter((c) => c.ruta.startsWith(`empresas/${id}`)).length} cambio(s) de configuración`,
    });
  }
  return { escritos: cambios.length };
}

// ---------- Copias de seguridad manuales ----------
export async function armarRespaldo(ctx, empresas) {
  const salida = { app: APP.nombre, version: APP.version, entorno: ENTORNO, fecha: new Date().toISOString(), config: {}, globales: {}, empresas: [] };
  for (const id of ["general", "roles", "imagenes"]) salida.config[id] = await ctx.db.leerDoc(`config/${id}`).catch(() => null);
  for (const col of ["profesionales", "imagenes", "imagenesMini", "integraciones"]) salida.globales[col] = await ctx.db.listar(col, { fresco: true, incluirEliminados: true }).catch(() => []);
  for (const e of empresas) {
    const colecciones = {};
    for (const col of COLECCIONES_EMPRESA) colecciones[col] = await ctx.db.listar(`empresas/${e.id}/${col}`, { fresco: true, incluirEliminados: true });
    salida.empresas.push({ empresa: e, colecciones });
  }
  const texto = JSON.stringify(salida);
  return { texto, huella: await sha256(texto), registros: salida.empresas.reduce((n, e) => n + Object.values(e.colecciones).reduce((m, l) => m + l.length, 0), 0) };
}

export function contarRespaldo(datos) {
  if (!Array.isArray(datos?.empresas)) throw new Error("El archivo no es un respaldo válido.");
  return datos.empresas.reduce((n, e) => n + Object.values(e.colecciones || {}).reduce((m, l) => m + l.length, 0), 0) + Object.values(datos.globales || {}).reduce((m, l) => m + (l?.length || 0), 0);
}

/** Restaura un respaldo. Sólo en sandbox o en modo local: en producción se restaura primero en sandbox. */
export async function restaurarRespaldo(ctx, datos) {
  if (ENTORNO === "produccion" && ctx.db.modo !== "local") throw new Error("En producción no se restaura directamente: restaurá en Sandbox, revisá y después pasá lo necesario.");
  contarRespaldo(datos);
  for (const [id, doc] of Object.entries(datos.config || {})) {
    if (!doc || id === "secretos") continue;
    const { id: _i, ...d } = doc;
    await ctx.db.reemplazarDoc(`config/${id}`, d);
  }
  for (const [col, lista] of Object.entries(datos.globales || {})) {
    if (!lista?.length) continue;
    const docs = col === "integraciones" ? lista.map((d) => ({ ...d, activa: false })) : lista;
    await ctx.db.guardarLote(col, docs, { conservarSellos: true });
  }
  for (const { empresa, colecciones } of datos.empresas) {
    await ctx.db.guardarLote("empresas", [empresa], { conservarSellos: true });
    for (const [col, lista] of Object.entries(colecciones || {})) if (lista.length) await ctx.db.guardarLote(`empresas/${empresa.id}/${col}`, lista, { conservarSellos: true });
  }
  ctx.db.limpiarCache();
}
