# HOCG-009 · Restricciones de copias en torneos EN

17 de diciembre de 2026 · Codex Planificador · [Propuesta](../BACKLOG.md) · [DEC-008](../DECISIONES.md#dec-008)

## Corrección puntual verificada

La [lista oficial de la edición inglesa](https://en.hololive-official-cardgame.com/news_detail/deck-construction-rules/) vigente desde el 20 de noviembre de 2026 permite una copia de IRyS (hBP01-030) y una de ASMR Microphone (hBP07-101) por mazo, con límites independientes.

| Publicación | Firestore | SQLite | ASMR Microphone | Sub PC (hSD01-018) |
| --- | --- | --- | --- | --- |
| Fuwamoco [Chocolat] | local_36 | 36 | 2 → 1 | 0 → 1 |
| Shiori Core [Chocolat] | local_39 | 39 | 2 → 1 | 1 → 2 |

Se usó la impresión común de Sub PC que ya tenía Shiori Core (producto 646608). La escritura conjunta de los dos documentos verificó sus versiones previas y se limitó a `cards` y `updatedAt`. Se contrastó cada campo después de la escritura. La transacción local conservó la misma composición que Firestore, incluida la Oshi original, 50 Main y 20 Cheer por mazo. La revisión posterior por número de carta encontró cero excesos de estas dos cartas en 116 publicaciones y 115 recetas locales.

El [cargador de HoloArchive](../../scripts/load_deck_presets_sqlite.py) reemplaza las recetas locales por nombre. Si se vuelve a importar la fuente original, comprobar las dos listas antes de sincronizar con Firestore.

## Primera versión propuesta

1. **Una lista EN versionada.** Definir número de carta, máximo, vigencia y fuente en un módulo puro de `static/js/views/decks/`. Actualizarlo cuando cambie el comunicado oficial y volver a revisar la galería. Usar el mismo módulo en local y en Firebase. Mantener la lista independiente del texto LIMITED y de la región del enlace Deck Log.
2. **Evaluación por mazo.** Reutilizar la suma por número de carta de [rules.js](../../static/js/views/decks/rules.js), combinando rarezas. Devolver los excesos EN por separado de la validación de estructura. Si hay cartas sin identificar, mostrar «Revisión EN incompleta». Evaluar al abrir, editar o importar. No guardar un resultado que pueda quedar obsoleto.
3. **Avisos en contexto.** En Mis Mazos y Trial & Recomendados, identificar los mazos afectados. En vista previa, Studio y editor de recomendados, mostrar carta, código, cantidad, límite y enlace al comunicado. Conservar la posibilidad de abrir, guardar, copiar, simular y exportar listas casuales o antiguas. Evitar que el botón ×4 rellene una carta restringida. Los cambios manuales que excedan el límite muestran el aviso. Cada sustitución queda a elección del jugador.
4. **Alcance del indicador.** Mostrar «Completo · 1/50/20» y, si procede, «Excede el límite EN» simultáneamente. «Sin excesos en la lista EN» solo cubre las restricciones revisadas. Una certificación integral de legalidad requeriría comprobar también el formato, los lanzamientos y las condiciones del evento.

## Pruebas propuestas

- Una IRyS y una ASMR Microphone juntas pasan. Dos impresiones del mismo número suman dos y generan aviso. Otra IRyS con distinto código queda fuera de esta restricción.
- Las dos composiciones anteriores disparan el aviso y las dos corregidas lo eliminan. Deshacer y rehacer, importar y aplicar diferencias en el comparador actualizan el estado.
- Verificar que se conserva el límite normal de Friendly PC, las excepciones de copias ilimitadas y la independencia entre mazos. Probar los avisos en ambos entornos, en móvil y escritorio, con temas claro y oscuro.

El propietario aprobó el [brief v1.0](../briefs/HOCG-009-restricciones-en.md) en [DEC-009](../DECISIONES.md#dec-009). Quedan fuera los reemplazos automáticos, la edición masiva, el scraping y los cambios de esquema.
