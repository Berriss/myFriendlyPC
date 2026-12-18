# HOCG-006B · Gemini 1 de 3 · Índice auxiliar de impresiones EN

v1.0 · P1 · [Instrucciones comunes](HOCG-006B-Gemini.md) · Requiere únicamente el contrato del piloto.

## Objetivo

Producir una referencia de solo lectura para identificar variantes de Deck Log en el catálogo TCGplayer. Mantenerla independiente del catálogo y reproducible fuera del navegador.

## Trabajo

1. Crear un generador Python independiente en scripts/, pruebas con datos sintéticos e instrucciones de ejecución. Recibir por parámetro archivos locales de cartas, productos y una proyección del catálogo. Separar la obtención de archivos de la generación. Sin llamadas durante el uso de la app.
2. Consultar el [modelo de Qrimpuff](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/model/src/lib.rs#L604-L645), [cartas](https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_cards.json) y [productos](https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_products.json). Documentar versión, procedencia, huellas de entradas, atribución y condiciones de redistribución. Hasta aclararlas, mantener el resultado real fuera de Hosting y Git. Entregar el generador y ejemplos sintéticos aunque la distribución siga pendiente.
3. Producir JSON determinista con versión de esquema, clave compuesta por juego, región, número e identificador de impresión, rareza, referencia de arte, ediciones posibles, productos candidatos y motivo de la clasificación. Preservar identificadores como texto donde corresponda. Documentar cómo se verifica un grupo de arte idéntico y una impresión base. Sin prueba suficiente, conservar la incertidumbre. Excluir imágenes, textos de cartas, precios y datos de usuarios.
4. Cruzar solo cartas. Normalizar códigos de set con tabla explícita y pruebas. Contrastar ID propuesto, número, rareza y edición. La similitud visual o un ID sugerido por terceros no bastan por sí solos. Separar coincidencia única, misma impresión en varias ediciones, varios productos en una edición, discrepancia y ausencia. Evitar sobrescribir claves repetidas.
5. Informar totales por categoría, colisiones, tamaño en bytes y gzip. Contrastar las [63 excepciones históricas](../investigaciones/HOCG-006B-excepciones-en.md). En la referencia web hubo 2.219 propuestas únicas de 2.282, 41 multi-edición, 14 con varios productos y 8 discrepancias. El catálogo local difería. Explicar variaciones por versión o entorno sin forzar los conteos.

## Aceptación

| ID | Prueba | Resultado exigido |
| --- | --- | --- |
| G1-1 | Repetir generación con los mismos insumos | Mismo JSON y SHA-256. Las fechas variables quedan fuera del contenido reproducible. |
| G1-2 | Friendly PC hBP05-074 EN | 1231 C apunta a 690108, 1354 S a 690109 y 1702 C reconoce las ediciones hSD12 y hSD13. Distinguir candidatos de productos disponibles. |
| G1-3 | Identificador 24 en EN y JP | La Cheer EN no se confunde con la Oshi JP. Las claves ajenas a EN quedan excluidas o señaladas. |
| G1-4 | Colisión, promo dudosa, edición desconocida y producto ausente | Diagnósticos auditables, sin asignación arbitraria ni pérdida silenciosa. |
| G1-5 | Comparar estado antes y después | Catálogo y datos intactos. Ejemplo mínimo de índice y contrato consumible por el [brief 2](HOCG-006B-G2-impresiones.md). |
