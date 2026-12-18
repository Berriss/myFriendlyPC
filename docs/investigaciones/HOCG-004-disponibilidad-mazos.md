# HOCG-004 · Disponibilidad de mazos recomendados

17 de diciembre de 2026 · Codex Planificador · Base `e73aecb` · [Backlog](../BACKLOG.md)

## Qué problema resolvería

La web consulta Firestore para mostrar las recetas. Si falla la carga inicial y Firebase Hosting sigue accesible, [el adaptador](../../static/js/firebase-cloud.js#L2994) intenta leer [deck_presets.json](https://hololive-ocg-tracker-sb.web.app/data/deck_presets.json). Ese archivo público contiene `[]` y [el exportador estático](../../scripts/export_static_catalog.py) no lo actualiza. La caché de catálogo en IndexedDB guarda cartas y ediciones. Las recetas cargadas se conservan en memoria.

Una copia estática permitiría consultar recetas durante algunos fallos de carga. No garantiza el arranque sin conexión ni permite recuperar por sí sola una versión anterior de Firestore. Si Firestore devuelve correctamente una lista vacía, el adaptador acepta ese resultado sin consultar el JSON.

## Verificación en la web pública

Se consultó [la galería](https://hololive-ocg-tracker-sb.web.app) en modo invitado con perfiles temporales y SQLite en modo de lectura. Se compararon las recetas por Oshi, zona, producto y cantidad, sin depender del orden de las cartas.

- Dos cargas normales devolvieron **116 publicaciones y 115 composiciones distintas**. Las 115 recetas locales coincidieron por nombre y composición con las publicadas.
- La publicación adicional, «Mono Kanata Base manual [Chocolat]» (tier B), comparte composición con «Mono Kanata [Chocolat]» (tier Trial). Un archivo generado solo desde SQLite omitiría esa publicación. La coincidencia de cartas no determina si ambas guías deben mantenerse.
- En un perfil nuevo se bloqueó la carga del SDK de Firebase únicamente en ese navegador. El catálogo de cartas siguió disponible desde Hosting. El JSON de recetas respondió HTTP 200 con una lista vacía y [la vista](../../static/js/views/decks/presets.js#L121) mostró «0 mazos publicados todavía».
- Al quitar el bloqueo y volver a entrar en Mazos, el contador siguió en cero. Recargar la página recuperó las 116 publicaciones. La simulación no mide la frecuencia de fallos reales.

## Recomendación pendiente de decisión

Mantener Firestore como fuente principal y posponer la copia estática. Si se decide mejorar el manejo de errores, priorizar un mensaje de carga fallida con una opción de recarga y distinguirlo del caso de una colección realmente vacía. Considerar una copia generada desde las publicaciones vigentes si se necesita consultar recetas durante interrupciones recurrentes. Tratar la recuperación ante borrados como una necesidad independiente.
