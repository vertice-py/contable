# Paquete Vértice (intercambio de facturas entre sistemas Vértice)

Archivo JSON que exportan **Vértice ERP** y **Vértice Alquiler** y que **Vértice Contable** importa en
*Plataforma → Integraciones → Importar paquete Vértice*. No hay conexión directa entre las bases de
datos: el archivo se descarga en un sistema y se sube en el otro.

```json
{
  "formato": "paquete-vertice",
  "version": 1,
  "origen": { "sistema": "erp", "entorno": "produccion", "version": "0.2.0" },
  "empresa": { "ruc": "80012345-6", "nombre": "Mi Empresa S.A." },
  "generado": "2026-12-12T10:00:00-03:00",
  "huella": "<SHA-256 en hexadecimal de JSON.stringify(documentos)>",
  "documentos": [
    {
      "tipo": "factura-venta",
      "fecha": "2026-12-10",
      "timbrado": "12345678",
      "numero": "001-001-0000123",
      "cdc": "",
      "condicion": "CONTADO",
      "vencimiento": "",
      "moneda": "PYG",
      "cotizacion": 1,
      "contraparte": { "ruc": "4567890", "dv": 1, "razonSocial": "CLIENTE S.A." },
      "monto10": 1100000,
      "monto5": 0,
      "exenta": 0,
      "total": 1100000,
      "concepto": "Alquiler de vestido de fiesta",
      "asociado": { "numero": "", "timbrado": "" }
    }
  ]
}
```

- `origen.sistema`: `erp` o `alquiler`.
- `empresa.ruc`: RUC de la empresa que emitió o recibió los documentos. Contable sólo importa el paquete en la empresa con ese mismo RUC.
- `tipo`: `factura-venta`, `nota-credito-venta`, `factura-compra` o `nota-credito-compra`.
- `monto10`, `monto5` y `exenta`: importes **con IVA incluido**, en la moneda del documento. Contable calcula el gravado y el IVA.
- `asociado`: para notas de crédito, la factura a la que corresponden.
- `huella`: SHA-256 (hexadecimal) del texto `JSON.stringify(documentos)` exactamente como está en el archivo. Si no coincide, Contable rechaza el paquete porque fue modificado después de generarse.
- Duplicados: un documento con el mismo tipo de operación, tipo, RUC de la contraparte, timbrado y número que uno ya cargado se omite.
- Las garantías del alquiler **no** se exportan: no son ingresos ni se facturan.
