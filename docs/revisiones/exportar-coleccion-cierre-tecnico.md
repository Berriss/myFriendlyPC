# Exportar colección · Cierre técnico

2026-12-22 · Desarrollador Hololive, entrega aprobada para publicación siguiendo DEC-007. Diseño de referencia: maqueta «My Friendly PC · Exportar colección», revisión 1 aprobada por Sebastián vía DOT. Revisión independiente DOT pendiente.

## Alcance

- Colección → Exportar colección. El acceso Respaldo abre el mismo módulo y dirige al respaldo JSON completo. Se conserva el esquema 1.0 y el importador vigente. La selección del PDF es independiente.
- Compartir PDF de todas las cartas poseídas o de impresiones seleccionadas por productId, con relectura antes de imprimir. Se conserva la cantidad poseída total, incluida normal y foil local.
- Búsqueda, edición, grupo, selección visible y persistencia al cambiar filtros. Vista previa paginada; cuatro organizaciones por edición, holomem, rareza y holomem/rareza. Oshi agrupada con su holomem, Soporte con subdivisiones normal/limitado/sin clasificación, Cheer separado y metadatos faltantes explícitos.
- Hojas con miniatura de la impresión, código, copias y encabezados de agrupación. Raíz de impresión propia, sin precios ni campos personales. Si una imagen o la lectura falla, no se prepara un PDF incompleto.
- Consulta fresca de colección en Firebase, con rechazo de escrituras pendientes y cambio de sesión. El respaldo local usa el endpoint existente. Sin cambios de esquema, importador de imágenes, reglas de Firestore o inventario real.

## Evidencia local

- 79/79 pruebas JavaScript, 19/19 Rust y 8/8 Worker. Sintaxis, imports explícitos, DAG y acciones verificados.
- Browser Brave aislado, 1280×900 y 393×852, claro y oscuro. 70 recursos JS con HTTP 200 y MIME correcto, cero errores. Imágenes sintéticas por productId y SQLite temporal.
- Backup de 27 entradas ficticias, incluidas 26 poseídas y una Wishlist sin copias, restaurado con el importador real en SQLite temporal. Comparación de entradas idénticas.
- PDF completo 26 impresiones, 31 copias: edición 2 páginas, holomem 3, rareza 2 y holomem/rareza 7. PDF parcial: dos impresiones Ouro Kronii hBP01-094, 645755 ×3 y 645756 ×4, 1 página. Verificación de los IDs exactos, cantidades, imágenes cargadas y ausencia de precio y nota privada en texto PDF.
- Filtros, selección persistente, vacío y grupos Soporte/Cheer comprobados. Pruebas de regresión Wishlist aprobadas. SDK Firebase simulado en pruebas de lectura fresca guest/registrado, indisponibilidad y escrituras pendientes.
- Evidencia temporal: `/tmp/hocg-collection-final.tCf5C4/smoke-final.log`, `/tmp/hocg-collection-final.tCf5C4/complete-1280-light.pdf`, `/tmp/hocg-collection-final.tCf5C4/partial-393-dark.pdf`, `/tmp/hocg-collection-final.tCf5C4/selector-393-dark.png`. Estos archivos de prueba no se incluyen en Git.

## Publicación

- Implementación publicada en GitHub, rama main, commit `a25926cdb929300deaa921d14c65b7b4735e4bf7`. SHA remoto verificado.
- Hosting exclusivamente desde el árbol limpio de ese commit. Proyecto `hololive-ocg-tracker-sb`, release `1797907914339000`, versión `6c68901fb3917545`, finalizada el 22 de diciembre de 2026 a las 02:51:54 UTC. Versión HTML `20261222-1` y hashes SHA-256 de los siete recursos modificados idénticos a Git.
- Humo público en cuatro perfiles invitados independientes, 1280×900 y 393×852, claro y oscuro, con 2.349 productos y 26 ediciones desde Firestore en lectura. 70 recursos JS válidos, cero escrituras de red y cero errores de consola. Se generaron los PDF completo y parcial, incluidos los cuatro órdenes, selección, filtros, vacío y JSON completo. Las dos impresiones Kronii se cargaron desde las URLs reales de catálogo y están embebidas como dos imágenes JPEG de 200×280 en el PDF parcial. Las demás imágenes se sustituyeron por fixtures. La restauración JSON se verificó en entorno SQLite local, no con usuarios reales.
- Regresión pública adicional de Wishlist PDF: una meta ficticia pendiente seleccionada e impresa en cuatro perfiles, con raíz de impresión independiente.
- Evidencia de humo público: `/tmp/hocg-collection-final.tCf5C4/public-smoke.log`, `/tmp/hocg-collection-final.tCf5C4/public-partial-393-dark.pdf`, `/tmp/hocg-collection-final.tCf5C4/public-selector-1280-light.png`; regresión Wishlist: `/tmp/hocg-collection-final.tCf5C4/wishlist-smoke.log`.
- Base SQLite real comprobada por SHA-256 idéntico al inicial. Sin cambios de reglas, datos, catálogo ni inventario real.

**Estado técnico del ejecutor:** publicación y humo aprobados.

## Revisión independiente DOT

2026-12-22, 02:56 UTC. Navegador cloud invitado, sin tocar inventario ni datos reales. Se confirmó `20261222-1` servido: acceso en Colección y acceso Respaldo al mismo diálogo. Con una impresión invitada preexistente (AZKi SEC, hBP07-006, ×1), Elegir cartas comienza sin selección y bloquea la descarga; al marcarla y filtrar por Soporte limitado queda incluida aunque no visible. Por holomem y luego rareza muestra AZKi / SEC; la imagen real 733049 de 200 px cargó y la ficha solo mostró código y cantidad. JSON descargado y leído: versión 1.0, tres entradas, una poseída. La selección PDF es independiente. No se generó un PDF descargable independiente en el navegador cloud: se inspeccionó el PDF parcial de Codex con Poppler, confirmando dos imágenes JPEG y cantidades ×4 y ×3, sin precios en el texto extraído. No se repitió de forma independiente la combinación de múltiples grupos o los cuatro tamaños/temas; cubierta por las pruebas del ejecutor. Pendiente menor, no bloqueante: concordancia singular de contadores (`1 impresiones · 1 copias`). Sin nuevo despliegue.
