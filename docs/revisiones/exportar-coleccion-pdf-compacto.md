# Colección · PDF compacto · Cierre técnico

2026-12-22 · Desarrollador Hololive. Maqueta PDF compacto aprobada por Sebastián vía DOT. Revisión independiente pendiente.

## Alcance

- PDF A4 de seis columnas con márgenes de 10 mm, filas de 45 mm, encabezados contabilizados y contexto «continúa» al partir un grupo. La vista móvil conserva tres columnas para lectura.
- Cada impresión muestra su rareza vigente entre paréntesis, con borde y texto de contraste independiente del color. Sin rareza se indica explícitamente. Concordancia singular/plural de impresiones y copias.
- Identidad de agrupación calculada a partir de tipos exactos, nombres Oshi y nombres confirmados por número de carta del catálogo completo. La resolución no cambia nombre, rareza, productId ni inventario. Alias exactos AI Koyori hBP06-084 Spot, La+ Darknesss y Ouro Kuronii hBP01-092; FUWAMOCO se conserva como identidad independiente. No se divide en sus integrantes ni se fusiona ningún Support o Cheer. Sufijos de impresión conocidos solo se quitan de la agrupación cuando el nombre base está confirmado. Los casos sin tipo/nombre siguen identificados explícitamente.
- Auditoría pendiente de la fuente: 682245 figura como La+ Darknesss (P) (hBP04-054) y tiene rarity C. El documento muestra (C), sin sustituir el valor de catálogo.
- Sin cambios a JSON, Wishlist, datos de catálogo ni permisos.

## Medición reproducible

Mismo conjunto ficticio de 57 impresiones y 145 copias, con IDs de catálogo reales, siete imágenes JPEG del CDN de catálogo y las demás sustituidas por imágenes de prueba que identifican el productId. Antes desde el árbol de d443c46; después con el nuevo diseño. Brave en A4, PDFs físicos comprobados con pdfinfo/pdftotext y raster a 100 dpi.

| Organización | Páginas antes | Páginas después |
|---|---:|---:|
| Edición | 5 | 4 |
| Holomem | 5 | 3 |
| Rareza | 5 | 3 |
| Holomem y rareza | 8 | 7 |

Margen mínimo visible medido: 4,83 mm antes, 9,91 mm después (100 dpi, margen CSS 10 mm). Las páginas físicas igualan el conteo de la vista previa. Sin encabezados huérfanos ni pérdida de impresiones/cantidades en la prueba de presupuesto. Verificación de los siete JPEG reales, rareza y cantidades por productId; PDF parcial Kronii 645755 ×3 y 645756 ×4, una página. Render real de 682245 con C; agrupado bajo La+ Darkness. Casos negativos de alias y tipos en pruebas unitarias.

## Verificación local

- 81 JavaScript, 19 Rust y 8 Worker aprobadas. Sintaxis, DAG, capas, imports y registro de acciones.
- Brave aislado de 1280×900 y 393×852, ambos temas. 71 recursos JS válidos, cero errores y ninguna escritura real. Los 58 registros ficticios del JSON completo (57 poseídos y una Wishlist pendiente) se restauraron y compararon íntegramente en SQLite temporal.
- Selección y filtros conservados, y PDF Wishlist físico de una página en cuatro perfiles. Para simular el diálogo de impresión bloqueante de Wishlist en navegador headless se extendió únicamente su temporizador de limpieza en el script de pruebas; se comprobó el medio print. No se modificó el código Wishlist.
- Evidencia temporal: `/tmp/hocg-collection-compact.5QAED4/fixture.json` `/tmp/hocg-collection-compact.5QAED4/browser.cjs` `/tmp/hocg-collection-compact.5QAED4/before.log` `/tmp/hocg-collection-compact.5QAED4/after-verified.log` `/tmp/hocg-collection-compact.5QAED4/physical-metrics.json` `/tmp/hocg-collection-compact.5QAED4/before-holomem-1280-light.pdf` `/tmp/hocg-collection-compact.5QAED4/after-holomem-1280-light.pdf` `/tmp/hocg-collection-compact.5QAED4/after-partial-393-dark.pdf`. No se incluyen los artefactos en Git.

## Publicación

Pendiente de SHA, release, humo público y revisión independiente DOT.
