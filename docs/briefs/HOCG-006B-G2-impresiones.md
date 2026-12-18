# HOCG-006B · Gemini 2 de 3 · Resolución fiel e inventario

v1.0 · P1 · [Instrucciones comunes](HOCG-006B-Gemini.md) · Requiere el contrato revisado del [brief 1](HOCG-006B-G1-indice.md).

## Objetivo y contrato

Implementar una función pura que reciba receta normalizada, índice, catálogo activo y cantidades propias por producto. Devolver líneas de origen intactas, asignaciones por línea con productId, cantidad cubierta y faltante, pendientes con candidatos y motivo, totales por zona y un indicador de resolución completa. Conservar trazabilidad incluso si se agrupan resultados por zona y producto.

## Reglas

- Validar juego EN 8, región, campos, cantidades enteras positivas y datos de impresión. Si el índice falta o está desactualizado, conservar la receta y explicar qué falta. Comprobar los candidatos contra el catálogo activo en cada ejecución. Excluir productos sellados y ausentes.
- Coincidencia fiel por defecto. Solo intercambiar ediciones cuando se verifican el mismo número, arte y rareza. Mantener separados los artes alternativos y las rarezas S y P. El precio, nombre o rareza compartida no resuelven una ambigüedad.
- Entre equivalentes confirmados priorizar copias propias disponibles. Reservar primero las coincidencias específicas dentro de la receta. Repartir entre productos, descontando solo de un saldo temporal de esta ejecución. Resolver empates con un orden estable documentado. Asignar el remanente a un equivalente confirmado y señalar el faltante. Si la impresión es incierta, marcar pendiente en lugar de inventar un faltante.
- Separar posesión de identidad. Una carta identificada y sin copias sigue siendo válida para importar. No reservar cartas entre mazos. Mantener la cobertura por producto de [rules.js](../../static/js/views/decks/rules.js) y [Wishlist](../../static/js/views/decks/wishlist.js). HOCG-009 suma por número.
- Aplicar el mismo tratamiento a Oshi, Main y Cheer. Cada línea debe cumplir cantidad de origen igual a asignada más pendiente. Las copias cubiertas y faltantes suman la cantidad asignada. Evitar duplicar cobertura con líneas repetidas.

## Aceptación con catálogo sintético y local

| ID | Prueba | Resultado exigido |
| --- | --- | --- |
| G2-1 | Cuatro Friendly PC 1702 C con dos 707388 y dos 707411 verificadas equivalentes | Reparto 2+2, cero faltantes. Otro mazo independiente puede usar las mismas cuatro. |
| G2-2 | Quitar 707411 del catálogo activo dejando su inventario en la prueba | Nunca usar ese producto ni su saldo. Con dos 707388 propias, quedan dos faltantes si es el único equivalente verificado. |
| G2-3 | Dos líneas de tres y una copia con solo dos propias en total | Cuatro asignadas, dos cubiertas, dos faltantes. Repetir sin mutar los argumentos. |
| G2-4 | Mismo número con distinta rareza o arte y una promo en conflicto | Mantener las variantes identificadas. La dudosa queda pendiente con motivo, sin sustitución automática. |
| G2-5 | Índice ausente, imagen contradictoria o producto desaparecido | Conservar filas y totales, sin aparentar resolución completa. Cero consultas por carta. |
| G2-6 | Dos productos restringidos del mismo número | Comprobar que el evaluador existente suma las copias y mantiene el aviso sin bloquear el guardado. |

Entregar pruebas con catálogos de distinta disponibilidad y ejemplos de salida para el [brief 3](HOCG-006B-G3-simplificar.md).
