import { vistaABM, insignia, boton, toast, abrirModal } from "../ui.js";
import { conectarUbicacion } from "../mapas.js";
import { esc, formatearRuc, parseCSV, leerArchivoTexto, calcularDV, toCSV, descargarCSV } from "../utils.js";

export const TIPOS_PERSONA = [
  { value: "proveedor", label: "Proveedor" },
  { value: "cliente", label: "Cliente" },
  { value: "ambos", label: "Cliente y proveedor" },
];

export default {
  async render(contenedor, ctx) {
    const ruta = () => ctx.rutaEmpresa("personas");
    const tiposId = ctx.config.tiposIdentificacion.map((t) => ({ value: t.codigo, label: `${t.codigo} · ${t.nombre}` }));
    vistaABM(contenedor, ctx, {
      titulo: "Clientes y proveedores",
      subtitulo: `Padrón de ${esc(ctx.empresa.nombre)}. El dígito verificador del RUC se calcula automáticamente.`,
      tituloRegistro: "contacto",
      ruta,
      anchoModal: "lg",
      accionesExtra: `${boton("Importar CSV", { icono: "upload", accion: "importar" })}${boton("Exportar", { icono: "download", accion: "exportar" })}`,
      campos: [
        { nombre: "tipoIdentificacion", etiqueta: "Tipo de identificación", tipo: "select", opciones: tiposId, defecto: "11", requerido: true },
        { nombre: "ruc", etiqueta: "RUC / Documento", tipo: "ruc", requerido: true, placeholder: "80012345-6" },
        { nombre: "razonSocial", etiqueta: "Razón social / Nombre", requerido: true, ancho: 2, mayusculas: true },
        { nombre: "tipo", etiqueta: "Tipo", tipo: "select", opciones: TIPOS_PERSONA, defecto: "proveedor", requerido: true },
        { nombre: "telefono", etiqueta: "Teléfono" },
        { nombre: "email", etiqueta: "Correo", tipo: "email" },
        { nombre: "ciudad", etiqueta: "Ciudad" },
        { nombre: "direccion", etiqueta: "Dirección", ancho: 2 },
        { nombre: "lat", etiqueta: "Latitud", tipo: "numero", paso: "any", ayuda: "Se completa con «Ubicar en el mapa»." },
        { nombre: "lng", etiqueta: "Longitud", tipo: "numero", paso: "any" },
        { nombre: "contacto", etiqueta: "Persona de contacto" },
        { nombre: "observacion", etiqueta: "Observaciones", tipo: "textarea", ancho: "full" },
        { nombre: "activo", etiqueta: "", tipo: "checkbox", textoCheck: "Activo", defecto: true },
      ],
      alMontarForm: (form) => conectarUbicacion(form, ctx).catch(() => {}),
      ordenar: (a, b) => String(a.razonSocial).localeCompare(String(b.razonSocial), "es"),
      columnas: [
        { titulo: "Razón social", campo: "razonSocial", formato: (v) => `<strong>${esc(v)}</strong>` },
        { titulo: "RUC / Doc.", valor: (f) => (f.tipoIdentificacion === "11" ? formatearRuc(f.ruc, f.dv) : f.ruc) },
        { titulo: "Tipo", campo: "tipo", formato: (v) => insignia(TIPOS_PERSONA.find((t) => t.value === v)?.label || v, v === "cliente" ? "ok" : v === "proveedor" ? "info" : "acento") },
        { titulo: "Teléfono", campo: "telefono" },
        { titulo: "Correo", campo: "email" },
        { titulo: "Estado", valor: (f) => (f.activo === false ? "Inactivo" : "Activo"), formato: (v) => insignia(v, v === "Activo" ? "ok" : "neutro") },
      ],
      normalizarAntes: async (datos, fila, filas) => {
        if (datos.tipoIdentificacion !== "11") datos.dv = null;
        const dup = filas.find((f) => f.ruc === datos.ruc && f.id !== fila?.id);
        if (dup) throw new Error(`Ya existe un contacto con ese documento: ${dup.razonSocial}.`);
        return datos;
      },
      alAccion: async (accion, { recargar, filas }) => {
        if (accion === "exportar") {
          const csv = toCSV(filas(), [
            { campo: "ruc", titulo: "RUC" },
            { campo: "dv", titulo: "DV" },
            { campo: "razonSocial", titulo: "Razón social" },
            { campo: "tipo", titulo: "Tipo" },
            { campo: "telefono", titulo: "Teléfono" },
            { campo: "email", titulo: "Correo" },
            { campo: "ciudad", titulo: "Ciudad" },
            { campo: "direccion", titulo: "Dirección" },
          ]);
          descargarCSV(`personas_${ctx.empresa.ruc}.csv`, csv);
          return;
        }
        if (accion !== "importar") return;
        abrirModal({
          titulo: "Importar clientes y proveedores",
          contenido: `
            <p>Subí un CSV (separado por <code>;</code> o <code>,</code>) con las columnas en este orden:</p>
            <pre class="codigo">RUC;Razón social;Tipo (cliente/proveedor/ambos);Teléfono;Correo</pre>
            <p class="ayuda">La primera fila se ignora si contiene títulos. El DV se calcula solo; los documentos ya cargados se omiten.</p>
            <input type="file" accept=".csv,.txt" id="arch-personas">`,
          acciones: [
            { texto: "Cancelar" },
            {
              texto: "Importar",
              clase: "btn-primario",
              icono: "upload",
              onClick: async ({ cuerpo }) => {
                const archivo = cuerpo.querySelector("#arch-personas").files[0];
                if (!archivo) throw new Error("Elegí un archivo.");
                const filasCsv = parseCSV(await leerArchivoTexto(archivo));
                const existentes = new Set(filas().map((f) => f.ruc));
                const nuevos = [];
                for (const [rucTxt, razon, tipo, telefono, email] of filasCsv) {
                  const ruc = String(rucTxt || "").split("-")[0].replace(/[^0-9A-Za-z]/g, "");
                  if (!ruc || !razon || /ruc/i.test(rucTxt) || existentes.has(ruc)) continue;
                  existentes.add(ruc);
                  const t = String(tipo || "").toLowerCase();
                  nuevos.push({
                    ruc,
                    dv: calcularDV(ruc),
                    tipoIdentificacion: "11",
                    razonSocial: String(razon).trim().toUpperCase(),
                    tipo: ["cliente", "proveedor", "ambos"].includes(t) ? t : "proveedor",
                    telefono: telefono || "",
                    email: email || "",
                    activo: true,
                  });
                }
                if (!nuevos.length) throw new Error("No se encontraron registros nuevos para importar.");
                await ctx.db.guardarLote(ruta(), nuevos);
                toast(`Se importaron ${nuevos.length} contactos.`);
                await recargar();
              },
            },
          ],
        });
      },
    });
  },
};
