// Integraciones (conectores) configurables desde Plataforma → Integraciones.
// - Colección global "integraciones" (la editan administradores o quien puede configurar).
// - Cada alta, cambio o baja de comprobantes, asientos, personas y pagos genera un evento
//   ("comprobante.alta", …) y se ejecutan las integraciones suscriptas: webhook HTTP directo
//   (destino con CORS, sin secretos) o vía puente local (agrega claves y llega a servicios sin CORS).
// - Cada ejecución queda en "integracionesLog" (nadie la modifica).
// - Además: importación de "paquetes Vértice" (facturas exportadas por Vértice ERP o Alquiler) y la
//   carga de Google Maps sólo cuando hay una clave configurada.
import { EVENTO_DE_COLECCION } from "./config.js";

const CABECERAS_SECRETAS = /^(authorization|x-api-key|api-key|apikey|x-auth-token|cookie|proxy-authorization)$/i;

export async function listarIntegraciones(ctx, { fresco = false } = {}) {
  try {
    return await ctx.db.listar("integraciones", { fresco });
  } catch {
    return [];
  }
}

function valorRuta(obj, ruta) {
  return String(ruta).split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// Reemplaza {{campo.sub}} por el valor en JSON (comillas incluidas si es texto).
export function aplicarPlantilla(plantilla, datos) {
  return String(plantilla).replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, ruta) => {
    const v = valorRuta(datos, ruta);
    return v === undefined ? "null" : JSON.stringify(v);
  });
}

export function cuerpoPorDefecto(datos) {
  return JSON.stringify(datos);
}

export function validarIntegracion(integ) {
  if (!integ.nombre) throw new Error("Poné un nombre a la integración.");
  if (["webhook", "puente"].includes(integ.tipo)) {
    let url;
    try {
      url = new URL(integ.url);
    } catch {
      throw new Error("La URL no es válida.");
    }
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !local) throw new Error("La URL debe empezar con https://.");
    if (integ.tipo === "webhook") {
      for (const c of integ.cabeceras || []) {
        if (CABECERAS_SECRETAS.test(c.nombre || "")) throw new Error(`La cabecera "${c.nombre}" parece una clave secreta: no se guarda en el sistema. Usá el tipo «HTTP vía puente local» y cargá la clave en el config.json del puente.`);
      }
    }
    if (integ.plantilla) {
      try {
        JSON.parse(aplicarPlantilla(integ.plantilla, {}));
      } catch {
        throw new Error("La plantilla del cuerpo no es un JSON válido (las variables van como {{campo}} sin comillas).");
      }
    }
  }
  if (integ.tipo === "maps" && integ.clave && !/^AIza[\w-]{20,}$/.test(integ.clave)) throw new Error("La clave de Google Maps no tiene el formato esperado (empieza con AIza…).");
}

async function registrar(ctx, integ, evento, resultado) {
  try {
    await ctx.db.guardar("integracionesLog", {
      fecha: new Date().toISOString(),
      usuario: ctx.usuario?.email || "",
      integracionId: integ.id || "",
      integracion: integ.nombre || "",
      tipo: integ.tipo,
      evento,
      empresaId: ctx.empresa?.id || "",
      ok: Boolean(resultado.ok),
      estado: resultado.estado ?? null,
      detalle: String(resultado.detalle || "").slice(0, 300),
    });
  } catch {
    /* el registro nunca bloquea */
  }
}

/** Ejecuta una integración HTTP con los datos de un evento. Devuelve { ok, estado, detalle }. */
export async function ejecutar(ctx, integ, evento, datos) {
  const cuerpo = integ.plantilla ? aplicarPlantilla(integ.plantilla, datos) : cuerpoPorDefecto(datos);
  const cabeceras = Object.fromEntries((integ.cabeceras || []).filter((c) => c.nombre).map((c) => [c.nombre, c.valor || ""]));
  const metodo = integ.metodo || "POST";
  let resultado;
  try {
    if (integ.tipo === "puente") {
      const { puente } = await import("./sifen.js");
      const r = await puente.proxy(ctx, { url: integ.url, metodo, cabeceras, cuerpo: metodo === "GET" ? undefined : cuerpo });
      resultado = { ok: r.ok !== false && (r.estado || 200) < 400, estado: r.estado ?? null, detalle: r.cuerpo ?? r.error ?? "" };
    } else {
      const resp = await fetch(integ.url, {
        method: metodo,
        headers: { "Content-Type": "application/json", ...cabeceras },
        body: metodo === "GET" ? undefined : cuerpo,
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      const texto = await resp.text().catch(() => "");
      resultado = { ok: resp.ok, estado: resp.status, detalle: texto };
    }
  } catch (e) {
    resultado = { ok: false, estado: null, detalle: /Failed to fetch|NetworkError/i.test(String(e?.message)) ? "No se pudo conectar (¿el destino acepta CORS? Si no, usá «vía puente»)." : String(e?.message || e) };
  }
  await registrar(ctx, integ, evento, resultado);
  return resultado;
}

// Datos que viajan en cada evento (sin sellos internos).
function datosEvento(ctx, evento, { ruta, id, doc }) {
  const limpio = { ...(doc || {}) };
  for (const k of ["createdBy", "updatedBy", "eliminadoPor", "anuladoPor", "_aud"]) delete limpio[k];
  return {
    evento,
    fecha: new Date().toISOString(),
    origen: { sistema: "Vértice Contable", entorno: ctx.entorno || "produccion" },
    empresa: ctx.empresa ? { id: ctx.empresa.id, ruc: ctx.empresa.ruc || "", nombre: ctx.empresa.nombre || "" } : null,
    registro: { coleccion: ruta.split("/").pop(), id },
    datos: limpio,
  };
}

/** Recibe cada alta/cambio/baja desde db.js y dispara las integraciones suscriptas. */
export async function alEvento(ctx, info) {
  const m = String(info.ruta).match(/^empresas\/([^/]+)\/([^/]+)$/);
  if (!m) return;
  const prefijo = EVENTO_DE_COLECCION[m[2]];
  if (!prefijo) return;
  const evento = `${prefijo}.${info.operacion}`;
  const todas = await listarIntegraciones(ctx);
  const activas = todas.filter(
    (i) => i.activa !== false && ["webhook", "puente"].includes(i.tipo) && (i.eventos || []).includes(evento) && (!i.empresas?.length || i.empresas.includes(m[1]))
  );
  if (!activas.length) return;
  const datos = datosEvento(ctx, evento, info);
  for (const integ of activas) ejecutar(ctx, integ, evento, datos);
}

// ---------- Paquete Vértice (facturas de Vértice ERP / Alquiler) ----------
// Formato documentado en herramientas/paquete-vertice.md.
export async function huella(documentos) {
  const datos = new TextEncoder().encode(JSON.stringify(documentos));
  const hash = await crypto.subtle.digest("SHA-256", datos);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const MAPA_TIPOS = {
  "factura-venta": { operacion: "venta", tipo: "FACTURA" },
  "nota-credito-venta": { operacion: "venta", tipo: "NOTA_CREDITO" },
  "factura-compra": { operacion: "compra", tipo: "FACTURA" },
  "nota-credito-compra": { operacion: "compra", tipo: "NOTA_CREDITO" },
};

export async function leerPaquete(texto) {
  let p;
  try {
    p = JSON.parse(texto);
  } catch {
    throw new Error("El archivo no es un JSON válido.");
  }
  if (p?.formato !== "paquete-vertice") throw new Error("El archivo no es un paquete Vértice (falta formato: \"paquete-vertice\").");
  if (!Array.isArray(p.documentos)) throw new Error("El paquete no tiene documentos.");
  const calculada = await huella(p.documentos);
  return { paquete: p, integro: !p.huella || p.huella === calculada, huellaCalculada: calculada };
}

/** Convierte un documento del paquete en los datos de un comprobante de Contable. */
export function comprobanteDesdePaquete(ctx, d) {
  const mapa = MAPA_TIPOS[d.tipo];
  if (!mapa) throw new Error(`Tipo de documento desconocido: ${d.tipo}`);
  const ruc = String(d.contraparte?.ruc || "").replace(/[^0-9A-Za-z]/g, "");
  return {
    tipoOperacion: mapa.operacion,
    tipoComprobante: mapa.tipo,
    fecha: d.fecha,
    condicion: d.condicion === "CREDITO" ? "CREDITO" : "CONTADO",
    moneda: d.moneda || "PYG",
    cotizacion: Number(d.cotizacion) || 1,
    tipoIdentificacion: /^\d+$/.test(ruc) && d.contraparte?.dv != null ? "11" : "12",
    ruc,
    dv: d.contraparte?.dv ?? null,
    razonSocial: String(d.contraparte?.razonSocial || "").toUpperCase(),
    timbrado: String(d.timbrado || "").replace(/\D/g, ""),
    numeroComprobante: String(d.numero || ""),
    cdc: String(d.cdc || "").replace(/\D/g, ""),
    comprobanteAsociado: d.asociado?.numero || "",
    timbradoAsociado: d.asociado?.timbrado || "",
    monto10: Math.round(Number(d.monto10) || 0),
    monto5: Math.round(Number(d.monto5) || 0),
    exenta: Math.round(Number(d.exenta) || 0),
    observacion: String(d.concepto || "").slice(0, 300),
  };
}

export async function importarPaquete(ctx, paquete) {
  const { buscarDuplicado, guardarComprobante } = await import("./modules/comprobantes.js");
  const { calcularMontos } = await import("./contabilidad.js");
  const rucEmpresa = String(ctx.empresa?.ruc || "").split("-")[0];
  const rucPaquete = String(paquete.empresa?.ruc || "").split("-")[0];
  if (rucPaquete && rucEmpresa && rucPaquete !== rucEmpresa) throw new Error(`El paquete es de la empresa con RUC ${rucPaquete} y la empresa activa es ${rucEmpresa}. Elegí la empresa correcta arriba.`);
  const conceptos = await ctx.db.listar(ctx.rutaEmpresa("conceptos")).catch(() => []);
  const personas = await ctx.db.listar(ctx.rutaEmpresa("personas")).catch(() => []);
  const res = { cargados: 0, duplicados: [], errores: [] };
  for (const d of paquete.documentos) {
    try {
      const b = comprobanteDesdePaquete(ctx, d);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha || "")) throw new Error("fecha inválida");
      if (await buscarDuplicado(ctx, b, null)) {
        res.duplicados.push(`${b.numeroComprobante} (timbrado ${b.timbrado})`);
        continue;
      }
      const cot = b.moneda !== "PYG" ? b.cotizacion || 1 : 1;
      const m = calcularMontos({ monto10: Math.round(b.monto10 * cot), monto5: Math.round(b.monto5 * cot), exenta: Math.round(b.exenta * cot) }, ctx.config.impuestos);
      const tipo = ctx.config.tiposComprobante.find((t) => t.codigo === b.tipoComprobante);
      await guardarComprobante(
        ctx,
        {
          ...b,
          ...m,
          codigoSet: tipo?.codigoSet || "",
          periodo: b.fecha.slice(0, 7),
          montosME: b.moneda !== "PYG" ? { monto10: b.monto10, monto5: b.monto5, exenta: b.exenta, total: b.monto10 + b.monto5 + b.exenta } : null,
          dv: b.tipoIdentificacion === "11" ? b.dv : null,
          vencimiento: b.condicion === "CREDITO" ? d.vencimiento || b.fecha : "",
          imputaIVA: true,
          imputaIRE: ctx.empresa.regimenIRE !== "NO",
          imputaIRP: false,
          noImputa: false,
          origenCarga: `paquete-${paquete.origen?.sistema || "vertice"}`,
        },
        null,
        { conceptos, personas, guardarPersona: true }
      );
      res.cargados++;
    } catch (e) {
      res.errores.push(`${d.numero || "?"}: ${e.message || e}`);
    }
  }
  return res;
}

// ---------- Google Maps (carga bajo demanda) ----------
let promesaMaps = null;

export async function claveMaps(ctx) {
  const lista = await listarIntegraciones(ctx);
  const m = lista.find((i) => i.tipo === "maps" && i.activa !== false && i.clave);
  return m?.clave || "";
}

export function cargarGoogleMaps(clave) {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (promesaMaps) return promesaMaps;
  promesaMaps = new Promise((resolve, reject) => {
    const callback = `__mapsListo${Date.now()}`;
    window[callback] = () => {
      delete window[callback];
      resolve(window.google.maps);
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(clave)}&v=weekly&loading=async&libraries=places,marker&language=es&region=PY&callback=${callback}`;
    s.async = true;
    s.onerror = () => {
      promesaMaps = null;
      reject(new Error("No se pudo cargar Google Maps (revisá la clave y sus restricciones)."));
    };
    document.head.appendChild(s);
  });
  return promesaMaps;
}

export function enlaceMaps(direccion, lat, lng) {
  if (lat != null && lng != null && lat !== "" && lng !== "") return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion || "")}`;
}
