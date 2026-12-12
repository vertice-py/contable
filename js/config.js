export const APP = {
  nombre: "Contable PY",
  version: "1.3.0",
  prefijoStorage: "p01",
};

export const COLECCIONES_EMPRESA = [
  "personas",
  "timbrados",
  "comprobantes",
  "cuentas",
  "asientos",
  "pagos",
  "bienes",
  "conceptos",
  "sucursales",
  "centros",
  "auditoria",
];

export const TIPOS_COMPROBANTE = [
  { codigo: "FACTURA", nombre: "Factura", codigoSet: "109", operacion: "ambos", signo: 1, activo: true },
  { codigo: "NOTA_CREDITO", nombre: "Nota de crédito", codigoSet: "110", operacion: "ambos", signo: -1, activo: true },
  { codigo: "NOTA_DEBITO", nombre: "Nota de débito", codigoSet: "111", operacion: "ambos", signo: 1, activo: true },
  { codigo: "AUTOFACTURA", nombre: "Autofactura", codigoSet: "101", operacion: "compra", signo: 1, activo: true },
  { codigo: "BOLETA_VENTA", nombre: "Boleta de venta", codigoSet: "103", operacion: "ambos", signo: 1, activo: true },
  { codigo: "BOLETA_RESIMPLE", nombre: "Boleta Resimple", codigoSet: "104", operacion: "compra", signo: 1, activo: true },
  { codigo: "DESPACHO", nombre: "Despacho de importación", codigoSet: "107", operacion: "compra", signo: 1, activo: true },
  { codigo: "TICKET", nombre: "Ticket máquina registradora", codigoSet: "112", operacion: "ambos", signo: 1, activo: true },
];

export const TIPOS_IDENTIFICACION = [
  { codigo: "11", nombre: "RUC" },
  { codigo: "12", nombre: "Cédula de identidad" },
  { codigo: "13", nombre: "Pasaporte" },
  { codigo: "14", nombre: "Cédula de extranjero" },
  { codigo: "15", nombre: "Sin nombre" },
  { codigo: "16", nombre: "Diplomático" },
  { codigo: "17", nombre: "Identificación tributaria" },
];

export const MONEDAS = [
  { codigo: "PYG", nombre: "Guaraní", simbolo: "Gs.", decimales: 0 },
  { codigo: "USD", nombre: "Dólar estadounidense", simbolo: "US$", decimales: 2 },
  { codigo: "BRL", nombre: "Real brasileño", simbolo: "R$", decimales: 2 },
  { codigo: "ARS", nombre: "Peso argentino", simbolo: "AR$", decimales: 2 },
  { codigo: "EUR", nombre: "Euro", simbolo: "€", decimales: 2 },
];

export const IMPUESTOS = { tasaGeneral: 10, tasaReducida: 5 };

export const RG90_COLUMNAS = [
  { campo: "tipoRegistro", titulo: "Tipo de registro" },
  { campo: "tipoIdentificacion", titulo: "Tipo de identificación" },
  { campo: "numeroIdentificacion", titulo: "Número de identificación" },
  { campo: "razonSocial", titulo: "Nombre o razón social" },
  { campo: "codigoComprobante", titulo: "Tipo de comprobante" },
  { campo: "fecha", titulo: "Fecha de emisión" },
  { campo: "timbrado", titulo: "Número de timbrado" },
  { campo: "numeroComprobante", titulo: "Número de comprobante" },
  { campo: "monto10", titulo: "Monto gravado 10% (IVA incluido)" },
  { campo: "monto5", titulo: "Monto gravado 5% (IVA incluido)" },
  { campo: "exenta", titulo: "Monto no gravado o exento" },
  { campo: "total", titulo: "Monto total del comprobante" },
  { campo: "condicion", titulo: "Condición de venta" },
  { campo: "monedaExtranjera", titulo: "Operación en moneda extranjera" },
  { campo: "imputaIVA", titulo: "Imputa al IVA" },
  { campo: "imputaIRE", titulo: "Imputa al IRE" },
  { campo: "imputaIRP", titulo: "Imputa al IRP-RSP" },
  { campo: "noImputa", titulo: "No imputa" },
  { campo: "comprobanteAsociado", titulo: "Número comprobante asociado" },
  { campo: "timbradoAsociado", titulo: "Timbrado comprobante asociado" },
];

export const CONFIG_GENERAL_DEFECTO = {
  tiposComprobante: TIPOS_COMPROBANTE,
  tiposIdentificacion: TIPOS_IDENTIFICACION,
  monedas: MONEDAS,
  impuestos: IMPUESTOS,
  rg90: {
    separador: ";",
    encabezado: false,
    comprimirZip: true,
    nombreArchivo: "{RUC}_REG_{MM}{AAAA}_V0001",
    codigoVenta: "1",
    codigoCompra: "2",
    codigoContado: "1",
    codigoCredito: "2",
    columnas: RG90_COLUMNAS,
  },
  coeficientesRevaluo: [],
};

export const PARAMETROS_DEFECTO = {
  monedaBase: "PYG",
  decimales: 0,
  asientoAutomatico: true,
  auditoria: true,
  diasAvisoTimbrado: 30,
  prorrateoPrimerAnio: false,
  prefijos: { activo: "1", pasivo: "2", patrimonio: "3", ingresos: "4", egresos: "5" },
  cuentas: {
    caja: "1.1.1.01",
    banco: "1.1.1.02",
    clientes: "1.1.2.01",
    proveedores: "2.1.1.01",
    ivaCredito10: "1.1.3.01",
    ivaCredito5: "1.1.3.02",
    ivaDebito10: "2.1.2.01",
    ivaDebito5: "2.1.2.02",
    ventas10: "4.1.01",
    ventas5: "4.1.02",
    ventasExentas: "4.1.03",
    compras: "5.1.02",
    depreciacionGasto: "5.2.09",
    depreciacionAcumulada: "1.2.1.90",
    resultadoEjercicio: "3.3.02",
  },
};

export const MEDIOS_PAGO = [
  { value: "EFECTIVO", label: "Efectivo" },
  { value: "TRANSFERENCIA", label: "Transferencia" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "TARJETA", label: "Tarjeta" },
  { value: "OTRO", label: "Otro" },
];

export const RUBROS_ACTIVO = [
  { value: "INMUEBLES", label: "Inmuebles / edificios", vida: 40, cuenta: "1.2.1.01" },
  { value: "RODADOS", label: "Rodados", vida: 5, cuenta: "1.2.1.02" },
  { value: "MUEBLES", label: "Muebles y útiles", vida: 10, cuenta: "1.2.1.03" },
  { value: "INFORMATICA", label: "Equipos de informática", vida: 4, cuenta: "1.2.1.04" },
  { value: "MAQUINARIAS", label: "Maquinarias y equipos", vida: 10, cuenta: "1.2.1.05" },
  { value: "OTROS", label: "Otros bienes", vida: 5, cuenta: "1.2.1.05" },
];

// Proveedores de IA. "api" indica el formato: gemini, openai (chat/completions) o anthropic.
export const IA_PROVEEDORES = {
  firebase: {
    nombre: "Gemini vía Firebase (sin clave) · recomendado",
    api: "firebase",
    modelos: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    endpoint: "",
    ayuda: "Usa Firebase AI Logic del propio proyecto: no hay clave que guardar ni que pueda filtrarse. Requiere habilitarlo una vez en la consola de Firebase (AI Logic → Comenzar → Gemini Developer API).",
    pdf: true,
    sinClave: true,
  },
  gemini: {
    nombre: "Google Gemini",
    api: "gemini",
    modelos: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.0-flash-lite"],
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    ayuda: "Creá tu clave gratis en aistudio.google.com → Get API key.",
    pdf: true,
  },
  openai: {
    nombre: "OpenAI (ChatGPT)",
    api: "openai",
    modelos: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-4o", "o4-mini", "o3", "o3-mini"],
    endpoint: "https://api.openai.com/v1",
    ayuda: "Creá tu clave en platform.openai.com → API keys.",
    pdf: false,
  },
  anthropic: {
    nombre: "Anthropic Claude",
    api: "anthropic",
    modelos: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"],
    endpoint: "https://api.anthropic.com/v1",
    ayuda: "Creá tu clave en console.anthropic.com → API Keys.",
    pdf: true,
  },
  deepseek: {
    nombre: "DeepSeek",
    api: "openai",
    modelos: ["deepseek-chat", "deepseek-reasoner"],
    endpoint: "https://api.deepseek.com/v1",
    ayuda: "Creá tu clave en platform.deepseek.com. No lee imágenes.",
    pdf: false,
  },
  mistral: {
    nombre: "Mistral AI",
    api: "openai",
    modelos: ["mistral-large-latest", "mistral-small-latest", "pixtral-large-latest", "ministral-8b-latest", "codestral-latest"],
    endpoint: "https://api.mistral.ai/v1",
    ayuda: "Creá tu clave en console.mistral.ai.",
    pdf: false,
  },
  groq: {
    nombre: "Groq (muy rápido)",
    api: "openai",
    modelos: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "meta-llama/llama-4-scout-17b-16e-instruct", "qwen/qwen3-32b"],
    endpoint: "https://api.groq.com/openai/v1",
    ayuda: "Creá tu clave en console.groq.com.",
    pdf: false,
  },
  xai: {
    nombre: "xAI Grok",
    api: "openai",
    modelos: ["grok-4", "grok-3", "grok-3-mini", "grok-2-vision-1212"],
    endpoint: "https://api.x.ai/v1",
    ayuda: "Creá tu clave en console.x.ai.",
    pdf: false,
  },
  openrouter: {
    nombre: "OpenRouter (cientos de modelos)",
    api: "openai",
    modelos: ["google/gemini-2.5-flash", "google/gemini-2.5-pro", "anthropic/claude-sonnet-5-5", "openai/gpt-4.1-mini", "deepseek/deepseek-chat", "mistralai/pixtral-large-2411", "meta-llama/llama-3.3-70b-instruct"],
    endpoint: "https://openrouter.ai/api/v1",
    ayuda: "Una sola clave para modelos de muchos proveedores: openrouter.ai/keys.",
    pdf: false,
  },
  ollama: {
    nombre: "Ollama (local, sin internet)",
    api: "openai",
    modelos: ["llama3.2", "qwen2.5", "llava"],
    endpoint: "http://localhost:11434/v1",
    ayuda: "Corre modelos en tu PC sin clave. Iniciá Ollama con OLLAMA_ORIGINS=* para permitir el navegador.",
    pdf: false,
    sinClave: true,
  },
  compatible: {
    nombre: "Otro compatible con OpenAI",
    api: "openai",
    modelos: [],
    endpoint: "",
    ayuda: "Cualquier servicio con API /chat/completions compatible con OpenAI (LM Studio, Azure, Together…).",
    pdf: false,
    sinClave: true,
  },
};

// Tareas en las que se usa la IA; cada una puede usar una conexión distinta.
export const IA_TAREAS = [
  { id: "asistente", nombre: "Asistente (chat)", ayuda: "Preguntas sobre la empresa, el periodo y la normativa." },
  { id: "lectura", nombre: "Lectura de comprobantes", ayuda: "Extraer datos de fotos o PDF de facturas. Conviene un modelo con visión." },
  { id: "clasificar", nombre: "Sugerir concepto y cuenta", ayuda: "Propone concepto, cuenta e imputaciones al cargar comprobantes." },
  { id: "control", nombre: "Análisis de control", ayuda: "Explica las inconsistencias encontradas y sugiere cómo corregirlas." },
];

export const IA_DEFECTO = {
  perfiles: [{ id: "principal", nombre: "Principal", proveedor: "firebase", modelo: "gemini-2.5-flash", apiKey: "", endpoint: "", temperatura: 0.3, maxTokens: 4096 }],
  tareas: { asistente: "principal", lectura: "principal", clasificar: "principal", control: "principal" },
  guardarEn: "navegador",
  instrucciones:
    "Sos un asistente contable y tributario experto en la normativa de Paraguay (DNIT, IVA, IRE, IRP, RG 90, SIFEN). Respondé en español de Paraguay, de forma clara y concreta, usando guaraníes (Gs.) como moneda. Si los datos no alcanzan para responder, decilo.",
};

// ---------- Usuarios, roles y permisos ----------
export const PERMISOS = [
  { id: "ver", nombre: "Ver datos y reportes" },
  { id: "crear", nombre: "Cargar registros nuevos" },
  { id: "editar", nombre: "Modificar registros" },
  { id: "anular", nombre: "Anular comprobantes" },
  { id: "eliminar", nombre: "Eliminar (enviar a la papelera)" },
  { id: "restaurar", nombre: "Restaurar desde la papelera" },
  { id: "purgar", nombre: "Borrar definitivamente" },
  { id: "imprimir", nombre: "Imprimir y exportar" },
  { id: "configurar", nombre: "Parámetros, catálogos e integraciones" },
  { id: "empresas", nombre: "Crear y editar empresas" },
  { id: "responsables", nombre: "Responsables, firmas y membrete" },
  { id: "usuarios", nombre: "Gestionar usuarios y roles" },
  { id: "sifen", nombre: "Emitir y consultar en SIFEN" },
];

const TODOS = Object.fromEntries(PERMISOS.map((p) => [p.id, true]));
export const ROLES_DEFECTO = {
  admin: { nombre: "Administrador", descripcion: "Todo, incluido borrar definitivamente y gestionar usuarios.", permisos: { ...TODOS } },
  contador: { nombre: "Contador", descripcion: "Carga, corrige, anula y envía a la papelera. No borra definitivamente.", permisos: { ...TODOS, purgar: false, usuarios: false } },
  operador: { nombre: "Operador de carga", descripcion: "Carga y corrige comprobantes; no anula ni elimina.", permisos: { ver: true, crear: true, editar: true, imprimir: true } },
  consulta: { nombre: "Sólo consulta", descripcion: "Ve datos y reportes e imprime. No modifica nada.", permisos: { ver: true, imprimir: true } },
};

// ---------- Responsables, membrete e impresión ----------
export const FUNCIONES_RESPONSABLE = [
  { value: "contador", label: "Contador/a" },
  { value: "representante", label: "Representante legal" },
  { value: "auditor", label: "Auditor/a" },
  { value: "administrador", label: "Administrador/a" },
  { value: "otro", label: "Otro" },
];

export const TIPOS_DOCUMENTO_IMPRESION = [
  { id: "reporte", nombre: "Reportes (IVA, balances, resultados)" },
  { id: "libro", nombre: "Libros (diario, mayor, compras, ventas)" },
  { id: "comprobante", nombre: "Ficha de comprobante" },
  { id: "asiento", nombre: "Asiento contable" },
  { id: "recibo", nombre: "Recibo de cobro o pago" },
  { id: "listado", nombre: "Listados (padrón, timbrados, cuentas)" },
];

export const IMPRESION_DEFECTO = {
  papel: "A4",
  orientacion: "vertical",
  margen: 15,
  tamanoLetra: 10,
  mostrarLogoEmpresa: true,
  mostrarMembreteEstudio: true,
  mostrarPie: true,
  mostrarNumeroPagina: true,
  mostrarFechaImpresion: true,
  mostrarUsuario: false,
  mostrarRegistro: true,
  colorEncabezado: "#334155",
  firmas: {
    reporte: ["representante", "contador"],
    libro: ["representante", "contador"],
    comprobante: [],
    asiento: ["contador"],
    recibo: ["representante"],
    listado: [],
  },
};

export const ESTUDIO_DEFECTO = {
  nombre: "",
  ruc: "",
  dv: "",
  direccion: "",
  telefono: "",
  email: "",
  web: "",
  pieTexto: "",
  logoId: "",
  pieImagenId: "",
};

// ---------- Integración SIFEN / e-Kuatia ----------
export const SIFEN_DEFECTO = {
  modo: "ninguno", // ninguno | puente
  ambiente: "test", // test | prod
  urlPuente: "http://localhost:8787",
  token: "",
  urlConsultaPublica: "https://ekuatia.set.gov.py/consultas/",
};

export const TIPOS_DE_SIFEN = {
  1: { codigo: "FACTURA", nombre: "Factura electrónica" },
  4: { codigo: "AUTOFACTURA", nombre: "Autofactura electrónica" },
  5: { codigo: "NOTA_CREDITO", nombre: "Nota de crédito electrónica" },
  6: { codigo: "NOTA_DEBITO", nombre: "Nota de débito electrónica" },
  7: { codigo: "REMISION", nombre: "Nota de remisión electrónica" },
};

export const APARIENCIA_DEFECTO = {
  tema: "auto",
  acento: "#6366f1",
  densidad: "normal",
  nombreApp: APP.nombre,
};

export const ACENTOS = ["#6366f1", "#8b5cf6", "#0ea5e9", "#14b8a6", "#10b981", "#f59e0b", "#f43f5e", "#ec4899"];

const c = (cuenta, descripcion, asentable = false, naturaleza = null) => ({ cuenta, descripcion, asentable, naturaleza });

export const PLAN_CUENTAS_BASE = [
  c("1", "ACTIVO"),
  c("1.1", "ACTIVO CORRIENTE"),
  c("1.1.1", "DISPONIBILIDADES"),
  c("1.1.1.01", "Caja", true),
  c("1.1.1.02", "Bancos", true),
  c("1.1.2", "CRÉDITOS"),
  c("1.1.2.01", "Deudores por ventas", true),
  c("1.1.2.02", "Documentos a cobrar", true),
  c("1.1.2.03", "Anticipos a proveedores", true),
  c("1.1.3", "CRÉDITOS FISCALES"),
  c("1.1.3.01", "IVA Crédito Fiscal 10%", true),
  c("1.1.3.02", "IVA Crédito Fiscal 5%", true),
  c("1.1.3.03", "Retenciones de IVA recibidas", true),
  c("1.1.3.04", "Anticipos de IRE", true),
  c("1.1.4", "INVENTARIOS"),
  c("1.1.4.01", "Mercaderías", true),
  c("1.2", "ACTIVO NO CORRIENTE"),
  c("1.2.1", "PROPIEDAD, PLANTA Y EQUIPO"),
  c("1.2.1.01", "Inmuebles", true),
  c("1.2.1.02", "Rodados", true),
  c("1.2.1.03", "Muebles y útiles", true),
  c("1.2.1.04", "Equipos de informática", true),
  c("1.2.1.05", "Maquinarias y equipos", true),
  c("1.2.1.90", "(-) Depreciación acumulada", true, "acreedora"),
  c("2", "PASIVO"),
  c("2.1", "PASIVO CORRIENTE"),
  c("2.1.1", "DEUDAS COMERCIALES"),
  c("2.1.1.01", "Proveedores", true),
  c("2.1.1.02", "Documentos a pagar", true),
  c("2.1.2", "DEUDAS FISCALES"),
  c("2.1.2.01", "IVA Débito Fiscal 10%", true),
  c("2.1.2.02", "IVA Débito Fiscal 5%", true),
  c("2.1.2.03", "IVA a pagar", true),
  c("2.1.2.04", "IRE a pagar", true),
  c("2.1.2.05", "Retenciones a pagar", true),
  c("2.1.3", "DEUDAS SOCIALES"),
  c("2.1.3.01", "Sueldos a pagar", true),
  c("2.1.3.02", "IPS a pagar", true),
  c("2.1.4", "DEUDAS FINANCIERAS"),
  c("2.1.4.01", "Préstamos bancarios", true),
  c("3", "PATRIMONIO NETO"),
  c("3.1", "CAPITAL"),
  c("3.1.01", "Capital integrado", true),
  c("3.2", "RESERVAS"),
  c("3.2.01", "Reserva legal", true),
  c("3.2.02", "Reserva de revalúo", true),
  c("3.3", "RESULTADOS"),
  c("3.3.01", "Resultados acumulados", true),
  c("3.3.02", "Resultado del ejercicio", true),
  c("4", "INGRESOS"),
  c("4.1", "INGRESOS OPERATIVOS"),
  c("4.1.01", "Ventas gravadas 10%", true),
  c("4.1.02", "Ventas gravadas 5%", true),
  c("4.1.03", "Ventas exentas", true),
  c("4.1.04", "Servicios prestados", true),
  c("4.2", "OTROS INGRESOS"),
  c("4.2.01", "Intereses ganados", true),
  c("4.2.02", "Diferencia de cambio positiva", true),
  c("5", "EGRESOS"),
  c("5.1", "COSTOS"),
  c("5.1.01", "Costo de mercaderías vendidas", true),
  c("5.1.02", "Compras de mercaderías", true),
  c("5.2", "GASTOS ADMINISTRATIVOS"),
  c("5.2.01", "Sueldos y jornales", true),
  c("5.2.02", "Cargas sociales (IPS)", true),
  c("5.2.03", "Honorarios profesionales", true),
  c("5.2.04", "Alquileres", true),
  c("5.2.05", "Energía, agua y comunicaciones", true),
  c("5.2.06", "Útiles de oficina", true),
  c("5.2.07", "Combustibles y lubricantes", true),
  c("5.2.08", "Mantenimiento y reparaciones", true),
  c("5.2.09", "Depreciaciones", true),
  c("5.2.10", "Impuestos, tasas y contribuciones", true),
  c("5.2.11", "Gastos varios", true),
  c("5.3", "GASTOS FINANCIEROS"),
  c("5.3.01", "Intereses pagados", true),
  c("5.3.02", "Gastos bancarios", true),
  c("5.3.03", "Diferencia de cambio negativa", true),
];

export const CONCEPTOS_BASE = [
  { nombre: "Compra de mercaderías", operacion: "compra", cuenta: "5.1.02", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Gastos varios", operacion: "compra", cuenta: "5.2.11", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Honorarios profesionales", operacion: "compra", cuenta: "5.2.03", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Alquileres", operacion: "compra", cuenta: "5.2.04", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Combustibles", operacion: "compra", cuenta: "5.2.07", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Energía y comunicaciones", operacion: "compra", cuenta: "5.2.05", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Venta de mercaderías", operacion: "venta", cuenta: "", imputaIVA: true, imputaIRE: true, imputaIRP: false },
  { nombre: "Servicios prestados", operacion: "venta", cuenta: "4.1.04", imputaIVA: true, imputaIRE: true, imputaIRP: false },
];

// ---------- Plataforma: imágenes, sesión e integraciones ----------
export const IMAGENES_DEFECTO = {
  maxLado: 1600,
  calidad: 0.72,
  marcaAgua: { activa: false, tipo: "texto", texto: "", logoId: "", posicion: "abajo-derecha", opacidad: 0.4, tamano: 0.35 },
  guardarOriginal: false,
};

export const SESION_DEFECTO = {
  inactividadMin: 30, // cierre automático por inactividad
  avisoSeg: 60, // aviso previo con opción "Seguir conectado"
  maximaHoras: 12, // duración máxima de una sesión aunque haya actividad
};

export const EVENTOS_INTEGRACION = [
  { id: "comprobante.alta", nombre: "Comprobante cargado" },
  { id: "comprobante.modificacion", nombre: "Comprobante modificado" },
  { id: "comprobante.baja", nombre: "Comprobante eliminado" },
  { id: "asiento.alta", nombre: "Asiento registrado" },
  { id: "persona.alta", nombre: "Cliente o proveedor nuevo" },
  { id: "pago.alta", nombre: "Cobro o pago registrado" },
  { id: "manual", nombre: "Sólo manual (botón Probar)" },
];

// Colección de empresa → prefijo del evento.
export const EVENTO_DE_COLECCION = { comprobantes: "comprobante", asientos: "asiento", personas: "persona", pagos: "pago" };

export const TIPOS_INTEGRACION = [
  { id: "webhook", nombre: "HTTP / Webhook", descripcion: "Envía los datos del evento a una URL (el destino debe aceptar CORS). Sin secretos: si hace falta una clave, usá «vía puente»." },
  { id: "puente", nombre: "HTTP vía puente local", descripcion: "Igual que el webhook pero lo envía el puente de tu PC, que agrega las claves secretas y llega a servicios sin CORS (bancos, BCP, sistemas internos)." },
  { id: "gemini", nombre: "Gemini (IA) vía Firebase", descripcion: "Asistente y lectura de comprobantes sin clave en el navegador (Firebase AI Logic)." },
  { id: "sifen", nombre: "SIFEN · e-Kuatia (DNIT)", descripcion: "Factura electrónica y consulta de CDC/RUC mediante el puente con el certificado .p12." },
  { id: "maps", nombre: "Google Maps", descripcion: "Mapa y búsqueda de direcciones para empresas, clientes y proveedores." },
  { id: "rg90", nombre: "RG 90 · Marangatu (DNIT)", descripcion: "Archivo mensual de compras y ventas para subir en Marangatu (sin API pública)." },
  { id: "paquete", nombre: "Paquete Vértice (ERP / Alquiler)", descripcion: "Importa facturas emitidas o recibidas exportadas por Vértice ERP o Vértice Alquiler." },
];
