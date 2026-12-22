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

Pendiente de constancia de SHA, release de Hosting y humo público tras publicar. DOT hará la revisión independiente.
