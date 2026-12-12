import { calcularIVA, sumBy, redondear, compararCuentas } from "./utils.js";

export function calcularMontos({ monto10 = 0, monto5 = 0, exenta = 0 }, impuestos = { tasaGeneral: 10, tasaReducida: 5 }) {
  const i10 = calcularIVA(monto10, impuestos.tasaGeneral);
  const i5 = calcularIVA(monto5, impuestos.tasaReducida);
  const gravada10 = i10.gravada;
  const gravada5 = i5.gravada;
  const total = gravada10 + i10.iva + gravada5 + i5.iva + (Number(exenta) || 0);
  return { monto10: Number(monto10) || 0, monto5: Number(monto5) || 0, exenta: Number(exenta) || 0, gravada10, iva10: i10.iva, gravada5, iva5: i5.iva, total };
}

export function signoComprobante(comp, config) {
  const tipo = config.tiposComprobante.find((t) => t.codigo === comp.tipoComprobante);
  return Number(tipo?.signo ?? 1) || 1;
}

function linea(cuenta, debe, haber, detalle = "") {
  return { cuenta, debe: redondear(debe), haber: redondear(haber), detalle };
}

function invertir(lineas) {
  return lineas.map((l) => ({ ...l, debe: l.haber, haber: l.debe }));
}

export function armarAsientoComprobante(comp, params, config, concepto) {
  const c = params.cuentas;
  const signo = signoComprobante(comp, config);
  const avisos = [];
  const contrapartida = comp.condicion === "CREDITO" ? (comp.tipoOperacion === "compra" ? c.proveedores : c.clientes) : c.caja;
  let lineas = [];
  if (comp.tipoOperacion === "compra") {
    const cuentaGasto = comp.cuenta || concepto?.cuenta || c.compras;
    const base = (comp.gravada10 || 0) + (comp.gravada5 || 0) + (comp.exenta || 0);
    const aIVA = comp.imputaIVA !== false;
    lineas.push(linea(cuentaGasto, aIVA ? base : comp.total, 0, comp.razonSocial));
    if (aIVA && comp.iva10) lineas.push(linea(c.ivaCredito10, comp.iva10, 0, "IVA 10%"));
    if (aIVA && comp.iva5) lineas.push(linea(c.ivaCredito5, comp.iva5, 0, "IVA 5%"));
    lineas.push(linea(contrapartida, 0, comp.total, comp.condicion === "CREDITO" ? "Proveedor" : "Pago contado"));
  } else {
    lineas.push(linea(contrapartida, comp.total, 0, comp.condicion === "CREDITO" ? "Cliente" : "Cobro contado"));
    const cuentaConcepto = comp.cuenta || concepto?.cuenta;
    if (cuentaConcepto) {
      const base = (comp.gravada10 || 0) + (comp.gravada5 || 0) + (comp.exenta || 0);
      if (base) lineas.push(linea(cuentaConcepto, 0, base, comp.razonSocial));
    } else {
      if (comp.gravada10) lineas.push(linea(c.ventas10, 0, comp.gravada10, "Ventas gravadas 10%"));
      if (comp.gravada5) lineas.push(linea(c.ventas5, 0, comp.gravada5, "Ventas gravadas 5%"));
      if (comp.exenta) lineas.push(linea(c.ventasExentas, 0, comp.exenta, "Ventas exentas"));
    }
    if (comp.iva10) lineas.push(linea(c.ivaDebito10, 0, comp.iva10, "IVA 10%"));
    if (comp.iva5) lineas.push(linea(c.ivaDebito5, 0, comp.iva5, "IVA 5%"));
  }
  if (signo < 0) lineas = invertir(lineas);
  lineas = lineas.filter((l) => l.debe || l.haber);
  for (const l of lineas) if (!l.cuenta) avisos.push("Hay cuentas contables sin configurar en Configuración → Parámetros.");
  if (avisos.length) return { asiento: null, avisos: [...new Set(avisos)] };
  const tipo = config.tiposComprobante.find((t) => t.codigo === comp.tipoComprobante);
  return {
    asiento: {
      fecha: comp.fecha,
      periodo: comp.periodo,
      descripcion: `${comp.tipoOperacion === "compra" ? "Compra" : "Venta"} ${tipo?.nombre || comp.tipoComprobante} ${comp.numeroComprobante} · ${comp.razonSocial || ""}`.trim(),
      origen: "comprobante",
      origenId: comp.id,
      lineas,
      cuentasUsadas: [...new Set(lineas.map((l) => l.cuenta))],
      totalDebe: sumBy(lineas, "debe"),
      totalHaber: sumBy(lineas, "haber"),
    },
    avisos: [],
  };
}

export function armarAsientoPago(pago, comp, params) {
  const c = params.cuentas;
  const cuentaMedio = pago.cuenta || (pago.medio === "EFECTIVO" ? c.caja : c.banco);
  const esCompra = comp.tipoOperacion === "compra";
  const cuentaSaldo = esCompra ? c.proveedores : c.clientes;
  if (!cuentaMedio || !cuentaSaldo) return null;
  const lineas = esCompra
    ? [linea(cuentaSaldo, pago.importe, 0, comp.razonSocial), linea(cuentaMedio, 0, pago.importe, pago.medio)]
    : [linea(cuentaMedio, pago.importe, 0, pago.medio), linea(cuentaSaldo, 0, pago.importe, comp.razonSocial)];
  return {
    fecha: pago.fecha,
    periodo: pago.fecha.slice(0, 7),
    descripcion: `${esCompra ? "Pago" : "Cobro"} ${comp.numeroComprobante} · ${comp.razonSocial || ""}`,
    origen: "pago",
    origenId: pago.id,
    lineas,
    cuentasUsadas: [...new Set(lineas.map((l) => l.cuenta))],
    totalDebe: pago.importe,
    totalHaber: pago.importe,
  };
}

export async function siguienteNumeroAsiento(ctx, periodo) {
  const anio = periodo.slice(0, 4);
  const lista = await ctx.db.listar(ctx.rutaEmpresa("asientos"), { donde: [["periodo", ">=", `${anio}-01`], ["periodo", "<=", `${anio}-12`]] });
  return lista.reduce((m, a) => Math.max(m, Number(a.numero) || 0), 0) + 1;
}

export async function guardarAsientoVinculado(ctx, asiento, asientoIdExistente) {
  const ruta = ctx.rutaEmpresa("asientos");
  if (asientoIdExistente) {
    const previo = await ctx.db.obtener(ruta, asientoIdExistente);
    if (previo) {
      const mismoAnio = String(previo.periodo).slice(0, 4) === String(asiento.periodo).slice(0, 4);
      const numero = mismoAnio ? previo.numero : await siguienteNumeroAsiento(ctx, asiento.periodo);
      await ctx.db.guardar(ruta, { ...previo, ...asiento, numero }, asientoIdExistente);
      return asientoIdExistente;
    }
  }
  const numero = await siguienteNumeroAsiento(ctx, asiento.periodo);
  return ctx.db.guardar(ruta, { ...asiento, numero });
}

export async function eliminarAsientoVinculado(ctx, asientoId) {
  if (!asientoId) return;
  try {
    await ctx.db.eliminar(ctx.rutaEmpresa("asientos"), asientoId, "asiento vinculado");
  } catch {
    /* si el asiento ya no existe no hay nada que borrar */
  }
}

export function movimientosPorCuenta(asientos) {
  const mapa = new Map();
  for (const a of asientos) {
    for (const l of a.lineas || []) {
      const m = mapa.get(l.cuenta) || { cuenta: l.cuenta, debe: 0, haber: 0, movimientos: [] };
      m.debe += Number(l.debe) || 0;
      m.haber += Number(l.haber) || 0;
      m.movimientos.push({ ...l, fecha: a.fecha, numero: a.numero, descripcion: a.descripcion, asientoId: a.id });
      mapa.set(l.cuenta, m);
    }
  }
  return mapa;
}

export function listaPrefijos(valor) {
  return String(valor ?? "").split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
}

export function grupoDe(cuenta) {
  return String(cuenta).split(".")[0];
}

export function balanceSumasSaldos(cuentas, asientos, params) {
  const mov = movimientosPorCuenta(asientos);
  const filas = new Map();
  for (const c of cuentas) filas.set(c.cuenta, { ...c, debe: 0, haber: 0 });
  for (const [codigo, m] of mov) {
    if (!filas.has(codigo)) filas.set(codigo, { cuenta: codigo, descripcion: "(cuenta no definida)", asentable: true, debe: 0, haber: 0 });
    const partes = codigo.split(".");
    for (let i = partes.length; i >= 1; i--) {
      const cod = partes.slice(0, i).join(".");
      const f = filas.get(cod);
      if (f) {
        f.debe += m.debe;
        f.haber += m.haber;
      }
    }
  }
  const p = params.prefijos;
  return [...filas.values()]
    .map((f) => {
      const deudora = f.naturaleza ? f.naturaleza === "deudora" : [...listaPrefijos(p.activo), ...listaPrefijos(p.egresos)].includes(grupoDe(f.cuenta));
      const saldo = f.debe - f.haber;
      return { ...f, saldo, saldoDeudor: saldo > 0 ? saldo : 0, saldoAcreedor: saldo < 0 ? -saldo : 0, deudora, nivel: String(f.cuenta).split(".").length };
    })
    .sort((a, b) => compararCuentas(a.cuenta, b.cuenta));
}

export function cuadroDepreciacion(bien, hastaAnio, coeficientes = [], prorrateo = false) {
  const anioCompra = Number(String(bien.fechaCompra).slice(0, 4));
  const mesCompra = Number(String(bien.fechaCompra).slice(5, 7)) || 1;
  const vida = Math.max(1, Number(bien.vidaUtil) || 1);
  const residual = Number(bien.valorResidual) || 0;
  const coef = new Map(coeficientes.map((c) => [Number(c.anio), Number(c.coeficiente) || 1]));
  let valor = Number(bien.valorCompra) || 0;
  let acumulada = 0;
  const filas = [];
  for (let anio = anioCompra; anio <= hastaAnio; anio++) {
    const k = anio > anioCompra ? coef.get(anio) || 1 : 1;
    const valorInicio = valor;
    valor = redondear(valor * k);
    acumulada = redondear(acumulada * k);
    const transcurridos = anio - anioCompra;
    const vidaRestante = vida - transcurridos;
    let cuota = 0;
    if (bien.estado !== "BAJA" || anio <= Number(String(bien.fechaBaja || "").slice(0, 4) || hastaAnio)) {
      if (vidaRestante > 0) {
        cuota = (valor - residual - acumulada) / vidaRestante;
        if (prorrateo && anio === anioCompra) cuota = (cuota * (13 - mesCompra)) / 12;
      } else if (prorrateo && vidaRestante === 0 && mesCompra > 1) {
        cuota = valor - residual - acumulada;
      }
    }
    cuota = Math.max(0, Math.min(redondear(cuota), redondear(valor - residual - acumulada)));
    const acumuladaInicio = acumulada;
    acumulada = redondear(acumulada + cuota);
    filas.push({
      anio,
      coeficiente: k,
      valorInicio,
      valorRevaluado: valor,
      revaluo: redondear(valor - valorInicio),
      acumuladaInicio,
      cuota,
      acumulada,
      valorNeto: redondear(valor - acumulada),
      vidaRestante: Math.max(0, vidaRestante - 1),
    });
  }
  return filas;
}
