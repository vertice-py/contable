// Imágenes livianas guardadas en Firestore como texto (data URL), sin Firebase Storage.
// - Se procesan en el navegador: se achican (lado mayor configurable), se pasan a WebP (o PNG/JPEG si
//   el navegador no codifica WebP) y se ajusta la calidad hasta que pesen ≤ 600 KB (un documento de
//   Firestore admite 1 MiB y el base64 agrega un tercio).
// - Cada imagen nueva guarda además una miniatura de 320 px en "imagenesMini" para listar la galería
//   sin descargar las imágenes grandes.
// - Marca de agua opcional (texto o logo) según Configuración → Plataforma → Imágenes. Nunca se aplica
//   a logos, firmas ni documentos privados.
import { IMAGENES_DEFECTO } from "./config.js";

const LIMITE_BYTES = 600 * 1024;
const LIMITE_MINI = 30 * 1024;
const LADO_MINI = 320;

function cargarImagen(origen) {
  return new Promise((resolve, reject) => {
    const esArchivo = origen instanceof Blob;
    const url = esArchivo ? URL.createObjectURL(origen) : origen;
    const img = new Image();
    img.onload = () => resolve({ img, liberar: () => esArchivo && URL.revokeObjectURL(url) });
    img.onerror = () => {
      if (esArchivo) URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen. Usá PNG, JPG, WEBP, GIF o SVG."));
    };
    img.src = url;
  });
}

let soportaWebP = null;
function webpDisponible() {
  if (soportaWebP === null) {
    const c = document.createElement("canvas");
    c.width = c.height = 2;
    soportaWebP = c.toDataURL("image/webp").startsWith("data:image/webp");
  }
  return soportaWebP;
}

const bytesDe = (dataUrl) => Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);

// Vuelve transparentes los píxeles casi blancos (útil para firmas escaneadas o fotografiadas).
function quitarFondoBlanco(ctx, ancho, alto, umbral) {
  const datos = ctx.getImageData(0, 0, ancho, alto);
  const p = datos.data;
  for (let i = 0; i < p.length; i += 4) {
    const brillo = (p[i] + p[i + 1] + p[i + 2]) / 3;
    if (brillo >= umbral) p[i + 3] = 0;
    else if (brillo > umbral - 40) p[i + 3] = Math.round(p[i + 3] * ((umbral - brillo) / 40));
  }
  ctx.putImageData(datos, 0, 0);
}

// Recorta los márgenes transparentes.
function recortar(canvas) {
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  const p = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (p[(y * w + x) * 4 + 3] > 10) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return canvas;
  const m = 4;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Dibuja la marca de agua sobre el canvas.
 * @param {{tipo:"texto"|"logo", texto?:string, logo?:HTMLImageElement, posicion:"centro"|"abajo-derecha"|"mosaico", opacidad:number, tamano:number}} marca
 */
export function aplicarMarcaAgua(canvas, marca) {
  if (!marca?.activa) return canvas;
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  const opacidad = Math.min(1, Math.max(0.05, Number(marca.opacidad) || 0.35));
  const tamano = Math.min(0.9, Math.max(0.05, Number(marca.tamano) || 0.18));
  ctx.save();
  ctx.globalAlpha = opacidad;
  const margen = Math.round(Math.min(w, h) * 0.03);
  if (marca.tipo === "logo" && marca.logo) {
    const lw = Math.round(w * tamano);
    const lh = Math.round((marca.logo.naturalHeight / marca.logo.naturalWidth) * lw) || lw;
    const dibujar = (x, y) => ctx.drawImage(marca.logo, x, y, lw, lh);
    if (marca.posicion === "centro") dibujar((w - lw) / 2, (h - lh) / 2);
    else if (marca.posicion === "mosaico") {
      let fila = 0;
      for (let y = margen; y < h; y += lh * 2, fila++) for (let x = margen + (fila % 2) * lw; x < w; x += lw * 2) dibujar(x, y);
    } else dibujar(w - lw - margen, h - lh - margen);
  } else {
    const texto = String(marca.texto || "").trim();
    if (!texto) return ctx.restore(), canvas;
    // "tamano" = fracción del ancho que ocupa el texto (en mosaico, cada repetición).
    let fuente = Math.max(12, Math.round((w * tamano) / (Math.max(4, texto.length) * 0.55)));
    fuente = Math.min(fuente, Math.round(h * 0.2));
    ctx.font = `600 ${fuente}px Inter, Arial, sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = Math.max(1, fuente / 14);
    const pintar = (x, y) => { ctx.strokeText(texto, x, y); ctx.fillText(texto, x, y); };
    if (marca.posicion === "mosaico") {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      const paso = ctx.measureText(texto).width + fuente * 2;
      ctx.textAlign = "center";
      for (let y = -h; y < h; y += fuente * 3) for (let x = -w; x < w; x += paso) pintar(x, y);
    } else if (marca.posicion === "centro") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      pintar(w / 2, h / 2);
    } else {
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      pintar(w - margen, h - margen);
    }
  }
  ctx.restore();
  return canvas;
}

function exportar(canvas, formato, calidad) {
  if (formato === "png") return canvas.toDataURL("image/png");
  if (formato === "webp" && webpDisponible()) return canvas.toDataURL("image/webp", calidad);
  return canvas.toDataURL(formato === "webp-alfa" ? "image/png" : "image/jpeg", calidad);
}

/**
 * Procesa una imagen: achica, aplica marca de agua y comprime hasta el límite.
 * @returns {Promise<{dataUrl, ancho, alto, bytes, formato}>}
 */
export async function procesarImagen(origen, { maxLado = 1600, maxAncho, maxAlto, calidad = 0.72, limite = LIMITE_BYTES, transparencia = false, quitarFondo = false, umbral = 225, recortarBordes = false, marca = null } = {}) {
  if (!origen) throw new Error("Elegí una imagen.");
  if (origen.type === "application/pdf") throw new Error("Subí la imagen (PNG, JPG o WEBP), no un PDF.");
  if (origen.size > 15 * 1024 * 1024) throw new Error("La imagen supera 15 MB.");
  const { img, liberar } = await cargarImagen(origen);
  try {
    const anchoN = img.naturalWidth || maxLado;
    const altoN = img.naturalHeight || maxLado;
    let escala = Math.min(1, (maxAncho || maxLado) / anchoN, (maxAlto || maxLado) / altoN);
    let q = calidad;
    // WebP conserva la transparencia; si no está disponible y hace falta, se usa PNG.
    const formato = webpDisponible() ? "webp" : transparencia ? "png" : "jpeg";
    for (let intento = 0; intento < 10; intento++) {
      let canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(anchoN * escala));
      canvas.height = Math.max(1, Math.round(altoN * escala));
      const ctx = canvas.getContext("2d", { willReadFrequently: quitarFondo || recortarBordes });
      if (!transparencia && formato !== "webp") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (quitarFondo) quitarFondoBlanco(ctx, canvas.width, canvas.height, umbral);
      if (recortarBordes || quitarFondo) canvas = recortar(canvas);
      if (marca?.activa) aplicarMarcaAgua(canvas, marca);
      const dataUrl = exportar(canvas, formato, q);
      const bytes = bytesDe(dataUrl);
      if (bytes <= limite) return { dataUrl, ancho: canvas.width, alto: canvas.height, bytes, formato };
      // Primero baja la calidad, después el tamaño.
      if (formato !== "png" && q > 0.5) q = Math.max(0.5, q - 0.1);
      else escala *= 0.8;
    }
    throw new Error("La imagen es demasiado grande incluso reducida. Probá con una más simple.");
  } finally {
    liberar();
  }
}

/** Compatibilidad: logos, pies y firmas (con transparencia, sin marca de agua). */
export async function convertirAPNG(archivo, { maxAncho = 800, maxAlto = 400, quitarFondo = false, umbral = 225, recortarBordes = false } = {}) {
  return procesarImagen(archivo, { maxAncho, maxAlto, maxLado: Math.max(maxAncho, maxAlto), calidad: 0.9, transparencia: true, quitarFondo, umbral, recortarBordes });
}

export async function miniatura(dataUrl) {
  const { img, liberar } = await cargarImagen(dataUrl);
  try {
    let lado = LADO_MINI;
    for (let i = 0; i < 6; i++) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * escala));
      c.height = Math.max(1, Math.round(img.naturalHeight * escala));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const url = exportar(c, "webp", 0.6);
      if (bytesDe(url) <= LIMITE_MINI) return url;
      lado = Math.round(lado * 0.8);
    }
    return "";
  } finally {
    liberar();
  }
}

// ---------- Configuración por estudio (config/imagenes) ----------
export async function configImagenes(db) {
  let doc = null;
  try {
    doc = await db.leerDoc("config/imagenes");
  } catch {
    doc = null;
  }
  return { ...IMAGENES_DEFECTO, ...(doc || {}), marcaAgua: { ...IMAGENES_DEFECTO.marcaAgua, ...(doc?.marcaAgua || {}) } };
}

/** Marca lista para procesarImagen (carga el logo si corresponde). */
export async function prepararMarca(db, cfg) {
  const m = cfg?.marcaAgua;
  if (!m?.activa) return null;
  if (m.tipo === "logo") {
    const url = await obtenerImagen(db, m.logoId);
    if (!url) return null;
    const { img } = await cargarImagen(url);
    return { ...m, logo: img };
  }
  return m.texto ? { ...m } : null;
}

// ---------- Guardado ----------
const cacheImagenes = new Map();

export async function guardarImagen(db, { dataUrl, ancho, alto, bytes }, { tipo, nombre, idAnterior, conMiniatura = false, original = null } = {}) {
  const id = await db.guardar("imagenes", { dataUrl, ancho, alto, bytes, tipo: tipo || "", nombre: nombre || "" }, idAnterior || null);
  cacheImagenes.set(id, dataUrl);
  if (conMiniatura) {
    const mini = await miniatura(dataUrl).catch(() => "");
    await db.guardar("imagenesMini", { miniatura: mini, ancho, alto, bytes, tipo: tipo || "", nombre: nombre || "", conOriginal: Boolean(original) }, id).catch(() => {});
  }
  if (original) await db.guardar("imagenes", { dataUrl: original.dataUrl, ancho: original.ancho, alto: original.alto, bytes: original.bytes, tipo: `${tipo || ""}-original`, nombre: nombre || "" }, `${id}_orig`).catch(() => {});
  return id;
}

/**
 * Procesa y guarda una foto de documento (por ejemplo, la imagen de un comprobante) aplicando la
 * configuración del estudio: tamaño, calidad, marca de agua y, si se eligió, el original sin marca.
 */
export async function guardarFoto(db, archivo, { tipo = "foto", nombre = "" } = {}) {
  const cfg = await configImagenes(db);
  const marca = await prepararMarca(db, cfg);
  const final = await procesarImagen(archivo, { maxLado: cfg.maxLado, calidad: cfg.calidad, marca });
  const original = cfg.guardarOriginal && marca ? await procesarImagen(archivo, { maxLado: cfg.maxLado, calidad: cfg.calidad }) : null;
  const id = await guardarImagen(db, final, { tipo, nombre: nombre || archivo.name, conMiniatura: true, original });
  return { id, ...final };
}

export async function obtenerImagen(db, id) {
  if (!id) return "";
  if (cacheImagenes.has(id)) return cacheImagenes.get(id);
  try {
    const doc = await db.obtener("imagenes", id);
    const url = doc && !doc.eliminado ? doc.dataUrl || "" : "";
    cacheImagenes.set(id, url);
    return url;
  } catch {
    return "";
  }
}

export async function borrarImagen(db, id) {
  if (!id) return;
  cacheImagenes.delete(id);
  try {
    await db.purgar("imagenes", id, "imagen reemplazada");
    await db.purgar("imagenesMini", id, "imagen reemplazada").catch(() => {});
  } catch {
    /* sin permiso de borrado definitivo: queda huérfana, no afecta */
  }
}

/**
 * Selector de imagen reutilizable: vista previa, subir (procesa a WebP liviano) y quitar.
 * El valor se guarda al instante en la colección "imagenes"; alCambiar(id) recibe el nuevo id ("" si se quitó).
 */
export async function selectorImagen(contenedor, { db, id = "", tipo = "logo", titulo = "Imagen", ayuda = "", quitarFondo = false, maxAncho = 800, maxAlto = 400, alCambiar, soloLectura = false }) {
  const { icon, toast, confirmar } = await import("./ui.js");
  const { esc } = await import("./utils.js");
  let actual = id;
  const pintar = async () => {
    const url = await obtenerImagen(db, actual);
    contenedor.innerHTML = `
      <div class="selector-imagen">
        <div class="selector-imagen-vista ${tipo === "firma" ? "es-firma" : ""}">${url ? `<img src="${esc(url)}" alt="${esc(titulo)}">` : `<span class="ayuda">${icon("image")} Sin imagen</span>`}</div>
        <div class="selector-imagen-acciones">
          <strong>${esc(titulo)}</strong>
          ${ayuda ? `<small class="ayuda">${esc(ayuda)}</small>` : ""}
          ${soloLectura ? "" : `
          <label class="btn btn-secundario btn-chico">${icon("upload")}<span>${url ? "Cambiar" : "Subir"}</span><input type="file" accept="image/*" hidden></label>
          ${quitarFondo ? `<label class="switch switch-chico"><input type="checkbox" data-fondo checked><span class="switch-pista"></span><span class="switch-texto">Quitar fondo blanco</span></label>` : ""}
          ${url ? `<button type="button" class="btn btn-fantasma btn-chico" data-quitar>${icon("trash")}<span>Quitar</span></button>` : ""}`}
        </div>
      </div>`;
    contenedor.querySelector("input[type=file]")?.addEventListener("change", async (e) => {
      const archivo = e.target.files[0];
      if (!archivo) return;
      try {
        const sinFondo = quitarFondo && contenedor.querySelector("[data-fondo]")?.checked;
        const img = await convertirAPNG(archivo, { maxAncho, maxAlto, quitarFondo: sinFondo, recortarBordes: tipo === "firma" });
        const anterior = actual;
        actual = await guardarImagen(db, img, { tipo, nombre: archivo.name, conMiniatura: true });
        if (anterior) await borrarImagen(db, anterior);
        await alCambiar?.(actual);
        toast(`Imagen guardada (${img.formato.toUpperCase()} ${img.ancho}×${img.alto}, ${Math.round(img.bytes / 1024)} KB).`);
        pintar();
      } catch (err) {
        toast(err, "error", 6000);
      }
    });
    contenedor.querySelector("[data-quitar]")?.addEventListener("click", async () => {
      if (!(await confirmar("¿Quitar esta imagen?"))) return;
      const anterior = actual;
      actual = "";
      await alCambiar?.("");
      await borrarImagen(db, anterior);
      pintar();
    });
  };
  await pintar();
  return { get id() { return actual; } };
}
