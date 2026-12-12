import { encabezado, boton, kpis, renderTabla, insignia, abrirModal, renderCampos, conectarCampos, leerCampos, toast, confirmar, cargando, estadoVacio, icon, el, opciones } from "../ui.js";
import { esc, fmtNum, fmtGs, fmtFecha, fmtPeriodo, hoyISO, parseNum, separarRuc, formatearRuc, normalizarNroComprobante, validarNroComprobante, validarTimbrado, sumBy, toCSV, descargarCSV, leerArchivoBase64, calcularDV, redondear, compararCuentas } from "../utils.js";
import { calcularMontos, armarAsientoComprobante, guardarAsientoVinculado, eliminarAsientoVinculado, signoComprobante } from "../contabilidad.js";
import { cargarIATarea, preguntarIA, extraerJSON, iaConfigurada, PROMPT_LEER_COMPROBANTE, PROMPT_CLASIFICAR } from "../ai.js";
import { pedirMotivo } from "../ui.js";
import { imprimirDocumento } from "../imprimir.js";
import { decodificarCDC, leerXMLDocumento, leerQR, leerQRDeImagen, configSifen, puente, armarDocumentoElectronico, limpiarCDC } from "../sifen.js";

const CONDICIONES = [
  { value: "CONTADO", label: "Contado" },
  { value: "CREDITO", label: "Crédito" },
];

// Por defecto excluye los anulados (no suman en IVA, RG 90 ni reportes).
export async function cargarComprobantesPeriodo(ctx, periodo, operacion, { incluirAnulados = false } = {}) {
  const donde = [["periodo", "==", periodo]];
  if (operacion) donde.push(["tipoOperacion", "==", operacion]);
  const lista = await ctx.db.listar(ctx.rutaEmpresa("comprobantes"), { donde });
  return incluirAnulados ? lista : lista.filter((c) => c.estado !== "ANULADO");
}

// Busca el mismo comprobante en cualquier periodo (no sólo el actual).
export async function buscarDuplicado(ctx, d, idActual) {
  const iguales = await ctx.db.listar(ctx.rutaEmpresa("comprobantes"), { donde: [["numeroComprobante", "==", d.numeroComprobante]], fresco: true });
  return iguales.find((c) => c.id !== idActual && c.tipoOperacion === d.tipoOperacion && c.tipoComprobante === d.tipoComprobante && String(c.ruc) === String(d.ruc) && String(c.timbrado) === String(d.timbrado));
}

// Ficha imprimible de un comprobante.
export function htmlFichaComprobante(c, config) {
  const tipo = config.tiposComprobante.find((t) => t.codigo === c.tipoComprobante)?.nombre || c.tipoComprobante;
  const campo = (t, v, ancho = false) => `<div class="${ancho ? "ancho" : ""}"><span>${t}</span>${v || "—"}</div>`;
  const me = c.montosME;
  return `
    <div class="ficha">
      ${campo("Operación", c.tipoOperacion === "venta" ? "Venta" : "Compra")}
      ${campo("Tipo", esc(tipo))}
      ${campo("Estado", c.estado === "ANULADO" ? "<strong>ANULADO</strong>" : esc(c.estado || ""))}
      ${campo("Número", `<span class="mono">${esc(c.numeroComprobante)}</span>`)}
      ${campo("Timbrado", `<span class="mono">${esc(c.timbrado)}</span>`)}
      ${campo("Fecha", fmtFecha(c.fecha))}
      ${campo(c.tipoOperacion === "venta" ? "Cliente" : "Proveedor", esc(c.razonSocial), true)}
      ${campo("RUC / Documento", `<span class="mono">${esc(c.tipoIdentificacion === "11" ? formatearRuc(c.ruc, c.dv) : c.ruc)}</span>`)}
      ${campo("Condición", c.condicion === "CREDITO" ? `Crédito${c.vencimiento ? ` · vence ${fmtFecha(c.vencimiento)}` : ""}` : "Contado")}
      ${campo("Moneda", `${esc(c.moneda || "PYG")}${c.moneda && c.moneda !== "PYG" ? ` · cotización ${fmtNum(c.cotizacion, 2)}` : ""}`)}
      ${c.cdc ? campo("CDC (documento electrónico)", `<span class="mono">${esc(c.cdc)}</span>`, true) : ""}
      ${c.comprobanteAsociado ? campo("Comprobante asociado", `<span class="mono">${esc(c.comprobanteAsociado)}</span> · timbrado ${esc(c.timbradoAsociado || "")}`) : ""}
      ${campo("Imputa", [c.imputaIVA && "IVA", c.imputaIRE && "IRE", c.imputaIRP && "IRP", c.noImputa && "No imputa"].filter(Boolean).join(" · "))}
      ${c.cuenta ? campo("Cuenta contable", `<span class="mono">${esc(c.cuenta)}</span>`) : ""}
    </div>
    <table class="tabla">
      <thead><tr><th>Concepto</th>${me ? `<th class="der">${esc(c.moneda)}</th>` : ""}<th class="der">Gravada</th><th class="der">IVA</th><th class="der">Total Gs.</th></tr></thead>
      <tbody>
        <tr><td>Gravado 10%</td>${me ? `<td class="der num">${fmtNum(me.monto10, 2)}</td>` : ""}<td class="der num">${fmtNum(c.gravada10)}</td><td class="der num">${fmtNum(c.iva10)}</td><td class="der num">${fmtNum(c.monto10)}</td></tr>
        <tr><td>Gravado 5%</td>${me ? `<td class="der num">${fmtNum(me.monto5, 2)}</td>` : ""}<td class="der num">${fmtNum(c.gravada5)}</td><td class="der num">${fmtNum(c.iva5)}</td><td class="der num">${fmtNum(c.monto5)}</td></tr>
        <tr><td>Exentas</td>${me ? `<td class="der num">${fmtNum(me.exenta, 2)}</td>` : ""}<td class="der num"></td><td class="der num"></td><td class="der num">${fmtNum(c.exenta)}</td></tr>
      </tbody>
      <tfoot><tr><td>Total</td>${me ? `<td class="der num">${fmtNum(me.total, 2)}</td>` : ""}<td class="der num">${fmtNum((c.gravada10 || 0) + (c.gravada5 || 0))}</td><td class="der num">${fmtNum((c.iva10 || 0) + (c.iva5 || 0))}</td><td class="der num">${fmtNum(c.total)}</td></tr></tfoot>
    </table>
    ${c.condicion === "CREDITO" ? `<p>Pagado: <strong>${fmtNum(c.pagado || 0)}</strong> · Saldo: <strong>${fmtNum(c.saldo || 0)}</strong></p>` : ""}
    ${c.observacion ? `<p><strong>Observaciones:</strong> ${esc(c.observacion)}</p>` : ""}
    ${c.estado === "ANULADO" ? `<p class="texto-error">Anulado el ${fmtFecha(String(c.anuladoEn || "").slice(0, 10))} por ${esc(c.anuladoPor || "")}. Motivo: ${esc(c.motivoAnulacion || "")}</p>` : ""}
    <p class="ayuda">Cargado por ${esc(c.createdBy || "—")} el ${fmtFecha(String(c.createdAt || "").slice(0, 10))}${c.updatedBy && c.updatedAt !== c.createdAt ? ` · última modificación ${esc(c.updatedBy)} el ${fmtFecha(String(c.updatedAt || "").slice(0, 10))}` : ""}</p>`;
}

export async function guardarComprobante(ctx, datos, existente, { conceptos = [], personas = [], guardarPersona = false } = {}) {
  const ruta = ctx.rutaEmpresa("comprobantes");
  const pagado = Number(existente?.pagado) || 0;
  const comp = { ...datos };
  if (comp.condicion === "CONTADO") {
    comp.estado = "PAGADO";
    comp.saldo = 0;
  } else {
    comp.saldo = Math.max(0, redondear(comp.total - pagado));
    comp.estado = comp.saldo <= 0 ? "PAGADO" : "PENDIENTE";
    comp.pagado = pagado;
  }
  const id = await ctx.db.guardar(ruta, comp, existente?.id);
  const avisos = [];
  if (ctx.params.asientoAutomatico) {
    const concepto = conceptos.find((c) => c.id === comp.conceptoId);
    const { asiento, avisos: av } = armarAsientoComprobante({ ...comp, id }, ctx.params, ctx.config, concepto);
    if (asiento) {
      const asientoId = await guardarAsientoVinculado(ctx, asiento, existente?.asientoId);
      if (asientoId !== existente?.asientoId) await ctx.db.guardar(ruta, { asientoId }, id);
    } else avisos.push(...av);
  }
  if (guardarPersona && comp.ruc && !personas.some((p) => p.ruc === comp.ruc)) {
    await ctx.db.guardar(ctx.rutaEmpresa("personas"), {
      ruc: comp.ruc,
      dv: comp.dv,
      tipoIdentificacion: comp.tipoIdentificacion,
      razonSocial: comp.razonSocial,
      tipo: comp.tipoOperacion === "compra" ? "proveedor" : "cliente",
      activo: true,
    });
  }
  return { id, avisos };
}

function siguienteNumero(comprobantes, timbrado, estab, punto) {
  const prefijo = `${estab}-${punto}-`;
  const max = comprobantes
    .filter((c) => c.timbrado === timbrado && String(c.numeroComprobante).startsWith(prefijo))
    .reduce((m, c) => Math.max(m, Number(String(c.numeroComprobante).slice(8)) || 0), 0);
  return `${prefijo}${String(max + 1).padStart(7, "0")}`;
}

export default {
  async render(contenedor, ctx) {
    const op = ctx.operacion;
    const esCompra = op === "compra";
    const titulo = esCompra ? "Compras" : "Ventas";
    const rutaComp = ctx.rutaEmpresa("comprobantes");
    contenedor.innerHTML = `
      ${encabezado(titulo, `Registro RG 90 de ${esCompra ? "compras" : "ventas"} · <strong>${esc(fmtPeriodo(ctx.periodo))}</strong> · ${esc(ctx.empresa.nombre)}`,
        `${ctx.puede("crear") ? boton("Importar XML / CDC", { icono: "code", accion: "xml", titulo: "Cargar desde el XML de un documento electrónico, su CDC o el QR del KuDE" }) : ""}${ctx.puede("crear") ? boton("Leer con IA", { icono: "scan", accion: "ia", titulo: "Cargar desde una foto o PDF del comprobante" }) : ""}${boton(`Libro de ${esCompra ? "compras" : "ventas"}`, { icono: "printer", accion: "libro" })}${boton("Exportar CSV", { icono: "download", accion: "csv" })}${ctx.puede("crear") ? boton(`Nueva ${esCompra ? "compra" : "venta"}`, { icono: "plus", clase: "btn-primario", accion: "nuevo" }) : ""}`)}
      <div data-kpis></div>
      <div class="filtros card">
        <label>Tipo <select data-filtro="tipo"><option value="">Todos</option>${opciones(ctx.config.tiposComprobante.map((t) => ({ value: t.codigo, label: t.nombre })))}</select></label>
        <label>Condición <select data-filtro="condicion"><option value="">Todas</option>${opciones(CONDICIONES)}</select></label>
        <label>Estado <select data-filtro="estado"><option value="">Vigentes</option><option value="PENDIENTE">Pendiente</option><option value="PAGADO">${esCompra ? "Pagado" : "Cobrado"}</option><option value="ANULADO">Anulados</option><option value="*">Todos</option></select></label>
        <label>Imputación <select data-filtro="imputa"><option value="">Todas</option><option value="imputaIVA">IVA</option><option value="imputaIRE">IRE</option><option value="imputaIRP">IRP</option><option value="noImputa">No imputa</option></select></label>
      </div>
      <div class="card" data-tabla>${cargando()}</div>`;

    let [comprobantes, personas, timbrados, conceptos, cuentas] = await Promise.all([
      cargarComprobantesPeriodo(ctx, ctx.periodo, op, { incluirAnulados: true }),
      ctx.db.listar(ctx.rutaEmpresa("personas")),
      ctx.db.listar(ctx.rutaEmpresa("timbrados")),
      ctx.db.listar(ctx.rutaEmpresa("conceptos")),
      ctx.db.listar(ctx.rutaEmpresa("cuentas")),
    ]);
    const asentables = cuentas.filter((c) => c.asentable).sort((a, b) => compararCuentas(a.cuenta, b.cuenta));
    const conceptosOp = conceptos.filter((c) => c.activo !== false && (c.operacion === op || c.operacion === "ambos"));
    const tiposOp = ctx.config.tiposComprobante.filter((t) => t.activo !== false && (t.operacion === op || t.operacion === "ambos"));
    const nombreTipo = (cod) => ctx.config.tiposComprobante.find((t) => t.codigo === cod)?.nombre || cod;
    const filtros = { tipo: "", condicion: "", estado: "", imputa: "" };

    const filtrar = () =>
      comprobantes
        .filter((c) => (!filtros.tipo || c.tipoComprobante === filtros.tipo) && (!filtros.condicion || c.condicion === filtros.condicion) && (filtros.estado === "*" || (filtros.estado ? c.estado === filtros.estado : c.estado !== "ANULADO")) && (!filtros.imputa || c[filtros.imputa]))
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.numeroComprobante).localeCompare(String(a.numeroComprobante)));

    const s = (c, campo) => (c.estado === "ANULADO" ? 0 : (Number(c[campo]) || 0) * signoComprobante(c, ctx.config));
    const sifen = configSifen(ctx);
    const usuarioCorto = (email) => String(email || "").split("@")[0];

    const pintarKpis = (lista) => {
      contenedor.querySelector("[data-kpis]").innerHTML = kpis([
        { titulo: "Comprobantes", valor: fmtNum(lista.length), icono: "file", detalle: `${lista.filter((c) => c.condicion === "CREDITO").length} a crédito` },
        { titulo: "Gravado 10%", valor: fmtGs(sumBy(lista, (c) => s(c, "gravada10"))), icono: "layers", detalle: `IVA ${fmtGs(sumBy(lista, (c) => s(c, "iva10")))}` },
        { titulo: "Gravado 5%", valor: fmtGs(sumBy(lista, (c) => s(c, "gravada5"))), icono: "layers", detalle: `IVA ${fmtGs(sumBy(lista, (c) => s(c, "iva5")))}` },
        { titulo: "Exentas", valor: fmtGs(sumBy(lista, (c) => s(c, "exenta"))), icono: "list" },
        { titulo: esCompra ? "IVA crédito" : "IVA débito", valor: fmtGs(sumBy(lista.filter((c) => c.imputaIVA !== false), (c) => s(c, "iva10") + s(c, "iva5"))), icono: "shield", tono: esCompra ? "info" : "aviso" },
        { titulo: "Total", valor: fmtGs(sumBy(lista, (c) => s(c, "total"))), icono: esCompra ? "cart" : "receipt", tono: "acento" },
      ]);
    };

    const tabla = renderTabla(contenedor.querySelector("[data-tabla]"), {
      columnas: [
        { titulo: "Fecha", campo: "fecha", formato: fmtFecha },
        { titulo: "Comprobante", valor: (c) => `${nombreTipo(c.tipoComprobante)} ${c.numeroComprobante}`, formato: (v, c) => `<span class="celda-doble"><span>${esc(nombreTipo(c.tipoComprobante))}</span><strong class="mono">${esc(c.numeroComprobante)}</strong></span>` },
        { titulo: "Timbrado", campo: "timbrado", clase: "mono" },
        { titulo: esCompra ? "Proveedor" : "Cliente", valor: (c) => `${c.razonSocial} ${c.ruc}`, formato: (v, c) => `<span class="celda-doble"><strong>${esc(c.razonSocial)}</strong><span class="mono">${esc(c.tipoIdentificacion === "11" ? formatearRuc(c.ruc, c.dv) : c.ruc)}</span></span>` },
        { titulo: "Gravado", valor: (c) => s(c, "gravada10") + s(c, "gravada5"), alinear: "der", formato: (v) => fmtNum(v), total: true },
        { titulo: "IVA", valor: (c) => s(c, "iva10") + s(c, "iva5"), alinear: "der", formato: (v) => fmtNum(v), total: true },
        { titulo: "Exenta", valor: (c) => s(c, "exenta"), alinear: "der", formato: (v) => fmtNum(v), total: true },
        { titulo: "Total", valor: (c) => s(c, "total"), alinear: "der", formato: (v) => `<strong>${fmtNum(v)}</strong>`, total: true },
        { titulo: "Cargó", campo: "createdBy", formato: (v, c) => `<span class="celda-doble"><span title="${esc(v || "")}">${esc(usuarioCorto(v))}</span>${c.cdc ? `<small title="${esc(c.cdc)}">${esc(c.estadoSifen ? `SIFEN ${c.estadoSifen}` : "Electrónico")}</small>` : ""}</span>` },
        { titulo: "Cond.", campo: "condicion", formato: (v) => insignia(v === "CREDITO" ? "Crédito" : "Contado", v === "CREDITO" ? "info" : "neutro") },
        { titulo: "Estado", campo: "estado", formato: (v, c) => (v === "ANULADO" ? insignia("Anulado", "error") : c.condicion === "CREDITO" ? insignia(v === "PAGADO" ? (esCompra ? "Pagado" : "Cobrado") : `Saldo ${fmtNum(c.saldo)}`, v === "PAGADO" ? "ok" : "aviso") : insignia(esCompra ? "Pagado" : "Cobrado", "ok")) },
      ],
      filas: filtrar(),
      totales: true,
      filaClase: (c) => (c.estado === "ANULADO" ? "fila-anulada" : ""),
      vacio: `No hay ${esCompra ? "compras" : "ventas"} en ${fmtPeriodo(ctx.periodo)}.`,
      acciones: [
        { icono: "printer", titulo: "Imprimir ficha", onClick: (c) => imprimirFicha(c) },
        ...(ctx.puede("editar") ? [{ icono: "edit", titulo: "Editar", visible: (c) => c.estado !== "ANULADO", onClick: (c) => abrirForm(c) }] : []),
        ...(ctx.puede("crear") ? [{ icono: "copy", titulo: "Duplicar", onClick: (c) => { const { id, asientoId, numeroComprobante, pagado, saldo, estado, createdAt, createdBy, updatedAt, updatedBy, cdc, estadoSifen, anuladoEn, anuladoPor, motivoAnulacion, ...resto } = c; abrirForm(null, resto); } }] : []),
        ...(!esCompra && ctx.puede("sifen") && sifen.modo === "puente" ? [{ icono: "bolt", titulo: "Emitir en SIFEN", visible: (c) => !c.cdc && c.estado !== "ANULADO", onClick: (c) => emitirSIFEN(c) }] : []),
        ...(ctx.puede("anular") ? [{ icono: "ban", titulo: "Anular", visible: (c) => c.estado !== "ANULADO", onClick: (c) => anular(c) }, { icono: "undo", titulo: "Revertir anulación", visible: (c) => c.estado === "ANULADO", onClick: (c) => revertirAnulacion(c) }] : []),
        ...(ctx.puede("eliminar") ? [{ icono: "trash", titulo: "Enviar a la papelera", peligro: true, onClick: (c) => eliminar(c) }] : []),
      ],
      alClick: (c) => (ctx.puede("editar") && c.estado !== "ANULADO" ? abrirForm(c) : imprimirFicha(c)),
    });

    const refrescar = () => {
      const lista = filtrar();
      tabla.setFilas(lista);
      pintarKpis(lista);
    };
    const recargar = async () => {
      comprobantes = await cargarComprobantesPeriodo(ctx, ctx.periodo, op, { incluirAnulados: true });
      personas = await ctx.db.listar(ctx.rutaEmpresa("personas"));
      refrescar();
    };
    pintarKpis(filtrar());

    contenedor.querySelectorAll("[data-filtro]").forEach((sel) =>
      sel.addEventListener("change", () => {
        filtros[sel.dataset.filtro] = sel.value;
        refrescar();
      })
    );

    async function eliminar(c) {
      if (Number(c.pagado) > 0) return toast("El comprobante tiene pagos registrados. Anulá primero los pagos en Cobros y pagos.", "aviso", 6000);
      const motivo = await pedirMotivo(`¿Enviar ${nombreTipo(c.tipoComprobante)} ${c.numeroComprobante} de ${c.razonSocial} a la papelera? Su asiento contable también va a la papelera. Si el documento existe pero se invalidó, usá «Anular».`);
      if (motivo === null) return;
      await ctx.db.eliminar(rutaComp, c.id, `${c.numeroComprobante} ${c.razonSocial}`, motivo);
      await eliminarAsientoVinculado(ctx, c.asientoId);
      toast("Comprobante enviado a la papelera.");
      await recargar();
    }

    // Anular: el comprobante queda visible (y en la numeración) pero no suma en IVA, RG 90 ni contabilidad.
    async function anular(c) {
      if (Number(c.pagado) > 0) return toast("El comprobante tiene pagos registrados. Anulá primero los pagos.", "aviso", 6000);
      const motivo = await pedirMotivo(`¿Anular ${nombreTipo(c.tipoComprobante)} ${c.numeroComprobante}? Queda registrado como anulado y se quita su asiento.${c.cdc ? " Atención: si es un documento electrónico aprobado, también debés cancelarlo en SIFEN." : ""}`, { titulo: "Anular comprobante", textoOk: "Anular", obligatorio: true });
      if (motivo === null) return;
      await ctx.db.guardar(rutaComp, { estado: "ANULADO", saldo: 0, anuladoEn: new Date().toISOString(), anuladoPor: ctx.usuario.email, motivoAnulacion: motivo, asientoId: "" }, c.id);
      await eliminarAsientoVinculado(ctx, c.asientoId);
      if (c.cdc && sifen.modo === "puente" && ctx.puede("sifen") && (await confirmar("¿Enviar también el evento de cancelación a SIFEN?", { textoOk: "Cancelar en SIFEN" }))) {
        try {
          await puente.cancelar(ctx, c.cdc, motivo);
          await ctx.db.guardar(rutaComp, { estadoSifen: "CANCELADO" }, c.id);
          toast("Cancelación enviada a SIFEN.");
        } catch (e) {
          toast(e, "error", 8000);
        }
      }
      toast("Comprobante anulado.");
      await recargar();
    }

    async function revertirAnulacion(c) {
      if (!(await confirmar(`¿Volver a dejar vigente ${c.numeroComprobante}? Se regenerará su asiento.`))) return;
      const { anuladoEn, anuladoPor, motivoAnulacion, estado, ...resto } = c;
      await guardarComprobante(ctx, { ...resto, anuladoEn: "", anuladoPor: "", motivoAnulacion: "" }, { ...c, asientoId: "" }, { conceptos, personas });
      toast("Anulación revertida.");
      await recargar();
    }

    function imprimirFicha(c) {
      imprimirDocumento(ctx, { titulo: `${nombreTipo(c.tipoComprobante)} ${c.numeroComprobante}`, subtitulo: `${esCompra ? "Compra" : "Venta"} · ${fmtFecha(c.fecha)}`, tipo: "comprobante", cuerpo: htmlFichaComprobante(c, ctx.config) });
    }

    function imprimirLibro() {
      const lista = filtrar().filter((c) => c.estado !== "ANULADO");
      const filas = lista.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.numeroComprobante).localeCompare(String(b.numeroComprobante)));
      const tot = (campo) => sumBy(filas, (c) => s(c, campo));
      const cuerpo = `
        <table class="tabla">
          <thead><tr><th>Fecha</th><th>Tipo</th><th>Número</th><th>Timbrado</th><th>RUC</th><th>Razón social</th><th class="der">Grav. 10%</th><th class="der">IVA 10%</th><th class="der">Grav. 5%</th><th class="der">IVA 5%</th><th class="der">Exenta</th><th class="der">Total</th></tr></thead>
          <tbody>${filas.map((c) => `<tr><td>${fmtFecha(c.fecha)}</td><td>${esc(nombreTipo(c.tipoComprobante))}</td><td class="mono">${esc(c.numeroComprobante)}</td><td class="mono">${esc(c.timbrado)}</td><td class="mono">${esc(c.tipoIdentificacion === "11" ? formatearRuc(c.ruc, c.dv) : c.ruc)}</td><td>${esc(c.razonSocial)}</td><td class="der num">${fmtNum(s(c, "gravada10"))}</td><td class="der num">${fmtNum(s(c, "iva10"))}</td><td class="der num">${fmtNum(s(c, "gravada5"))}</td><td class="der num">${fmtNum(s(c, "iva5"))}</td><td class="der num">${fmtNum(s(c, "exenta"))}</td><td class="der num">${fmtNum(s(c, "total"))}</td></tr>`).join("")}</tbody>
          <tfoot><tr><td colspan="6">Totales (${filas.length} comprobantes)</td><td class="der num">${fmtNum(tot("gravada10"))}</td><td class="der num">${fmtNum(tot("iva10"))}</td><td class="der num">${fmtNum(tot("gravada5"))}</td><td class="der num">${fmtNum(tot("iva5"))}</td><td class="der num">${fmtNum(tot("exenta"))}</td><td class="der num">${fmtNum(tot("total"))}</td></tr></tfoot>
        </table>`;
      imprimirDocumento(ctx, { titulo: `Libro de ${esCompra ? "compras" : "ventas"} IVA`, subtitulo: fmtPeriodo(ctx.periodo), tipo: "libro", orientacion: "horizontal", cuerpo });
    }

    async function emitirSIFEN(c) {
      const persona = personas.find((p) => p.ruc === c.ruc);
      const doc = armarDocumentoElectronico(ctx, c, persona);
      if (!(await confirmar(`Se enviará ${c.numeroComprobante} a SIFEN (ambiente ${sifen.ambiente === "prod" ? "PRODUCCIÓN" : "de pruebas"}).`, { textoOk: "Emitir" }))) return;
      toast("Enviando a SIFEN…", "info");
      const r = await puente.emitir(ctx, doc);
      await ctx.db.guardar(rutaComp, { cdc: r.cdc || "", estadoSifen: r.estado || "ENVIADO", mensajeSifen: String(r.mensaje || "").slice(0, 300), qr: r.qr || "" }, c.id);
      toast(`SIFEN: ${r.estado || "enviado"}${r.mensaje ? ` · ${r.mensaje}` : ""}`, r.estado === "Rechazado" ? "error" : "ok", 8000);
      await recargar();
    }

    // Importa documentos electrónicos: XML (uno o varios), CDC, URL o imagen del QR.
    function importarElectronico() {
      const contenido = el(`<div>
        <div class="tabs"><button type="button" class="tab activo" data-t="xml">${icon("code")}<span>Archivos XML</span></button><button type="button" class="tab" data-t="cdc">${icon("scan")}<span>CDC o QR</span></button></div>
        <div data-p="xml">
          <p class="ayuda">Elegí uno o varios XML de documentos electrónicos (los que envía el proveedor por correo o los descargados de e-Kuatia). Se leen todos los datos: RUC, timbrado, número, fecha, condición y montos por tasa.</p>
          <label class="zona-archivo">${icon("upload")}<span>Elegí o arrastrá archivos .xml</span><input type="file" accept=".xml,text/xml,application/xml" multiple data-xml></label>
          <div data-res-xml></div>
        </div>
        <div data-p="cdc" hidden>
          <p class="ayuda">Pegá el CDC de 44 dígitos (uno por línea) o la dirección del QR del KuDE, o subí una foto del QR. Del CDC se obtienen RUC, número, fecha y tipo; los montos se completan con el puente SIFEN o a mano.</p>
          <textarea rows="4" data-cdc placeholder="01800123456001001000012312026120811234567891&#10;https://ekuatia.set.gov.py/consultas/qr?nVersion=150&Id=…"></textarea>
          <div class="fila-botones"><label class="btn btn-secundario btn-chico">${icon("image")}<span>Foto del QR</span><input type="file" accept="image/*" hidden data-qr></label>
          <a class="btn btn-fantasma btn-chico" href="${esc(sifen.urlConsultaPublica)}" target="_blank" rel="noopener">${icon("link")}<span>Consulta pública e-Kuatia</span></a></div>
          <div data-res-cdc></div>
        </div>
      </div>`);
      let docsXML = [];
      const modal = abrirModal({
        titulo: "Importar documento electrónico",
        ancho: "lg",
        contenido,
        acciones: [
          { texto: "Cerrar" },
          {
            texto: "Continuar",
            clase: "btn-primario",
            icono: "check",
            onClick: async () => {
              const visible = contenido.querySelector("[data-p]:not([hidden])").dataset.p;
              if (visible === "xml") {
                if (!docsXML.length) throw new Error("Elegí al menos un XML.");
                if (docsXML.length === 1) {
                  abrirForm(null, baseDesdeXML(docsXML[0]));
                  return;
                }
                await cargarVariosXML(docsXML);
                return;
              }
              const texto = contenido.querySelector("[data-cdc]").value.trim();
              const lineas = texto.split(/\n+/).map((x) => x.trim()).filter(Boolean);
              if (!lineas.length) throw new Error("Pegá un CDC o la URL del QR.");
              await desdeCDC(lineas[0]);
            },
          },
        ],
      });
      contenido.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => {
        contenido.querySelectorAll("[data-t]").forEach((x) => x.classList.toggle("activo", x === b));
        contenido.querySelectorAll("[data-p]").forEach((x) => (x.hidden = x.dataset.p !== b.dataset.t));
      }));
      contenido.querySelector("[data-xml]").addEventListener("change", async (e) => {
        docsXML = [];
        const errores = [];
        for (const f of e.target.files) {
          try {
            const d = leerXMLDocumento(await f.text(), ctx.empresa.ruc);
            if (d.tipoOperacion !== op) errores.push(`${f.name}: es una ${d.tipoOperacion}, no corresponde a ${titulo}.`);
            else docsXML.push(d);
          } catch (err) {
            errores.push(`${f.name}: ${err.message}`);
          }
        }
        contenido.querySelector("[data-res-xml]").innerHTML = `
          ${docsXML.length ? `<table class="tabla tabla-compacta"><thead><tr><th>Fecha</th><th>Número</th><th>${esCompra ? "Proveedor" : "Cliente"}</th><th class="der">Total</th></tr></thead><tbody>${docsXML.map((d) => `<tr><td>${fmtFecha(d.fecha)}</td><td class="mono">${esc(d.numeroComprobante)}</td><td>${esc((esCompra ? d.emisor : d.receptor).razonSocial)}</td><td class="der num">${fmtNum(d.total)}</td></tr>`).join("")}</tbody></table>` : ""}
          ${errores.map((x) => `<div class="alerta alerta-aviso">${icon("alert")}<span>${esc(x)}</span></div>`).join("")}`;
      });
      contenido.querySelector("[data-qr]").addEventListener("change", async (e) => {
        try {
          const url = await leerQRDeImagen(e.target.files[0]);
          contenido.querySelector("[data-cdc]").value = url;
          toast("QR leído.");
        } catch (err) {
          toast(err, "error", 6000);
        }
      });
      return modal;
    }

    function baseDesdeXML(d) {
      const contraparte = esCompra ? d.emisor : d.receptor;
      const persona = personas.find((p) => p.ruc === String(contraparte.ruc));
      const me = d.moneda && d.moneda !== "PYG";
      return {
        tipoComprobante: d.tipoComprobante,
        condicion: d.condicion,
        fecha: d.fecha,
        moneda: d.moneda,
        cotizacion: d.cotizacion,
        tipoIdentificacion: persona?.tipoIdentificacion || "11",
        ruc: String(contraparte.ruc || ""),
        dv: contraparte.dv ?? calcularDV(contraparte.ruc),
        razonSocial: persona?.razonSocial || String(contraparte.razonSocial || "").toUpperCase(),
        timbrado: d.timbrado,
        numeroComprobante: d.numeroComprobante,
        comprobanteAsociado: d.comprobanteAsociado,
        timbradoAsociado: d.timbradoAsociado,
        monto10: me ? d.monto10 : Math.round(d.monto10),
        monto5: me ? d.monto5 : Math.round(d.monto5),
        exenta: me ? d.exenta : Math.round(d.exenta),
        observacion: d.concepto,
        cdc: d.cdc,
        items: d.items,
      };
    }

    async function cargarVariosXML(lista) {
      let ok = 0;
      const saltados = [];
      for (const d of lista) {
        const b = baseDesdeXML(d);
        if (await buscarDuplicado(ctx, { ...b, tipoOperacion: op }, null)) {
          saltados.push(`${b.numeroComprobante} (ya cargado)`);
          continue;
        }
        const cot = b.moneda !== "PYG" ? b.cotizacion || 1 : 1;
        const m = calcularMontos({ monto10: Math.round(b.monto10 * cot), monto5: Math.round(b.monto5 * cot), exenta: Math.round(b.exenta * cot) }, ctx.config.impuestos);
        const tipo = ctx.config.tiposComprobante.find((t) => t.codigo === b.tipoComprobante);
        await guardarComprobante(ctx, {
          ...b,
          ...m,
          tipoOperacion: op,
          codigoSet: tipo?.codigoSet || "",
          periodo: b.fecha.slice(0, 7),
          montosME: b.moneda !== "PYG" ? { monto10: b.monto10, monto5: b.monto5, exenta: b.exenta, total: b.monto10 + b.monto5 + b.exenta } : null,
          dv: b.tipoIdentificacion === "11" ? b.dv : null,
          vencimiento: b.condicion === "CREDITO" ? b.fecha : "",
          imputaIVA: true,
          imputaIRE: ctx.empresa.regimenIRE !== "NO",
          imputaIRP: false,
          noImputa: false,
          origenCarga: "xml",
        }, null, { conceptos, personas, guardarPersona: true });
        ok++;
      }
      toast(`Se cargaron ${ok} comprobante(s).${saltados.length ? ` Omitidos: ${saltados.join(", ")}.` : ""} Revisá concepto e imputación.`, saltados.length ? "aviso" : "ok", 9000);
      await recargar();
    }

    async function desdeCDC(texto) {
      let info;
      if (/^https?:/i.test(texto)) info = leerQR(texto);
      else {
        info = decodificarCDC(texto);
        if (!info) throw new Error("El CDC debe tener 44 dígitos.");
      }
      if (!info.valido) toast("Atención: el dígito verificador del CDC no coincide. Revisá que esté bien copiado.", "aviso", 7000);
      if (sifen.modo === "puente" && ctx.puede("sifen")) {
        try {
          const r = await puente.consultarCDC(ctx, info.cdc);
          if (r.xml) {
            abrirForm(null, baseDesdeXML(leerXMLDocumento(r.xml, ctx.empresa.ruc)));
            toast(`Datos obtenidos de SIFEN (${r.estado || "consultado"}).`);
            return;
          }
        } catch (e) {
          toast(`No se pudo consultar en SIFEN: ${e.message}. Se completan los datos del CDC.`, "aviso", 8000);
        }
      }
      const persona = personas.find((p) => p.ruc === info.ruc);
      const tim = timbrados.find((t) => t.ruc === info.ruc && t.activo !== false);
      abrirForm(null, {
        tipoComprobante: info.tipoComprobante,
        fecha: info.fecha,
        ruc: esCompra ? info.ruc : info.rucReceptor || "",
        dv: esCompra ? info.dv : null,
        razonSocial: esCompra ? persona?.razonSocial || "" : "",
        timbrado: tim?.numero || "",
        numeroComprobante: info.numeroComprobante,
        monto10: info.total && info.totalIVA ? Math.round(info.totalIVA * 11) : 0,
        exenta: info.total && info.totalIVA ? Math.max(0, info.total - Math.round(info.totalIVA * 11)) : 0,
        cdc: info.cdc,
        observacion: info.total ? `Total según QR: ${fmtNum(info.total)} (IVA ${fmtNum(info.totalIVA)}). Verificá la distribución por tasa.` : "",
      });
      toast("Completá el timbrado y los montos (el CDC no los incluye).", "info", 7000);
    }

    function abrirForm(existente = null, base = {}) {
      const v = existente || {
        tipoComprobante: "FACTURA",
        condicion: "CONTADO",
        fecha: ctx.periodo === hoyISO().slice(0, 7) ? hoyISO() : `${ctx.periodo}-01`,
        moneda: ctx.params.monedaBase || "PYG",
        cotizacion: 1,
        tipoIdentificacion: "11",
        imputaIVA: true,
        imputaIRE: ctx.empresa.regimenIRE !== "NO",
        imputaIRP: false,
        noImputa: false,
        ...base,
      };
      const me = v.moneda && v.moneda !== "PYG";
      const montosOrig = v.montosME || { monto10: v.monto10, monto5: v.monto5, exenta: v.exenta };
      const timbradosOp = timbrados.filter((t) => t.activo !== false && (esCompra ? t.tipo === "proveedor" : t.tipo === "propio"));
      const campos = [
        { tipo: "titulo", etiqueta: "Comprobante" },
        { nombre: "tipoComprobante", etiqueta: "Tipo", tipo: "select", requerido: true, opciones: tiposOp.map((t) => ({ value: t.codigo, label: `${t.nombre} (${t.codigoSet})` })) },
        { nombre: "condicion", etiqueta: "Condición", tipo: "select", requerido: true, opciones: CONDICIONES },
        { nombre: "fecha", etiqueta: "Fecha de emisión", tipo: "date", requerido: true },
        { nombre: "vencimiento", etiqueta: "Vencimiento", tipo: "date" },
        { nombre: "moneda", etiqueta: "Moneda", tipo: "select", requerido: true, opciones: ctx.config.monedas.map((m) => ({ value: m.codigo, label: `${m.codigo} · ${m.nombre}` })) },
        { nombre: "cotizacion", etiqueta: "Cotización (Gs.)", tipo: "dinero", decimales: 2 },
        { tipo: "titulo", etiqueta: esCompra ? "Proveedor" : "Cliente" },
        { nombre: "tipoIdentificacion", etiqueta: "Tipo de identificación", tipo: "select", requerido: true, opciones: ctx.config.tiposIdentificacion.map((t) => ({ value: t.codigo, label: `${t.codigo} · ${t.nombre}` })) },
        { nombre: "ruc", etiqueta: "RUC / Documento", tipo: "ruc", requerido: true, placeholder: "80012345-6" },
        { nombre: "razonSocial", etiqueta: "Razón social", tipo: "datalist", requerido: true, mayusculas: true, ancho: 2, opciones: personas.map((p) => ({ value: p.razonSocial, label: formatearRuc(p.ruc, p.dv) })) },
        { tipo: "titulo", etiqueta: "Timbrado y numeración" },
        { nombre: "timbrado", etiqueta: "Timbrado", tipo: "datalist", requerido: true, maxlength: 8, opciones: timbradosOp.map((t) => ({ value: t.numero, label: `${t.establecimiento}-${t.puntoExpedicion} · vence ${fmtFecha(t.vigenciaHasta)}` })), validar: (x) => (validarTimbrado(x) ? "" : "El timbrado debe tener 8 dígitos.") },
        { nombre: "numeroComprobante", etiqueta: "Número", requerido: true, placeholder: "001-001-0000001", validar: (x) => (validarNroComprobante(x) ? "" : "Formato 001-001-0000001.") },
        { nombre: "cdc", etiqueta: "CDC (si es electrónico)", placeholder: "44 dígitos", maxlength: 60, ancho: 2, validar: (x) => (!x || decodificarCDC(x) ? "" : "El CDC debe tener 44 dígitos.") },
        { nombre: "comprobanteAsociado", etiqueta: "Comprobante asociado (NC/ND)", placeholder: "001-001-0000001" },
        { nombre: "timbradoAsociado", etiqueta: "Timbrado asociado", maxlength: 8 },
        { tipo: "titulo", etiqueta: "Montos (IVA incluido)" },
        { nombre: "monto10", etiqueta: "Gravado 10%", tipo: "dinero", decimales: me ? 2 : 0 },
        { nombre: "monto5", etiqueta: "Gravado 5%", tipo: "dinero", decimales: me ? 2 : 0 },
        { nombre: "exenta", etiqueta: "Exentas / no gravadas", tipo: "dinero", decimales: me ? 2 : 0 },
        { tipo: "titulo", etiqueta: "Imputación y contabilidad" },
        { nombre: "conceptoId", etiqueta: "Concepto", tipo: "select", opciones: conceptosOp.map((c) => ({ value: c.id, label: c.nombre })), vacio: "— Sin concepto —" },
        { nombre: "cuenta", etiqueta: "Cuenta contable", tipo: "select", opciones: asentables.map((c) => ({ value: c.cuenta, label: `${c.cuenta} · ${c.descripcion}` })), vacio: "— Según parámetros —", ancho: 2 },
        { nombre: "imputaIVA", tipo: "checkbox", textoCheck: "Imputa IVA" },
        { nombre: "imputaIRE", tipo: "checkbox", textoCheck: "Imputa IRE" },
        { nombre: "imputaIRP", tipo: "checkbox", textoCheck: "Imputa IRP-RSP" },
        { nombre: "noImputa", tipo: "checkbox", textoCheck: "No imputa" },
        { nombre: "guardarPersona", tipo: "checkbox", textoCheck: "Agregar al padrón si es nuevo", defecto: true },
        { nombre: "observacion", etiqueta: "Observaciones", tipo: "textarea", ancho: "full", filas: 2 },
      ];
      const valores = { ...v, ...montosOrig, cotizacion: v.cotizacion || 1, guardarPersona: true };
      const form = el(`<form class="form-grid" novalidate>${renderCampos(campos, valores)}<div class="resumen-montos span-full" data-resumen></div><div class="span-full fila-botones"><button type="button" class="btn btn-secundario btn-chico" data-sugerir>${icon("sparkles")}<span>Sugerir concepto y cuenta con IA</span></button></div><div class="span-full" data-avisos></div></form>`);
      conectarCampos(form);
      const $ = (n) => form.querySelector(`[name="${n}"]`);
      const campo = (n) => $(n)?.closest(".campo");
      const tasas = ctx.config.impuestos;

      const actualizarVisibles = () => {
        const tipo = ctx.config.tiposComprobante.find((t) => t.codigo === $("tipoComprobante").value);
        const nc = Number(tipo?.signo) < 0 || $("tipoComprobante").value === "NOTA_DEBITO";
        campo("comprobanteAsociado").classList.toggle("oculto-dyn", !nc);
        campo("timbradoAsociado").classList.toggle("oculto-dyn", !nc);
        campo("vencimiento").classList.toggle("oculto-dyn", $("condicion").value !== "CREDITO");
        const esME = $("moneda").value !== "PYG";
        campo("cotizacion").classList.toggle("oculto-dyn", !esME);
        ["monto10", "monto5", "exenta"].forEach((n) => ($(n).dataset.dec = esME ? 2 : 0));
        campo("guardarPersona").classList.toggle("oculto-dyn", personas.some((p) => p.ruc === separarRuc($("ruc").value).ruc));
      };

      const actualizarResumen = () => {
        const cot = $("moneda").value !== "PYG" ? parseNum($("cotizacion").value) || 1 : 1;
        const m = calcularMontos({ monto10: Math.round(parseNum($("monto10").value) * cot), monto5: Math.round(parseNum($("monto5").value) * cot), exenta: Math.round(parseNum($("exenta").value) * cot) }, tasas);
        form.querySelector("[data-resumen]").innerHTML = `
          <div><span>Gravada 10%</span><strong>${fmtNum(m.gravada10)}</strong></div>
          <div><span>IVA 10%</span><strong>${fmtNum(m.iva10)}</strong></div>
          <div><span>Gravada 5%</span><strong>${fmtNum(m.gravada5)}</strong></div>
          <div><span>IVA 5%</span><strong>${fmtNum(m.iva5)}</strong></div>
          <div><span>Exenta</span><strong>${fmtNum(m.exenta)}</strong></div>
          <div class="resumen-total"><span>Total Gs.</span><strong>${fmtNum(m.total)}</strong></div>`;
      };

      const avisar = () => {
        const avisos = [];
        const t = timbrados.find((x) => x.numero === $("timbrado").value);
        const f = $("fecha").value;
        if (t && f && ((t.vigenciaHasta && f > t.vigenciaHasta) || (t.vigenciaDesde && f < t.vigenciaDesde))) avisos.push(`La fecha está fuera de la vigencia del timbrado (${fmtFecha(t.vigenciaDesde)} a ${fmtFecha(t.vigenciaHasta)}).`);
        if (f && f.slice(0, 7) !== ctx.periodo) avisos.push(`La fecha corresponde a ${fmtPeriodo(f.slice(0, 7))}; el comprobante se guardará en ese periodo.`);
        form.querySelector("[data-avisos]").innerHTML = avisos.map((a) => `<div class="alerta alerta-aviso">${icon("alert")}<span>${esc(a)}</span></div>`).join("");
      };

      const buscarPersonaPorRuc = () => {
        const { ruc } = separarRuc($("ruc").value);
        const p = personas.find((x) => x.ruc === ruc);
        if (p) {
          $("razonSocial").value = p.razonSocial;
          $("tipoIdentificacion").value = p.tipoIdentificacion || "11";
          if (esCompra && !$("timbrado").value) {
            const tim = timbrados.find((t) => t.tipo === "proveedor" && t.ruc === ruc && t.activo !== false);
            if (tim) $("timbrado").value = tim.numero;
          }
        }
        actualizarVisibles();
      };

      $("ruc").addEventListener("change", buscarPersonaPorRuc);
      $("razonSocial").addEventListener("change", () => {
        const p = personas.find((x) => x.razonSocial === $("razonSocial").value.toUpperCase());
        if (p) {
          $("ruc").value = formatearRuc(p.ruc, p.tipoIdentificacion === "11" ? p.dv : null);
          $("ruc").dispatchEvent(new Event("input"));
          buscarPersonaPorRuc();
        }
      });
      $("numeroComprobante").addEventListener("blur", () => ($("numeroComprobante").value = normalizarNroComprobante($("numeroComprobante").value)));
      $("comprobanteAsociado").addEventListener("blur", () => ($("comprobanteAsociado").value = normalizarNroComprobante($("comprobanteAsociado").value)));
      $("timbrado").addEventListener("change", () => {
        if (!esCompra && !existente) {
          const t = timbradosOp.find((x) => x.numero === $("timbrado").value);
          if (t) $("numeroComprobante").value = siguienteNumero(comprobantes, t.numero, t.establecimiento || "001", t.puntoExpedicion || "001");
        }
        avisar();
      });
      $("conceptoId").addEventListener("change", () => {
        const c = conceptos.find((x) => x.id === $("conceptoId").value);
        if (!c) return;
        if (c.cuenta) $("cuenta").value = c.cuenta;
        $("imputaIVA").checked = c.imputaIVA !== false;
        $("imputaIRE").checked = Boolean(c.imputaIRE);
        $("imputaIRP").checked = Boolean(c.imputaIRP);
      });
      $("noImputa").addEventListener("change", () => {
        if ($("noImputa").checked) ["imputaIVA", "imputaIRE", "imputaIRP"].forEach((n) => ($(n).checked = false));
      });
      ["imputaIVA", "imputaIRE", "imputaIRP"].forEach((n) => $(n).addEventListener("change", () => { if ($(n).checked) $("noImputa").checked = false; }));
      ["tipoComprobante", "condicion", "moneda"].forEach((n) => $(n).addEventListener("change", () => { actualizarVisibles(); actualizarResumen(); }));
      ["monto10", "monto5", "exenta", "cotizacion"].forEach((n) => $(n).addEventListener("input", actualizarResumen));
      $("fecha").addEventListener("change", avisar);
      $("cdc").addEventListener("change", () => {
        const info = decodificarCDC($("cdc").value);
        if (!info) return;
        $("cdc").value = info.cdc;
        if (!$("numeroComprobante").value) $("numeroComprobante").value = info.numeroComprobante;
        if (esCompra && !$("ruc").value) {
          $("ruc").value = `${info.ruc}-${info.dv}`;
          $("ruc").dispatchEvent(new Event("input"));
          buscarPersonaPorRuc();
        }
        if (!existente) $("fecha").value = info.fecha;
        avisar();
      });
      form.querySelector("[data-sugerir]").addEventListener("click", async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const perfil = await cargarIATarea(ctx.db, ctx.usuario, "clasificar");
          if (!iaConfigurada(perfil)) throw new Error("Configurá la IA en Configuración → Inteligencia artificial.");
          const datosComp = { operacion: op, razonSocial: $("razonSocial").value, ruc: $("ruc").value, observacion: $("observacion").value, gravado10: $("monto10").value, gravado5: $("monto5").value, exenta: $("exenta").value, tipo: $("tipoComprobante").value };
          const lista = { conceptos: conceptosOp.map((c) => ({ id: c.id, nombre: c.nombre, cuenta: c.cuenta })), cuentas: asentables.slice(0, 400).map((c) => `${c.cuenta} ${c.descripcion}`) };
          const r = extraerJSON(await preguntarIA(perfil, [{ rol: "usuario", texto: `${PROMPT_CLASIFICAR}

Comprobante: ${JSON.stringify(datosComp)}

Listas: ${JSON.stringify(lista)}` }], { json: true }));
          if (r.conceptoId && conceptosOp.some((c) => c.id === r.conceptoId)) $("conceptoId").value = r.conceptoId;
          if (r.cuenta && asentables.some((c) => c.cuenta === r.cuenta)) $("cuenta").value = r.cuenta;
          ["imputaIVA", "imputaIRE", "imputaIRP"].forEach((n) => { if (typeof r[n] === "boolean") $(n).checked = r[n]; });
          toast(`Sugerencia: ${r.motivo || "aplicada"}. Revisala antes de guardar.`, "info", 8000);
        } catch (err) {
          toast(err, "error", 7000);
        } finally {
          b.disabled = false;
        }
      });

      if (!existente && !esCompra && !v.timbrado && timbradosOp.length === 1) {
        $("timbrado").value = timbradosOp[0].numero;
        $("numeroComprobante").value = siguienteNumero(comprobantes, timbradosOp[0].numero, timbradosOp[0].establecimiento || "001", timbradosOp[0].puntoExpedicion || "001");
      }
      actualizarVisibles();
      actualizarResumen();
      avisar();
      if (v.imagenId) {
        const zonaImg = el(`<div class="span-full comprobante-imagen"><span class="ayuda">${icon("image")} Imagen del comprobante</span></div>`);
        form.querySelector(".form-grid")?.appendChild(zonaImg) || form.appendChild(zonaImg);
        import("../imagen.js").then(async ({ obtenerImagen }) => {
          const url = await obtenerImagen(ctx.db, v.imagenId);
          if (url) zonaImg.insertAdjacentHTML("beforeend", `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Imagen del comprobante"></a>`);
        });
      }

      const modal = abrirModal({
        titulo: existente ? `Editar ${esCompra ? "compra" : "venta"}` : `Nueva ${esCompra ? "compra" : "venta"}`,
        ancho: "xl",
        contenido: form,
        acciones: [
          { texto: "Cancelar" },
          {
            texto: "Guardar",
            clase: "btn-primario",
            icono: "check",
            onClick: async () => {
              const d = leerCampos(form, campos);
              if (!d.imputaIVA && !d.imputaIRE && !d.imputaIRP && !d.noImputa) throw new Error("Marcá al menos una imputación (IVA, IRE, IRP o No imputa).");
              const esME = d.moneda !== "PYG";
              const cot = esME ? d.cotizacion || 0 : 1;
              if (esME && !cot) throw new Error("Ingresá la cotización.");
              const m = calcularMontos({ monto10: Math.round(d.monto10 * cot), monto5: Math.round(d.monto5 * cot), exenta: Math.round(d.exenta * cot) }, tasas);
              if (!m.total) throw new Error("El comprobante no tiene montos.");
              const dup = await buscarDuplicado(ctx, { ...d, tipoOperacion: op }, existente?.id);
              if (dup) throw new Error(`Ya está cargado: ${nombreTipo(dup.tipoComprobante)} ${dup.numeroComprobante} de ${dup.razonSocial}, ${fmtFecha(dup.fecha)} (periodo ${fmtPeriodo(dup.periodo)}, cargado por ${dup.createdBy || "—"})${dup.estado === "ANULADO" ? ", anulado" : ""}.`);
              if (d.cdc) d.cdc = limpiarCDC(d.cdc);
              const { guardarPersona, monto10, monto5, exenta, ...resto } = d;
              const tipo = ctx.config.tiposComprobante.find((t) => t.codigo === d.tipoComprobante);
              const comp = {
                ...resto,
                ...m,
                tipoOperacion: op,
                codigoSet: tipo?.codigoSet || "",
                periodo: d.fecha.slice(0, 7),
                cotizacion: cot,
                items: v.items || null,
                imagenId: v.imagenId || "",
                montosME: esME ? { monto10, monto5, exenta, total: monto10 + monto5 + exenta } : null,
                dv: d.tipoIdentificacion === "11" ? d.dv : null,
                vencimiento: d.condicion === "CREDITO" ? d.vencimiento || d.fecha : "",
              };
              const { avisos } = await guardarComprobante(ctx, comp, existente, { conceptos, personas, guardarPersona });
              toast(existente ? "Comprobante actualizado." : "Comprobante registrado.");
              avisos.forEach((a) => toast(a, "aviso", 7000));
              await recargar();
            },
          },
        ],
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        modal.overlay.querySelector(".btn-primario").click();
      });
    }

    async function leerConIA() {
      const cfg = await cargarIATarea(ctx.db, ctx.usuario, "lectura");
      if (!iaConfigurada(cfg)) {
        toast("Primero configurá tu clave de IA en Configuración → Inteligencia artificial.", "aviso", 6000);
        ctx.navegar("configuracion");
        return;
      }
      abrirModal({
        titulo: "Leer comprobante con IA",
        contenido: `
          <p>Subí una foto o PDF del comprobante. La IA (${esc(cfg.proveedor)} · ${esc(cfg.modelo)}) extraerá los datos y vas a poder revisarlos antes de guardar.</p>
          <label class="zona-archivo">${icon("upload")}<span>Elegí o arrastrá un archivo (JPG, PNG, PDF)</span><input type="file" accept="image/*,application/pdf" id="arch-ia"></label>
          <label class="switch switch-chico"><input type="checkbox" id="guardar-img" checked><span class="switch-pista"></span><span class="switch-texto">Guardar la imagen junto al comprobante (liviana y con la marca de agua configurada)</span></label>
          <div data-estado class="ayuda"></div>`,
        acciones: [
          { texto: "Cancelar" },
          {
            texto: "Analizar",
            clase: "btn-primario",
            icono: "sparkles",
            onClick: async ({ cuerpo }) => {
              const archivo = cuerpo.querySelector("#arch-ia").files[0];
              if (!archivo) throw new Error("Elegí un archivo.");
              if (archivo.size > 15 * 1024 * 1024) throw new Error("El archivo supera 15 MB.");
              cuerpo.querySelector("[data-estado]").innerHTML = cargando("Analizando el comprobante…");
              const adj = await leerArchivoBase64(archivo);
              const respuesta = await preguntarIA(cfg, [{ rol: "usuario", texto: PROMPT_LEER_COMPROBANTE, archivos: [adj] }], { json: true });
              const j = extraerJSON(respuesta);
              let imagenId = "";
              if (cuerpo.querySelector("#guardar-img")?.checked && archivo.type.startsWith("image/")) {
                try {
                  const { guardarFoto } = await import("../imagen.js");
                  imagenId = (await guardarFoto(ctx.db, archivo, { tipo: "comprobante" })).id;
                } catch (e) {
                  toast(`No se guardó la imagen: ${e.message || e}`, "aviso", 6000);
                }
              }
              const rucPersona = String((esCompra ? j.rucEmisor : j.rucReceptor) || "").replace(/[^0-9A-Za-z]/g, "");
              const persona = personas.find((p) => p.ruc === rucPersona);
              const tipo = ctx.config.tiposComprobante.some((t) => t.codigo === j.tipoComprobante) ? j.tipoComprobante : "FACTURA";
              abrirForm(null, {
                tipoComprobante: tipo,
                condicion: j.condicion === "CREDITO" ? "CREDITO" : "CONTADO",
                fecha: /^\d{4}-\d{2}-\d{2}$/.test(j.fecha || "") ? j.fecha : hoyISO(),
                moneda: ctx.config.monedas.some((m) => m.codigo === j.moneda) ? j.moneda : "PYG",
                ruc: rucPersona,
                dv: rucPersona ? calcularDV(rucPersona) : null,
                razonSocial: persona?.razonSocial || String((esCompra ? j.razonSocialEmisor : j.razonSocialReceptor) || "").toUpperCase(),
                timbrado: String(j.timbrado || "").replace(/\D/g, ""),
                numeroComprobante: normalizarNroComprobante(j.numeroComprobante || ""),
                monto10: Number(j.monto10) || 0,
                monto5: Number(j.monto5) || 0,
                exenta: Number(j.exenta) || 0,
                observacion: j.concepto || "",
                cdc: decodificarCDC(j.cdc || "") ? limpiarCDC(j.cdc) : "",
                imagenId,
              });
              toast("Revisá los datos extraídos antes de guardar.", "info", 5000);
            },
          },
        ],
      });
    }

    function exportarCSV() {
      const lista = filtrar();
      if (!lista.length) return toast("No hay datos para exportar.", "aviso");
      const csv = toCSV(lista, [
        { campo: "fecha", titulo: "Fecha", valor: (c) => fmtFecha(c.fecha) },
        { campo: "tipoComprobante", titulo: "Tipo", valor: (c) => nombreTipo(c.tipoComprobante) },
        { campo: "timbrado", titulo: "Timbrado" },
        { campo: "numeroComprobante", titulo: "Número" },
        { campo: "ruc", titulo: "RUC", valor: (c) => (c.tipoIdentificacion === "11" ? formatearRuc(c.ruc, c.dv) : c.ruc) },
        { campo: "razonSocial", titulo: "Razón social" },
        { campo: "condicion", titulo: "Condición" },
        { campo: "gravada10", titulo: "Gravada 10%" },
        { campo: "iva10", titulo: "IVA 10%" },
        { campo: "gravada5", titulo: "Gravada 5%" },
        { campo: "iva5", titulo: "IVA 5%" },
        { campo: "exenta", titulo: "Exenta" },
        { campo: "total", titulo: "Total" },
        { campo: "imputaIVA", titulo: "Imputa IVA", valor: (c) => (c.imputaIVA ? "S" : "N") },
        { campo: "imputaIRE", titulo: "Imputa IRE", valor: (c) => (c.imputaIRE ? "S" : "N") },
        { campo: "imputaIRP", titulo: "Imputa IRP", valor: (c) => (c.imputaIRP ? "S" : "N") },
        { campo: "estado", titulo: "Estado" },
        { campo: "observacion", titulo: "Observación" },
      ]);
      descargarCSV(`libro_${op}s_${ctx.empresa.ruc}_${ctx.periodo}.csv`, csv);
    }

    contenedor.querySelector('[data-accion="nuevo"]')?.addEventListener("click", () => abrirForm());
    contenedor.querySelector('[data-accion="ia"]')?.addEventListener("click", () => leerConIA().catch((e) => toast(e, "error")));
    contenedor.querySelector('[data-accion="xml"]')?.addEventListener("click", () => importarElectronico());
    contenedor.querySelector('[data-accion="libro"]').addEventListener("click", imprimirLibro);
    contenedor.querySelector('[data-accion="csv"]').addEventListener("click", exportarCSV);
  },
};
