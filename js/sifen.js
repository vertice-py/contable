// Facturación electrónica SIFEN (e-Kuatia).
// - Lo que funciona sin servidor: leer el CDC (44 dígitos), leer el QR del KuDE e importar el XML del documento.
// - Consultar un CDC en línea o emitir documentos requiere el certificado digital de la empresa (mTLS + firma XML),
//   que no puede vivir en el navegador: se hace a través del "puente SIFEN" (herramientas/puente).
import { SIFEN_DEFECTO, TIPOS_DE_SIFEN } from "./config.js";
import { calcularDV } from "./utils.js";

export function configSifen(ctx) {
  return { ...SIFEN_DEFECTO, ...(ctx.config?.sifen || {}) };
}

export function limpiarCDC(texto) {
  return String(texto || "").replace(/\D/g, "");
}

/** Decodifica un CDC según el Manual Técnico SIFEN v150. Devuelve null si no tiene 44 dígitos. */
export function decodificarCDC(texto) {
  const cdc = limpiarCDC(texto);
  if (cdc.length !== 44) return null;
  const tipoDE = Number(cdc.slice(0, 2));
  const ruc = cdc.slice(2, 10).replace(/^0+/, "");
  const fecha = `${cdc.slice(25, 29)}-${cdc.slice(29, 31)}-${cdc.slice(31, 33)}`;
  const dvCalculado = calcularDV(cdc.slice(0, 43));
  return {
    cdc,
    tipoDE,
    tipoComprobante: TIPOS_DE_SIFEN[tipoDE]?.codigo || "FACTURA",
    nombreTipo: TIPOS_DE_SIFEN[tipoDE]?.nombre || `Tipo ${tipoDE}`,
    ruc,
    dv: Number(cdc[10]),
    dvRucValido: Number(cdc[10]) === calcularDV(ruc),
    establecimiento: cdc.slice(11, 14),
    punto: cdc.slice(14, 17),
    numero: cdc.slice(17, 24),
    numeroComprobante: `${cdc.slice(11, 14)}-${cdc.slice(14, 17)}-${cdc.slice(17, 24)}`,
    tipoContribuyente: cdc[24] === "2" ? "Persona jurídica" : "Persona física",
    fecha,
    tipoEmision: cdc[33] === "2" ? "Contingencia" : "Normal",
    codigoSeguridad: cdc.slice(34, 43),
    dvCDC: Number(cdc[43]),
    valido: Number(cdc[43]) === dvCalculado,
  };
}

// ---------- XML del documento electrónico ----------
function txt(nodo, etiqueta) {
  if (!nodo) return "";
  const el = nodo.getElementsByTagNameNS("*", etiqueta)[0] || nodo.getElementsByTagName(etiqueta)[0];
  return el ? el.textContent.trim() : "";
}
const num = (v) => (v === "" || v === null || v === undefined ? 0 : Number(String(v).replace(",", ".")) || 0);

/**
 * Lee un XML de documento electrónico (rDE / DE, también la respuesta de consulta que lo envuelve).
 * Devuelve los datos listos para cargar un comprobante, desde el punto de vista del receptor (compra)
 * o del emisor (venta) según el RUC de la empresa.
 */
export function leerXMLDocumento(textoXML, rucEmpresa = "") {
  const doc = new DOMParser().parseFromString(textoXML, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("El archivo no es un XML válido.");
  const de = doc.getElementsByTagNameNS("*", "DE")[0] || doc.getElementsByTagName("DE")[0];
  if (!de) throw new Error("El XML no contiene un documento electrónico (etiqueta DE).");
  const cdc = de.getAttribute("Id") || txt(doc, "Id") || "";
  const tipoDE = Number(txt(de, "iTiDE")) || Number(cdc.slice(0, 2)) || 1;
  const est = txt(de, "dEst");
  const pun = txt(de, "dPunExp");
  const nro = txt(de, "dNumDoc");
  const rucEm = txt(de, "dRucEm");
  const rucRec = txt(de, "dRucRec") || txt(de, "dNumIDRec");
  const esVenta = rucEmpresa && String(rucEm) === String(rucEmpresa);
  const moneda = txt(de, "cMoneOpe") || "PYG";
  const cot = num(txt(de, "dTiCam")) || 1;
  // Totales: dSub10/dSub5 incluyen IVA; dSubExe + dSubExo son exentas/exoneradas.
  const monto10 = num(txt(de, "dSub10"));
  const monto5 = num(txt(de, "dSub5"));
  const exenta = num(txt(de, "dSubExe")) + num(txt(de, "dSubExo"));
  const total = num(txt(de, "dTotGralOpe")) || monto10 + monto5 + exenta;
  const items = [...de.getElementsByTagNameNS("*", "gCamItem")].map((it) => ({
    codigo: txt(it, "dCodInt"),
    descripcion: txt(it, "dDesProSer"),
    cantidad: num(txt(it, "dCantProSer")),
    precio: num(txt(it, "dPUniProSer")),
    total: num(txt(it, "dTotOpeItem")),
    tasa: num(txt(it, "dTasaIVA")),
  }));
  const asociado = de.getElementsByTagNameNS("*", "gCamDEAsoc")[0];
  const cdcAsociado = txt(asociado, "dCdCDERef");
  return {
    cdc,
    tipoComprobante: TIPOS_DE_SIFEN[tipoDE]?.codigo || "FACTURA",
    tipoOperacion: esVenta ? "venta" : "compra",
    fecha: (txt(de, "dFeEmiDE") || "").slice(0, 10),
    timbrado: txt(de, "dNumTim"),
    numeroComprobante: est && pun && nro ? `${est.padStart(3, "0")}-${pun.padStart(3, "0")}-${nro.padStart(7, "0")}` : "",
    emisor: { ruc: rucEm, dv: num(txt(de, "dDVEmi")), razonSocial: txt(de, "dNomEmi") },
    receptor: { ruc: rucRec, dv: txt(de, "dDVRec") === "" ? null : num(txt(de, "dDVRec")), razonSocial: txt(de, "dNomRec"), esContribuyente: txt(de, "iNatRec") === "1" },
    condicion: txt(de, "iCondOpe") === "2" ? "CREDITO" : "CONTADO",
    moneda,
    cotizacion: moneda === "PYG" ? 1 : cot,
    monto10,
    monto5,
    exenta,
    total,
    iva10: num(txt(de, "dIVA10")),
    iva5: num(txt(de, "dIVA5")),
    items,
    comprobanteAsociado: asociado ? (() => { const d = decodificarCDC(cdcAsociado); return d ? d.numeroComprobante : `${txt(asociado, "dEstDocAso")}-${txt(asociado, "dPExpDocAso")}-${txt(asociado, "dNumDocAso")}`; })() : "",
    timbradoAsociado: txt(asociado, "dNTimDI"),
    concepto: items.slice(0, 3).map((i) => i.descripcion).filter(Boolean).join("; "),
  };
}

// ---------- QR del KuDE ----------
/** Lee la URL del QR impreso en el KuDE (https://ekuatia.set.gov.py/consultas/qr?nVersion=150&Id=...&dFeEmiDE=...). */
export function leerQR(url) {
  let u;
  try {
    u = new URL(String(url).trim());
  } catch {
    throw new Error("El texto no es una URL de QR de e-Kuatia.");
  }
  const p = u.searchParams;
  const cdc = p.get("Id") || "";
  const info = decodificarCDC(cdc);
  if (!info) throw new Error("El QR no contiene un CDC válido.");
  let fechaHora = "";
  const hex = p.get("dFeEmiDE") || "";
  try {
    fechaHora = hex.replace(/(..)/g, (m) => String.fromCharCode(parseInt(m, 16)));
  } catch {
    fechaHora = "";
  }
  return {
    ...info,
    fecha: /^\d{4}-\d{2}-\d{2}/.test(fechaHora) ? fechaHora.slice(0, 10) : info.fecha,
    rucReceptor: p.get("dRucRec") || p.get("dNumIDRec") || "",
    total: Number(p.get("dTotGralOpe")) || 0,
    totalIVA: Number(p.get("dTotIVA")) || 0,
    cantidadItems: Number(p.get("cItems")) || 0,
  };
}

/** Intenta leer un QR desde una imagen con la API del navegador (Chrome/Edge). */
export async function leerQRDeImagen(archivo) {
  if (!("BarcodeDetector" in window)) throw new Error("Este navegador no lee códigos QR. Usá Chrome o Edge, o pegá el CDC.");
  const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
  const bitmap = await createImageBitmap(archivo);
  const codigos = await detector.detect(bitmap);
  if (!codigos.length) throw new Error("No se encontró un código QR en la imagen.");
  return codigos[0].rawValue;
}

export function urlConsultaPublica(ctx, cdc) {
  const base = configSifen(ctx).urlConsultaPublica || SIFEN_DEFECTO.urlConsultaPublica;
  return `${base}${base.includes("?") ? "&" : ""}${cdc ? `#${limpiarCDC(cdc)}` : ""}`;
}

// ---------- Puente SIFEN (servidor con el certificado) ----------
// El token del puente vive en config/secretos, que las reglas sólo dejan leer a quien usa SIFEN.
let tokenCache = null;
export async function tokenPuente(ctx, { fresco = false } = {}) {
  if (tokenCache !== null && !fresco) return tokenCache;
  let token = "";
  try {
    token = (await ctx.db.leerDoc("config/secretos"))?.sifenToken || "";
  } catch {
    /* sin permiso o sin documento */
  }
  tokenCache = token || configSifen(ctx).token || "";
  return tokenCache;
}

export async function guardarTokenPuente(ctx, token) {
  await ctx.db.escribirDoc("config/secretos", { sifenToken: token });
  tokenCache = token;
}

async function llamarPuente(ctx, ruta, cuerpo) {
  const cfg = configSifen(ctx);
  const token = await tokenPuente(ctx);
  if (cfg.modo !== "puente" || !cfg.urlPuente) throw new Error("La conexión con SIFEN no está configurada (Configuración → Integraciones).");
  let resp;
  try {
    resp = await fetch(`${cfg.urlPuente.replace(/\/+$/, "")}${ruta}`, {
      method: cuerpo ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: cuerpo ? JSON.stringify({ ambiente: cfg.ambiente, empresaRuc: ctx.empresa?.ruc, ...cuerpo }) : undefined,
    });
  } catch {
    throw new Error(`No se pudo conectar con el puente SIFEN en ${cfg.urlPuente}. ¿Está encendido?`);
  }
  let data = {};
  try {
    data = await resp.json();
  } catch {
    /* respuesta sin JSON */
  }
  if (!resp.ok || data.ok === false) throw new Error(data.error || `El puente SIFEN respondió ${resp.status}.`);
  return data;
}

export const puente = {
  estado: (ctx) => llamarPuente(ctx, "/estado"),
  consultarCDC: (ctx, cdc) => llamarPuente(ctx, "/consultar-cdc", { cdc: limpiarCDC(cdc) }),
  consultarRUC: (ctx, ruc) => llamarPuente(ctx, "/consultar-ruc", { ruc }),
  emitir: (ctx, documento) => llamarPuente(ctx, "/emitir", { documento }),
  cancelar: (ctx, cdc, motivo) => llamarPuente(ctx, "/cancelar", { cdc: limpiarCDC(cdc), motivo }),
  // Reenvía un pedido HTTP desde el puente (sólo a hosts de su lista blanca "proxyPermitidos"); el
  // puente agrega las claves secretas configuradas para ese host.
  proxy: (ctx, pedido) => llamarPuente(ctx, "/proxy", pedido),
};

/**
 * Arma el documento (formato de la librería facturacionelectronicapy-xmlgen) a partir de una venta.
 * Si el comprobante no tiene ítems se genera una línea por cada tasa (10 %, 5 %, exenta).
 */
export function armarDocumentoElectronico(ctx, comp, persona = null) {
  const empresa = ctx.empresa;
  const sifen = empresa.sifen || {};
  const tipoDoc = { FACTURA: 1, AUTOFACTURA: 4, NOTA_CREDITO: 5, NOTA_DEBITO: 6 }[comp.tipoComprobante] || 1;
  const [est, punto, numero] = String(comp.numeroComprobante).split("-");
  const esRUC = comp.tipoIdentificacion === "11";
  const cot = comp.moneda && comp.moneda !== "PYG" ? Number(comp.cotizacion) || 1 : 1;
  const me = comp.montosME || null;
  const linea = (descripcion, monto, tasa) => ({
    codigo: tasa === 10 ? "G10" : tasa === 5 ? "G5" : "EX",
    descripcion,
    unidadMedida: 77,
    cantidad: 1,
    precioUnitario: monto,
    ivaTipo: tasa ? 1 : 3,
    ivaProporcion: tasa ? 100 : 0,
    iva: tasa,
  });
  const desc = comp.observacion || comp.concepto || "Venta según comprobante";
  const items = Array.isArray(comp.items) && comp.items.length
    ? comp.items.map((i) => ({ codigo: i.codigo || "", descripcion: i.descripcion, unidadMedida: 77, cantidad: i.cantidad || 1, precioUnitario: i.precio, ivaTipo: i.tasa ? 1 : 3, ivaProporcion: i.tasa ? 100 : 0, iva: i.tasa || 0 }))
    : [
        ...(comp.monto10 ? [linea(desc, me ? me.monto10 : comp.monto10, 10)] : []),
        ...(comp.monto5 ? [linea(desc, me ? me.monto5 : comp.monto5, 5)] : []),
        ...(comp.exenta ? [linea(desc, me ? me.exenta : comp.exenta, 0)] : []),
      ];
  return {
    params: {
      version: 150,
      ruc: `${empresa.ruc}-${empresa.dv}`,
      razonSocial: empresa.razonSocial,
      nombreFantasia: empresa.nombre,
      actividadesEconomicas: sifen.actividades?.length ? sifen.actividades : [{ codigo: sifen.codigoActividad || "", descripcion: empresa.actividad || "" }],
      timbradoNumero: comp.timbrado,
      timbradoFecha: sifen.timbradoFecha || "",
      tipoContribuyente: Number(sifen.tipoContribuyente) || 2,
      tipoRegimen: Number(sifen.tipoRegimen) || 8,
      establecimientos: [{ codigo: est, direccion: empresa.domicilio || "", numeroCasa: "0", departamento: Number(sifen.departamento) || 1, departamentoDescripcion: sifen.departamentoDescripcion || "CAPITAL", distrito: Number(sifen.distrito) || 1, distritoDescripcion: sifen.distritoDescripcion || "ASUNCION (DISTRITO)", ciudad: Number(sifen.ciudad) || 1, ciudadDescripcion: sifen.ciudadDescripcion || "ASUNCION (DISTRITO)", telefono: empresa.telefono || "", email: empresa.email || "", denominacion: empresa.nombre }],
    },
    data: {
      tipoDocumento: tipoDoc,
      establecimiento: est,
      punto,
      numero,
      codigoSeguridadAleatorio: String(Math.floor(Math.random() * 1e9)).padStart(9, "0"),
      descripcion: desc,
      observacion: comp.observacion || "",
      fecha: `${comp.fecha}T${new Date().toTimeString().slice(0, 8)}`,
      tipoEmision: 1,
      tipoTransaccion: Number(sifen.tipoTransaccion) || 1,
      tipoImpuesto: 1,
      moneda: comp.moneda || "PYG",
      ...(cot !== 1 ? { condicionTipoCambio: 1, cambio: cot } : {}),
      cliente: {
        contribuyente: esRUC,
        ruc: esRUC ? `${comp.ruc}-${comp.dv}` : undefined,
        razonSocial: comp.razonSocial,
        tipoOperacion: esRUC ? 1 : 2,
        pais: "PRY",
        paisDescripcion: "Paraguay",
        tipoContribuyente: esRUC && Number(comp.ruc) >= 80000000 ? 2 : 1,
        documentoTipo: esRUC ? undefined : Number(comp.tipoIdentificacion === "12" ? 1 : comp.tipoIdentificacion === "13" ? 2 : 9),
        documentoNumero: esRUC ? undefined : comp.ruc,
        direccion: persona?.direccion || undefined,
        telefono: persona?.telefono || undefined,
        email: persona?.email || undefined,
        codigo: persona?.id?.slice(0, 15) || undefined,
      },
      factura: { presencia: 1 },
      condicion: comp.condicion === "CREDITO"
        ? { tipo: 2, credito: { tipo: 1, plazo: comp.vencimiento ? `${Math.max(1, Math.round((new Date(comp.vencimiento) - new Date(comp.fecha)) / 86400000))} días` : "30 días" } }
        : { tipo: 1, entregas: [{ tipo: 1, monto: String(me ? me.total : comp.total), moneda: comp.moneda || "PYG", ...(cot !== 1 ? { cambio: cot } : {}) }] },
      ...(tipoDoc === 5 || tipoDoc === 6
        ? {
            notaCreditoDebito: { motivo: Number(comp.motivoNC) || 2 },
            documentoAsociado: comp.cdcAsociado
              ? { formato: 1, cdc: comp.cdcAsociado }
              : { formato: 2, timbrado: comp.timbradoAsociado, establecimiento: String(comp.comprobanteAsociado || "").slice(0, 3), punto: String(comp.comprobanteAsociado || "").slice(4, 7), numero: String(comp.comprobanteAsociado || "").slice(8), tipoDocumentoImpreso: 1, fecha: comp.fechaAsociado || comp.fecha },
          }
        : {}),
      items,
    },
  };
}
