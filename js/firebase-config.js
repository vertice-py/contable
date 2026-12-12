// Configuración de Firebase por ambiente. Sale SOLO de este archivo: no se puede cambiar desde el
// navegador (antes se podía pegar otra configuración, lo que abría la puerta a conectar la app a un
// proyecto ajeno). Producción = sitio raíz; Sandbox = /sandbox/ del mismo sitio (rama "sandbox" del repositorio).
import { ENTORNO } from "./entorno.js";

export const FIREBASE_POR_ENTORNO = {
  produccion: {
    apiKey: "AIzaSyCVJpP3HfI3rIaOm-UO-3gws-0uomVqfww",
    authDomain: "proyect01-e3f88.firebaseapp.com",
    projectId: "proyect01-e3f88",
    storageBucket: "proyect01-e3f88.firebasestorage.app",
    messagingSenderId: "16491780486",
    appId: "1:16491780486:web:aa34388216588ac515f407",
  },
  // Proyecto Firebase del sandbox (datos de prueba).
  sandbox: {
    apiKey: "AIzaSyCNX2qaf6D6Vlui-9Cpg-EsVDkdK0Y2sw8",
    authDomain: "vertice-contable-sb.firebaseapp.com",
    projectId: "vertice-contable-sb",
    storageBucket: "vertice-contable-sb.firebasestorage.app",
    messagingSenderId: "303564250795",
    appId: "1:303564250795:web:0373c4f5fb3d2c558261ee",
  },
};

export const firebaseConfig = FIREBASE_POR_ENTORNO[ENTORNO];

export const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.14.1";
// SDK más nuevo, sólo para Firebase AI Logic (Gemini sin clave en el navegador). Se carga en una
// instancia aparte: no se mezcla con la app principal.
export const FIREBASE_SDK_IA = "https://www.gstatic.com/firebasejs/13.5.0";

// Claves que versiones anteriores guardaban en el navegador: se borran al arrancar.
const CLAVES_OBSOLETAS = ["p01:firebaseConfig"];

export function configuracionValida(cfg) {
  return Boolean(
    cfg &&
      cfg.apiKey &&
      cfg.projectId &&
      cfg.appId &&
      !String(cfg.apiKey).startsWith("TU_") &&
      !String(cfg.appId).startsWith("TU_") &&
      !String(cfg.projectId).startsWith("TU_")
  );
}

export function limpiarOverrides() {
  for (const k of CLAVES_OBSOLETAS) localStorage.removeItem(k);
}

export function configDeEntorno(entorno = ENTORNO) {
  const cfg = FIREBASE_POR_ENTORNO[entorno];
  return configuracionValida(cfg) ? cfg : null;
}

export function obtenerConfigFirebase() {
  return configDeEntorno(ENTORNO);
}

async function cargarSDK() {
  return Promise.all([
    import(`${FIREBASE_SDK}/firebase-app.js`),
    import(`${FIREBASE_SDK}/firebase-auth.js`),
    import(`${FIREBASE_SDK}/firebase-firestore.js`),
  ]);
}

export async function iniciarFirebase(cfg) {
  const [appMod, authMod, fsMod] = await cargarSDK();
  const app = appMod.initializeApp(cfg);
  const auth = authMod.getAuth(app);
  let firestore;
  try {
    firestore = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() }),
    });
  } catch {
    firestore = fsMod.getFirestore(app);
  }
  return { app, auth, firestore, authMod, fsMod };
}

// Segunda conexión (sin caché local) a OTRO ambiente: la usa Plataforma para copiar datos entre
// producción y sandbox. El administrador inicia sesión con Google también en ese proyecto.
export async function conectarOtroEntorno(entorno) {
  const cfg = configDeEntorno(entorno);
  if (!cfg) throw new Error(`El ambiente "${entorno}" no tiene configuración de Firebase en js/firebase-config.js.`);
  const [appMod, authMod, fsMod] = await cargarSDK();
  const nombre = `entorno-${entorno}`;
  const app = appMod.getApps().find((a) => a.name === nombre) || appMod.initializeApp(cfg, nombre);
  const auth = authMod.getAuth(app);
  const firestore = fsMod.getFirestore(app);
  if (!auth.currentUser) {
    const proveedor = new authMod.GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: "select_account" });
    await authMod.signInWithPopup(auth, proveedor);
  }
  return { app, auth, firestore, fsMod, authMod, entorno, usuario: auth.currentUser };
}
