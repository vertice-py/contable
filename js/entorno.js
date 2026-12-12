// Ambiente en el que corre la app. Producción es el sitio raíz (…/contable/) y Sandbox la carpeta
// /sandbox/ del mismo sitio (…/contable/sandbox/), publicada desde la rama "sandbox" del repositorio y con otro proyecto Firebase.

export const REPO = "contable";
export const ORG_GITHUB = "vertice-py";

export function detectarEntorno(pathname = location.pathname) {
  return /\/sandbox(\/|$)/.test(pathname) ? "sandbox" : "produccion";
}

export const ENTORNO = detectarEntorno();
export const ES_SANDBOX = ENTORNO === "sandbox";

// Modo local (datos sólo en este navegador): únicamente para desarrollo en la propia PC.
export function esHostLocal(hostname = location.hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || /\.(localhost|test)$/.test(hostname);
}

// Carpeta raíz del sitio de producción (sin /sandbox/ ni el nombre de archivo).
export function rutaBase(pathname = location.pathname) {
  const sinArchivo = pathname.replace(/[^/]*$/, "");
  return sinArchivo.replace(/sandbox\/(.*)$/, "");
}

export function urlSitio(entorno) {
  const base = `${location.origin}${rutaBase()}`;
  return entorno === "sandbox" ? `${base}sandbox/` : base;
}

export const URL_REPO = `https://github.com/${ORG_GITHUB}/${REPO}`;
export const URL_PROMOVER = `${URL_REPO}/actions/workflows/promover.yml`;
export const URL_RESPALDOS = `https://github.com/${ORG_GITHUB}/respaldos`;

export const NOMBRE_ENTORNO = { produccion: "Producción", sandbox: "Sandbox" };

// Clave de sitio (pública) de reCAPTCHA Enterprise registrada en App Check de cada proyecto Firebase.
// App Check está aplicado a Firebase AI Logic (Gemini): sin esta clave la IA no responde.
export const RECAPTCHA_ENTERPRISE = {
  produccion: "6Ldl9UUuAAAAALh2EA_MGB0hptFy69Or6J7gwLnf", // proyect01-e3f88
  sandbox: "6Lde9kUuAAAAAD5wzhmsyU_FuTIHE9P987cjf46k", // vertice-contable-sb
};
export const recaptchaEnterpriseKey = RECAPTCHA_ENTERPRISE[ENTORNO];
