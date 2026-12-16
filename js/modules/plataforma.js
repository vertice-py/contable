// Plataforma (sólo administradores): ambientes Producción/Sandbox, copias de seguridad,
// integraciones con otros sistemas, imágenes (tamaño y marca de agua) y cierre automático de sesión.
import { encabezado, boton, toast, confirmar, abrirModal, renderTabla, insignia, icon, cargando, opciones, el } from "../ui.js";
import { esc, descargar, leerArchivoTexto, fmtFechaHora, fmtNum } from "../utils.js";
import { APP, EVENTOS_INTEGRACION, TIPOS_INTEGRACION, IMAGENES_DEFECTO, IA_PROVEEDORES } from "../config.js";
import { ENTORNO, ES_SANDBOX, NOMBRE_ENTORNO, URL_PROMOVER, URL_REPO, URL_RESPALDOS, urlSitio } from "../entorno.js";
import * as plat from "../plataforma.js";
import { listarIntegraciones, validarIntegracion, ejecutar, leerPaquete, importarPaquete } from "../integraciones.js";
import { configImagenes, prepararMarca, procesarImagen, selectorImagen, obtenerImagen, guardarImagen, miniatura } from "../imagen.js";
import { configSesion } from "../sesion.js";

const PESTANAS = [
  { id: "ambiente", texto: "Ambiente", icono: "layers" },
  { id: "copias", texto: "Copias de seguridad", icono: "database" },
  { id: "integraciones", texto: "Integraciones", icono: "link" },
  { id: "imagenes", texto: "Imágenes", icono: "image" },
  { id: "sesion", texto: "Sesión", icono: "clock" },
];

const kb = (b) => `${fmtNum(Math.round((b || 0) / 1024))} KB`;

export default {
  async render(contenedor, ctx) {
    if (!ctx.esAdmin) {
      contenedor.innerHTML = `<div class="card"><p>Sólo un administrador puede usar Plataforma.</p></div>`;
      return;
    }
    let pestana = sessionStorage.getItem("p01:plataforma") || "ambiente";
    contenedor.innerHTML = `
      ${encabezado("Plataforma", `Ambiente actual: ${NOMBRE_ENTORNO[ENTORNO]}. Ambientes, copias de seguridad, integraciones, imágenes y sesión.`)}
      <div class="tabs tabs-scroll">${PESTANAS.map((p) => `<button class="tab" data-tab="${p.id}">${icon(p.icono)}<span>${esc(p.texto)}</span></button>`).join("")}</div>
      <div data-zona></div>`;
    const zona = contenedor.querySelector("[data-zona]");
    const on = (accion, fn) =>
      zona.querySelector(`[data-accion="${accion}"]`)?.addEventListener("click", async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          await fn(b);
        } catch (err) {
          toast(err, "error", 8000);
        } finally {
          b.disabled = false;
        }
      });

    const vistas = {
      // ---------------- Ambiente ----------------
      async ambiente() {
        const [vPrd, vSb] = await Promise.all([plat.versionDe(urlSitio("produccion")), plat.versionDe(urlSitio("sandbox"))]);
        const pendiente = plat.hayCopiaPendiente();
        zona.innerHTML = `
          <div class="grid-2">
            <div class="card">
              <h3 class="card-titulo">${icon("layers")} Ambientes</h3>
              <table class="tabla tabla-compacta">
                <thead><tr><th>Ambiente</th><th>Versión publicada</th><th>Dirección</th></tr></thead>
                <tbody>
                  <tr><td>${insignia("Producción", "ok")}${ENTORNO === "produccion" ? " · actual" : ""}</td><td>${esc(vPrd?.version || "—")}${vPrd?.fecha ? ` <small class="ayuda">${esc(fmtFechaHora(vPrd.fecha))}</small>` : ""}</td><td><a href="${esc(urlSitio("produccion"))}" target="_blank" rel="noopener">Abrir</a></td></tr>
                  <tr><td>${insignia("Sandbox", "aviso")}${ES_SANDBOX ? " · actual" : ""}</td><td>${esc(vSb?.version || "—")}${vSb?.fecha ? ` <small class="ayuda">${esc(fmtFechaHora(vSb.fecha))}</small>` : ""}</td><td><a href="${esc(urlSitio("sandbox"))}" target="_blank" rel="noopener">Abrir</a></td></tr>
                </tbody>
              </table>
              <p class="ayuda">Esta pantalla corre la versión ${esc(APP.version)}. Cada ambiente usa su propio proyecto de Firebase: lo que se hace en Sandbox no toca Producción.</p>
              <h3 class="card-titulo mt">${icon("upload")} Promover código a producción</h3>
              <p>Los cambios nuevos se suben siempre a la rama <strong>sandbox</strong> del repositorio y se prueban en el sandbox. Cuando están bien, la tarea <strong>Promover sandbox a producción</strong> de GitHub une la rama <code>sandbox</code> en <code>main</code> (producción), controla que no haya errores de sintaxis y vuelve a publicar el sitio. Escribís <strong>PROMOVER</strong> para confirmar y presionás <em>Run workflow</em> con tu propia sesión de GitHub; en uno o dos minutos queda publicada. El sistema no guarda ninguna clave de GitHub.</p>
              <div class="fila-botones"><a class="btn btn-primario" href="${esc(URL_PROMOVER)}" target="_blank" rel="noopener">${icon("link")}<span>Abrir «Promover» en GitHub</span></a><a class="btn btn-fantasma" href="${esc(URL_REPO)}/actions" target="_blank" rel="noopener">${icon("list")}<span>Historial de publicaciones</span></a></div>
            </div>
            <div class="card">
              ${ES_SANDBOX ? `
              <h3 class="card-titulo">${icon("download")} Refrescar sandbox con datos de producción</h3>
              <p>Copia la configuración y las empresas elegidas desde Producción. Opcionalmente reemplaza nombres, teléfonos, correos y direcciones por datos ficticios. El token del puente SIFEN nunca se copia y las integraciones quedan desactivadas.</p>
              <p class="ayuda">Plan gratuito de Firebase: ${fmtNum(plat.LIMITES_SPARK.lecturas)} lecturas y ${fmtNum(plat.LIMITES_SPARK.escrituras)} escrituras por día y por proyecto. Antes de copiar se muestra la estimación.</p>
              ${pendiente ? `<div class="alerta alerta-aviso">${icon("alert")}<span>Hay una copia anterior sin terminar: al repetirla con las mismas empresas continúa donde quedó.</span></div>` : ""}
              <div class="fila-botones">${boton("Conectar con producción y elegir empresas", { icono: "database", clase: "btn-primario", accion: "copiar" })}</div>
              <h3 class="card-titulo mt">${icon("upload")} Pasar configuración de sandbox a producción</h3>
              <p>Sólo configuración: parámetros, roles, imágenes (tamaño y marca), plan de cuentas, conceptos, sucursales y centros de costo. <strong>Nunca</strong> comprobantes, asientos, pagos, contadores ni datos de personas. Se muestran las diferencias antes de escribir y queda en la auditoría de producción.</p>
              <div class="fila-botones">${boton("Comparar con producción", { icono: "list", accion: "promover-config" })}</div>`
              : `
              <h3 class="card-titulo">${icon("eye")} Sandbox</h3>
              <p>El sandbox es una copia del sistema con su propia base de datos para probar cambios y versiones nuevas sin riesgo.</p>
              <p>Para copiar datos de producción al sandbox, o para pasar configuración probada a producción, entrá al sandbox:</p>
              <div class="fila-botones"><a class="btn btn-primario" href="${esc(urlSitio("sandbox"))}#/plataforma" target="_blank" rel="noopener">${icon("link")}<span>Abrir Sandbox</span></a></div>`}
            </div>
          </div>`;
        on("copiar", () => dialogoCopia(ctx));
        on("promover-config", () => dialogoPromover(ctx));
      },

      // ---------------- Copias ----------------
      async copias() {
        const restaurable = ES_SANDBOX || ctx.db.modo === "local";
        zona.innerHTML = `
          <div class="grid-2">
            <div class="card">
              <h3 class="card-titulo">${icon("download")} Copia manual</h3>
              <p>Descarga un archivo JSON con los datos (incluye la huella SHA-256 para verificar que no se modificó). Guardalo en un lugar seguro: contiene datos fiscales.</p>
              <div class="fila-botones">${ctx.empresa ? boton("Empresa actual", { icono: "building", accion: "exp-actual" }) : ""}${boton("Todas las empresas", { icono: "database", clase: "btn-primario", accion: "exp-todas" })}</div>
              <div data-huella class="ayuda"></div>
              <h3 class="card-titulo mt">${icon("clock")} Copia automática nocturna</h3>
              <p>Todas las noches una tarea de GitHub lee la base de producción con una cuenta de servicio de <strong>sólo lectura</strong>, cifra la copia y la guarda en el repositorio privado <code>respaldos</code>. La clave para descifrarla la guarda sólo el administrador.</p>
              <div class="fila-botones"><a class="btn btn-secundario" href="${esc(URL_RESPALDOS)}" target="_blank" rel="noopener">${icon("link")}<span>Repositorio de respaldos</span></a><a class="btn btn-fantasma" href="${esc(URL_RESPALDOS)}/actions" target="_blank" rel="noopener">${icon("list")}<span>Últimas ejecuciones</span></a></div>
            </div>
            <div class="card">
              <h3 class="card-titulo">${icon("upload")} Restaurar una copia</h3>
              ${restaurable
                ? `<p>Restaura un archivo de copia en <strong>este ambiente (${esc(NOMBRE_ENTORNO[ENTORNO])})</strong>. Los registros con el mismo identificador se sobrescriben; las integraciones quedan desactivadas.</p>
                   <input type="file" accept=".json" data-arch>
                   <div class="fila-botones">${boton("Restaurar", { icono: "upload", accion: "restaurar" })}</div>`
                : `<p>Por seguridad, en Producción no se restaura directamente. Restaurá la copia en <strong>Sandbox</strong>, revisala y después pasá lo que haga falta.</p>
                   <div class="fila-botones"><a class="btn btn-secundario" href="${esc(urlSitio("sandbox"))}#/plataforma" target="_blank" rel="noopener">${icon("link")}<span>Abrir Sandbox</span></a></div>`}
            </div>
          </div>`;
        const exportar = async (empresas) => {
          toast("Preparando la copia…", "info");
          const { texto, huella, registros } = await plat.armarRespaldo(ctx, empresas);
          const fecha = new Date().toISOString().slice(0, 10);
          descargar(`respaldo_${ENTORNO}_${empresas.length === 1 ? empresas[0].ruc : "todas"}_${fecha}.json`, texto, "application/json");
          zona.querySelector("[data-huella]").innerHTML = `${fmtNum(registros)} registros · ${kb(texto.length)} · SHA-256 <code>${esc(huella)}</code>`;
          toast("Copia descargada.");
        };
        on("exp-actual", () => exportar([ctx.empresa]));
        on("exp-todas", () => exportar(ctx.estado.empresas));
        on("restaurar", async () => {
          const archivo = zona.querySelector("[data-arch]").files[0];
          if (!archivo) throw new Error("Elegí un archivo de copia.");
          const texto = await leerArchivoTexto(archivo);
          const datos = JSON.parse(texto);
          const total = plat.contarRespaldo(datos);
          if (total > plat.LIMITES_SPARK.escrituras) toast(`Atención: ${fmtNum(total)} registros superan las ${fmtNum(plat.LIMITES_SPARK.escrituras)} escrituras diarias del plan gratuito; la restauración puede quedar a medias.`, "aviso", 9000);
          if (!(await confirmar(`Se restaurarán ${fmtNum(total)} registros (copia del ${fmtFechaHora(datos.fecha)}, ambiente ${datos.entorno || "?"}) en ${NOMBRE_ENTORNO[ENTORNO]}. SHA-256 del archivo: ${(await plat.sha256(texto)).slice(0, 16)}…`, { textoOk: "Restaurar" }))) return;
          await plat.restaurarRespaldo(ctx, datos);
          toast("Copia restaurada. Recargando…");
          setTimeout(() => location.reload(), 1200);
        });
      },

      // ---------------- Integraciones ----------------
      async integraciones() {
        const lista = await listarIntegraciones(ctx, { fresco: true });
        zona.innerHTML = `
          <div class="card">
            <div class="card-cabecera"><h3 class="card-titulo">${icon("link")} Conectores configurados</h3><div class="fila-botones">${boton("Nueva integración", { icono: "plus", clase: "btn-primario", accion: "nueva" })}${boton("Registro de ejecuciones", { icono: "list", accion: "log" })}</div></div>
            <div data-tabla></div>
          </div>
          <div class="grid-2">
            <div class="card">
              <h3 class="card-titulo">${icon("upload")} Importar paquete Vértice</h3>
              <p>Facturas emitidas o recibidas exportadas por <strong>Vértice ERP</strong> o <strong>Vértice Alquiler</strong> (archivo <code>.json</code> «paquete Vértice»). Se cargan en la empresa activa${ctx.empresa ? ` (<strong>${esc(ctx.empresa.nombre)}</strong>)` : ""} como compras o ventas; las que ya existen (mismo timbrado y número) se omiten.</p>
              <input type="file" accept=".json" data-paquete>
              <div data-paquete-info class="ayuda"></div>
              <div class="fila-botones">${boton("Importar", { icono: "upload", accion: "importar-paquete" })}</div>
            </div>
            <div class="card">
              <h3 class="card-titulo">${icon("globe")} Catálogo de conectores</h3>
              <ul class="lista-conectores">${TIPOS_INTEGRACION.map((t) => `<li><strong>${esc(t.nombre)}</strong><span>${esc(t.descripcion)}</span></li>`).join("")}</ul>
              <p class="ayuda">SIFEN se configura en Configuración → Integraciones (SIFEN). El archivo RG 90 se descarga desde Reportes. IPS y MTESS no aplican a la contabilidad del estudio.</p>
            </div>
          </div>`;
        const nombreTipo = (id) => TIPOS_INTEGRACION.find((t) => t.id === id)?.nombre || id;
        renderTabla(zona.querySelector("[data-tabla]"), {
          columnas: [
            { titulo: "Nombre", campo: "nombre", formato: (v) => `<strong>${esc(v)}</strong>` },
            { titulo: "Tipo", campo: "tipo", formato: (v) => esc(nombreTipo(v)) },
            { titulo: "Eventos / detalle", valor: (f) => (f.tipo === "maps" ? "Clave de navegador cargada" : f.tipo === "gemini" ? `Modelo ${f.modelo || "gemini-3.5-flash-lite"}` : (f.eventos || []).join(", ")) },
            { titulo: "Estado", valor: (f) => (f.activa === false ? "Inactiva" : "Activa"), formato: (v) => insignia(v, v === "Activa" ? "ok" : "neutro") },
          ],
          filas: lista,
          vacio: "Todavía no hay integraciones. Creá una con «Nueva integración».",
          acciones: [
            { icono: "bolt", titulo: "Probar", onClick: (f) => probar(f) },
            { icono: "edit", titulo: "Editar", onClick: (f) => editar(f) },
            { icono: "trash", titulo: "Eliminar", onClick: async (f) => { if (await confirmar(`¿Eliminar la integración «${f.nombre}»?`, { peligro: true })) { await ctx.db.purgar("integraciones", f.id, f.nombre); toast("Integración eliminada."); vistas.integraciones(); } } },
          ],
        });
        const probar = async (f) => {
          try {
            if (f.tipo === "gemini") {
              const ia = await import("../ai.js");
              const inicio = Date.now();
              const r = await ia.preguntarIA({ proveedor: "firebase", modelo: f.modelo || "gemini-3.5-flash-lite", temperatura: 0, maxTokens: 200 }, [{ rol: "usuario", texto: "Prueba de conexión: en una sola línea, ¿qué tasas de IVA hay en Paraguay?" }]);
              const seg = ((Date.now() - inicio) / 1000).toFixed(1);
              return toast(`Gemini conectado (${ia.ultimoModeloFirebase || "?"}, ${seg} s): ${r.slice(0, 120)}`, "ok", 9000);
            }
            if (f.tipo === "maps") {
              const { cargarGoogleMaps } = await import("../integraciones.js");
              await cargarGoogleMaps(f.clave);
              return toast("Google Maps cargó correctamente con esta clave.");
            }
            const datos = { evento: "manual", fecha: new Date().toISOString(), origen: { sistema: "Vértice Contable", entorno: ENTORNO }, empresa: ctx.empresa ? { id: ctx.empresa.id, ruc: ctx.empresa.ruc, nombre: ctx.empresa.nombre } : null, prueba: true };
            const r = await ejecutar(ctx, f, "manual", datos);
            toast(r.ok ? `Enviado: respuesta ${r.estado}.` : `Falló${r.estado ? ` (${r.estado})` : ""}: ${String(r.detalle).slice(0, 160)}`, r.ok ? "ok" : "error", 8000);
          } catch (e) {
            toast(e, "error", 8000);
          }
        };
        const editar = (f = null) => dialogoIntegracion(ctx, f, () => vistas.integraciones());
        on("nueva", () => editar());
        on("log", () => dialogoLog(ctx));
        let paquete = null;
        zona.querySelector("[data-paquete]").addEventListener("change", async (e) => {
          const info = zona.querySelector("[data-paquete-info]");
          paquete = null;
          const arch = e.target.files[0];
          if (!arch) return (info.textContent = "");
          try {
            const r = await leerPaquete(await leerArchivoTexto(arch));
            paquete = r.paquete;
            info.innerHTML = `${r.integro ? insignia("Huella verificada", "ok") : insignia("La huella NO coincide: el archivo fue modificado", "error")} · Origen: ${esc(paquete.origen?.sistema || "?")} · Empresa ${esc(paquete.empresa?.nombre || "")} (RUC ${esc(paquete.empresa?.ruc || "?")}) · ${fmtNum(paquete.documentos.length)} documento(s) · generado ${esc(fmtFechaHora(paquete.generado))}`;
            if (!r.integro) paquete = null;
          } catch (err) {
            info.textContent = err.message;
          }
        });
        on("importar-paquete", async () => {
          if (!ctx.empresa) throw new Error("Elegí la empresa arriba.");
          if (!paquete) throw new Error("Elegí un paquete válido.");
          if (!(await confirmar(`Se importarán ${paquete.documentos.length} documento(s) en ${ctx.empresa.nombre}.`, { textoOk: "Importar" }))) return;
          const r = await importarPaquete(ctx, paquete);
          toast(`Cargados: ${r.cargados}. Omitidos por duplicados: ${r.duplicados.length}.${r.errores.length ? ` Con error: ${r.errores.join("; ")}` : ""}`, r.errores.length ? "aviso" : "ok", 10000);
        });
      },

      // ---------------- Imágenes ----------------
      async imagenes() {
        const cfg = await configImagenes(ctx.db);
        const m = cfg.marcaAgua;
        zona.innerHTML = `
          <div class="grid-2">
            <div class="card">
              <h3 class="card-titulo">${icon("image")} Tamaño y calidad</h3>
              <p>Las fotos (por ejemplo, la imagen de un comprobante leído con IA) se achican y se convierten a WebP antes de guardarse: quedan livianas (máximo 600 KB) y se guardan como texto en la base, sin servicios extra.</p>
              <div class="form-grid">
                <div class="campo"><label>Lado mayor máximo (px)</label><input type="number" min="400" max="4000" step="100" data-c="maxLado" value="${esc(cfg.maxLado)}"></div>
                <div class="campo"><label>Calidad (0,4 a 0,95)</label><input type="number" min="0.4" max="0.95" step="0.01" data-c="calidad" value="${esc(cfg.calidad)}"></div>
                <div class="campo span-full campo-check"><label class="switch"><input type="checkbox" data-c="guardarOriginal" ${cfg.guardarOriginal ? "checked" : ""}><span class="switch-pista"></span><span class="switch-texto">Guardar también la imagen sin marca de agua (ocupa el doble; permite reprocesar)</span></label></div>
              </div>
              <h3 class="card-titulo mt">${icon("pen")} Marca de agua</h3>
              <div class="form-grid">
                <div class="campo span-full campo-check"><label class="switch"><input type="checkbox" data-m="activa" ${m.activa ? "checked" : ""}><span class="switch-pista"></span><span class="switch-texto">Poner marca de agua en las fotos</span></label></div>
                <div class="campo"><label>Tipo</label><select data-m="tipo">${opciones([{ value: "texto", label: "Texto" }, { value: "logo", label: "Logo" }], m.tipo)}</select></div>
                <div class="campo"><label>Posición</label><select data-m="posicion">${opciones([{ value: "abajo-derecha", label: "Abajo a la derecha" }, { value: "centro", label: "Centro" }, { value: "mosaico", label: "Mosaico (toda la imagen)" }], m.posicion)}</select></div>
                <div class="campo span-2"><label>Texto</label><input data-m="texto" value="${esc(m.texto)}" placeholder="Ej.: Estudio Contable · uso interno"></div>
                <div class="campo"><label>Opacidad (0,05 a 1)</label><input type="number" min="0.05" max="1" step="0.05" data-m="opacidad" value="${esc(m.opacidad)}"></div>
                <div class="campo"><label>Tamaño (fracción del ancho, 0,05 a 0,9)</label><input type="number" min="0.05" max="0.9" step="0.01" data-m="tamano" value="${esc(m.tamano)}"></div>
                <div class="span-full" data-logo></div>
              </div>
              <p class="ayuda">Logos, firmas y pies de página nunca llevan marca de agua.</p>
              <div class="fila-botones">${boton("Guardar", { icono: "check", clase: "btn-primario", accion: "guardar-img" })}</div>
            </div>
            <div class="card">
              <h3 class="card-titulo">${icon("eye")} Vista previa</h3>
              <p>Elegí una foto de prueba para ver cómo queda con la configuración actual (no se guarda).</p>
              <input type="file" accept="image/*" data-prueba>
              <div class="vista-previa-imagen" data-previa><span class="ayuda">Sin imagen de prueba.</span></div>
            </div>
          </div>
          <div class="card">
            <div class="card-cabecera"><h3 class="card-titulo">${icon("list")} Galería</h3><div class="fila-botones">${boton("Reprocesar con la marca actual", { icono: "refresh", accion: "reprocesar", titulo: "Sólo las fotos que tienen guardado el original sin marca" })}</div></div>
            <div data-galeria>${cargando()}</div>
          </div>`;
        let logoId = m.logoId || "";
        await selectorImagen(zona.querySelector("[data-logo]"), { db: ctx.db, id: logoId, tipo: "marca", titulo: "Logo para la marca de agua", ayuda: "Se usa si el tipo es «Logo». Conviene PNG con fondo transparente.", alCambiar: (id) => (logoId = id) });
        const leer = () => {
          const v = (sel) => zona.querySelector(sel);
          return {
            maxLado: Number(v('[data-c="maxLado"]').value) || IMAGENES_DEFECTO.maxLado,
            calidad: Math.min(0.95, Math.max(0.4, Number(v('[data-c="calidad"]').value) || IMAGENES_DEFECTO.calidad)),
            guardarOriginal: v('[data-c="guardarOriginal"]').checked,
            marcaAgua: {
              activa: v('[data-m="activa"]').checked,
              tipo: v('[data-m="tipo"]').value,
              posicion: v('[data-m="posicion"]').value,
              texto: v('[data-m="texto"]').value.trim(),
              opacidad: Number(v('[data-m="opacidad"]').value) || 0.35,
              tamano: Number(v('[data-m="tamano"]').value) || 0.35,
              logoId,
            },
          };
        };
        let archivoPrueba = null;
        const previa = async () => {
          const div = zona.querySelector("[data-previa]");
          if (!archivoPrueba) return;
          try {
            const c = leer();
            const marca = await prepararMarca(ctx.db, c);
            const r = await procesarImagen(archivoPrueba, { maxLado: c.maxLado, calidad: c.calidad, marca });
            div.innerHTML = `<img src="${esc(r.dataUrl)}" alt="Vista previa"><small class="ayuda">${esc(r.formato.toUpperCase())} · ${r.ancho}×${r.alto} · ${kb(r.bytes)} (original ${kb(archivoPrueba.size)})</small>`;
          } catch (e) {
            div.innerHTML = `<span class="texto-error">${esc(e.message || e)}</span>`;
          }
        };
        zona.querySelector("[data-prueba]").addEventListener("change", (e) => {
          archivoPrueba = e.target.files[0] || null;
          previa();
        });
        zona.querySelectorAll("[data-m],[data-c]").forEach((x) => x.addEventListener("change", previa));
        on("guardar-img", async () => {
          const c = leer();
          if (c.marcaAgua.activa && c.marcaAgua.tipo === "texto" && !c.marcaAgua.texto) throw new Error("Escribí el texto de la marca de agua.");
          if (c.marcaAgua.activa && c.marcaAgua.tipo === "logo" && !c.marcaAgua.logoId) throw new Error("Subí el logo para la marca de agua.");
          await ctx.db.escribirDoc("config/imagenes", c);
          toast("Configuración de imágenes guardada.");
        });
        // Galería (sólo miniaturas: no descarga las imágenes grandes)
        const minis = await ctx.db.listar("imagenesMini", { fresco: true }).catch(() => []);
        const total = minis.reduce((n, x) => n + (x.bytes || 0), 0);
        zona.querySelector("[data-galeria]").innerHTML = minis.length
          ? `<p class="ayuda">${fmtNum(minis.length)} imagen(es) · ${kb(total)} en total.</p><div class="galeria">${minis
              .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
              .map((x) => `<figure class="galeria-item" data-id="${esc(x.id)}">${x.miniatura ? `<img src="${esc(x.miniatura)}" alt="" loading="lazy">` : `<span class="ayuda">${icon("image")}</span>`}<figcaption>${esc(x.tipo || "imagen")} · ${kb(x.bytes)}${x.conOriginal ? " · con original" : ""}</figcaption></figure>`)
              .join("")}</div>`
          : `<p class="ayuda">Todavía no hay imágenes nuevas. (Las imágenes anteriores a esta versión no aparecen en la galería.)</p>`;
        zona.querySelectorAll(".galeria-item").forEach((f) =>
          f.addEventListener("click", async () => {
            const url = await obtenerImagen(ctx.db, f.dataset.id);
            if (url) abrirModal({ titulo: "Imagen", ancho: "lg", contenido: `<div class="vista-previa-imagen"><img src="${esc(url)}" alt=""></div>` });
          })
        );
        on("reprocesar", async () => {
          const conOriginal = minis.filter((x) => x.conOriginal);
          if (!conOriginal.length) throw new Error("No hay fotos con el original guardado (activá «Guardar también la imagen sin marca de agua»).");
          if (!(await confirmar(`Se volverán a generar ${conOriginal.length} foto(s) con la configuración actual.`))) return;
          const c = await configImagenes(ctx.db);
          const marca = await prepararMarca(ctx.db, c);
          let n = 0;
          for (const x of conOriginal) {
            const original = await obtenerImagen(ctx.db, `${x.id}_orig`);
            if (!original) continue;
            const blob = await (await fetch(original)).blob();
            const r = await procesarImagen(blob, { maxLado: c.maxLado, calidad: c.calidad, marca });
            await guardarImagen(ctx.db, r, { tipo: x.tipo, nombre: x.nombre, idAnterior: x.id });
            await ctx.db.guardar("imagenesMini", { miniatura: await miniatura(r.dataUrl), ancho: r.ancho, alto: r.alto, bytes: r.bytes }, x.id);
            n++;
          }
          toast(`${n} foto(s) reprocesadas.`);
          vistas.imagenes();
        });
      },

      // ---------------- Sesión ----------------
      async sesion() {
        const c = configSesion(ctx.config);
        zona.innerHTML = `
          <div class="card">
            <h3 class="card-titulo">${icon("clock")} Cierre automático de sesión</h3>
            <p>Protege los datos si alguien deja la computadora abierta. Antes de cerrar se muestra un aviso con «Seguir conectado». Al cerrarse se borran los datos guardados en ese navegador, y se cierra en todas las pestañas a la vez.</p>
            <div class="form-grid">
              <div class="campo"><label>Minutos sin actividad</label><input type="number" min="1" max="1440" data-s="inactividadMin" value="${esc(c.inactividadMin)}"></div>
              <div class="campo"><label>Aviso previo (segundos)</label><input type="number" min="10" max="600" data-s="avisoSeg" value="${esc(c.avisoSeg)}"></div>
              <div class="campo"><label>Duración máxima de una sesión (horas)</label><input type="number" min="1" max="168" data-s="maximaHoras" value="${esc(c.maximaHoras)}"></div>
            </div>
            <p class="ayuda">Rige para todos los usuarios desde su próximo ingreso (o al recargar la página).</p>
            <div class="fila-botones">${boton("Guardar", { icono: "check", clase: "btn-primario", accion: "guardar-sesion" })}</div>
          </div>`;
        on("guardar-sesion", async () => {
          const v = (k) => Number(zona.querySelector(`[data-s="${k}"]`).value);
          const nueva = configSesion({ sesion: { inactividadMin: v("inactividadMin"), avisoSeg: v("avisoSeg"), maximaHoras: v("maximaHoras") } });
          await ctx.guardarConfigGeneral({ sesion: nueva });
          toast("Configuración de sesión guardada.");
        });
      },
    };

    async function pintar() {
      contenedor.querySelectorAll(".tab").forEach((t) => t.classList.toggle("activo", t.dataset.tab === pestana));
      zona.innerHTML = cargando();
      try {
        await (vistas[pestana] || vistas.ambiente)();
      } catch (e) {
        zona.innerHTML = `<div class="card"><div class="alerta alerta-error">${icon("alert")}<span>${esc(e.message || e)}</span></div></div>`;
      }
    }
    contenedor.querySelectorAll(".tab").forEach((t) =>
      t.addEventListener("click", () => {
        pestana = t.dataset.tab;
        sessionStorage.setItem("p01:plataforma", pestana);
        pintar();
      })
    );
    await pintar();
  },
};

// ---------- Diálogos ----------
async function dialogoCopia(ctx) {
  toast("Iniciá sesión con Google en el proyecto de PRODUCCIÓN (ventana emergente).", "info", 6000);
  const conn = await plat.conectarProduccion();
  const empresas = await plat.empresasDe(conn);
  abrirModal({
    titulo: "Copiar producción → sandbox",
    ancho: "lg",
    contenido: `
      <p>Conectado a producción como <strong>${esc(conn.usuario?.email || "")}</strong>. Elegí qué empresas copiar.</p>
      <div class="lista-check">${empresas.map((e) => `<label class="check"><input type="checkbox" value="${esc(e.id)}" checked> ${esc(e.nombre)} <small class="ayuda">${esc(e.ruc || "")}</small></label>`).join("") || "<p>No hay empresas en producción.</p>"}</div>
      <label class="switch"><input type="checkbox" data-anon checked><span class="switch-pista"></span><span class="switch-texto">Anonimizar datos personales (nombres, teléfonos, correos, direcciones; las firmas no se copian)</span></label>
      <label class="switch"><input type="checkbox" data-aud><span class="switch-pista"></span><span class="switch-texto">Copiar también la auditoría (más lecturas y escrituras)</span></label>
      <div data-estimacion class="ayuda"></div>
      <div data-progreso></div>`,
    acciones: [
      { texto: "Cerrar" },
      {
        texto: "Estimar",
        icono: "chart",
        cierra: false,
        onClick: async ({ cuerpo }) => {
          const ids = [...cuerpo.querySelectorAll(".lista-check input:checked")].map((x) => x.value);
          cuerpo.querySelector("[data-estimacion]").innerHTML = cargando("Contando registros…");
          const est = await plat.estimarCopia(conn, ids, { conAuditoria: cuerpo.querySelector("[data-aud]").checked });
          const excede = est.lecturas > plat.LIMITES_SPARK.lecturas || est.escrituras > plat.LIMITES_SPARK.escrituras;
          cuerpo.querySelector("[data-estimacion]").innerHTML = `Se leerán ~${fmtNum(est.lecturas)} documentos en producción y se escribirán ~${fmtNum(est.escrituras)} en sandbox. ${excede ? `<strong class="texto-error">Supera el límite diario del plan gratuito: se cortará y podrás continuar mañana.</strong>` : "Dentro del límite diario."}`;
          return false;
        },
      },
      {
        texto: "Copiar",
        clase: "btn-primario",
        icono: "download",
        cierra: false,
        onClick: async ({ cuerpo }) => {
          const ids = [...cuerpo.querySelectorAll(".lista-check input:checked")].map((x) => x.value);
          if (!ids.length) throw new Error("Elegí al menos una empresa.");
          if (!(await confirmar("Los datos de sandbox de esas empresas se sobrescriben con los de producción.", { textoOk: "Copiar" }))) return false;
          const prog = cuerpo.querySelector("[data-progreso]");
          const r = await plat.copiarProduccionASandbox(ctx, conn, ids, {
            anonimizar: cuerpo.querySelector("[data-anon]").checked,
            conAuditoria: cuerpo.querySelector("[data-aud]").checked,
            alProgreso: (p) => (prog.innerHTML = `<progress class="progreso" max="${p.total}" value="${p.paso}"></progress><small class="ayuda">${esc(p.ruta)} · ${fmtNum(p.lecturas)} lecturas · ${fmtNum(p.escrituras)} escrituras</small>`),
          });
          toast(`Copia terminada: ${fmtNum(r.escrituras)} registros. Recargando…`, "ok", 6000);
          setTimeout(() => location.reload(), 1500);
        },
      },
    ],
  });
}

async function dialogoPromover(ctx) {
  toast("Iniciá sesión con Google en el proyecto de PRODUCCIÓN (ventana emergente).", "info", 6000);
  const conn = await plat.conectarProduccion();
  const cambios = await plat.diferenciasConfiguracion(ctx, conn);
  if (!cambios.length) return toast("La configuración de sandbox es igual a la de producción.", "ok");
  abrirModal({
    titulo: "Pasar configuración a producción",
    ancho: "lg",
    contenido: `
      <p>Conectado a producción como <strong>${esc(conn.usuario?.email || "")}</strong>. Estas son las diferencias; marcá las que querés pasar.</p>
      <div class="lista-check">${cambios.map((c, i) => `<label class="check"><input type="checkbox" value="${i}" checked> ${insignia(c.tipo, c.tipo === "nuevo" ? "ok" : "info")} <code>${esc(c.ruta)}</code>${c.empresa ? ` <small class="ayuda">${esc(c.empresa)}</small>` : ""}</label>`).join("")}</div>`,
    acciones: [
      { texto: "Cancelar" },
      {
        texto: "Pasar a producción",
        clase: "btn-primario",
        icono: "upload",
        onClick: async ({ cuerpo }) => {
          const elegidos = [...cuerpo.querySelectorAll("input:checked")].map((x) => cambios[Number(x.value)]);
          if (!elegidos.length) throw new Error("No elegiste ningún cambio.");
          if (!(await confirmar(`Se escribirán ${elegidos.length} documento(s) de configuración en PRODUCCIÓN.`, { textoOk: "Confirmar", peligro: true }))) return false;
          const r = await plat.promoverConfiguracion(ctx, conn, elegidos);
          toast(`Listo: ${r.escritos} cambio(s) aplicados en producción.`, "ok", 7000);
        },
      },
    ],
  });
}

function dialogoIntegracion(ctx, fila, alGuardar) {
  const f = fila || { tipo: "webhook", activa: true, metodo: "POST", eventos: [], cabeceras: [] };
  const cuerpo = el(`<form class="form-grid" novalidate>
      <div class="campo span-2"><label>Nombre *</label><input name="nombre" value="${esc(f.nombre || "")}" placeholder="Ej.: Avisar al ERP de cada venta"></div>
      <div class="campo"><label>Tipo</label><select name="tipo" ${fila ? "disabled" : ""}>${opciones(TIPOS_INTEGRACION.filter((t) => ["webhook", "puente", "maps", "gemini"].includes(t.id)).map((t) => ({ value: t.id, label: t.nombre })), f.tipo)}</select></div>
      <div class="campo campo-check"><label class="switch"><input type="checkbox" name="activa" ${f.activa !== false ? "checked" : ""}><span class="switch-pista"></span><span class="switch-texto">Activa</span></label></div>
      <div class="span-full" data-por-tipo></div>
    </form>`);
  const pintarTipo = () => {
    const tipo = cuerpo.querySelector('[name="tipo"]').value;
    const z = cuerpo.querySelector("[data-por-tipo]");
    if (tipo === "maps") {
      z.innerHTML = `<div class="form-grid">
        <div class="campo span-full"><label>Clave de navegador de Google Maps *</label><input name="clave" value="${esc(f.clave || "")}" placeholder="AIza…" autocomplete="off"></div>
        <div class="span-full alerta alerta-info">${icon("shield")}<span>Esta clave queda visible en el navegador (así funciona Google Maps). <strong>Restringila</strong> en Google Cloud → Credenciales: <em>Restricción de aplicaciones</em> = sitios web <code>https://vertice-py.github.io/*</code>, y <em>Restricción de API</em> = sólo «Maps JavaScript API» y «Geocoding API». Así nadie puede usarla desde otro sitio.</span></div></div>`;
    } else if (tipo === "gemini") {
      z.innerHTML = `<div class="form-grid">
        <div class="campo"><label>Modelo</label><select name="modelo">${opciones(IA_PROVEEDORES.firebase.modelos.map((m) => ({ value: m, label: m })), f.modelo || "gemini-3.5-flash-lite")}</select></div>
        <div class="span-full alerta alerta-info">${icon("sparkles")}<span>Gemini vía Firebase AI Logic: no se guarda ninguna clave en el sistema. Para usarlo en el asistente y la lectura de comprobantes elegí «Gemini vía Firebase» en Configuración → Inteligencia artificial. Requiere habilitar una vez <em>AI Logic → Gemini Developer API</em> en la consola de Firebase.</span></div></div>`;
    } else {
      z.innerHTML = `<div class="form-grid">
        <div class="campo span-2"><label>URL *</label><input name="url" value="${esc(f.url || "")}" placeholder="https://…"></div>
        <div class="campo"><label>Método</label><select name="metodo">${opciones(["POST", "PUT", "PATCH", "GET"].map((m) => ({ value: m, label: m })), f.metodo || "POST")}</select></div>
        <div class="campo span-full"><label>Eventos que la disparan</label><div class="lista-check">${EVENTOS_INTEGRACION.map((e) => `<label class="check"><input type="checkbox" name="evento" value="${e.id}" ${(f.eventos || []).includes(e.id) ? "checked" : ""}> ${esc(e.nombre)} <code>${e.id}</code></label>`).join("")}</div></div>
        <div class="campo span-full"><label>Empresas (vacío = todas)</label><div class="lista-check">${ctx.estado.empresas.map((e) => `<label class="check"><input type="checkbox" name="empresa" value="${esc(e.id)}" ${(f.empresas || []).includes(e.id) ? "checked" : ""}> ${esc(e.nombre)}</label>`).join("")}</div></div>
        <div class="campo span-full"><label>Cabeceras (una por línea, «Nombre: valor»)</label><textarea name="cabeceras" rows="3" placeholder="X-Origen: contable">${esc((f.cabeceras || []).map((c) => `${c.nombre}: ${c.valor}`).join("\n"))}</textarea><small class="ayuda">${tipo === "puente" ? "Las claves secretas NO van aquí: se cargan en el config.json del puente (proxySecretos)." : "Sin claves ni tokens: si el destino exige una clave, usá el tipo «HTTP vía puente local»."}</small></div>
        <div class="campo span-full"><label>Cuerpo (JSON; vacío = el evento completo)</label><textarea name="plantilla" rows="5" class="mono" placeholder='{ "ruc": {{empresa.ruc}}, "numero": {{datos.numeroComprobante}}, "total": {{datos.total}} }'>${esc(f.plantilla || "")}</textarea><small class="ayuda">Variables: {{evento}}, {{fecha}}, {{empresa.ruc}}, {{empresa.nombre}}, {{registro.id}}, {{datos.campo}} (por ejemplo {{datos.total}}).</small></div></div>`;
    }
  };
  cuerpo.querySelector('[name="tipo"]').addEventListener("change", pintarTipo);
  pintarTipo();
  abrirModal({
    titulo: fila ? "Editar integración" : "Nueva integración",
    ancho: "lg",
    contenido: cuerpo,
    acciones: [
      { texto: "Cancelar" },
      {
        texto: "Guardar",
        clase: "btn-primario",
        icono: "check",
        onClick: async () => {
          const q = (n) => cuerpo.querySelector(`[name="${n}"]`);
          const tipo = q("tipo").value;
          const datos = { nombre: q("nombre").value.trim(), tipo, activa: q("activa").checked };
          if (tipo === "maps") datos.clave = q("clave").value.trim();
          else if (tipo === "gemini") datos.modelo = q("modelo").value;
          else {
            datos.url = q("url").value.trim();
            datos.metodo = q("metodo").value;
            datos.eventos = [...cuerpo.querySelectorAll('[name="evento"]:checked')].map((x) => x.value);
            datos.empresas = [...cuerpo.querySelectorAll('[name="empresa"]:checked')].map((x) => x.value);
            datos.cabeceras = q("cabeceras").value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ nombre: l.split(":")[0].trim(), valor: l.split(":").slice(1).join(":").trim() }));
            datos.plantilla = q("plantilla").value.trim();
          }
          validarIntegracion(datos);
          await ctx.db.guardar("integraciones", datos, fila?.id || null);
          toast("Integración guardada.");
          alGuardar?.();
        },
      },
    ],
  });
}

async function dialogoLog(ctx) {
  const lista = (await ctx.db.listar("integracionesLog", { fresco: true }).catch(() => [])).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 100);
  const cont = el(`<div></div>`);
  renderTabla(cont, {
    columnas: [
      { titulo: "Fecha", campo: "fecha", formato: (v) => esc(fmtFechaHora(v)) },
      { titulo: "Integración", campo: "integracion" },
      { titulo: "Evento", campo: "evento" },
      { titulo: "Resultado", valor: (f) => (f.ok ? `OK ${f.estado || ""}` : `Error ${f.estado || ""}`), formato: (v) => insignia(v, v.startsWith("OK") ? "ok" : "error") },
      { titulo: "Usuario", campo: "usuario" },
      { titulo: "Detalle", campo: "detalle", formato: (v) => `<small>${esc(String(v || "").slice(0, 120))}</small>` },
    ],
    filas: lista,
    vacio: "Sin ejecuciones registradas.",
    porPagina: 25,
  });
  abrirModal({ titulo: "Registro de ejecuciones (últimas 100)", ancho: "xl", contenido: cont });
}
