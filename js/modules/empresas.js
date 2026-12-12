import { vistaABM, insignia, boton, toast, confirmar, pedirMotivo, opciones, icon } from "../ui.js";
import { esc, formatearRuc, hoyISO, sumarMeses, periodoActual, calcularDV } from "../utils.js";
import { COLECCIONES_EMPRESA, PLAN_CUENTAS_BASE, CONCEPTOS_BASE, FUNCIONES_RESPONSABLE } from "../config.js";
import { selectorImagen } from "../imagen.js";
import { conectarUbicacion } from "../mapas.js";
import { listarProfesionales } from "./responsables.js";
import { calcularMontos, armarAsientoComprobante } from "../contabilidad.js";
import { parametrosDe } from "../app.js";

const camposBase = (fila) => [
  { tipo: "titulo", etiqueta: "Identificación" },
  { nombre: "nombre", etiqueta: "Nombre corto", requerido: true, placeholder: "Ej.: Mi Empresa" },
  { nombre: "razonSocial", etiqueta: "Razón social", requerido: true },
  { nombre: "ruc", etiqueta: "RUC", tipo: "ruc", requerido: true, placeholder: "80012345-6" },
  { nombre: "actividad", etiqueta: "Actividad principal" },
  { nombre: "domicilio", etiqueta: "Domicilio", ancho: 2 },
  { nombre: "localidad", etiqueta: "Localidad" },
  { nombre: "lat", etiqueta: "Latitud", tipo: "numero", paso: "any", ayuda: "Se completa con «Ubicar en el mapa»." },
  { nombre: "lng", etiqueta: "Longitud", tipo: "numero", paso: "any" },
  { nombre: "telefono", etiqueta: "Teléfono" },
  { nombre: "email", etiqueta: "Correo", tipo: "email" },
  { tipo: "titulo", etiqueta: "Régimen tributario" },
  { nombre: "inicioEjercicio", etiqueta: "Inicio del ejercicio fiscal", tipo: "select", defecto: "01", opciones: [{ value: "01", label: "Enero" }, { value: "07", label: "Julio" }] },
  { nombre: "regimenIRE", etiqueta: "Régimen IRE", tipo: "select", defecto: "GENERAL", opciones: [{ value: "GENERAL", label: "IRE General" }, { value: "SIMPLE", label: "IRE Simple" }, { value: "RESIMPLE", label: "IRE Resimple" }, { value: "NO", label: "No contribuyente" }] },
  { nombre: "contribuyenteIVA", etiqueta: "", tipo: "checkbox", textoCheck: "Contribuyente de IVA", defecto: true },
  { nombre: "contribuyenteIRP", etiqueta: "", tipo: "checkbox", textoCheck: "Contribuyente de IRP", defecto: false },
  { tipo: "titulo", etiqueta: "Facturación electrónica (SIFEN)" },
  { nombre: "sifen_codigoActividad", etiqueta: "Código de actividad económica", placeholder: "Ej.: 46510" },
  { nombre: "sifen_tipoContribuyente", etiqueta: "Tipo de contribuyente", tipo: "select", opciones: [{ value: "2", label: "Persona jurídica" }, { value: "1", label: "Persona física" }], defecto: "2" },
  { nombre: "sifen_tipoRegimen", etiqueta: "Régimen (código SIFEN)", tipo: "select", opciones: [{ value: "8", label: "8 · Régimen general / turismo" }, { value: "1", label: "1 · Régimen de turismo" }, { value: "2", label: "2 · Importador" }, { value: "3", label: "3 · Exportador" }, { value: "4", label: "4 · Maquila" }, { value: "5", label: "5 · Ley N° 60/90" }, { value: "6", label: "6 · Pequeño productor" }, { value: "7", label: "7 · Mediano productor" }], defecto: "8" },
  { nombre: "sifen_timbradoFecha", etiqueta: "Inicio de vigencia del timbrado electrónico", tipo: "date" },
  { nombre: "sifen_departamento", etiqueta: "Departamento (código)", placeholder: "1 = Capital" },
  { nombre: "sifen_distrito", etiqueta: "Distrito (código)" },
  { nombre: "sifen_ciudad", etiqueta: "Ciudad (código)" },
  { nombre: "sifen_ciudadDescripcion", etiqueta: "Ciudad (nombre)", mayusculas: true },
  { nombre: "activo", etiqueta: "", tipo: "checkbox", textoCheck: "Empresa activa", defecto: true },
  { nombre: "sembrarPlan", etiqueta: "", tipo: "checkbox", textoCheck: "Cargar plan de cuentas y conceptos base", defecto: true, oculto: Boolean(fila) },
];

const campos = (fila) =>
  camposBase(fila).map((c) => (c.nombre?.startsWith("sifen_") && fila?.sifen?.[c.nombre.slice(6)] !== undefined ? { ...c, defecto: fila.sifen[c.nombre.slice(6)] } : c));

export async function sembrarPlanBase(ctx, empresaId) {
  await ctx.db.guardarLote(`empresas/${empresaId}/cuentas`, PLAN_CUENTAS_BASE.map((c) => ({ ...c, id: c.cuenta.replace(/\./g, "_") })));
  await ctx.db.guardarLote(`empresas/${empresaId}/conceptos`, CONCEPTOS_BASE.map((c) => ({ ...c, activo: true })));
}

export async function eliminarEmpresaCompleta(ctx, empresaId) {
  const orden = ["auditoria", ...COLECCIONES_EMPRESA.filter((c) => c !== "auditoria")];
  for (const col of orden) {
    const ruta = `empresas/${empresaId}/${col}`;
    const docs = await ctx.db.listar(ruta, { fresco: true, incluirEliminados: true });
    if (docs.length) await ctx.db.eliminarLote(ruta, docs.map((d) => d.id));
  }
  await ctx.db.purgar("empresas", empresaId, "empresa completa");
}

// Editor de responsables dentro de la ficha de empresa: elige de la lista única de profesionales.
function editorResponsables(caja, profesionales, inicial, soloLectura) {
  let lista = (inicial || []).map((r) => ({ ...r }));
  const pintar = () => {
    caja.innerHTML = `
      <div class="lista-responsables">
        ${lista.length ? "" : '<p class="ayuda">Sin responsables asignados.</p>'}
        ${lista.map((r, i) => `
          <div class="fila-responsable">
            <select data-i="${i}" data-c="profesionalId" ${soloLectura ? "disabled" : ""}>${opciones(profesionales.map((p) => ({ value: p.id, label: `${p.nombre}${p.registro ? ` · Reg. ${p.registro}` : ""}` })), r.profesionalId, { vacio: "— Elegir —" })}</select>
            <select data-i="${i}" data-c="funcion" ${soloLectura ? "disabled" : ""}>${opciones(FUNCIONES_RESPONSABLE, r.funcion)}</select>
            <input data-i="${i}" data-c="cargo" placeholder="Cargo a imprimir (opcional)" value="${esc(r.cargo || "")}" ${soloLectura ? "readonly" : ""}>
            ${soloLectura ? "" : `<button type="button" class="btn-icon peligro" data-quitar="${i}" title="Quitar">${icon("x")}</button>`}
          </div>`).join("")}
        ${soloLectura ? "" : `<div class="fila-botones"><button type="button" class="btn btn-secundario btn-chico" data-agregar>${icon("plus")}<span>Agregar responsable</span></button><a class="btn btn-fantasma btn-chico" href="#/responsables">${icon("pen")}<span>Administrar lista y firmas</span></a></div>`}
      </div>`;
  };
  caja.addEventListener("change", (e) => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    lista[Number(i)][e.target.dataset.c] = e.target.value;
    if (e.target.dataset.c === "profesionalId") {
      const p = profesionales.find((x) => x.id === e.target.value);
      if (p?.funcion) lista[Number(i)].funcion = p.funcion;
      pintar();
    }
  });
  caja.addEventListener("input", (e) => {
    if (e.target.dataset.c === "cargo") lista[Number(e.target.dataset.i)].cargo = e.target.value;
  });
  caja.addEventListener("click", (e) => {
    if (e.target.closest("[data-agregar]")) {
      lista.push({ profesionalId: "", funcion: lista.some((r) => r.funcion === "contador") ? "representante" : "contador", cargo: "" });
      pintar();
    }
    const q = e.target.closest("[data-quitar]");
    if (q) {
      lista.splice(Number(q.dataset.quitar), 1);
      pintar();
    }
  });
  pintar();
  return () => lista.filter((r) => r.profesionalId);
}

export async function sembrarDemo(ctx) {
  const id = await ctx.db.guardar("empresas", {
    nombre: "Demo Comercial",
    razonSocial: "DEMO COMERCIAL S.A.",
    ruc: "80099999",
    dv: calcularDV("80099999"),
    actividad: "Comercio al por mayor",
    domicilio: "Av. Mcal. López 1234",
    localidad: "Asunción",
    inicioEjercicio: "01",
    regimenIRE: "GENERAL",
    contribuyenteIVA: true,
    contribuyenteIRP: false,
    activo: true,
    parametros: {},
  });
  await sembrarPlanBase(ctx, id);
  const base = `empresas/${id}`;
  const personas = [
    { razonSocial: "DISTRIBUIDORA NORTE S.R.L.", ruc: "80011111", tipo: "proveedor" },
    { razonSocial: "ANDE", ruc: "80000199", tipo: "proveedor" },
    { razonSocial: "SERVICIOS TÉCNICOS DEL ESTE", ruc: "80022222", tipo: "proveedor" },
    { razonSocial: "SUPERMERCADO CENTRAL S.A.", ruc: "80033333", tipo: "cliente" },
    { razonSocial: "JUAN PÉREZ", ruc: "1234567", tipo: "cliente" },
    { razonSocial: "AGRO INSUMOS S.A.", ruc: "80044444", tipo: "ambos" },
  ].map((p) => ({ ...p, dv: calcularDV(p.ruc), tipoIdentificacion: "11", activo: true }));
  await ctx.db.guardarLote(`${base}/personas`, personas);
  const anio = new Date().getFullYear();
  await ctx.db.guardarLote(`${base}/timbrados`, [
    { numero: "17654321", tipo: "propio", establecimiento: "001", puntoExpedicion: "001", vigenciaDesde: `${anio}-01-01`, vigenciaHasta: `${anio + 1}-12-31`, tipoComprobante: "FACTURA", numeroDesde: 1, numeroHasta: 5000, activo: true },
    { numero: "15111222", tipo: "proveedor", ruc: "80011111", establecimiento: "001", puntoExpedicion: "002", vigenciaDesde: `${anio}-01-01`, vigenciaHasta: `${anio}-12-31`, tipoComprobante: "FACTURA", activo: true },
  ]);
  const conceptos = await ctx.db.listar(`${base}/conceptos`);
  const cMerc = conceptos.find((c) => c.nombre === "Compra de mercaderías");
  const cGastos = conceptos.find((c) => c.nombre === "Energía y comunicaciones");
  const cVenta = conceptos.find((c) => c.nombre === "Venta de mercaderías");
  const per = periodoActual();
  const fechas = [0, -1, -2].map((n) => sumarMeses(per, n));
  const empresa = { parametros: {} };
  const params = parametrosDe(empresa);
  const comps = [];
  let nroVenta = 1;
  fechas.forEach((p, i) => {
    const dia = (d) => `${p}-${String(d).padStart(2, "0")}`;
    comps.push(
      { tipoOperacion: "compra", tipoComprobante: "FACTURA", condicion: "CREDITO", fecha: dia(5), timbrado: "15111222", numeroComprobante: `001-002-${String(10 + i).padStart(7, "0")}`, ruc: "80011111", razonSocial: "DISTRIBUIDORA NORTE S.R.L.", conceptoId: cMerc?.id, cuenta: cMerc?.cuenta, montos: { monto10: 5_500_000 + i * 330_000, monto5: 0, exenta: 0 } },
      { tipoOperacion: "compra", tipoComprobante: "FACTURA", condicion: "CONTADO", fecha: dia(12), timbrado: "12345678", numeroComprobante: `001-001-${String(4500 + i).padStart(7, "0")}`, ruc: "80000199", razonSocial: "ANDE", conceptoId: cGastos?.id, cuenta: cGastos?.cuenta, montos: { monto10: 880_000 + i * 22_000, monto5: 0, exenta: 0 } },
      { tipoOperacion: "venta", tipoComprobante: "FACTURA", condicion: "CONTADO", fecha: dia(15), timbrado: "17654321", numeroComprobante: `001-001-${String(nroVenta++).padStart(7, "0")}`, ruc: "80033333", razonSocial: "SUPERMERCADO CENTRAL S.A.", conceptoId: cVenta?.id, montos: { monto10: 7_700_000 + i * 550_000, monto5: 1_050_000, exenta: 200_000 } },
      { tipoOperacion: "venta", tipoComprobante: "FACTURA", condicion: "CREDITO", fecha: dia(22), timbrado: "17654321", numeroComprobante: `001-001-${String(nroVenta++).padStart(7, "0")}`, ruc: "80044444", razonSocial: "AGRO INSUMOS S.A.", conceptoId: cVenta?.id, montos: { monto10: 3_300_000, monto5: 0, exenta: 0 } }
    );
  });
  let numeroAsiento = 0;
  for (const c of comps) {
    const m = calcularMontos(c.montos, ctx.config.impuestos);
    const comp = {
      ...c,
      ...m,
      montos: undefined,
      dv: calcularDV(c.ruc),
      tipoIdentificacion: "11",
      periodo: c.fecha.slice(0, 7),
      moneda: "PYG",
      cotizacion: 1,
      imputaIVA: true,
      imputaIRE: true,
      imputaIRP: false,
      noImputa: false,
      estado: c.condicion === "CONTADO" ? "PAGADO" : "PENDIENTE",
      saldo: c.condicion === "CONTADO" ? 0 : m.total,
    };
    const compId = await ctx.db.guardar(`${base}/comprobantes`, comp);
    const concepto = conceptos.find((x) => x.id === c.conceptoId);
    const { asiento } = armarAsientoComprobante({ ...comp, id: compId }, params, ctx.config, concepto);
    if (asiento) {
      const asientoId = await ctx.db.guardar(`${base}/asientos`, { ...asiento, numero: ++numeroAsiento });
      await ctx.db.guardar(`${base}/comprobantes`, { asientoId }, compId);
    }
  }
  await ctx.db.guardarLote(`${base}/bienes`, [
    { descripcion: "Camioneta de reparto", rubro: "RODADOS", fechaCompra: `${anio - 2}-03-10`, valorCompra: 185_000_000, vidaUtil: 5, valorResidual: 0, cuenta: "1.2.1.02", estado: "ACTIVO" },
    { descripcion: "Notebooks administración (3)", rubro: "INFORMATICA", fechaCompra: `${anio - 1}-08-01`, valorCompra: 21_000_000, vidaUtil: 4, valorResidual: 0, cuenta: "1.2.1.04", estado: "ACTIVO" },
  ]);
  return id;
}

export default {
  async render(contenedor, ctx) {
    let sembrar = false;
    const profesionales = await listarProfesionales(ctx).catch(() => []);
    const nombreProf = new Map(profesionales.map((p) => [p.id, p.nombre]));
    vistaABM(contenedor, ctx, {
      permisoCrear: "empresas",
      permisoEditar: "empresas",
      extraForm: () => `<div class="form-titulo span-full">Logo y responsables</div><div class="span-2" data-logo></div><div class="span-2" data-responsables></div>`,
      alMontarForm: async (form, fila) => {
        conectarUbicacion(form, ctx, { direccion: "domicilio", ciudad: "localidad" }).catch(() => {});
        form._logoId = fila?.logoId || "";
        form._leerResponsables = editorResponsables(form.querySelector("[data-responsables]"), profesionales, fila?.responsables, !ctx.puede("empresas"));
        await selectorImagen(form.querySelector("[data-logo]"), {
          db: ctx.db,
          id: form._logoId,
          tipo: "logo",
          titulo: "Logo de la empresa",
          ayuda: "Aparece en el membrete de reportes y documentos. Se convierte a PNG.",
          soloLectura: !ctx.puede("empresas"),
          alCambiar: async (id) => {
            form._logoId = id;
            if (fila?.id) await ctx.db.guardar("empresas", { logoId: id }, fila.id);
          },
        });
      },
      validarDuplicado: (datos, fila, filas) => {
        const otra = filas.find((e) => e.id !== fila?.id && String(e.ruc) === String(datos.ruc));
        return otra ? `Ya existe la empresa "${otra.nombre}" con el RUC ${formatearRuc(otra.ruc, otra.dv)}.` : "";
      },
      titulo: "Empresas",
      subtitulo: "Contribuyentes que administrás. Cada empresa tiene sus propios datos, plan de cuentas y parámetros.",
      tituloRegistro: "empresa",
      ruta: () => "empresas",
      campos,
      anchoModal: "lg",
      ordenar: (a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"),
      accionesExtra: boton("Cargar empresa de ejemplo", { icono: "sparkles", accion: "demo" }),
      columnas: [
        { titulo: "Nombre", campo: "nombre", formato: (v, f) => `<strong>${esc(v)}</strong>${f.id === ctx.empresa?.id ? ` ${insignia("Activa", "acento")}` : ""}` },
        { titulo: "Razón social", campo: "razonSocial" },
        { titulo: "RUC", valor: (f) => formatearRuc(f.ruc, f.dv) },
        { titulo: "Responsables", valor: (f) => (f.responsables || []).map((r) => nombreProf.get(r.profesionalId)).filter(Boolean).join(", ") || [f.contador, f.representante].filter(Boolean).join(", "), formato: (v) => (v ? esc(v) : '<span class="ayuda">—</span>') },
        { titulo: "Régimen", valor: (f) => [f.contribuyenteIVA !== false ? "IVA" : "", f.regimenIRE && f.regimenIRE !== "NO" ? `IRE ${f.regimenIRE}` : "", f.contribuyenteIRP ? "IRP" : ""].filter(Boolean).join(" · ") },
        { titulo: "Estado", valor: (f) => (f.activo === false ? "Inactiva" : "Activa"), formato: (v) => insignia(v, v === "Activa" ? "ok" : "neutro") },
      ],
      normalizarAntes: async (datos, fila, filas, form) => {
        const { sembrarPlan, ...resto } = datos;
        resto.razonSocial = resto.razonSocial.toUpperCase();
        resto.sifen = { ...(fila?.sifen || {}) };
        for (const k of Object.keys(resto)) {
          if (k.startsWith("sifen_")) {
            resto.sifen[k.slice(6)] = resto[k];
            delete resto[k];
          }
        }
        if (form?._leerResponsables) resto.responsables = form._leerResponsables();
        if (form) resto.logoId = form._logoId || "";
        if (!fila) resto.parametros = {};
        sembrar = Boolean(sembrarPlan) && !fila;
        return resto;
      },
      despues: async (guardada, fila) => {
        if (sembrar) {
          await sembrarPlanBase(ctx, guardada.id);
          toast("Se cargó el plan de cuentas base.", "info");
        }
        await ctx.recargarEmpresas(fila ? ctx.empresa?.id : guardada.id);
      },
      antesDeEliminar: async (fila) => {
        const motivo = await pedirMotivo(`"${fila.nombre}" dejará de verse, con todos sus datos intactos. Un administrador puede restaurarla o borrarla definitivamente desde la Papelera.`, { titulo: "Enviar empresa a la papelera" });
        if (motivo === null) return true;
        await ctx.db.eliminar("empresas", fila.id, fila.nombre, motivo);
        await ctx.recargarEmpresas();
        toast("Empresa enviada a la papelera.");
        ctx.refrescar();
        return true;
      },
      alAccion: async (accion, { recargar }) => {
        if (accion !== "demo") return;
        toast("Creando empresa de ejemplo…", "info");
        const id = await sembrarDemo(ctx);
        await ctx.recargarEmpresas(id);
        toast("Empresa de ejemplo lista. Explorá Inicio, Compras y Reportes.");
        await recargar();
      },
    });
  },
};
