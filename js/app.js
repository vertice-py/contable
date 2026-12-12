import { APP, CONFIG_GENERAL_DEFECTO, PARAMETROS_DEFECTO, APARIENCIA_DEFECTO, ROLES_DEFECTO, PERMISOS } from "./config.js";
import { obtenerConfigFirebase, iniciarFirebase, limpiarOverrides } from "./firebase-config.js";
import { ENTORNO, ES_SANDBOX, esHostLocal, NOMBRE_ENTORNO } from "./entorno.js";
import { iniciarControlSesion, detenerControlSesion, olvidarSesion, MOTIVOS_CIERRE } from "./sesion.js";
import { crearAuth, traducirError } from "./auth.js";
import { db } from "./db.js";
import { icon, toast, estadoVacio, cargando, confirmar } from "./ui.js";
import { esc, periodoActual, sumarMeses } from "./utils.js";

const CLAVE_MODO = "p01:modo";
const CLAVE_EMPRESA = "p01:empresa";
const CLAVE_PERIODO = "p01:periodo";
const CLAVE_APARIENCIA = "p01:apariencia";

const RUTAS = {
  inicio: { titulo: "Inicio", icono: "home", modulo: () => import("./modules/dashboard.js"), empresa: true },
  compras: { titulo: "Compras", icono: "cart", modulo: () => import("./modules/comprobantes.js"), empresa: true, params: { operacion: "compra" } },
  ventas: { titulo: "Ventas", icono: "receipt", modulo: () => import("./modules/comprobantes.js"), empresa: true, params: { operacion: "venta" } },
  saldos: { titulo: "Cobros y pagos", icono: "wallet", modulo: () => import("./modules/saldos.js"), empresa: true },
  cuentas: { titulo: "Plan de cuentas", icono: "book", modulo: () => import("./modules/cuentas.js"), empresa: true },
  asientos: { titulo: "Libro diario", icono: "journal", modulo: () => import("./modules/asientos.js"), empresa: true },
  activos: { titulo: "Activo fijo", icono: "box", modulo: () => import("./modules/activos.js"), empresa: true },
  personas: { titulo: "Clientes y proveedores", icono: "users", modulo: () => import("./modules/personas.js"), empresa: true },
  timbrados: { titulo: "Timbrados", icono: "ticket", modulo: () => import("./modules/timbrados.js"), empresa: true },
  reportes: { titulo: "Reportes", icono: "chart", modulo: () => import("./modules/reportes.js"), empresa: true },
  asistente: { titulo: "Asistente IA", icono: "sparkles", modulo: () => import("./modules/asistente.js"), empresa: true },
  control: { titulo: "Control de datos", icono: "check2", modulo: () => import("./modules/control.js"), empresa: true },
  empresas: { titulo: "Empresas", icono: "building", modulo: () => import("./modules/empresas.js"), empresa: false },
  responsables: { titulo: "Responsables y firmas", icono: "pen", modulo: () => import("./modules/responsables.js"), empresa: false },
  papelera: { titulo: "Papelera", icono: "trash", modulo: () => import("./modules/papelera.js"), empresa: false, permiso: ["eliminar", "restaurar", "purgar"] },
  configuracion: { titulo: "Configuración", icono: "settings", modulo: () => import("./modules/configuracion.js"), empresa: false },
  plataforma: { titulo: "Plataforma", icono: "layers", modulo: () => import("./modules/plataforma.js"), empresa: false, soloAdmin: true },
};

const MENU = [
  { grupo: "General", rutas: ["inicio"] },
  { grupo: "Operaciones", rutas: ["compras", "ventas", "saldos"] },
  { grupo: "Contabilidad", rutas: ["cuentas", "asientos", "activos"] },
  { grupo: "Registros", rutas: ["personas", "timbrados"] },
  { grupo: "Análisis", rutas: ["reportes", "control", "asistente"] },
  { grupo: "Sistema", rutas: ["empresas", "responsables", "configuracion", "plataforma", "papelera"] },
];

const estado = {
  modo: null,
  fb: null,
  auth: null,
  usuario: null,
  esAdmin: false,
  acceso: null,
  miAcceso: null,
  rol: "consulta",
  roles: structuredClone(ROLES_DEFECTO),
  permisos: {},
  config: structuredClone(CONFIG_GENERAL_DEFECTO),
  empresas: [],
  empresa: null,
  periodo: localStorage.getItem(CLAVE_PERIODO) || periodoActual(),
  apariencia: { ...APARIENCIA_DEFECTO },
};

const raiz = document.getElementById("app");

function fusionar(base, extra) {
  if (!extra || typeof extra !== "object" || Array.isArray(extra)) return extra === undefined ? base : extra;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base?.[k] && typeof base[k] === "object" ? fusionar(base[k], v) : v;
  }
  return out;
}

export function parametrosDe(empresa) {
  return fusionar(structuredClone(PARAMETROS_DEFECTO), empresa?.parametros || {});
}

function aplicarApariencia(a) {
  const html = document.documentElement;
  const oscuro = a.tema === "oscuro" || (a.tema === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  html.dataset.tema = oscuro ? "oscuro" : "claro";
  html.dataset.densidad = a.densidad || "normal";
  html.style.setProperty("--acento", a.acento || APARIENCIA_DEFECTO.acento);
  document.title = `${ES_SANDBOX ? "[SB] " : ""}${a.nombreApp || APP.nombre}`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", oscuro ? "#0f1117" : "#f6f7fb");
}

function leerAparienciaLocal() {
  try {
    return { ...APARIENCIA_DEFECTO, ...JSON.parse(localStorage.getItem(CLAVE_APARIENCIA) || "{}") };
  } catch {
    return { ...APARIENCIA_DEFECTO };
  }
}

const ctx = {
  db,
  get estado() { return estado; },
  get empresa() { return estado.empresa; },
  get periodo() { return estado.periodo; },
  get config() { return estado.config; },
  get params() { return parametrosDe(estado.empresa); },
  get usuario() { return estado.usuario; },
  get esAdmin() { return estado.esAdmin; },
  get rol() { return estado.rol; },
  puede(permiso) {
    return estado.esAdmin || Boolean(estado.permisos[permiso]);
  },
  puedeVerEmpresa(id) {
    const lista = estado.miAcceso?.empresas;
    return estado.esAdmin || !Array.isArray(lista) || !lista.length || lista.includes("*") || lista.includes(id);
  },
  rutaEmpresa(coleccion) {
    if (!estado.empresa) throw new Error("Seleccioná una empresa.");
    return `empresas/${estado.empresa.id}/${coleccion}`;
  },
  navegar(ruta) {
    location.hash = `#/${ruta}`;
  },
  async recargarEmpresas(seleccionarId) {
    const permitidas = estado.miAcceso?.empresas;
    let lista;
    if (estado.esAdmin || !Array.isArray(permitidas) || !permitidas.length || permitidas.includes("*")) lista = await db.listar("empresas", { fresco: true });
    else lista = (await Promise.all(permitidas.map((id) => db.obtener("empresas", id).catch(() => null)))).filter((e) => e && !e.eliminado);
    estado.empresas = lista.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
    const id = seleccionarId || estado.empresa?.id || localStorage.getItem(CLAVE_EMPRESA);
    estado.empresa = estado.empresas.find((e) => e.id === id) || estado.empresas.find((e) => e.activo !== false) || estado.empresas[0] || null;
    if (estado.empresa) localStorage.setItem(CLAVE_EMPRESA, estado.empresa.id);
    pintarSelectorEmpresa();
  },
  async guardarParametros(parcial) {
    const nuevos = fusionar(estado.empresa.parametros || {}, parcial);
    await db.escribirDoc(`empresas/${estado.empresa.id}`, { parametros: nuevos });
    estado.empresa = { ...estado.empresa, parametros: nuevos };
    estado.empresas = estado.empresas.map((e) => (e.id === estado.empresa.id ? estado.empresa : e));
  },
  async guardarConfigGeneral(parcial) {
    await db.escribirDoc("config/general", parcial);
    estado.config = fusionar(estado.config, parcial);
    for (const [k, v] of Object.entries(parcial)) if (Array.isArray(v)) estado.config[k] = v;
  },
  setApariencia(a) {
    estado.apariencia = { ...estado.apariencia, ...a };
    localStorage.setItem(CLAVE_APARIENCIA, JSON.stringify(estado.apariencia));
    aplicarApariencia(estado.apariencia);
    const marca = document.querySelector(".marca-nombre");
    if (marca) marca.textContent = estado.apariencia.nombreApp || APP.nombre;
  },
  setPeriodo(p) {
    cambiarPeriodo(p);
  },
  // Cambiar entre modo local y Firebase sólo se permite en la PC de desarrollo (localhost).
  cambiarModo(modo) {
    if (!esHostLocal()) return;
    localStorage.setItem(CLAVE_MODO, modo);
    location.reload();
  },
  async salir() {
    await cerrarSesionSegura("manual");
  },
};

// Cierra la sesión y borra los datos guardados en este navegador (caché en memoria y la copia local
// de Firestore en IndexedDB), para que nadie pueda verlos después en la misma PC.
async function cerrarSesionSegura(motivo = "manual") {
  detenerControlSesion();
  olvidarSesion();
  db.limpiarCache();
  sessionStorage.clear();
  if (motivo !== "manual") sessionStorage.setItem("p01:motivoCierre", motivo);
  try {
    await estado.auth?.salir();
  } catch {
    /* sin conexión: igual se limpia lo local */
  }
  if (estado.fb?.fsMod && estado.fb.firestore) {
    try {
      await estado.fb.fsMod.terminate(estado.fb.firestore);
      await estado.fb.fsMod.clearIndexedDbPersistence(estado.fb.firestore);
    } catch {
      /* otra pestaña todavía la usa: se borra cuando cierre */
    }
  }
  location.reload();
}

function pantallaCentrada(html) {
  raiz.innerHTML = `<div class="pantalla-centro"><div class="panel-acceso">${html}</div></div>`;
}

function marcaHtml() {
  return `<div class="logo-grande">${icon("layers")}</div><h1 class="acceso-titulo">${esc(estado.apariencia.nombreApp || APP.nombre)}</h1>`;
}

// Pantalla de elección de modo: SOLO en la PC de desarrollo (localhost). En el sitio publicado la
// configuración de Firebase viene fija en js/firebase-config.js y no se puede cambiar desde el navegador.
function pantallaSetup(error = "") {
  const hayFirebase = Boolean(obtenerConfigFirebase());
  pantallaCentrada(`
    ${marcaHtml()}
    <p class="acceso-texto">Entorno de desarrollo (${esc(location.host)}). Elegí con qué datos trabajar.</p>
    ${error ? `<div class="alerta alerta-error">${icon("alert")}<span>${esc(error)}</span></div>` : ""}
    <div class="setup-opciones">
      <div class="setup-op">
        <h3>${icon("database")} Firebase · ${esc(NOMBRE_ENTORNO[ENTORNO])}</h3>
        <p>Usa el proyecto definido en <code>js/firebase-config.js</code> para este ambiente.</p>
        <button class="btn btn-primario btn-bloque" id="btn-fb" ${hayFirebase ? "" : "disabled"}>${icon("check")}<span>${hayFirebase ? "Conectar" : "Sin configuración para este ambiente"}</span></button>
      </div>
      <div class="setup-op">
        <h3>${icon("box")} Probar en modo local</h3>
        <p>Los datos quedan sólo en este navegador. Sólo disponible en la PC de desarrollo.</p>
        <button class="btn btn-secundario btn-bloque" id="btn-local">${icon("eye")}<span>Usar modo local</span></button>
      </div>
    </div>`);
  raiz.querySelector("#btn-fb").addEventListener("click", () => {
    localStorage.setItem(CLAVE_MODO, "firebase");
    location.reload();
  });
  raiz.querySelector("#btn-local").addEventListener("click", () => {
    localStorage.setItem(CLAVE_MODO, "local");
    location.reload();
  });
}

// Sitio publicado sin configuración para este ambiente (por ejemplo, un sandbox todavía no creado).
function pantallaSinConfiguracion(detalle = "") {
  pantallaCentrada(`
    ${marcaHtml()}
    <div class="alerta alerta-aviso">${icon("alert")}<span>El ambiente <strong>${esc(NOMBRE_ENTORNO[ENTORNO])}</strong> todavía no está configurado.</span></div>
    <p class="acceso-texto">El administrador del sistema tiene que completar la configuración de Firebase de este ambiente.</p>
    ${detalle ? `<p class="acceso-pie">${esc(detalle)}</p>` : ""}`);
}

function pantallaLogin() {
  const local = estado.modo === "local";
  const motivo = sessionStorage.getItem("p01:motivoCierre");
  sessionStorage.removeItem("p01:motivoCierre");
  pantallaCentrada(`
    ${marcaHtml()}
    ${motivo && MOTIVOS_CIERRE[motivo] ? `<div class="alerta alerta-info">${icon("shield")}<span>${esc(MOTIVOS_CIERRE[motivo])}</span></div>` : ""}
    <p class="acceso-texto">Ingresá para gestionar tus empresas, comprobantes RG 90, contabilidad y reportes.</p>
    <button class="btn btn-google btn-bloque" id="btn-login">
      ${local ? icon("eye") : `<svg class="ico" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>`}
      <span>${local ? "Entrar en modo local" : "Ingresar con Google"}</span>
    </button>
    <p class="acceso-pie">${local ? "Modo local · los datos se guardan en este navegador" : "Acceso restringido a correos autorizados"}</p>
    ${esHostLocal() ? `<button class="btn btn-fantasma btn-chico" id="btn-cambiar">${icon("settings")}<span>Cambiar modo (sólo en desarrollo)</span></button>` : ""}`);
  raiz.querySelector("#btn-login").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    try {
      await estado.auth.ingresar();
    } catch (err) {
      toast(err.message || err, "error", 7000);
      e.currentTarget.disabled = false;
    }
  });
  raiz.querySelector("#btn-cambiar")?.addEventListener("click", () => {
    localStorage.removeItem(CLAVE_MODO);
    pantallaSetup();
  });
}

function pantallaNoAutorizado(detalle = "") {
  pantallaCentrada(`
    ${marcaHtml()}
    <div class="alerta alerta-aviso">${icon("shield")}<span>La cuenta <strong>${esc(estado.usuario?.email)}</strong> no está autorizada.</span></div>
    <p class="acceso-texto">Pedile al administrador que agregue tu correo en Configuración → Acceso, o revisá las reglas de Firestore.</p>
    ${detalle ? `<p class="acceso-pie">${esc(detalle)}</p>` : ""}
    <button class="btn btn-secundario btn-bloque" id="btn-salir">${icon("logout")}<span>Usar otra cuenta</span></button>`);
  raiz.querySelector("#btn-salir").addEventListener("click", () => estado.auth.salir());
}

async function cargarSesion() {
  pantallaCentrada(`${marcaHtml()}${cargando("Preparando tu espacio de trabajo…")}`);
  db.setUsuario(estado.usuario);
  const email = String(estado.usuario.email || "").toLowerCase();
  if (estado.modo !== "local") {
    // 1) Ficha de acceso individual (accesos/{correo}) con rol y empresas.
    try {
      estado.miAcceso = await db.leerDoc(`accesos/${email}`);
    } catch {
      estado.miAcceso = null;
    }
  }
  // 2) Lista antigua (config/acceso): las reglas sólo la muestran a administradores y a quienes entran por ella.
  try {
    estado.acceso = await db.leerDoc("config/acceso");
  } catch (e) {
    estado.acceso = null;
    if (!estado.miAcceso) return pantallaNoAutorizado(e?.code === "permission-denied" ? "" : traducirError(e));
  }
  if (estado.modo === "local") {
    estado.rol = "admin";
  } else {
    const legado = estado.acceso || {};
    const enLista = (l) => (l || []).map((x) => String(x).toLowerCase()).includes(email);
    if (estado.miAcceso) {
      if (estado.miAcceso.activo === false) return pantallaNoAutorizado("Tu acceso está desactivado.");
      estado.rol = estado.miAcceso.rol || "consulta";
    } else if (!estado.acceso || enLista(legado.admins)) estado.rol = "admin";
    else if (enLista(legado.emails)) estado.rol = "contador";
    else estado.rol = "admin"; // las reglas de Firestore ya lo dejaron pasar: es el administrador fijo
    if (estado.miAcceso) db.escribirDoc(`accesos/${email}`, { ultimoIngreso: new Date().toISOString(), nombre: estado.usuario.nombre || "" }).catch(() => {});
  }
  try {
    const roles = await db.leerDoc("config/roles");
    if (roles?.roles) for (const [k, v] of Object.entries(roles.roles)) estado.roles[k] = { ...(estado.roles[k] || {}), ...v };
  } catch {
    /* sin roles personalizados */
  }
  estado.esAdmin = estado.rol === "admin";
  estado.permisos = estado.esAdmin ? Object.fromEntries(PERMISOS.map((x) => [x.id, true])) : { ...(estado.roles[estado.rol]?.permisos || { ver: true }) };
  db.setPermisos((accion, ruta) => {
    if (estado.esAdmin) return true;
    if (ruta === "integracionesLog") return accion === "crear";
    if (ruta === "integraciones") return ctx.puede("configurar");
    if (/^(profesionales|imagenes|imagenesMini)(\/|$)/.test(ruta) && (accion === "crear" || accion === "editar")) return ctx.puede("responsables") || ctx.puede("empresas") || (ruta !== "profesionales" && ctx.puede(accion));
    if (ruta === "empresas" && (accion === "crear" || accion === "editar")) return ctx.puede("empresas") || ctx.puede("configurar");
    if (/\/(conceptos|sucursales|centros|cuentas)$/.test(ruta) && accion !== "eliminar") return ctx.puede("configurar") || ctx.puede(accion);
    return ctx.puede(accion);
  });
  // Integraciones: cada alta, cambio o baja dispara los conectores configurados (webhooks, etc.).
  db.setObservador((evento) => {
    import("./integraciones.js").then((m) => m.alEvento(ctx_getters(), evento)).catch(() => {});
  });
  try {
    const general = await db.leerDoc("config/general");
    estado.config = fusionar(structuredClone(CONFIG_GENERAL_DEFECTO), general || {});
    if (general?.rg90?.columnas) estado.config.rg90.columnas = general.rg90.columnas;
    db.setAuditoria((empresaId) => {
      const emp = estado.empresas.find((e) => e.id === empresaId);
      return parametrosDe(emp).auditoria !== false;
    });
    await ctx.recargarEmpresas();
  } catch (e) {
    if (e?.code === "permission-denied") return pantallaNoAutorizado();
    toast(e, "error", 8000);
  }
  pintarShell();
  iniciarControlSesion({ config: estado.config, uid: estado.usuario.uid, cerrar: cerrarSesionSegura });
  window.onhashchange = enrutar;
  if (!location.hash || !rutaPermitida(location.hash.replace("#/", "").split("?")[0])) {
    history.replaceState(null, "", estado.empresas.length ? "#/inicio" : "#/empresas");
  }
  enrutar();
}

function rutaPermitida(nombre) {
  const r = RUTAS[nombre];
  if (!r) return false;
  if (r.soloAdmin) return estado.esAdmin;
  return !r.permiso || r.permiso.some((p) => ctx.puede(p));
}

function pintarShell() {
  const u = estado.usuario;
  const iniciales = (u.nombre || u.email).split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  raiz.innerHTML = `
    <div class="app">
      <aside class="sidebar" id="sidebar">
        <div class="marca">
          <div class="marca-logo">${icon("layers")}</div>
          <div class="marca-textos"><span class="marca-nombre">${esc(estado.apariencia.nombreApp || APP.nombre)}</span><span class="marca-sub">RG 90 · Paraguay</span></div>
        </div>
        <nav class="nav">
          ${MENU.map((g) => `
            <div class="nav-grupo">
              <span class="nav-titulo">${esc(g.grupo)}</span>
              ${g.rutas.filter(rutaPermitida).map((r) => `<a href="#/${r}" class="nav-item" data-ruta="${r}">${icon(RUTAS[r].icono)}<span>${esc(RUTAS[r].titulo)}</span></a>`).join("")}
            </div>`).join("")}
        </nav>
        <div class="sidebar-pie">
          <span class="insignia ${estado.modo === "local" || ES_SANDBOX ? "insignia-aviso" : "insignia-ok"}">${estado.modo === "local" ? "Modo local" : ES_SANDBOX ? "Sandbox" : "Producción"}</span>
          <span class="version">v${APP.version}</span>
        </div>
      </aside>
      <div class="sidebar-fondo" id="sidebar-fondo"></div>
      <div class="principal">
        <header class="topbar">
          <button class="btn-icon solo-movil" id="btn-menu" title="Menú">${icon("menu")}</button>
          <div class="selector-empresa">
            ${icon("building")}
            <select id="sel-empresa" aria-label="Empresa activa"></select>
          </div>
          <div class="selector-periodo">
            <button class="btn-icon" id="per-ant" title="Mes anterior">‹</button>
            <input type="month" id="sel-periodo" value="${estado.periodo}" aria-label="Periodo de trabajo">
            <button class="btn-icon" id="per-sig" title="Mes siguiente">›</button>
          </div>
          <div class="topbar-espacio"></div>
          <button class="btn-icon" id="btn-imprimir" title="Imprimir esta pantalla">${icon("printer")}</button>
          <button class="btn-icon" id="btn-tema" title="Cambiar tema">${icon(document.documentElement.dataset.tema === "oscuro" ? "sun" : "moon")}</button>
          <div class="usuario" id="usuario">
            <button class="usuario-btn" id="btn-usuario">
              ${u.foto ? `<img src="${esc(u.foto)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar">${esc(iniciales)}</span>`}
              <span class="usuario-nombre">${esc(u.nombre)}</span>
            </button>
            <div class="usuario-menu" id="menu-usuario">
              <div class="usuario-datos"><strong>${esc(u.nombre)}</strong><span>${esc(u.email)}</span><span class="insignia insignia-acento">${esc(estado.roles[estado.rol]?.nombre || estado.rol)}</span></div>
              <a href="#/configuracion" class="menu-item">${icon("settings")}<span>Configuración</span></a>
              <button class="menu-item" id="btn-salir">${icon("logout")}<span>Cerrar sesión</span></button>
            </div>
          </div>
        </header>
        <main id="vista" class="vista"></main>
      </div>
    </div>`;
  pintarSelectorEmpresa();
  const sidebar = raiz.querySelector("#sidebar");
  const fondo = raiz.querySelector("#sidebar-fondo");
  const cerrarMenu = () => { sidebar.classList.remove("abierto"); fondo.classList.remove("visible"); };
  raiz.querySelector("#btn-menu").addEventListener("click", () => { sidebar.classList.add("abierto"); fondo.classList.add("visible"); });
  fondo.addEventListener("click", cerrarMenu);
  sidebar.querySelectorAll(".nav-item").forEach((a) => a.addEventListener("click", cerrarMenu));
  raiz.querySelector("#sel-empresa").addEventListener("change", (e) => {
    if (e.target.value === "__nueva") {
      ctx.navegar("empresas");
      pintarSelectorEmpresa();
      return;
    }
    estado.empresa = estado.empresas.find((x) => x.id === e.target.value) || null;
    if (estado.empresa) localStorage.setItem(CLAVE_EMPRESA, estado.empresa.id);
    enrutar();
  });
  raiz.querySelector("#sel-periodo").addEventListener("change", (e) => e.target.value && cambiarPeriodo(e.target.value));
  raiz.querySelector("#per-ant").addEventListener("click", () => cambiarPeriodo(sumarMeses(estado.periodo, -1)));
  raiz.querySelector("#per-sig").addEventListener("click", () => cambiarPeriodo(sumarMeses(estado.periodo, 1)));
  raiz.querySelector("#btn-imprimir").addEventListener("click", async () => {
    const nombre = location.hash.replace(/^#\//, "").split("?")[0] || "inicio";
    const vista = document.getElementById("vista");
    const { imprimirVista } = await import("./imprimir.js");
    const titulo = vista.querySelector(".vista-encabezado h1")?.textContent || RUTAS[nombre]?.titulo || "";
    const sub = vista.querySelector(".tab.activo span")?.textContent || "";
    imprimirVista(ctx_getters(), vista, { titulo: sub ? `${titulo} · ${sub}` : titulo, subtitulo: estado.empresa ? `Periodo ${estado.periodo}` : "", tipo: nombre === "reportes" ? "reporte" : ["asientos", "compras", "ventas"].includes(nombre) ? "libro" : "listado" });
  });
  raiz.querySelector("#btn-tema").addEventListener("click", (e) => {
    const oscuro = document.documentElement.dataset.tema === "oscuro";
    ctx.setApariencia({ tema: oscuro ? "claro" : "oscuro" });
    e.currentTarget.innerHTML = icon(oscuro ? "moon" : "sun");
  });
  const menu = raiz.querySelector("#menu-usuario");
  raiz.querySelector("#btn-usuario").addEventListener("click", (e) => { e.stopPropagation(); menu.classList.toggle("visible"); });
  document.addEventListener("click", () => menu.classList.remove("visible"));
  raiz.querySelector("#btn-salir").addEventListener("click", async () => {
    if (await confirmar("¿Cerrar la sesión?", { textoOk: "Cerrar sesión" })) cerrarSesionSegura("manual");
  });
}

function pintarSelectorEmpresa() {
  const sel = document.getElementById("sel-empresa");
  if (!sel) return;
  sel.innerHTML = estado.empresas.length
    ? estado.empresas.map((e) => `<option value="${esc(e.id)}" ${e.id === estado.empresa?.id ? "selected" : ""}>${esc(e.nombre)}${e.activo === false ? " (inactiva)" : ""}</option>`).join("") + '<option value="__nueva">＋ Nueva empresa…</option>'
    : '<option value="">Sin empresas</option><option value="__nueva">＋ Crear empresa…</option>';
}

function cambiarPeriodo(p) {
  estado.periodo = p;
  localStorage.setItem(CLAVE_PERIODO, p);
  const input = document.getElementById("sel-periodo");
  if (input) input.value = p;
  enrutar();
}

let tokenRuta = 0;
async function enrutar() {
  const nombre = location.hash.replace(/^#\//, "").split("?")[0] || "inicio";
  const ruta = rutaPermitida(nombre) ? RUTAS[nombre] : RUTAS.inicio;
  const vista = document.getElementById("vista");
  if (!vista) return;
  document.querySelectorAll(".nav-item").forEach((a) => a.classList.toggle("activo", a.dataset.ruta === nombre));
  const mi = ++tokenRuta;
  if (ruta.empresa && !estado.empresa) {
    vista.innerHTML = estadoVacio("Primero creá una empresa", "Todos los módulos operativos trabajan sobre la empresa seleccionada en la parte superior.", '<a class="btn btn-primario" href="#/empresas">Ir a Empresas</a>');
    return;
  }
  vista.innerHTML = cargando();
  vista.scrollTop = 0;
  try {
    const mod = (await ruta.modulo()).default;
    if (mi !== tokenRuta) return;
    vista.innerHTML = "";
    vista.className = `vista vista-${nombre}`;
    await mod.render(vista, Object.assign(ctx_getters(), ruta.params || {}));
  } catch (e) {
    console.error(e);
    if (mi === tokenRuta) vista.innerHTML = estadoVacio("Ocurrió un error", traducirError(e));
  }
}

function ctx_getters() {
  return {
    db,
    estado,
    get empresa() { return estado.empresa; },
    get periodo() { return estado.periodo; },
    get config() { return estado.config; },
    get params() { return parametrosDe(estado.empresa); },
    usuario: estado.usuario,
    esAdmin: estado.esAdmin,
    rol: estado.rol,
    puede: ctx.puede,
    puedeVerEmpresa: ctx.puedeVerEmpresa,
    rutaEmpresa: ctx.rutaEmpresa,
    navegar: ctx.navegar,
    recargarEmpresas: ctx.recargarEmpresas,
    guardarParametros: ctx.guardarParametros,
    guardarConfigGeneral: ctx.guardarConfigGeneral,
    setApariencia: ctx.setApariencia,
    setPeriodo: ctx.setPeriodo,
    cambiarModo: ctx.cambiarModo,
    salir: ctx.salir,
    refrescar: enrutar,
    entorno: ENTORNO,
  };
}

function marcarSandbox() {
  if (!ES_SANDBOX || document.getElementById("franja-sandbox")) return;
  document.body.classList.add("es-sandbox");
  const franja = document.createElement("div");
  franja.id = "franja-sandbox";
  franja.className = "franja-sandbox";
  franja.textContent = "SANDBOX — datos de prueba. Lo que hagas aquí no afecta a producción.";
  document.body.prepend(franja);
}

async function arrancar() {
  limpiarOverrides();
  marcarSandbox();
  estado.apariencia = leerAparienciaLocal();
  aplicarApariencia(estado.apariencia);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => aplicarApariencia(estado.apariencia));
  const cfg = obtenerConfigFirebase();
  let modo;
  if (esHostLocal()) {
    modo = localStorage.getItem(CLAVE_MODO);
    if (!modo) return pantallaSetup();
    if (modo === "firebase" && !cfg) return pantallaSetup("Este ambiente no tiene configuración de Firebase.");
  } else {
    // Sitio publicado: siempre Firebase del ambiente; se ignora cualquier modo guardado.
    localStorage.removeItem(CLAVE_MODO);
    if (!cfg) return pantallaSinConfiguracion();
    modo = "firebase";
  }
  estado.modo = modo;
  if (modo === "firebase") {
    try {
      estado.fb = await iniciarFirebase(cfg);
    } catch (e) {
      return esHostLocal() ? pantallaSetup(`No se pudo iniciar Firebase: ${traducirError(e)}`) : pantallaSinConfiguracion(traducirError(e));
    }
  }
  db.iniciar({ modo, fb: estado.fb });
  estado.auth = crearAuth(modo, estado.fb);
  estado.auth.alCambiar(async (u) => {
    const habia = Boolean(estado.usuario);
    estado.usuario = u;
    if (!u) {
      // Sesión cerrada (aquí o en otra pestaña): no dejar datos en memoria.
      detenerControlSesion();
      db.limpiarCache();
      if (habia) return location.reload();
      return pantallaLogin();
    }
    await cargarSesion();
  });
}

arrancar();
