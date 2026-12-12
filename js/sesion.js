// Cierre automático de sesión.
// - Por inactividad (por defecto 30 min), con aviso previo (60 s) y botón "Seguir conectado".
// - Por duración máxima (por defecto 12 h) aunque haya actividad.
// - La actividad y el cierre se comparten entre pestañas (localStorage + evento "storage"): si una
//   pestaña cierra la sesión, todas la cierran y borran sus datos en caché.
// La configuración está en config/general.sesion (Plataforma → Sesión).
import { SESION_DEFECTO } from "./config.js";

const CLAVE_ACTIVIDAD = "p01:ultimaActividad";
const CLAVE_INICIO = "p01:inicioSesion";
const CLAVE_CIERRE = "p01:cierreSesion";
const EVENTOS = ["mousedown", "keydown", "wheel", "touchstart", "scroll", "pointermove"];

let control = null;

export function configSesion(config) {
  const c = { ...SESION_DEFECTO, ...(config?.sesion || {}) };
  c.inactividadMin = Math.min(24 * 60, Math.max(1, Number(c.inactividadMin) || SESION_DEFECTO.inactividadMin));
  c.avisoSeg = Math.min(c.inactividadMin * 60 - 5, Math.max(10, Number(c.avisoSeg) || SESION_DEFECTO.avisoSeg));
  c.maximaHoras = Math.min(24 * 7, Math.max(1, Number(c.maximaHoras) || SESION_DEFECTO.maximaHoras));
  return c;
}

const leerNum = (k) => Number(localStorage.getItem(k)) || 0;

/**
 * @param {{config:object, cerrar:(motivo:string)=>Promise<void>, uid:string}} opciones
 */
export function iniciarControlSesion({ config, cerrar, uid }) {
  detenerControlSesion();
  const cfg = configSesion(config);
  const ahora = Date.now();
  // Una sesión nueva (otro usuario o sin registro) reinicia el reloj de duración máxima.
  const inicio = localStorage.getItem(CLAVE_INICIO) || "";
  if (!inicio.startsWith(`${uid}:`)) localStorage.setItem(CLAVE_INICIO, `${uid}:${ahora}`);
  localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora));

  let ultimoToque = 0;
  const tocar = () => {
    const t = Date.now();
    if (t - ultimoToque < 5000) return; // como mucho una escritura cada 5 s
    ultimoToque = t;
    localStorage.setItem(CLAVE_ACTIVIDAD, String(t));
  };
  EVENTOS.forEach((e) => window.addEventListener(e, tocar, { passive: true }));

  let aviso = null;
  let cerrando = false;
  const quitarAviso = () => {
    aviso?.remove();
    aviso = null;
  };
  const finalizar = async (motivo) => {
    if (cerrando) return;
    cerrando = true;
    quitarAviso();
    localStorage.setItem(CLAVE_CIERRE, `${Date.now()}:${motivo}`);
    await cerrar(motivo);
  };
  const mostrarAviso = (segundos) => {
    if (!aviso) {
      aviso = document.createElement("div");
      aviso.className = "aviso-sesion";
      aviso.setAttribute("role", "alertdialog");
      aviso.innerHTML = `<div class="aviso-sesion-caja"><strong>Tu sesión está por cerrarse</strong><p>Por seguridad se cierra tras ${cfg.inactividadMin} min sin actividad. Se cerrará en <span data-seg></span> s.</p><div class="fila-botones"><button class="btn btn-primario" data-seguir>Seguir conectado</button><button class="btn btn-secundario" data-salir>Cerrar sesión ahora</button></div></div>`;
      aviso.querySelector("[data-seguir]").addEventListener("click", () => {
        ultimoToque = 0;
        tocar();
        quitarAviso();
      });
      aviso.querySelector("[data-salir]").addEventListener("click", () => finalizar("manual"));
      document.body.appendChild(aviso);
    }
    aviso.querySelector("[data-seg]").textContent = String(Math.max(0, Math.ceil(segundos)));
  };

  const revisar = () => {
    if (cerrando) return;
    const t = Date.now();
    const inicioMs = Number(String(localStorage.getItem(CLAVE_INICIO) || "").split(":")[1]) || t;
    if (t - inicioMs >= cfg.maximaHoras * 3600_000) return finalizar("duracion");
    const inactivo = (t - leerNum(CLAVE_ACTIVIDAD)) / 1000;
    const limite = cfg.inactividadMin * 60;
    if (inactivo >= limite) return finalizar("inactividad");
    if (inactivo >= limite - cfg.avisoSeg) mostrarAviso(limite - inactivo);
    else quitarAviso();
  };
  const intervalo = setInterval(revisar, 1000);

  // Otra pestaña cerró la sesión o registró actividad.
  const alStorage = (e) => {
    if (e.key === CLAVE_CIERRE && e.newValue && !cerrando) {
      cerrando = true;
      quitarAviso();
      cerrar("otra-pestana");
    } else if (e.key === CLAVE_ACTIVIDAD) revisar();
  };
  window.addEventListener("storage", alStorage);

  control = {
    detener() {
      clearInterval(intervalo);
      EVENTOS.forEach((e) => window.removeEventListener(e, tocar));
      window.removeEventListener("storage", alStorage);
      quitarAviso();
    },
  };
  return cfg;
}

export function detenerControlSesion() {
  control?.detener();
  control = null;
}

/** Al cerrar la sesión a mano: borra el reloj para que la próxima empiece de cero. */
export function olvidarSesion() {
  localStorage.removeItem(CLAVE_INICIO);
  localStorage.removeItem(CLAVE_ACTIVIDAD);
}

export const MOTIVOS_CIERRE = {
  inactividad: "Se cerró la sesión por inactividad.",
  duracion: "Se cerró la sesión porque superó la duración máxima permitida.",
  "otra-pestana": "Se cerró la sesión en otra pestaña.",
  manual: "Sesión cerrada.",
};
