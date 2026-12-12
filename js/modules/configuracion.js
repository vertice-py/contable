import { encabezado, boton, toast, icon, el, renderCampos, conectarCampos, leerCampos, vistaABM, confirmar, cargando, insignia, opciones, renderTabla, abrirFormulario } from "../ui.js";
import { esc, compararCuentas, descargarJSON, leerArchivoTexto, fmtFechaHora } from "../utils.js";
import { APP, COLECCIONES_EMPRESA, PARAMETROS_DEFECTO, IA_PROVEEDORES, IA_TAREAS, ACENTOS, RG90_COLUMNAS, PERMISOS, FUNCIONES_RESPONSABLE, TIPOS_DOCUMENTO_IMPRESION } from "../config.js";
import { cargarConfigIA, guardarConfigIA, preguntarIA, listarModelos } from "../ai.js";
import { selectorImagen } from "../imagen.js";
import { configImpresion, configEstudio, imprimirDocumento } from "../imprimir.js";
import { configSifen, puente as puenteSifen, tokenPuente, guardarTokenPuente } from "../sifen.js";
import { obtenerConfigFirebase } from "../firebase-config.js";
import { ENTORNO, NOMBRE_ENTORNO } from "../entorno.js";

const PESTANAS = [
  { id: "parametros", texto: "Parámetros", icono: "settings", empresa: true },
  { id: "catalogos", texto: "Catálogos", icono: "list" },
  { id: "rg90", texto: "RG 90", icono: "upload" },
  { id: "membrete", texto: "Membrete e impresión", icono: "printer" },
  { id: "ia", texto: "Inteligencia artificial", icono: "sparkles" },
  { id: "integraciones", texto: "Integraciones (SIFEN)", icono: "link" },
  { id: "usuarios", texto: "Usuarios y permisos", icono: "shield" },
  { id: "apariencia", texto: "Apariencia", icono: "palette" },
  { id: "datos", texto: "Datos y conexión", icono: "database" },
];

const CUENTAS_PARAM = [
  ["caja", "Caja"], ["banco", "Bancos"], ["clientes", "Clientes (deudores por ventas)"], ["proveedores", "Proveedores"],
  ["ivaCredito10", "IVA crédito fiscal 10%"], ["ivaCredito5", "IVA crédito fiscal 5%"], ["ivaDebito10", "IVA débito fiscal 10%"], ["ivaDebito5", "IVA débito fiscal 5%"],
  ["ventas10", "Ventas gravadas 10%"], ["ventas5", "Ventas gravadas 5%"], ["ventasExentas", "Ventas exentas"], ["compras", "Compras / gasto por defecto"],
  ["depreciacionGasto", "Gasto por depreciación"], ["depreciacionAcumulada", "Depreciación acumulada"], ["resultadoEjercicio", "Resultado del ejercicio"],
];

function editorLista(zona, { titulo, descripcion = "", columnas, filas, alGuardar, nuevo }) {
  let datos = filas.map((f) => ({ ...f }));
  zona.innerHTML = `
    <div class="card">
      <div class="card-cabecera"><div><h3 class="card-titulo">${esc(titulo)}</h3>${descripcion ? `<p class="ayuda">${descripcion}</p>` : ""}</div>
        <div class="fila-botones">${boton("Agregar", { icono: "plus", accion: "agregar" })}${boton("Guardar", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div></div>
      <div class="tabla-scroll"><table class="tabla tabla-editable"><thead><tr>${columnas.map((c) => `<th>${esc(c.titulo)}</th>`).join("")}<th></th></tr></thead><tbody></tbody></table></div>
    </div>`;
  const tbody = zona.querySelector("tbody");
  const pintar = () => {
    tbody.innerHTML = datos
      .map(
        (f, i) => `<tr data-i="${i}">${columnas
          .map((c) => {
            const v = f[c.campo];
            if (c.tipo === "checkbox") return `<td><input type="checkbox" data-c="${c.campo}" ${v ? "checked" : ""}></td>`;
            if (c.tipo === "select") return `<td><select data-c="${c.campo}">${opciones(c.opciones, v)}</select></td>`;
            return `<td><input type="${c.tipo || "text"}" data-c="${c.campo}" value="${esc(v ?? "")}" ${c.ancho ? `style="width:${c.ancho}"` : ""} step="any"></td>`;
          })
          .join("")}<td class="acciones"><button class="btn-icon" data-sub="${i}" title="Subir">↑</button><button class="btn-icon peligro" data-quitar="${i}" title="Quitar">${icon("x")}</button></td></tr>`
      )
      .join("");
  };
  tbody.addEventListener("input", (e) => {
    const i = Number(e.target.closest("tr").dataset.i);
    const col = columnas.find((c) => c.campo === e.target.dataset.c);
    datos[i][col.campo] = col.tipo === "checkbox" ? e.target.checked : col.tipo === "number" ? Number(e.target.value) : e.target.value;
  });
  tbody.addEventListener("click", (e) => {
    const q = e.target.closest("[data-quitar]");
    const s = e.target.closest("[data-sub]");
    if (q) { datos.splice(Number(q.dataset.quitar), 1); pintar(); }
    if (s && Number(s.dataset.sub) > 0) { const i = Number(s.dataset.sub); [datos[i - 1], datos[i]] = [datos[i], datos[i - 1]]; pintar(); }
  });
  zona.querySelector('[data-accion="agregar"]').addEventListener("click", () => { datos.push(nuevo()); pintar(); tbody.querySelector("tr:last-child input")?.focus(); });
  zona.querySelector('[data-accion="guardar"]').addEventListener("click", async () => {
    try {
      tbody.querySelectorAll("[data-c]").forEach((inp) => {
        const i = Number(inp.closest("tr").dataset.i);
        const col = columnas.find((c) => c.campo === inp.dataset.c);
        datos[i][col.campo] = col.tipo === "checkbox" ? inp.checked : col.tipo === "number" ? Number(inp.value) : inp.value.trim();
      });
      await alGuardar(datos);
      toast("Cambios guardados.");
    } catch (e) {
      toast(e, "error");
    }
  });
  pintar();
}

export default {
  async render(contenedor, ctx) {
    const pedido = location.hash.includes("?") ? location.hash.split("?")[1] : "";
    const guardada = sessionStorage.getItem("p01:config");
    let pestana = PESTANAS.some((p) => p.id === pedido) ? pedido : PESTANAS.some((p) => p.id === guardada) ? guardada : ctx.empresa ? "parametros" : "apariencia";
    if (pestana === "acceso") pestana = "usuarios";
    contenedor.innerHTML = `
      ${encabezado("Configuración", "Todo lo ajustable del sistema: parámetros contables, catálogos, RG 90, IA, apariencia, accesos y respaldos.")}
      <div class="tabs tabs-scroll">${PESTANAS.filter((p) => p.id !== "usuarios" || ctx.puede("usuarios") || ctx.db.modo === "local").map((p) => `<button class="tab" data-tab="${p.id}">${icon(p.icono)}<span>${esc(p.texto)}</span></button>`).join("")}</div>
      <div data-zona></div>`;
    const zona = contenedor.querySelector("[data-zona]");

    const vistas = {
      async parametros() {
        if (!ctx.empresa) return (zona.innerHTML = `<div class="card"><p>Creá o seleccioná una empresa para configurar sus parámetros.</p></div>`);
        const p = ctx.params;
        const cuentas = (await ctx.db.listar(ctx.rutaEmpresa("cuentas"))).filter((c) => c.asentable).sort((a, b) => compararCuentas(a.cuenta, b.cuenta));
        const optsCuentas = cuentas.map((c) => ({ value: c.cuenta, label: `${c.cuenta} · ${c.descripcion}` }));
        const campos = [
          { tipo: "titulo", etiqueta: `Generales · ${ctx.empresa.nombre}` },
          { nombre: "monedaBase", etiqueta: "Moneda base", tipo: "select", requerido: true, opciones: ctx.config.monedas.map((m) => ({ value: m.codigo, label: m.nombre })) },
          { nombre: "diasAvisoTimbrado", etiqueta: "Avisar vencimiento de timbrado (días antes)", tipo: "numero", min: 0 },
          { nombre: "asientoAutomatico", tipo: "checkbox", textoCheck: "Generar asientos automáticos desde comprobantes y pagos" },
          { nombre: "auditoria", tipo: "checkbox", textoCheck: "Registrar auditoría de altas, cambios y bajas" },
          { nombre: "prorrateoPrimerAnio", tipo: "checkbox", textoCheck: "Prorratear depreciación por meses el primer año" },
          { tipo: "titulo", etiqueta: "Cuentas contables para asientos automáticos" },
          ...CUENTAS_PARAM.map(([k, label]) => ({ nombre: `cuenta_${k}`, etiqueta: label, tipo: "select", opciones: optsCuentas, vacio: "— Sin asignar —" })),
          { tipo: "titulo", etiqueta: "Grupos del plan para estados contables (separá varios con coma, ej.: 5,10,11)" },
          { nombre: "pre_activo", etiqueta: "Activo" },
          { nombre: "pre_pasivo", etiqueta: "Pasivo" },
          { nombre: "pre_patrimonio", etiqueta: "Patrimonio neto" },
          { nombre: "pre_ingresos", etiqueta: "Ingresos" },
          { nombre: "pre_egresos", etiqueta: "Egresos" },
        ];
        const valores = { ...p };
        for (const [k] of CUENTAS_PARAM) valores[`cuenta_${k}`] = p.cuentas[k];
        for (const k of Object.keys(p.prefijos)) valores[`pre_${k}`] = p.prefijos[k];
        const form = el(`<form class="card form-grid" novalidate>${renderCampos(campos, valores)}<div class="span-full fila-botones fin">${boton("Restablecer valores por defecto", { accion: "reset" })}${boton("Guardar parámetros", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div></form>`);
        zona.innerHTML = "";
        zona.appendChild(form);
        conectarCampos(form);
        if (!cuentas.length) form.insertAdjacentHTML("afterbegin", `<div class="alerta alerta-aviso span-full">${icon("alert")}<span>Esta empresa no tiene plan de cuentas. <a href="#/cuentas">Cargalo acá</a> para poder asignar las cuentas.</span></div>`);
        form.addEventListener("submit", (e) => e.preventDefault());
        form.querySelector('[data-accion="guardar"]').addEventListener("click", async () => {
          try {
            const d = leerCampos(form, campos);
            const nuevo = { monedaBase: d.monedaBase, diasAvisoTimbrado: Number(d.diasAvisoTimbrado) || 0, asientoAutomatico: d.asientoAutomatico, auditoria: d.auditoria, prorrateoPrimerAnio: d.prorrateoPrimerAnio, cuentas: {}, prefijos: {} };
            for (const [k] of CUENTAS_PARAM) nuevo.cuentas[k] = d[`cuenta_${k}`] || "";
            for (const k of Object.keys(p.prefijos)) nuevo.prefijos[k] = d[`pre_${k}`] || PARAMETROS_DEFECTO.prefijos[k];
            await ctx.guardarParametros(nuevo);
            toast("Parámetros guardados.");
          } catch (e) {
            toast(e, "error");
          }
        });
        form.querySelector('[data-accion="reset"]').addEventListener("click", async () => {
          if (!(await confirmar("¿Restablecer los parámetros de esta empresa a los valores por defecto?"))) return;
          await ctx.db.escribirDoc(`empresas/${ctx.empresa.id}`, { parametros: {} });
          await ctx.recargarEmpresas(ctx.empresa.id);
          toast("Parámetros restablecidos.");
          vistas.parametros();
        });
      },

      async catalogos() {
        const sub = sessionStorage.getItem("p01:catalogo") || (ctx.empresa ? "conceptos" : "tipos");
        const opcionesSub = [
          ...(ctx.empresa ? [{ id: "conceptos", texto: "Conceptos contables" }, { id: "sucursales", texto: "Sucursales" }, { id: "centros", texto: "Centros de costo" }] : []),
          { id: "tipos", texto: "Tipos de comprobante" },
          { id: "identificacion", texto: "Tipos de identificación" },
          { id: "monedas", texto: "Monedas" },
          { id: "impuestos", texto: "Tasas de IVA" },
          { id: "revaluo", texto: "Coeficientes de revalúo" },
        ];
        zona.innerHTML = `<div class="subtabs">${opcionesSub.map((o) => `<button class="chip ${o.id === sub ? "activo" : ""}" data-sub="${o.id}">${esc(o.texto)}</button>`).join("")}</div><div data-sub-zona></div>`;
        zona.querySelectorAll("[data-sub]").forEach((b) => b.addEventListener("click", () => { sessionStorage.setItem("p01:catalogo", b.dataset.sub); vistas.catalogos(); }));
        const z = zona.querySelector("[data-sub-zona]");
        const cuentas = ctx.empresa ? (await ctx.db.listar(ctx.rutaEmpresa("cuentas"))).filter((c) => c.asentable).sort((a, b) => compararCuentas(a.cuenta, b.cuenta)) : [];
        const optsCuentas = cuentas.map((c) => ({ value: c.cuenta, label: `${c.cuenta} · ${c.descripcion}` }));
        switch (sub) {
          case "conceptos":
            return vistaABM(z, ctx, {
              titulo: "Conceptos contables",
              subtitulo: "Definen la cuenta contable y las imputaciones por defecto al cargar compras y ventas.",
              tituloRegistro: "concepto",
              ruta: () => ctx.rutaEmpresa("conceptos"),
              campos: [
                { nombre: "nombre", etiqueta: "Nombre", requerido: true, ancho: 2 },
                { nombre: "operacion", etiqueta: "Aplica a", tipo: "select", opciones: [{ value: "compra", label: "Compras" }, { value: "venta", label: "Ventas" }, { value: "ambos", label: "Ambos" }], defecto: "compra" },
                { nombre: "cuenta", etiqueta: "Cuenta contable", tipo: "select", opciones: optsCuentas, vacio: "— Según parámetros —", ancho: 2 },
                { nombre: "imputaIVA", tipo: "checkbox", textoCheck: "Imputa IVA", defecto: true },
                { nombre: "imputaIRE", tipo: "checkbox", textoCheck: "Imputa IRE", defecto: true },
                { nombre: "imputaIRP", tipo: "checkbox", textoCheck: "Imputa IRP", defecto: false },
                { nombre: "activo", tipo: "checkbox", textoCheck: "Activo", defecto: true },
              ],
              ordenar: (a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"),
              columnas: [
                { titulo: "Concepto", campo: "nombre", formato: (v) => `<strong>${esc(v)}</strong>` },
                { titulo: "Aplica a", campo: "operacion" },
                { titulo: "Cuenta", campo: "cuenta", clase: "mono" },
                { titulo: "Imputa", valor: (c) => [c.imputaIVA && "IVA", c.imputaIRE && "IRE", c.imputaIRP && "IRP"].filter(Boolean).join(" · ") },
              ],
            });
          case "sucursales":
          case "centros":
            return vistaABM(z, ctx, {
              titulo: sub === "centros" ? "Centros de costo" : "Sucursales",
              tituloRegistro: sub === "centros" ? "centro de costo" : "sucursal",
              ruta: () => ctx.rutaEmpresa(sub),
              campos: [
                { nombre: "codigo", etiqueta: "Código", requerido: true },
                { nombre: "nombre", etiqueta: "Nombre", requerido: true, ancho: 2 },
                { nombre: "activo", tipo: "checkbox", textoCheck: "Activo", defecto: true },
              ],
              ordenar: (a, b) => String(a.codigo).localeCompare(String(b.codigo), "es", { numeric: true }),
              columnas: [
                { titulo: "Código", campo: "codigo", clase: "mono" },
                { titulo: "Nombre", campo: "nombre" },
                { titulo: "Estado", valor: (f) => (f.activo === false ? "Inactivo" : "Activo"), formato: (v) => insignia(v, v === "Activo" ? "ok" : "neutro") },
              ],
            });
          case "tipos":
            return editorLista(z, {
              titulo: "Tipos de comprobante",
              descripcion: "El código SET se usa en el archivo RG 90. Signo −1 resta en los totales (notas de crédito). Verificá los códigos vigentes en la DNIT.",
              columnas: [
                { campo: "codigo", titulo: "Código interno" },
                { campo: "nombre", titulo: "Nombre" },
                { campo: "codigoSet", titulo: "Código SET", ancho: "80px" },
                { campo: "operacion", titulo: "Operación", tipo: "select", opciones: [{ value: "ambos", label: "Ambos" }, { value: "compra", label: "Compra" }, { value: "venta", label: "Venta" }] },
                { campo: "signo", titulo: "Signo", tipo: "number", ancho: "70px" },
                { campo: "activo", titulo: "Activo", tipo: "checkbox" },
              ],
              filas: ctx.config.tiposComprobante,
              nuevo: () => ({ codigo: "", nombre: "", codigoSet: "", operacion: "ambos", signo: 1, activo: true }),
              alGuardar: (filas) => {
                if (filas.some((f) => !f.codigo || !f.nombre)) throw new Error("Cada tipo necesita código y nombre.");
                return ctx.guardarConfigGeneral({ tiposComprobante: filas.map((f) => ({ ...f, codigo: f.codigo.toUpperCase().replace(/\s+/g, "_") })) });
              },
            });
          case "identificacion":
            return editorLista(z, {
              titulo: "Tipos de identificación",
              descripcion: "Códigos del tipo de documento del comprador/vendedor para la RG 90.",
              columnas: [{ campo: "codigo", titulo: "Código", ancho: "90px" }, { campo: "nombre", titulo: "Nombre" }],
              filas: ctx.config.tiposIdentificacion,
              nuevo: () => ({ codigo: "", nombre: "" }),
              alGuardar: (filas) => ctx.guardarConfigGeneral({ tiposIdentificacion: filas.filter((f) => f.codigo) }),
            });
          case "monedas":
            return editorLista(z, {
              titulo: "Monedas",
              columnas: [{ campo: "codigo", titulo: "Código ISO", ancho: "90px" }, { campo: "nombre", titulo: "Nombre" }, { campo: "simbolo", titulo: "Símbolo", ancho: "80px" }, { campo: "decimales", titulo: "Decimales", tipo: "number", ancho: "80px" }],
              filas: ctx.config.monedas,
              nuevo: () => ({ codigo: "", nombre: "", simbolo: "", decimales: 2 }),
              alGuardar: (filas) => {
                if (!filas.some((f) => f.codigo === "PYG")) throw new Error("El guaraní (PYG) es obligatorio.");
                return ctx.guardarConfigGeneral({ monedas: filas.filter((f) => f.codigo) });
              },
            });
          case "impuestos": {
            const campos = [
              { nombre: "tasaGeneral", etiqueta: "Tasa general de IVA (%)", tipo: "numero", min: 0, requerido: true },
              { nombre: "tasaReducida", etiqueta: "Tasa reducida de IVA (%)", tipo: "numero", min: 0, requerido: true },
            ];
            const form = el(`<form class="card form-grid" novalidate><p class="span-full ayuda">El IVA se calcula sobre montos con IVA incluido: IVA = monto × tasa ÷ (100 + tasa). Con 10% equivale a ÷11 y con 5% a ÷21.</p>${renderCampos(campos, ctx.config.impuestos)}<div class="span-full fila-botones fin">${boton("Guardar", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div></form>`);
            z.innerHTML = "";
            z.appendChild(form);
            form.querySelector('[data-accion="guardar"]').addEventListener("click", async (e) => {
              e.preventDefault();
              try {
                await ctx.guardarConfigGeneral({ impuestos: leerCampos(form, campos) });
                toast("Tasas guardadas.");
              } catch (err) {
                toast(err, "error");
              }
            });
            return;
          }
          case "revaluo":
            return editorLista(z, {
              titulo: "Coeficientes de revalúo por ejercicio",
              descripcion: "Coeficiente que publica la DNIT para revaluar bienes del activo fijo al cierre de cada ejercicio (1 = sin revalúo).",
              columnas: [{ campo: "anio", titulo: "Ejercicio", tipo: "number", ancho: "100px" }, { campo: "coeficiente", titulo: "Coeficiente", tipo: "number", ancho: "120px" }, { campo: "obs", titulo: "Observación" }],
              filas: ctx.config.coeficientesRevaluo || [],
              nuevo: () => ({ anio: new Date().getFullYear(), coeficiente: 1, obs: "" }),
              alGuardar: (filas) => ctx.guardarConfigGeneral({ coeficientesRevaluo: filas.filter((f) => f.anio).sort((a, b) => a.anio - b.anio) }),
            });
        }
      },

      async rg90() {
        const rg = ctx.config.rg90;
        const campos = [
          { nombre: "separador", etiqueta: "Separador", tipo: "select", requerido: true, opciones: [{ value: ";", label: "Punto y coma (;)" }, { value: ",", label: "Coma (,)" }, { value: "\t", label: "Tabulación" }, { value: "|", label: "Barra vertical (|)" }] },
          { nombre: "nombreArchivo", etiqueta: "Nombre del archivo", ayuda: "Variables: {RUC} {DV} {MM} {AAAA}", ancho: 2 },
          { nombre: "codigoVenta", etiqueta: "Código tipo de registro: ventas" },
          { nombre: "codigoCompra", etiqueta: "Código tipo de registro: compras" },
          { nombre: "codigoContado", etiqueta: "Código condición contado" },
          { nombre: "codigoCredito", etiqueta: "Código condición crédito" },
          { nombre: "encabezado", tipo: "checkbox", textoCheck: "Incluir fila de títulos" },
          { nombre: "comprimirZip", tipo: "checkbox", textoCheck: "Comprimir en ZIP" },
        ];
        zona.innerHTML = `<form class="card form-grid" novalidate data-form><h3 class="card-titulo span-full">Formato del archivo</h3>${renderCampos(campos, rg)}<div class="span-full fila-botones fin">${boton("Guardar formato", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div></form><div data-columnas></div>`;
        const form = zona.querySelector("[data-form]");
        form.querySelector('[data-accion="guardar"]').addEventListener("click", async (e) => {
          e.preventDefault();
          try {
            await ctx.guardarConfigGeneral({ rg90: { ...ctx.config.rg90, ...leerCampos(form, campos) } });
            toast("Formato RG 90 guardado.");
          } catch (err) {
            toast(err, "error");
          }
        });
        const camposDisponibles = [...RG90_COLUMNAS.map((c) => ({ value: c.campo, label: c.campo })), { value: "dv", label: "dv" }];
        editorLista(zona.querySelector("[data-columnas]"), {
          titulo: "Columnas del archivo (en orden)",
          descripcion: "Ordená, agregá o quitá columnas para que coincidan con la especificación vigente de la DNIT.",
          columnas: [{ campo: "campo", titulo: "Dato", tipo: "select", opciones: camposDisponibles }, { campo: "titulo", titulo: "Título" }],
          filas: rg.columnas,
          nuevo: () => ({ campo: "razonSocial", titulo: "" }),
          alGuardar: (filas) => ctx.guardarConfigGeneral({ rg90: { ...ctx.config.rg90, columnas: filas } }),
        });
      },

      async ia() {
        const cfg = await cargarConfigIA(ctx.db, ctx.usuario);
        let perfiles = cfg.perfiles.map((p) => ({ ...p }));
        const tareas = { ...cfg.tareas };
        zona.innerHTML = `
          <div class="card">
            <div class="alerta alerta-info">${icon("key")}<span>Podés tener varias conexiones (por ejemplo Gemini gratis para el chat y Claude para leer PDF) y elegir cuál usa cada tarea. Las claves se usan directo desde tu navegador hacia el proveedor; nunca se publican en GitHub. Con “Mi cuenta” se guardan en Firestore en una ruta que sólo tu usuario puede leer.</span></div>
            <div class="card-cabecera"><h3 class="card-titulo">Conexiones</h3><div class="fila-botones">${boton("Agregar conexión", { icono: "plus", accion: "agregar" })}</div></div>
            <div data-perfiles></div>
          </div>
          <div class="card form-grid" data-generales>
            <h3 class="card-titulo span-full">Qué conexión usa cada tarea</h3>
            <div data-tareas class="span-full grid-2"></div>
            <div class="campo"><label>Guardar las claves en</label><select data-g="guardarEn">${opciones([{ value: "navegador", label: "Sólo este navegador (recomendado)" }, ...(ctx.db.modo === "firebase" ? [{ value: "cuenta", label: "Mi cuenta (privado, sincronizado)" }] : [])], cfg.guardarEn)}</select></div>
            <div class="campo span-full"><label>Instrucciones generales para la IA</label><textarea rows="4" data-g="instrucciones">${esc(cfg.instrucciones)}</textarea></div>
            <div class="span-full fila-botones fin">${boton("Guardar configuración de IA", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div>
          </div>`;
        const zp = zona.querySelector("[data-perfiles]");
        const pintarTareas = () => {
          zona.querySelector("[data-tareas]").innerHTML = IA_TAREAS.map((t) => `<div class="campo"><label>${esc(t.nombre)}</label><select data-tarea="${t.id}">${opciones(perfiles.map((p) => ({ value: p.id, label: `${p.nombre} · ${IA_PROVEEDORES[p.proveedor]?.nombre || p.proveedor} · ${p.modelo}` })), tareas[t.id])}</select><small class="ayuda">${esc(t.ayuda)}</small></div>`).join("");
          zona.querySelectorAll("[data-tarea]").forEach((s) => s.addEventListener("change", () => (tareas[s.dataset.tarea] = s.value)));
        };
        const pintarPerfiles = () => {
          zp.innerHTML = perfiles.map((p, i) => {
            const prov = IA_PROVEEDORES[p.proveedor] || IA_PROVEEDORES.gemini;
            const remotos = p._modelosRemotos || [];
            const sugeridos = [...new Set([...prov.modelos, p.modelo].filter((m) => m && !remotos.includes(m)))];
            const grupo = (titulo, lista) => (lista.length ? `<optgroup label="${esc(titulo)}">${opciones(lista.map((m) => ({ value: m, label: m })), p.modelo)}</optgroup>` : "");
            return `
            <div class="perfil-ia" data-i="${i}">
              <div class="form-grid">
                <div class="campo"><label>Nombre</label><input data-c="nombre" value="${esc(p.nombre)}"></div>
                <div class="campo"><label>Proveedor</label><select data-c="proveedor">${opciones(Object.entries(IA_PROVEEDORES).map(([k, v]) => ({ value: k, label: v.nombre })), p.proveedor)}</select></div>
                <div class="campo"><label>Modelo</label><select data-c="modelo">${grupo(`Disponibles con tu clave (${remotos.length})`, remotos)}${grupo(remotos.length ? "Otros sugeridos" : "Sugeridos (pegá tu clave para ver todos)", sugeridos)}<option value="__otro">Otro (escribir el nombre)…</option></select></div>
                <div class="campo"><label>Clave de API</label><div class="con-boton"><input type="password" data-c="apiKey" value="${esc(p.apiKey || "")}" placeholder="${prov.sinClave ? "No requiere clave" : "Pegá aquí tu clave"}" autocomplete="off"><button type="button" class="btn-icon ver-clave" data-ver title="Mostrar u ocultar">${icon("eye")}</button></div><small class="ayuda">${esc(prov.ayuda)}${prov.pdf ? " Lee imágenes y PDF." : ""}</small></div>
                <div class="campo span-2"><label>URL base (opcional)</label><input data-c="endpoint" value="${esc(p.endpoint || "")}" placeholder="${esc(prov.endpoint)}"></div>
                <div class="campo"><label>Creatividad (0 a 1)</label><input type="number" min="0" max="1" step="0.1" data-c="temperatura" value="${esc(p.temperatura ?? 0.3)}"></div>
                <div class="campo"><label>Máx. tokens de respuesta</label><input type="number" min="256" step="256" data-c="maxTokens" value="${esc(p.maxTokens || 4096)}"></div>
              </div>
              <div class="fila-botones">
                ${boton("Ver modelos disponibles", { icono: "list", accion: `modelos:${i}`, titulo: "Consulta al proveedor la lista de modelos de tu clave" })}
                ${boton("Probar", { icono: "sparkles", accion: `probar:${i}` })}
                ${perfiles.length > 1 ? boton("Quitar", { icono: "trash", accion: `quitar:${i}`, clase: "btn-fantasma" }) : ""}
              </div>
              <div data-res="${i}"></div>
            </div>`;
          }).join("");
          pintarTareas();
        };
        zp.addEventListener("input", (e) => {
          const c = e.target.dataset.c;
          if (!c || c === "proveedor" || c === "modelo") return;
          const p = perfiles[Number(e.target.closest("[data-i]").dataset.i)];
          p[c] = ["temperatura", "maxTokens"].includes(c) ? Number(e.target.value) : e.target.value;
        });
        zp.addEventListener("change", (e) => {
          const c = e.target.dataset.c;
          const i = Number(e.target.closest("[data-i]")?.dataset.i);
          if (c === "proveedor") {
            perfiles[i].proveedor = e.target.value;
            perfiles[i].modelo = IA_PROVEEDORES[e.target.value].modelos[0] || "";
            perfiles[i]._modelosRemotos = [];
            pintarPerfiles();
          } else if (c === "modelo") {
            if (e.target.value === "__otro") {
              const m = prompt("Nombre exacto del modelo:", perfiles[i].modelo || "");
              if (m) perfiles[i].modelo = m.trim();
              pintarPerfiles();
            } else perfiles[i].modelo = e.target.value;
            pintarTareas();
          } else if (c === "nombre") pintarTareas();
          else if (c === "apiKey" || c === "endpoint") cargarRemotos(i);
        });
        // Trae del proveedor la lista real de modelos habilitados para la clave (sin depender de listas fijas).
        async function cargarRemotos(i, silencioso = false) {
          const p = perfiles[i];
          const prov = IA_PROVEEDORES[p.proveedor];
          if (!p.apiKey && !prov?.sinClave) return;
          const res = zona.querySelector(`[data-res="${i}"]`);
          if (!silencioso && res) res.innerHTML = cargando("Consultando los modelos de tu clave…");
          try {
            const lista = await listarModelos(p);
            p._modelosRemotos = lista.map((m) => m.id).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
            if (p._modelosRemotos.length && !p._modelosRemotos.includes(p.modelo) && !p.modelo) p.modelo = p._modelosRemotos[0];
            pintarPerfiles();
            const r = zona.querySelector(`[data-res="${i}"]`);
            if (!silencioso && r) r.innerHTML = `<div class="alerta alerta-ok">${icon("check")}<span>${lista.length} modelos disponibles con esta clave. Elegilo en la lista “Modelo”.</span></div>`;
          } catch (err) {
            const r = zona.querySelector(`[data-res="${i}"]`);
            if (!silencioso && r) r.innerHTML = `<div class="alerta alerta-error">${icon("alert")}<span>${esc(err.message)}</span></div>`;
          }
        }
        zona.addEventListener("click", async (e) => {
          if (e.target.closest("[data-ver]")) {
            const inp = e.target.closest(".con-boton").querySelector("input");
            inp.type = inp.type === "password" ? "text" : "password";
            return;
          }
          const b = e.target.closest("[data-accion]");
          if (!b) return;
          const [accion, idx] = b.dataset.accion.split(":");
          const i = Number(idx);
          const res = zona.querySelector(`[data-res="${i}"]`);
          try {
            if (accion === "agregar") {
              perfiles.push({ id: `p${Date.now().toString(36)}`, nombre: `Conexión ${perfiles.length + 1}`, proveedor: "openai", modelo: IA_PROVEEDORES.openai.modelos[0], apiKey: "", endpoint: "", temperatura: 0.3, maxTokens: 4096 });
              pintarPerfiles();
            } else if (accion === "quitar") {
              const quitado = perfiles.splice(i, 1)[0];
              for (const k of Object.keys(tareas)) if (tareas[k] === quitado.id) tareas[k] = perfiles[0].id;
              pintarPerfiles();
            } else if (accion === "modelos") {
              if (!perfiles[i].apiKey && !IA_PROVEEDORES[perfiles[i].proveedor]?.sinClave) throw new Error("Pegá primero la clave de API.");
              await cargarRemotos(i);
            } else if (accion === "probar") {
              res.innerHTML = cargando("Consultando al proveedor…");
              const r = await preguntarIA({ ...perfiles[i], instrucciones: "" }, [{ rol: "usuario", texto: "Respondé sólo con: Conexión correcta. Luego, en una línea, decí qué modelo sos." }]);
              res.innerHTML = `<div class="alerta alerta-ok">${icon("check")}<span>${esc(r.slice(0, 300))}</span></div>`;
            } else if (accion === "guardar") {
              const g = (k) => zona.querySelector(`[data-g="${k}"]`).value;
              if (perfiles.some((p) => !p.modelo)) throw new Error("Cada conexión necesita un modelo.");
              const limpio = perfiles.map(({ _modelosRemotos, ...p }) => p);
              await guardarConfigIA(ctx.db, ctx.usuario, { perfiles: limpio, tareas, guardarEn: g("guardarEn"), instrucciones: g("instrucciones") });
              toast("Configuración de IA guardada.");
            }
          } catch (err) {
            if (res) res.innerHTML = `<div class="alerta alerta-error">${icon("alert")}<span>${esc(err.message)}</span></div>`;
            else toast(err, "error", 7000);
          }
        });
        pintarPerfiles();
        perfiles.forEach((p, i) => cargarRemotos(i, true));
      },

      async membrete() {
        const est = configEstudio(ctx);
        const imp = configImpresion(ctx);
        const editable = ctx.puede("responsables") || ctx.puede("configurar");
        const camposEstudio = [
          { tipo: "titulo", etiqueta: "Estudio contable que presta el servicio" },
          { nombre: "nombre", etiqueta: "Nombre del estudio", ancho: 2 },
          { nombre: "ruc", etiqueta: "RUC", tipo: "ruc" },
          { nombre: "telefono", etiqueta: "Teléfono" },
          { nombre: "direccion", etiqueta: "Dirección", ancho: 2 },
          { nombre: "email", etiqueta: "Correo", tipo: "email" },
          { nombre: "web", etiqueta: "Sitio web" },
          { nombre: "pieTexto", etiqueta: "Texto del pie de página", tipo: "textarea", ancho: "full", filas: 2, placeholder: "Ej.: Documento preparado por … · Asesoría contable e impositiva" },
        ];
        const camposImp = [
          { tipo: "titulo", etiqueta: "Formato de impresión" },
          { nombre: "papel", etiqueta: "Papel", tipo: "select", opciones: ["A4", "Carta", "Oficio", "Legal"] },
          { nombre: "orientacion", etiqueta: "Orientación por defecto", tipo: "select", opciones: [{ value: "vertical", label: "Vertical" }, { value: "horizontal", label: "Horizontal" }] },
          { nombre: "margen", etiqueta: "Margen (mm)", tipo: "numero", min: 5, max: 40 },
          { nombre: "tamanoLetra", etiqueta: "Tamaño de letra (pt)", tipo: "numero", min: 7, max: 14 },
          { nombre: "colorEncabezado", etiqueta: "Color de títulos", tipo: "color" },
          { nombre: "mostrarLogoEmpresa", tipo: "checkbox", textoCheck: "Logo de la empresa en el membrete" },
          { nombre: "mostrarMembreteEstudio", tipo: "checkbox", textoCheck: "Nombre del estudio arriba" },
          { nombre: "mostrarPie", tipo: "checkbox", textoCheck: "Pie de página del estudio" },
          { nombre: "mostrarNumeroPagina", tipo: "checkbox", textoCheck: "Número de página" },
          { nombre: "mostrarFechaImpresion", tipo: "checkbox", textoCheck: "Fecha de impresión" },
          { nombre: "mostrarUsuario", tipo: "checkbox", textoCheck: "Usuario que imprime" },
          { nombre: "mostrarRegistro", tipo: "checkbox", textoCheck: "Registro profesional bajo la firma" },
        ];
        zona.innerHTML = `
          <form class="card form-grid" novalidate data-estudio>${renderCampos(camposEstudio, est)}
            <div class="span-2" data-logo-estudio></div><div class="span-2" data-pie-imagen></div>
          </form>
          <form class="card form-grid" novalidate data-imp>${renderCampos(camposImp, imp)}
            <div class="form-titulo span-full">Firmas por tipo de documento</div>
            <div class="span-full tabla-scroll"><table class="tabla tabla-compacta"><thead><tr><th>Documento</th>${FUNCIONES_RESPONSABLE.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr></thead><tbody>
              ${TIPOS_DOCUMENTO_IMPRESION.map((t) => `<tr><td>${esc(t.nombre)}</td>${FUNCIONES_RESPONSABLE.map((f) => `<td><input type="checkbox" data-firma="${t.id}:${f.value}" ${(imp.firmas[t.id] || []).includes(f.value) ? "checked" : ""}></td>`).join("")}</tr>`).join("")}
            </tbody></table><small class="ayuda">Se pueden cambiar en cada impresión. Las firmas y registros se cargan en Responsables y firmas; cada empresa elige sus responsables en su ficha.</small></div>
            ${editable ? `<div class="span-full fila-botones fin">${ctx.empresa ? boton("Vista previa", { icono: "eye", accion: "previa" }) : ""}${boton("Guardar membrete e impresión", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div>` : ""}
          </form>`;
        const fEst = zona.querySelector("[data-estudio]");
        const fImp = zona.querySelector("[data-imp]");
        conectarCampos(fEst);
        conectarCampos(fImp);
        let logoId = est.logoId;
        let pieImagenId = est.pieImagenId;
        await selectorImagen(zona.querySelector("[data-logo-estudio]"), { db: ctx.db, id: logoId, tipo: "logo", titulo: "Logo del estudio", ayuda: "Se usa en el pie y arriba de cada hoja.", soloLectura: !editable, alCambiar: async (id) => { logoId = id; await ctx.guardarConfigGeneral({ estudio: { ...configEstudio(ctx), logoId: id } }); } });
        await selectorImagen(zona.querySelector("[data-pie-imagen]"), { db: ctx.db, id: pieImagenId, tipo: "pie", titulo: "Imagen de pie de página (opcional)", ayuda: "Banda completa con tus datos; reemplaza al texto del pie.", maxAncho: 1600, maxAlto: 200, soloLectura: !editable, alCambiar: async (id) => { pieImagenId = id; await ctx.guardarConfigGeneral({ estudio: { ...configEstudio(ctx), pieImagenId: id } }); } });
        const leer = () => {
          const e = leerCampos(fEst, camposEstudio);
          const i = leerCampos(fImp, camposImp);
          const firmas = {};
          for (const t of TIPOS_DOCUMENTO_IMPRESION) firmas[t.id] = FUNCIONES_RESPONSABLE.map((f) => f.value).filter((f) => fImp.querySelector(`[data-firma="${t.id}:${f}"]`).checked);
          return { estudio: { ...e, logoId, pieImagenId }, impresion: { ...i, margen: Number(i.margen) || 15, tamanoLetra: Number(i.tamanoLetra) || 10, firmas } };
        };
        zona.querySelector('[data-accion="guardar"]')?.addEventListener("click", async (ev) => {
          ev.preventDefault();
          try {
            await ctx.guardarConfigGeneral(leer());
            toast("Membrete e impresión guardados.");
          } catch (err) {
            toast(err, "error");
          }
        });
        zona.querySelector('[data-accion="previa"]')?.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await ctx.guardarConfigGeneral(leer());
          imprimirDocumento(ctx, { titulo: "Documento de ejemplo", subtitulo: "Vista previa del membrete", tipo: "reporte", cuerpo: `<table class="tabla"><thead><tr><th>Concepto</th><th class="der">Importe</th></tr></thead><tbody><tr><td>Ventas gravadas 10%</td><td class="der num">10.000.000</td></tr><tr><td>IVA débito</td><td class="der num">909.091</td></tr></tbody><tfoot><tr><td>Total</td><td class="der num">10.909.091</td></tr></tfoot></table>` });
        });
        fEst.addEventListener("submit", (e) => e.preventDefault());
        fImp.addEventListener("submit", (e) => e.preventDefault());
      },

      async integraciones() {
        const s = { ...configSifen(ctx), token: "" };
        const editable = ctx.puede("configurar");
        const hayToken = Boolean(ctx.puede("sifen") && (await tokenPuente(ctx, { fresco: true })));
        const campos = [
          { tipo: "titulo", etiqueta: "Facturación electrónica · SIFEN / e-Kuatia (DNIT)" },
          { nombre: "modo", etiqueta: "Conexión", tipo: "select", opciones: [{ value: "ninguno", label: "Sin conexión (importar XML, CDC y QR a mano)" }, { value: "puente", label: "Puente SIFEN propio (consulta y emisión automáticas)" }] },
          { nombre: "ambiente", etiqueta: "Ambiente", tipo: "select", opciones: [{ value: "test", label: "Pruebas (test)" }, { value: "prod", label: "Producción" }] },
          { nombre: "urlPuente", etiqueta: "Dirección del puente", ancho: 2, placeholder: "http://localhost:8787 o https://tu-servidor" },
          { nombre: "token", etiqueta: "Token de acceso al puente", tipo: "password", ancho: 2, placeholder: hayToken ? "•••••• guardado (dejalo vacío para no cambiarlo)" : "", ayuda: "El mismo valor que TOKEN en la configuración del puente. Se guarda aparte y sólo lo leen los usuarios con permiso de SIFEN." },
          { nombre: "urlConsultaPublica", etiqueta: "Consulta pública e-Kuatia", ancho: 2 },
        ];
        zona.innerHTML = `
          <form class="card form-grid" novalidate>
            ${renderCampos(campos, s)}
            <div class="span-full alerta alerta-info">${icon("info")}<span>
              <strong>Sin servidor</strong> ya podés: importar uno o muchos XML de facturas electrónicas recibidas, pegar el CDC (se obtienen RUC, número, fecha y tipo) o leer el QR del KuDE.<br>
              <strong>Con el puente</strong> (carpeta <code>herramientas/puente</code>, Node.js) se consulta el CDC en SIFEN y se traen todos los datos, se emiten facturas y notas de crédito electrónicas y se cancelan. El puente guarda el certificado digital (.p12) y el CSC de la empresa: nunca pasan por el navegador ni por Firestore.
            </span></div>
            ${editable ? `<div class="span-full fila-botones fin">${boton("Probar conexión", { icono: "bolt", accion: "probar" })}${boton("Guardar", { icono: "check", clase: "btn-primario", accion: "guardar" })}</div>` : ""}
            <div class="span-full" data-res></div>
          </form>`;
        const form = zona.querySelector("form");
        conectarCampos(form);
        form.addEventListener("submit", (e) => e.preventDefault());
        async function guardarIntegracion() {
          const { token, ...resto } = leerCampos(form, campos);
          const nuevoToken = token || configSifen(ctx).token; // también mueve un token guardado con la versión anterior
          if (nuevoToken) await guardarTokenPuente(ctx, nuevoToken);
          await ctx.guardarConfigGeneral({ sifen: { ...configSifen(ctx), ...resto, token: "" } });
        }
        form.querySelector('[data-accion="guardar"]')?.addEventListener("click", async () => {
          try {
            await guardarIntegracion();
            toast("Integración guardada.");
          } catch (e) {
            toast(e, "error");
          }
        });
        form.querySelector('[data-accion="probar"]')?.addEventListener("click", async () => {
          const res = form.querySelector("[data-res]");
          res.innerHTML = cargando("Probando…");
          try {
            await guardarIntegracion();
            const r = await puenteSifen.estado(ctx);
            res.innerHTML = `<div class="alerta alerta-ok">${icon("check")}<span>Puente en línea · ambiente ${esc(r.ambiente || "")} · ${esc((r.empresas || []).length)} empresa(s) con certificado configurado.</span></div>`;
          } catch (e) {
            res.innerHTML = `<div class="alerta alerta-error">${icon("alert")}<span>${esc(e.message)}</span></div>`;
          }
        });
      },

      async usuarios() {
        if (ctx.db.modo === "local") {
          zona.innerHTML = `<div class="card"><div class="alerta alerta-info">${icon("info")}<span>En modo local no hay control de acceso: los datos sólo existen en este navegador. Conectá Firebase en “Datos y respaldo” para trabajar en la nube con usuarios y permisos.</span></div></div>`;
          return;
        }
        const admin = ctx.puede("usuarios");
        let accesos = [];
        try {
          accesos = admin ? await ctx.db.listar("accesos", { fresco: true }) : [ctx.estado.miAcceso].filter(Boolean);
        } catch (e) {
          accesos = [];
        }
        const legado = ctx.estado.acceso || {};
        const sinFicha = [...new Set([...(legado.emails || []), ...(legado.admins || [])].map((x) => String(x).toLowerCase()))].filter((m) => !accesos.some((a) => a.id === m));
        const roles = ctx.estado.roles;
        const nombreEmpresa = (id) => (id === "*" ? "Todas" : ctx.estado.empresas.find((e) => e.id === id)?.nombre || id);
        zona.innerHTML = `
          <div class="card">
            <div class="card-cabecera"><div><h3 class="card-titulo">Usuarios con acceso</h3><p class="ayuda">Cada persona entra con su cuenta de Google. El rol define qué puede hacer y la lista de empresas, a cuáles accede. Las reglas de Firestore aplican lo mismo del lado del servidor.</p></div>
              ${admin ? `<div class="fila-botones">${sinFicha.length ? boton(`Migrar lista anterior (${sinFicha.length})`, { icono: "refresh", accion: "migrar" }) : ""}${boton("Agregar usuario", { icono: "plus", clase: "btn-primario", accion: "nuevo" })}</div>` : ""}</div>
            <div data-tabla></div>
          </div>
          <div class="card">
            <div class="card-cabecera"><div><h3 class="card-titulo">Roles y permisos</h3><p class="ayuda">Marcá qué puede hacer cada rol. El administrador siempre puede todo. Borrar definitivamente debería quedar sólo para administradores.</p></div>${admin ? boton("Guardar roles", { icono: "check", clase: "btn-primario", accion: "roles" }) : ""}</div>
            <div class="tabla-scroll"><table class="tabla tabla-compacta matriz-permisos"><thead><tr><th>Permiso</th>${Object.entries(roles).map(([k, r]) => `<th title="${esc(r.descripcion || "")}">${esc(r.nombre)}</th>`).join("")}</tr></thead><tbody>
              ${PERMISOS.map((p) => `<tr><td>${esc(p.nombre)}</td>${Object.keys(roles).map((k) => `<td class="centrado"><input type="checkbox" data-perm="${k}:${p.id}" ${k === "admin" || roles[k].permisos?.[p.id] ? "checked" : ""} ${k === "admin" || !admin ? "disabled" : ""}></td>`).join("")}</tr>`).join("")}
            </tbody></table></div>
          </div>`;
        renderTabla(zona.querySelector("[data-tabla]"), {
          columnas: [
            { titulo: "Correo", campo: "id", formato: (v, a) => `<span class="celda-doble"><strong>${esc(a.nombre || v)}</strong><span>${esc(v)}</span></span>` },
            { titulo: "Rol", campo: "rol", formato: (v) => insignia(roles[v]?.nombre || v, v === "admin" ? "acento" : v === "consulta" ? "neutro" : "info") },
            { titulo: "Empresas", valor: (a) => (a.empresas?.length ? a.empresas.map(nombreEmpresa).join(", ") : "Todas") },
            { titulo: "Estado", campo: "activo", formato: (v) => insignia(v === false ? "Desactivado" : "Activo", v === false ? "error" : "ok") },
            { titulo: "Último ingreso", campo: "ultimoIngreso", formato: (v) => (v ? fmtFechaHora(v) : '<span class="ayuda">Nunca</span>') },
          ],
          filas: accesos.sort((a, b) => String(a.id).localeCompare(String(b.id))),
          vacio: "Todavía no hay fichas de usuario. Usá «Migrar lista anterior» o «Agregar usuario».",
          acciones: admin ? [{ icono: "edit", titulo: "Editar", onClick: (a) => editarUsuario(a) }, { icono: "trash", titulo: "Quitar acceso", peligro: true, onClick: (a) => quitarUsuario(a) }] : [],
          alClick: admin ? (a) => editarUsuario(a) : undefined,
        });

        function editarUsuario(a = null) {
          const campos = [
            { nombre: "email", etiqueta: "Correo de Google", tipo: "email", requerido: true, soloLectura: Boolean(a) },
            { nombre: "nombre", etiqueta: "Nombre" },
            { nombre: "rol", etiqueta: "Rol", tipo: "select", requerido: true, opciones: Object.entries(roles).map(([k, r]) => ({ value: k, label: `${r.nombre} · ${r.descripcion || ""}` })) },
            { nombre: "activo", tipo: "checkbox", textoCheck: "Acceso activo", defecto: true },
          ];
          const marcadas = a?.empresas?.length ? a.empresas : ["*"];
          abrirFormulario({
            titulo: a ? "Editar usuario" : "Agregar usuario",
            campos,
            valores: a ? { ...a, email: a.id } : { rol: "operador", activo: true },
            extra: `<div class="campo span-full"><label>Empresas a las que accede</label><div class="lista-checks"><label class="switch switch-chico"><input type="checkbox" data-emp="*" ${marcadas.includes("*") ? "checked" : ""}><span class="switch-pista"></span><span class="switch-texto"><strong>Todas</strong></span></label>${ctx.estado.empresas.map((e) => `<label class="switch switch-chico"><input type="checkbox" data-emp="${esc(e.id)}" ${marcadas.includes(e.id) ? "checked" : ""}><span class="switch-pista"></span><span class="switch-texto">${esc(e.nombre)}</span></label>`).join("")}</div></div>`,
            alGuardar: async (d, form) => {
              const email = String(d.email).trim().toLowerCase();
              if (!email.includes("@")) throw new Error("Correo inválido.");
              const empresas = [...form.querySelectorAll("[data-emp]:checked")].map((x) => x.dataset.emp);
              if (!empresas.length) throw new Error("Elegí al menos una empresa o «Todas».");
              if (email === ctx.usuario.email && (d.rol !== "admin" || !d.activo)) throw new Error("No podés quitarte a vos mismo el rol de administrador.");
              await ctx.db.reemplazarDoc(`accesos/${email}`, { email, nombre: d.nombre || a?.nombre || "", rol: d.rol, activo: d.activo, empresas: empresas.includes("*") ? ["*"] : empresas, ultimoIngreso: a?.ultimoIngreso || "", creadoPor: a?.creadoPor || ctx.usuario.email });
              toast("Usuario guardado.");
              vistas.usuarios();
            },
          });
        }

        async function quitarUsuario(a) {
          if (a.id === ctx.usuario.email) return toast("No podés quitarte el acceso a vos mismo.", "aviso");
          if (!(await confirmar(`¿Quitar el acceso de ${a.id}? Podés volver a agregarlo cuando quieras.`, { peligro: true, textoOk: "Quitar acceso" }))) return;
          await ctx.db.purgar(`accesos`, a.id, a.id);
          // También se quita de la lista anterior para que las reglas no lo sigan dejando pasar.
          if (legado.emails || legado.admins) {
            const doc = { emails: (legado.emails || []).filter((x) => x.toLowerCase() !== a.id), admins: (legado.admins || []).filter((x) => x.toLowerCase() !== a.id) };
            await ctx.db.reemplazarDoc("config/acceso", doc);
            ctx.estado.acceso = doc;
          }
          toast("Acceso quitado.");
          vistas.usuarios();
        }

        zona.querySelector('[data-accion="nuevo"]')?.addEventListener("click", () => editarUsuario());
        zona.querySelector('[data-accion="migrar"]')?.addEventListener("click", async () => {
          const admins = (legado.admins || []).map((x) => x.toLowerCase());
          for (const email of sinFicha) await ctx.db.reemplazarDoc(`accesos/${email}`, { email, nombre: "", rol: admins.includes(email) ? "admin" : "contador", activo: true, empresas: ["*"], ultimoIngreso: "", creadoPor: ctx.usuario.email });
          toast(`Se crearon ${sinFicha.length} fichas de usuario. Ajustá el rol de cada uno.`);
          vistas.usuarios();
        });
        zona.querySelector('[data-accion="roles"]')?.addEventListener("click", async () => {
          const nuevos = {};
          for (const k of Object.keys(roles)) {
            if (k === "admin") continue;
            nuevos[k] = { nombre: roles[k].nombre, descripcion: roles[k].descripcion, permisos: Object.fromEntries(PERMISOS.map((p) => [p.id, zona.querySelector(`[data-perm="${k}:${p.id}"]`).checked])) };
          }
          await ctx.db.reemplazarDoc("config/roles", { roles: nuevos });
          Object.assign(roles, nuevos);
          toast("Permisos de los roles guardados. Se aplican en el próximo ingreso de cada usuario.");
        });
      },

      async apariencia() {
        const a = ctx.estado.apariencia;
        zona.innerHTML = `
          <div class="card form-grid">
            <div class="campo"><label>Tema</label><select data-ap="tema">${opciones([{ value: "auto", label: "Automático (según el sistema)" }, { value: "claro", label: "Claro" }, { value: "oscuro", label: "Oscuro" }], a.tema)}</select></div>
            <div class="campo"><label>Densidad de tablas</label><select data-ap="densidad">${opciones([{ value: "normal", label: "Normal" }, { value: "compacta", label: "Compacta" }, { value: "comoda", label: "Cómoda" }], a.densidad)}</select></div>
            <div class="campo span-2"><label>Nombre de la aplicación</label><input data-ap="nombreApp" value="${esc(a.nombreApp)}"></div>
            <div class="campo span-full"><label>Color de acento</label>
              <div class="muestras">${ACENTOS.map((c) => `<button class="muestra ${c === a.acento ? "activa" : ""}" style="--c:${c}" data-color="${c}" title="${c}"></button>`).join("")}<label class="muestra muestra-libre" title="Elegir otro color"><input type="color" value="${esc(a.acento)}" data-color-libre>${icon("palette")}</label></div>
            </div>
            <p class="span-full ayuda">La apariencia se guarda en este navegador para tu usuario.</p>
          </div>`;
        zona.querySelectorAll("[data-ap]").forEach((i) => i.addEventListener("change", () => ctx.setApariencia({ [i.dataset.ap]: i.value })));
        zona.querySelector('[data-ap="nombreApp"]').addEventListener("input", (e) => ctx.setApariencia({ nombreApp: e.target.value || APP.nombre }));
        const marcar = (c) => zona.querySelectorAll(".muestra").forEach((m) => m.classList.toggle("activa", m.dataset.color === c));
        zona.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { ctx.setApariencia({ acento: b.dataset.color }); marcar(b.dataset.color); }));
        zona.querySelector("[data-color-libre]").addEventListener("input", (e) => { ctx.setApariencia({ acento: e.target.value }); marcar(e.target.value); });
      },

      async datos() {
        const cfgFb = obtenerConfigFirebase();
        zona.innerHTML = `
          <div class="grid-2">
            <div class="card">
              <h3 class="card-titulo">${icon("database")} Copias de seguridad y ambientes</h3>
              <p>Las copias de seguridad (manual y automática nocturna), los ambientes Producción y Sandbox, las integraciones, las imágenes y el cierre automático de sesión se gestionan en <strong>Plataforma</strong> (sólo administradores).</p>
              ${ctx.esAdmin ? `<div class="fila-botones"><a class="btn btn-primario" href="#/plataforma">${icon("layers")}<span>Ir a Plataforma</span></a></div>` : ""}
            </div>
            <div class="card">
              <h3 class="card-titulo">${icon("database")} Conexión</h3>
              <p>Ambiente: ${insignia(NOMBRE_ENTORNO[ENTORNO], ENTORNO === "produccion" ? "ok" : "aviso")} · ${ctx.db.modo === "firebase" ? insignia("Firebase · Firestore", "ok") : insignia("Local (este navegador)", "aviso")}</p>
              ${cfgFb && ctx.db.modo === "firebase" ? `<p class="ayuda">Proyecto: <code>${esc(cfgFb.projectId)}</code>. La conexión es fija para este sitio y no se puede cambiar desde el navegador.</p>` : ""}
              <h3 class="card-titulo mt">${icon("refresh")} Mantenimiento</h3>
              <div class="fila-botones">${boton("Limpiar caché", { icono: "refresh", accion: "cache" })}</div>
              <p class="ayuda">Versión ${APP.version}.</p>
            </div>
          </div>`;
        zona.querySelector('[data-accion="cache"]')?.addEventListener("click", () => { ctx.db.limpiarCache(); toast("Caché limpiada."); });
      },
    };

    async function pintar() {
      contenedor.querySelectorAll(".tab").forEach((t) => t.classList.toggle("activo", t.dataset.tab === pestana));
      zona.innerHTML = cargando();
      try {
        await vistas[pestana]();
      } catch (e) {
        zona.innerHTML = `<div class="card"><div class="alerta alerta-error">${icon("alert")}<span>${esc(e.message)}</span></div></div>`;
      }
    }
    contenedor.querySelectorAll(".tab").forEach((t) =>
      t.addEventListener("click", () => {
        pestana = t.dataset.tab;
        sessionStorage.setItem("p01:config", pestana);
        pintar();
      })
    );
    await pintar();
  },
};
