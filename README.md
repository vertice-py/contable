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
| Configuración | Parámetros, catálogos, RG 90, membrete e impresión, IA (varias conexiones), integraciones SIFEN, usuarios y permisos, apariencia, respaldo |

## Puesta en marcha (3 pasos)

### 1. Firebase: Authentication y Firestore
1. Entrá a la [consola de Firebase](https://console.firebase.google.com/project/proyect01-e3f88/overview) → **Authentication** → *Comenzar* → **Sign-in method** → habilitá **Google**.
2. En **Authentication → Settings → Authorized domains** agregá `vertice-py.github.io` (y `localhost` para probar en tu PC).
3. **Firestore Database** → *Crear base de datos* → modo producción → región `southamerica-east1` (São Paulo) o la que prefieras.
4. En **Firestore → Reglas** pegá el contenido de [`firestore.rules`](firestore.rules), **reemplazando `TU_CORREO@gmail.com` por tu correo de Google**, y publicá.

### 2. Configuración web
1. En Firebase → ⚙️ **Configuración del proyecto** → *Tus apps* → **Web** (`</>`) → registrá la app y copiá el objeto `firebaseConfig`.
2. Pegá los valores en [`js/firebase-config.js`](js/firebase-config.js) en lugar de `TU_API_KEY`, `TU_MESSAGING_SENDER_ID` y `TU_APP_ID`.
   *(Alternativa: dejalo con los marcadores y pegá la configuración en la pantalla inicial de la app; queda guardada sólo en ese navegador.)*

> La `apiKey` web de Firebase no es secreta: identifica al proyecto. La seguridad la dan las **reglas de Firestore** y la lista de correos autorizados.

### 3. Publicar en GitHub Pages
1. Subí el contenido de esta carpeta a la raíz del repositorio `vertice-py/contable` (rama `main`).
2. En GitHub → **Settings → Pages** → *Build and deployment* → **Deploy from a branch** → `main` / `/ (root)` → Save.
3. En uno o dos minutos la app queda en `https://vertice-py.github.io/contable/`. Ingresá con Google con el correo que pusiste en las reglas y, desde **Configuración → Acceso**, agregá a los demás usuarios.

```powershell
git clone https://github.com/vertice-py/contable.git
```

Copiá los archivos dentro de la carpeta clonada y luego:

```powershell
git add . ; git commit -m "Sistema contable PY: versión inicial" ; git push
```

## Probar sin Firebase (modo local)

En la pantalla inicial elegí **Usar modo local**: los datos se guardan en el navegador. Desde **Empresas → Cargar empresa de ejemplo** se crea una empresa con plan de cuentas, contactos, timbrados, compras, ventas, asientos y activos para explorar todo. Para pasar esos datos a la nube: **Configuración → Datos y respaldo → Respaldar todas las empresas**, conectá Firebase y luego **Restaurar respaldo**.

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
- Con el puente (`herramientas/sifen-puente`, Node.js): consulta del CDC en SIFEN, emisión de facturas y notas electrónicas, cancelación. El certificado `.p12` y el CSC quedan sólo en el puente. Ver su `LEEME.md`.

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
```

Cada registro guarda `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, y la colección `auditoria` registra altas, modificaciones y bajas.

## Estructura de archivos

```
contable/
├── index.html
├── css/styles.css
├── js/
│   ├── app.js              Router, estado global, selector de empresa y periodo
│   ├── firebase-config.js  Configuración e inicio de Firebase (CDN 10.14.1)
│   ├── auth.js             Login con Google / modo local
│   ├── db.js               Capa de datos (Firestore o navegador), caché y auditoría
│   ├── ui.js               Componentes: tablas, formularios, modales, toasts, íconos
│   ├── utils.js            DV de RUC, formato Gs., fechas, CSV, ZIP
│   ├── contabilidad.js     IVA, asientos automáticos, balances, depreciación
│   ├── ai.js               Conectores de IA (Gemini, OpenAI, Claude, compatibles)
│   ├── config.js           Catálogos y valores por defecto
│   └── modules/            dashboard, comprobantes, saldos, cuentas, asientos, activos,
│                           personas, timbrados, reportes, asistente, empresas, configuracion
├── firestore.rules
├── firebase.json / .firebaserc   (opcional, para `firebase deploy --only firestore:rules`)
└── .nojekyll
```
