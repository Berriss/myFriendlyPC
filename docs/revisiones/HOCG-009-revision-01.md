# HOCG-009 · Revisión 01 · Restricciones competitivas EN

**18 de diciembre de 2026 · Codex Planificador.** [Brief v1.0](../briefs/HOCG-009-restricciones-en.md) · [DEC-009](../DECISIONES.md#dec-009) · [Entrega 97027ad](https://github.com/Berriss/myFriendlyPC/commit/97027ad64c960f06e2f559bd17a89471da6174cf) en `main`, sobre `e73aecb`.

## Verificación independiente

En una copia de Fuwamoco sustituí la Sub PC por ASMR Microphone (S) 733240. El mazo ya contenía ASMR Microphone (C) 733239. Usé SQLite temporal y perfiles aislados de Brave con el adaptador cloud invitado e imágenes de prueba. Antes del cambio, en ambos entornos y tamaños, el mazo se guardaba y solo indicaba que estaba completo. Repetí la prueba con la entrega final en ambos temas. Tras recargar la página comparé la Oshi y las 21 líneas por producto, zona y cantidad. También verifiqué la actualización de un mazo existente.

| Criterio | Resultado observado | Veredicto |
| --- | --- | --- |
| CA-01 | Las [pruebas de reglas](../../tests/deck-restrictions.test.mjs) y la revisión del cálculo por mazo confirman que una copia de cada restringida pasa. El nombre, la región de Deck Log y LIMITED no cambian el resultado. | Cumple |
| CA-02 | La galería y el detalle sumaron las dos impresiones. Importar 2 IRyS y 3 ASMR Microphone mostró ambos excesos con códigos, cantidades, máximo 1, fecha y enlace oficial. | Cumple |
| CA-03 | El mazo mostró «Completo» y «Excede el límite EN». Guardar, recargar, abrir, editar y volver a guardar conservó las dos copias. También se comprobó el aviso en una lista incompleta. | Cumple |
| CA-04 | Revisé Mis Mazos, Studio, vista previa, galería y editor de recomendados. Guardé una copia con ambas impresiones en el editor local. La lista con hBP99-999 indicó revisión incompleta y mantuvo los excesos conocidos. | Cumple |
| CA-05 | Comprobé lista y JSON. Quitar la segunda impresión eliminó el aviso, deshacer lo restauró, rehacer lo quitó y aplicar la cantidad del comparador lo restauró. El ejecutor verificó copia, simulador, exportación JSON, apertura del diálogo PDF e importación con respuesta simulada de Deck Log. | Cumple |
| CA-06 | Revisé controles y atajos vinculados a [canQuickFillMax4](../../static/js/views/decks/rules.js). El ejecutor corrigió el texto de ayuda y probó también arrastrar con Shift. Las restringidas admiten suma manual y carecen de ×4. Friendly PC conserva ×4 y siguen las excepciones de copias ilimitadas. | Cumple |
| CA-07 | Añadí a las 115 recetas aisladas dos copias de prueba de Fuwamoco y Shiori Core con una segunda ASMR Microphone en lugar de una Sub PC. Solo las dos copias mostraron avisos. | Cumple |
| CA-08 | En local e invitado, 1440 × 960 y 393 × 852, claro y oscuro, los 53 archivos JavaScript de la aplicación respondieron HTTP 200 con MIME adecuado. Sin errores de consola ni desbordamiento horizontal de página. | Cumple |

## Pruebas y publicación

- Verifiqué 15 pruebas de Rust y 11 de JavaScript, incluidas las cinco de Wishlist. La revisión de sintaxis y dependencias identificó 51 módulos alcanzables y 39 acciones, sin ciclos, imports relativos sin extensión ni cruces entre vistas hermanas.
- El 17 de diciembre, Desarrollador Hololive publicó solo Firebase Hosting. El chat se interrumpió por límite de uso después de ejecutar la prueba de humo. Revisé los registros del despliegue y de las cuatro combinaciones de pantalla y tema en [producción](https://hololive-ocg-tracker-sb.web.app). En todas cargó el catálogo de Firestore, se conservaron las dos impresiones de cada restringida al guardar como invitado y se leyeron 116 publicaciones sin excesos. Cero errores de consola o HTTP. La comparación con Git cubrió 55 recursos de la aplicación y otros 6 archivos estáticos.
- El 18 de diciembre confirmé directamente el SHA remoto de `origin/main` y comparé los 14 archivos web modificados con el commit. Todos devolvieron HTTP 200 y coincidieron byte por byte. La versión de entrada es `20261217-1`.

**Cierre · 8/8 criterios verificados.** Las escrituras se probaron en SQLite temporal y como invitado. No se probaron escrituras autenticadas en Firestore ni una conexión real a Deck Log. Los códigos sin resolver se señalan al importar y el guardado conserva las cartas identificadas. La [lista EN](../../static/js/views/decks/en-restrictions.js) requiere actualización manual ante cambios del [reglamento](https://en.hololive-official-cardgame.com/news_detail/deck-construction-rules/).
