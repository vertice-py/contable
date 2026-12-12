# Puente local (SIFEN y conectores)

> Antes esta carpeta se llamaba `herramientas/sifen-puente`. Si ya lo tenías instalado, mové tu `config.json` a esta carpeta; funciona igual.

La app web corre en el navegador y no puede guardar el certificado digital de la empresa. Tampoco puede hacer la conexión con certificado (mTLS) que exige SIFEN. Este puente es un servidor pequeño que corre en tu PC o en un servidor tuyo. Guarda el certificado y hace esas operaciones en nombre de la app.

## Qué hace

| Desde la app | Qué hace el puente en SIFEN |
|---|---|
| Compras → Importar XML / CDC → pegar CDC | Consulta el documento por CDC (`siConsDE`) y devuelve el XML completo con montos por tasa |
| Ventas → ⚡ Emitir en SIFEN | Genera el XML del DE (v150), lo firma, agrega el QR y lo envía (`siRecepDE`). Guarda una copia en `emitidos/` |
| Anular una venta electrónica | Envía el evento de cancelación |
| Configuración → Integraciones → Probar | Muestra el estado del puente y las empresas configuradas |

**Sin el puente** también se puede trabajar:

- Importar los XML de las facturas electrónicas recibidas, uno o muchos a la vez.
- Pegar el CDC o leer el QR del KuDE, que completa RUC, número, fecha y tipo.

## Instalación

1. Instalá [Node.js](https://nodejs.org) 18 o superior.
2. En esta carpeta, ejecutá:
   ```powershell
   npm install
   ```
3. Copiá `config.ejemplo.json` como `config.json` y completá estos datos:
   - `token`: una clave larga. Es la misma que se carga en la app, en **Configuración → Integraciones**.
   - Por cada empresa:
     - `ruc` sin DV.
     - Ruta del certificado `.p12` y su `clave`.
     - `idCSC` y `csc`: los da la DNIT al habilitar la facturación electrónica.
   - `origenesPermitidos`: la dirección de la app, por ejemplo `https://vertice-py.github.io`.
4. Iniciá el puente:
   ```powershell
   npm start
   ```
5. En la app, entrá a **Configuración → Integraciones** y completá:
   - Conexión: *Puente SIFEN propio*.
   - Dirección: `http://localhost:8787`.
   - El token del paso 3.
   - Ambiente: *Pruebas*.

   Después tocá *Probar conexión*.

## Conectores con clave secreta (proxy)

Las integraciones de tipo **«HTTP vía puente local»** (Plataforma → Integraciones) envían el pedido a este puente, que lo reenvía al destino. En `config.json`:

- `proxyPermitidos`: lista de hosts a los que el puente puede llamar (sólo `https`), por ejemplo `["api.mibanco.com.py"]`. Cualquier otro se rechaza.
- `proxySecretos`: cabeceras secretas por host, por ejemplo `{ "api.mibanco.com.py": { "Authorization": "Bearer …" } }`. Se agregan en el puente: nunca viajan por el navegador ni se guardan en Firestore.

## Importante

- **`config.json` no se sube nunca a GitHub**, porque tiene el certificado y su clave. Ya está excluido en `.gitignore`.
- **Empezá en ambiente de pruebas (`test`).** Pasá a `prod` recién cuando la DNIT te habilite y hayas verificado documentos de prueba.
- **La estructura del XML la arma la librería** `facturacionelectronicapy-xmlgen` según el Manual Técnico vigente. Antes de producción, revisá con tu contador:
  - Los códigos de actividad, departamento, distrito y ciudad. Se cargan en la ficha de cada empresa, sección *Facturación electrónica*.
  - Los motivos de las notas de crédito.
- **Si querés usar el puente desde fuera de tu PC**, publicalo con HTTPS: un servidor propio, Cloud Run, etc. El navegador bloquea llamadas desde `https://…github.io` a un `http://` que no sea `localhost`.
