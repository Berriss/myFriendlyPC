# Roadmap de Hololive OCG Tracker

El 16 de diciembre de 2026 se verificaron HOCG-001 y HOCG-002 en el entorno local. El orden de las demás iniciativas sigue en evaluación.

| Orden sugerido | Resultado buscado | Iniciativas | Próxima decisión |
| --- | --- | --- | --- |
| 1. Preservar las decisiones del usuario | Poder borrar el precio de compra en ambos entornos y conservar las metas de Wishlist al agregar faltantes. | HOCG-001, HOCG-002 | Verificación completada para [precio de compra](revisiones/HOCG-001-revision-01.md) y [metas de Wishlist](revisiones/HOCG-002-revision-01.md). |
| 2. Mejorar los datos de referencia | Disponer de un respaldo de recetas útil y distinguir información estratégica disponible de información aún sin curar. | HOCG-004, HOCG-005 | Determinar qué fuente mantener y qué contenido editorial priorizar. |
| Por evaluar | Ampliar la importación online y comprobar la consistencia de los archivos del catálogo. | HOCG-006, HOCG-007 | Evaluar la demanda de Deck Log y el uso real del CSV. |

La planificación prioriza las cartas individuales. La valoración de productos sellados (HOCG-003) queda pospuesta por su uso ocasional según [DEC-006](DECISIONES.md#dec-006). Las ideas nuevas se incorporan al [backlog](BACKLOG.md) antes de comprometer una entrega.

## Flujo de trabajo

1. El planificador revisa el estado del repositorio y presenta el problema, la evidencia y su recomendación. Guarda los estudios que lo requieran en `investigaciones/`.
2. El propietario puede pedir cambios, aprobar el alcance o posponerlo. Las decisiones se registran en [DECISIONES.md](DECISIONES.md).
3. Para cada entrega se mantiene un único archivo en `briefs/`. Un borrador permite discutir el alcance. El ejecutor recibe la versión aprobada y comprueba que sigue siendo válida en su copia.
4. El revisor contrasta los criterios con evidencias y registra los pendientes en [revisiones/](revisiones/README.md). Si falla un criterio, el trabajo vuelve al ejecutor con el mismo identificador.

Los relevos entre Codex y Gemini se resumen en [COORDINACION_AGENTES.md](../COORDINACION_AGENTES.md).
