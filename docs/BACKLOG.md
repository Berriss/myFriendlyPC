# Backlog de Hololive OCG Tracker

Este registro centraliza el estado de cada iniciativa. Las prioridades, tamaños y riesgos iniciales son estimaciones del planificador. La creación de una entrada no autoriza su ejecución.

| ID | Iniciativa | Estado | Prioridad | Tamaño | Riesgo | Decisión pendiente o dependencia |
| --- | --- | --- | --- | --- | --- | --- |
| HOCG-001 | [Borrar el precio de compra en local](briefs/HOCG-001-precio-compra.md) | COMPLETADA | P1 | S | Medio | [DEC-002](DECISIONES.md#dec-002) · [Revisión 01](revisiones/HOCG-001-revision-01.md) · 7/7 criterios verificados. |
| HOCG-002 | [Preservar metas de Wishlist al agregar faltantes](briefs/HOCG-002-metas-wishlist.md) | COMPLETADA | P1 | S | Medio | [DEC-004](DECISIONES.md#dec-004) · [Revisión 01](revisiones/HOCG-002-revision-01.md) · 8/8 criterios verificados. |
| HOCG-003 | [Conciliar sellados en la valoración vendible](investigaciones/2026-12-16-coleccion-wishlist.md#hocg-003) | POSPUESTA | P3 | M | Medio | [DEC-006](DECISIONES.md#dec-006) · Uso ocasional de sellados. Retomar si afecta al seguimiento de las cartas. |
| HOCG-004 | Respaldo estático de mazos recomendados | IDEA | P2 | S | Medio | Elegir fuente y frecuencia de actualización de [deck_presets.json](../static/data/deck_presets.json), hoy vacío. |
| HOCG-005 | Curaduría de tiers y mulligan para HoloArchive | IDEA | P2 | L | Medio | Definir fuentes, criterios de clasificación y responsable de validación. La carga de los 115 mazos ya fue confirmada. |
| HOCG-006 | Importación de Deck Log en línea | IDEA | P2 | M | Medio | Evaluar demanda, costes y mantenimiento del proxy previsto en [Firebase](../static/js/firebase-cloud.js#L2437). |
| HOCG-007 | Conciliar etiquetas y subtipos entre CSV y JSON | IDEA | P3 | S | Bajo | Identificar consumidores del CSV y revisar su generación. [Comparación inicial](../COORDINACION_AGENTES.md#hallazgos-para-contrastar-antes-de-intervenir). |
| HOCG-008 | Marcar mazos armados y reservar cartas de forma opcional | POSPUESTA | — | — | — | [DEC-003](DECISIONES.md#dec-003) · Mantener la rotación libre de cartas. Evaluar la reserva voluntaria más adelante. |

## Cómo mantener el registro

- Asignar el siguiente número libre `HOCG-NNN` después de comprobar que la iniciativa sea nueva. Mantener el ID aunque cambie la prioridad.
- Las prioridades van de P0 (crítica) a P3 (baja). El tamaño va de XS (muy acotado) a XL (conviene dividirlo).
- Estados de análisis y decisión — IDEA, EN INVESTIGACIÓN, EN DEFINICIÓN, PROPUESTA, APROBADA, POSPUESTA o DESCARTADA.
- Estados de entrega — BRIEF LISTO, EN DESARROLLO, EN REVISIÓN o COMPLETADA. Enlazar el brief vigente y la revisión cuando existan. Reservar COMPLETADA para criterios verificados.
- Registrar las [decisiones del propietario](DECISIONES.md) y revisar el [roadmap](ROADMAP.md) cuando cambie el orden de trabajo.
