# HOCG-002 · Revisión 01 · Metas de Wishlist

**16 de diciembre de 2026 · Codex Planificador.** Revisión del [brief v1.0](../briefs/HOCG-002-metas-wishlist.md) sobre `main` en `1067210`, con HOCG-001 y HOCG-002 locales. La [reproducción inicial](../investigaciones/2026-12-16-coleccion-wishlist.md#hocg-002) documenta el comportamiento anterior.

## Implementación revisada

[Mazos](../../static/js/views/decks/index.js) y [Comparador](../../static/js/views/decks/compare.js) comparten [una función del dominio Mazos](../../static/js/views/decks/wishlist.js). Consulta una vez cada producto faltante al pulsar el botón. Si las copias propias o la meta activa ya alcanzan, omite la escritura. En los demás casos actualiza solo el estado de Wishlist y su meta. Se actualizó la versión de entrada en [index.html](../../static/index.html).

## Verificación independiente

El revisor probó en Brave con SQLite temporal y con el adaptador cloud invitado, usando mazos de prueba en memoria. Repitió antes y después 40 casos combinando dos entornos, cuatro puntos de entrada (vista previa personal y recomendada, Studio y Comparador) y cinco estados iniciales. En cada caso pulsó dos veces el botón y consultó la colección tras cada acción.

La carta de prueba fue Friendly PC (C), producto 690108. Para CA-01 a CA-04 había una copia propia y la receta pedía cuatro.

| Criterio | Resultado observado | Veredicto |
| --- | --- | --- |
| CA-01 | La meta de 8 se mantuvo en 8 con 7 pendientes. Antes bajaba a 4. | Cumple |
| CA-02 | La meta de 2 aumentó a 4 con 3 pendientes. | Cumple |
| CA-03 | La meta de 4 quedó en 4 con 3 pendientes. | Cumple |
| CA-04 | Con Wishlist inactiva y valor residual de 9, se activó una meta de 4. | Cumple |
| CA-05 | En pruebas adicionales con mazos de 4, 4 y 2, los objetivos no se sumaron. Cuatro copias cubrieron los tres por separado. Si solo faltaba la Oshi, Friendly PC quedó fuera de Wishlist. | Cumple |
| CA-06 | Friendly PC (S), producto 690109, conservó su meta de 6. Se mantuvieron las copias, precio de compra, notas, favorito, idioma y condición de la primera impresión. | Cumple |
| CA-07 | El botón de restar en Wishlist permitió reducir manualmente de 10 a 1 y quitar la carta en ambos entornos. | Cumple |
| CA-08 | Cambiar la meta de 2 a 10 tras abrir el mazo conservó 10 al pulsar el botón. La Oshi faltante recibió una meta de 1 o mantuvo una superior. Se simularon errores de lectura y escritura con reintentos satisfactorios. | Cumple |

## Calidad y límites

- El revisor ejecutó las [cinco pruebas de Wishlist](../../tests/deck-wishlist.test.mjs) con `node --test --test-isolation=none tests/deck-wishlist.test.mjs` y las 14 de Rust con `cargo test --offline`. Todas pasaron. Verificó sintaxis, 49 módulos alcanzables y 39 acciones registradas, sin ciclos ni cruces entre vistas hermanas.
- El revisor contrastó el registro de navegador del ejecutor para escritorio y móvil de 393 × 852, temas claro y oscuro, en local e invitado. Las ocho combinaciones cargaron los 51 archivos JavaScript con HTTP 200 y MIME válido, sin errores de consola. Las pruebas usaron datos aislados. Firestore autenticado y producción quedaron fuera de la validación.
- Si una lectura falla, el lote no escribe. Si una escritura falla a mitad del proceso, las anteriores pueden persistir. El revisor confirmó en ambos entornos que el botón se rehabilita y reintentar completa lo pendiente sin duplicar metas. Las lecturas y escrituras son operaciones separadas. No se probó edición simultánea desde dos dispositivos.
