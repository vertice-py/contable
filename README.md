# Vértice Contable

Sistema web contable y tributario **multi-empresa para Paraguay**, reemplazo moderno del sistema Visual FoxPro anterior (tablas `factura`, `cn_movimiento`, `asientos`, `cuentas`, `personas`, `timbrado`, `bienes`, `revaluo`, etc.). Se publica en **GitHub Pages** y guarda los datos en **Firebase (Firestore)**, sin compilar nada: HTML, CSS y JavaScript con módulos nativos.

**URL de publicación:** `https://vertice-py.github.io/contable/`
**Proyecto Firebase:** `proyect01-e3f88`

## Módulos

| Módulo | Qué hace |
|---|---|
| Inicio | KPI del mes (ventas, compras, IVA débito/crédito, saldo), gráfico de 6 meses, saldos pendientes, alertas de timbrados, primeros pasos |
| Compras / Ventas | Carga RG 90 con cálculo automático de IVA 10 %, 5 % y exentas, DV del RUC, validación de timbrado y número `001-001-0000001`, moneda extranjera, imputación IVA/IRE/IRP, notas de crédito, **lectura de facturas con IA** (foto o PDF), exportación CSV |
| Cobros y pagos | Cuentas a cobrar y a pagar de comprobantes a crédito, atraso por vencimiento, registro y anulación de cobros/pagos |
| Plan de cuentas | Jerarquía por niveles, plan base para Paraguay, importación/exportación CSV |
| Libro diario | Asientos manuales con control de balanceo; asientos automáticos desde comprobantes, pagos y depreciación |
| Activo fijo | Bienes de uso, revalúo por coeficiente, depreciación lineal y asiento de depreciación anual |
| Clientes y proveedores | Padrón con RUC/DV, importación CSV |
| Timbrados | Propios y de proveedores, vigencias y aviso de vencimiento |
| Reportes | Liquidación de IVA, archivo **RG 90 para Marangatu** (CSV/ZIP), libro mayor, sumas y saldos, estado de resultados, balance general, auditoría |
| Asistente IA | Chat con el contexto de la empresa y del periodo; admite adjuntar imágenes y PDF |
| Control de datos | Detecta comprobantes cargados dos veces, padrón repetido, DV incorrectos, montos/IVA que no cuadran, saltos de numeración, saldos inconsistentes, asientos huérfanos o descuadrados; corrige con un clic y explica con IA |
| Responsables y firmas | Lista única de contadores, representantes y auditores (documento, registro profesional, firma en PNG) que cada empresa elige en su ficha |
| Papelera | Lo eliminado se puede restaurar; sólo el administrador borra definitivamente |
| Configuración | Parámetros, catálogos, RG 90, membrete e impresión, IA (varias conexiones), integraciones SIFEN, usuarios y permisos, apariencia |
| Plataforma (administradores) | Ambientes Producción y Sandbox, copias de seguridad, integraciones con otros sistemas (webhooks, puente, Gemini, Google Maps, paquetes de Vértice ERP/Alquiler), imágenes livianas con marca de agua y cierre automático de sesión |

## Puesta en marcha (3 pasos)

### 1. Firebase: Authentication y Firestore
1. Entrá a la [consola de Firebase](https://console.firebase.google.com/project/proyect01-e3f88/overview) → **Authentication** → *Comenzar* → **Sign-in method** → habilitá **Google**.
2. En **Authentication → Settings → Authorized domains** agregá `vertice-py.github.io` (y `localhost` para probar en tu PC).
3. **Firestore Database** → *Crear base de datos* → modo producción → región `southamerica-east1` (São Paulo) o la que prefieras.
4. En **Firestore → Reglas** pegá el contenido de [`firestore.rules`](firestore.rules), **reemplazando `TU_CORREO@gmail.com` por tu correo de Google**, y publicá.

### 2. Configuración web
1. En Firebase → ⚙️ **Configuración del proyecto** → *Tus apps* → **Web** (`</>`) → registrá la app y copiá el objeto `firebaseConfig`.
2. Pegá los valores en [`js/firebase-config.js`](js/firebase-config.js), en `produccion` (y en `sandbox` los del proyecto de pruebas).
   La configuración **sólo** sale de ese archivo: desde v1.3 ya no se puede pegar otra en la pantalla inicial (eso permitía conectar la app a un proyecto ajeno).

> La `apiKey` web de Firebase no es secreta: identifica al proyecto. La seguridad la dan las **reglas de Firestore** y la lista de correos autorizados.

### 3. Publicar en GitHub Pages
1. Subí el contenido de esta carpeta a la raíz del repositorio `vertice-py/contable` (rama `main`).
2. En GitHub → **Settings → Pages** → *Build and deployment* → **Source: GitHub Actions**. Producción se publica desde la rama `main` y el sandbox desde la rama `sandbox` (en `…/sandbox/`), con el flujo `.github/workflows/pages.yml` (GitHub → **Settings → Pages → Source: GitHub Actions**). La carpeta `herramientas/`, la documentación y los archivos de configuración del repositorio no se publican. Para crear el sandbox, creá la rama `sandbox` desde `main` (GitHub → Branches → New branch).
3. En uno o dos minutos la app queda en `https://vertice-py.github.io/contable/`. Ingresá con Google con el correo que pusiste en las reglas y, desde **Configuración → Acceso**, agregá a los demás usuarios.

```powershell
git clone https://github.com/vertice-py/contable.git
```

Copiá los archivos dentro de la carpeta clonada y luego:

```powershell
git add . ; git commit -m "Sistema contable PY: versión inicial" ; git push
```

## Probar sin Firebase (modo local)

Sólo en tu PC (`localhost`): en la pantalla inicial elegí **Usar modo local** y los datos se guardan en el navegador. En el sitio publicado esta opción no existe. Desde **Empresas → Cargar empresa de ejemplo** se crea una empresa con plan de cuentas, contactos, timbrados, compras, ventas, asientos y activos para explorar todo. Para pasar esos datos a Firebase: **Plataforma → Copias → Todas las empresas** y después restaurá la copia en **Sandbox**.

Para abrirlo en tu PC hace falta un servidor local (los módulos ES no funcionan con `file://`):

```powershell
python -m http.server 5500
```

y abrí `http://localhost:5500`.

## Inteligencia artificial

**Configuración → Inteligencia artificial**: elegí el proveedor (Google Gemini, OpenAI, Anthropic Claude o cualquier API compatible con OpenAI como OpenRouter, Groq u Ollama), el modelo y pegá tu **clave de API**. Botón **Probar conexión** para verificar.

- La clave **nunca se sube a GitHub**. Por defecto queda sólo en el navegador; opcionalmente en `usuarios/{uid}/privado/ia` de Firestore, que sólo tu usuario puede leer.
- Se usa en: **Leer con IA** (Compras/Ventas: extrae datos de una foto o PDF de factura) y el **Asistente IA**.
- Para Gemini la clave se crea gratis en [aistudio.google.com](https://aistudio.google.com/app/apikey).

## Todo es configurable

| Dónde | Qué |
|---|---|
| Configuración → Parámetros (por empresa) | Cuentas contables de los asientos automáticos, prefijos de grupos del plan, asientos automáticos sí/no, auditoría, aviso de timbrados, prorrateo de depreciación |
| Configuración → Catálogos | Conceptos contables (cuenta e imputaciones por defecto), sucursales, centros de costo, tipos de comprobante y su código SET, tipos de identificación, monedas, tasas de IVA, coeficientes de revalúo |
| Configuración → RG 90 | Separador, encabezado, ZIP, nombre del archivo (`{RUC}_REG_{MM}{AAAA}_V0001`), códigos y **orden de columnas** |
| Configuración → Apariencia | Tema claro/oscuro/automático, color de acento, densidad de tablas, nombre de la app |
| Configuración → Acceso | Correos autorizados y administradores |

> Los códigos de comprobante e identificación y el layout del archivo RG 90 vienen precargados con los valores habituales; **verificá que coincidan con la especificación vigente publicada por la DNIT** y ajustalos desde Configuración si hubo cambios.

## Usuarios, roles y borrado

- Cada usuario tiene una ficha `accesos/{correo}` con **rol** (Administrador, Contador, Operador de carga, Sólo consulta), **empresas** a las que accede y si está **activo**. Los permisos de cada rol se editan en *Configuración → Usuarios y permisos*; las reglas de Firestore aplican lo mismo del lado del servidor.
- Cada registro guarda quién lo cargó y quién lo modificó, y *Reportes → Auditoría* muestra la actividad por usuario.
- **Seguridad en el servidor (reglas de Firestore):**
  - Quien no tiene acceso puede ingresar con Google, pero no lee ni escribe nada.
  - Los permisos de cada rol (cargar, modificar, anular, enviar a la papelera, restaurar, borrar definitivamente, configurar, empresas, responsables, SIFEN) se controlan en el servidor, no sólo en la pantalla.
  - "Quién lo hizo" (`createdBy`, `updatedBy`, `eliminadoPor`, `anuladoPor` y el usuario de la auditoría) tiene que ser el correo de quien escribe: nadie puede registrar algo a nombre de otro. La auditoría sólo la modifica un administrador.
  - La lista anterior `config/acceso` sólo la ven los administradores, y el token del puente SIFEN se guarda aparte (`config/secretos`), sólo para usuarios con permiso de SIFEN.
- **Eliminar** no borra: marca el registro (`eliminado`, `eliminadoPor`, `motivoEliminacion`) y lo manda a la **Papelera**. **Anular** deja el comprobante visible pero fuera de IVA, RG 90 y contabilidad. Sólo un administrador puede **borrar definitivamente**.

## Impresión

Todos los listados, libros, reportes y documentos (ficha de comprobante, asiento, recibo) se imprimen o guardan en PDF con el mismo formato: membrete con logo de la empresa, pie del estudio contable (logo, texto o imagen), número de página, y las firmas de los responsables con su registro profesional. Se configura en *Configuración → Membrete e impresión*. Las imágenes (logos, firmas) se convierten a PNG en el navegador; a las firmas se les quita el fondo blanco.

## Facturación electrónica (SIFEN)

- Sin servidor: importar XML de documentos electrónicos (uno o muchos), pegar el CDC o leer el QR del KuDE.
- Con el puente (`herramientas/puente`, antes `herramientas/sifen-puente`, Node.js): consulta del CDC en SIFEN, emisión de facturas y notas electrónicas, cancelación. El certificado `.p12` y el CSC quedan sólo en el puente. Ver su `LEEME.md`.

## Plataforma: ambientes, copias, integraciones (v1.3)

**Producción y Sandbox.** El sitio tiene dos ambientes con la misma app y bases de datos separadas:

| Ambiente | Dirección | Proyecto Firebase |
|---|---|---|
| Producción | `https://vertice-py.github.io/contable/` | `proyect01-e3f88` |
| Sandbox | `https://vertice-py.github.io/contable/sandbox/` | `vertice-contable-sb` |

- En Sandbox se ve una franja ámbar y el título lleva `[SB]`. Lo que se hace ahí no toca Producción.
- **Publicar una versión:** los cambios se suben a la rama `sandbox` del repositorio y se prueban en `…/sandbox/`. Cuando están bien, en GitHub → *Actions* → **Promover sandbox a producción** → *Run workflow* (escribiendo `PROMOVER`), o desde Plataforma → Ambiente: une `sandbox` en `main` y vuelve a publicar. El sistema no guarda claves de GitHub.
- **Datos:** desde Sandbox, *Plataforma → Ambiente → Refrescar sandbox* copia la configuración y las empresas elegidas de Producción (con opción de anonimizar nombres, teléfonos, correos y direcciones; el token del puente nunca se copia y las integraciones quedan desactivadas). Antes muestra cuántas lecturas y escrituras usará (plan gratuito: 50.000 lecturas y 20.000 escrituras por día y por proyecto) y se puede reanudar.
- **App Check (Gemini):** Firebase exige App Check para usar Firebase AI Logic. Cada ambiente trae su clave de sitio de reCAPTCHA Enterprise (pública) en `js/entorno.js` y App Check se inicia antes de la primera consulta a Gemini. Firestore y Authentication no lo exigen, así que si reCAPTCHA falla el sistema sigue funcionando y sólo la IA muestra un aviso. En `localhost` se usa el modo depuración: la primera vez el navegador muestra en la consola un *App Check debug token* que hay que registrar en Firebase → App Check → Apps → Administrar tokens de depuración.
- **Configuración probada:** *Pasar configuración a producción* compara y copia sólo configuración (parámetros, roles, imágenes, plan de cuentas, conceptos, sucursales y centros). Nunca comprobantes, asientos, pagos ni contadores. Queda en la auditoría de Producción.
- Las reglas de Firestore son las mismas en los dos proyectos.

**Copias de seguridad.** Copia manual (JSON con huella SHA-256) en *Plataforma → Copias*. La copia automática nocturna cifrada vive en el repositorio privado `vertice-py/respaldos`. Restaurar se permite sólo en Sandbox (o en modo local).

**Integraciones.** *Plataforma → Integraciones*:
- **HTTP / Webhook**: por cada comprobante, asiento, cliente/proveedor o pago cargado, modificado o eliminado se envía el evento a una URL (con plantilla JSON y variables `{{datos.total}}`…). Sin claves: si el destino exige una, se usa
- **HTTP vía puente local**: el puente (`herramientas/puente`) agrega las cabeceras secretas de su `config.json` y sólo llama a hosts de su lista blanca.
- **Gemini vía Firebase** (Firebase AI Logic): IA sin clave guardada en el navegador. Se habilita una vez en la consola de Firebase → *AI Logic* → *Gemini Developer API*, y se elige en Configuración → Inteligencia artificial.
- **Google Maps**: con una clave de navegador restringida a `https://vertice-py.github.io/*` (Maps JavaScript API y Geocoding API) aparece «Ubicar en el mapa» en empresas y clientes/proveedores. Sin clave, se ofrece un enlace a Google Maps.
- **Paquete Vértice**: importa facturas exportadas por Vértice ERP o Vértice Alquiler (formato en [`herramientas/paquete-vertice.md`](herramientas/paquete-vertice.md)), sin duplicar.
- Cada ejecución queda en un registro que nadie puede modificar.

**Imágenes.** Las fotos (por ejemplo la imagen de un comprobante leído con IA) se guardan en WebP, de hasta 600 KB, con miniatura para la galería y marca de agua opcional (texto o logo, posición, opacidad y tamaño, con vista previa).

**Sesión.** Se cierra sola tras 30 minutos sin actividad (aviso 1 minuto antes con «Seguir conectado») y a las 12 horas como máximo; ambos valores se configuran. Al cerrarse se borran los datos guardados en el navegador y se cierra en todas las pestañas.

**Seguridad del sitio.** `index.html` declara una política de seguridad de contenido (CSP): sólo se ejecutan scripts propios, de Firebase y de Google Maps. El modo local existe únicamente en `localhost`.

## Modelo de datos (Firestore)

```
accesos/{correo}               { rol, empresas[], activo, nombre, ultimoIngreso }
config/roles                   { roles: { contador: { permisos{} }, … } }
config/acceso                  { emails[], admins[] }   (lista anterior, compatible)
config/secretos                { sifenToken }   (sólo usuarios con permiso de SIFEN)
profesionales/{id}             { nombre, titulo, funcion, documento, dv, registro, organismoRegistro, firmaId }
imagenes/{id}                  { dataUrl (PNG), ancho, alto, tipo: logo|firma|pie }
config/general                 { tiposComprobante[], …, rg90{}, impresion{}, estudio{}, sifen{} }
empresas/{empresaId}           { nombre, razonSocial, ruc, dv, regimenIRE, contribuyenteIVA, parametros{}, activo, ... }
  personas/{id}                { ruc, dv, tipoIdentificacion, razonSocial, tipo: cliente|proveedor|ambos, telefono, email }
  timbrados/{id}               { numero, tipo: propio|proveedor, establecimiento, puntoExpedicion, vigenciaDesde, vigenciaHasta }
  comprobantes/{id}            { tipoOperacion, tipoComprobante, condicion, fecha, periodo, timbrado, numeroComprobante, ruc, razonSocial,
                                 monto10, monto5, gravada10, iva10, gravada5, iva5, exenta, total, imputaIVA, imputaIRE, imputaIRP,
                                 estado, saldo, pagado, asientoId, ... }
  pagos/{id}                   { compId, fecha, periodo, importe, medio, cuenta, asientoId }
  cuentas/{id}                 { cuenta, descripcion, asentable, naturaleza }
  asientos/{id}                { numero, fecha, periodo, descripcion, origen, lineas[{cuenta, debe, haber, detalle, centro}], cuentasUsadas[] }
  bienes/{id}                  { descripcion, rubro, fechaCompra, valorCompra, vidaUtil, valorResidual, estado }
  conceptos/{id} · sucursales/{id} · centros/{id} · auditoria/{id}
usuarios/{uid}/privado/ia      configuración personal de IA (opcional)
integraciones/{id}             conectores (webhook, puente, Gemini, Google Maps)
integracionesLog/{id}          registro de ejecuciones (inmutable)
imagenesMini/{id}              miniaturas de las imágenes (galería)
config/imagenes                tamaño, calidad y marca de agua
```

Cada registro guarda `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, y la colección `auditoria` registra altas, modificaciones y bajas.

## Estructura de archivos

```
contable/
├── index.html
├── css/styles.css
├── js/
│   ├── app.js              Router, estado global, selector de empresa y periodo
│   ├── entorno.js          Detecta Producción / Sandbox y el modo local (sólo localhost)
│   ├── firebase-config.js  Configuración de Firebase por ambiente (CDN 10.14.1; 13.5 sólo para IA)
│   ├── plataforma.js       Copias entre ambientes y respaldos
│   ├── integraciones.js    Webhooks, puente, paquete Vértice, carga de Google Maps
│   ├── mapas.js            Selector de ubicación en el mapa
│   ├── imagen.js           Imágenes WebP livianas, miniaturas y marca de agua
│   ├── sesion.js           Cierre automático de sesión
│   ├── auth.js             Login con Google / modo local
│   ├── db.js               Capa de datos (Firestore o navegador), caché y auditoría
│   ├── ui.js               Componentes: tablas, formularios, modales, toasts, íconos
│   ├── utils.js            DV de RUC, formato Gs., fechas, CSV, ZIP
│   ├── contabilidad.js     IVA, asientos automáticos, balances, depreciación
│   ├── ai.js               Conectores de IA (Gemini, OpenAI, Claude, compatibles)
│   ├── config.js           Catálogos y valores por defecto
│   └── modules/            dashboard, comprobantes, saldos, cuentas, asientos, activos,
│                           personas, timbrados, reportes, asistente, empresas, configuracion
├── version.json            Versión publicada (la lee Plataforma)
├── (rama sandbox)          El ambiente Sandbox se publica desde la rama `sandbox` del repositorio
├── herramientas/puente/    Puente local (SIFEN y conectores con claves)
├── .github/workflows/      pages.yml publica main (producción) + rama sandbox (/sandbox/); promover.yml une sandbox → main
├── firestore.rules
├── firebase.json / .firebaserc   (opcional, para `firebase deploy --only firestore:rules`)
└── .nojekyll
```
