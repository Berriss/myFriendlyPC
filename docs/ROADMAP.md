# Roadmap de Hololive OCG Tracker

El 16 de diciembre de 2026 se verificaron HOCG-001 y HOCG-002 en el entorno local. El orden de las demás iniciativas sigue en evaluación.

| Orden sugerido | Resultado buscado | Iniciativas | Próxima decisión |
| --- | --- | --- | --- |
| 1. Preservar las decisiones del usuario | Poder borrar el precio de compra en ambos entornos y conservar las metas de Wishlist al agregar faltantes. | HOCG-001, HOCG-002 | Verificación completada para [precio de compra](revisiones/HOCG-001-revision-01.md) y [metas de Wishlist](revisiones/HOCG-002-revision-01.md). |
| 2. Revisar las restricciones de torneos EN | Detectar excesos sin bloquear el guardado. | HOCG-009 | [Publicación verificada](revisiones/HOCG-009-revision-01.md). HOCG-004 y HOCG-005 quedan pospuestas. |
| 3. Importación web prioritaria | Abrir una receta de Bushiroad en Studio desde un código o enlace, preservando impresiones. | HOCG-006B | [G6 verificada 7/7](revisiones/HOCG-006B-G6-revision-01.md) en `1a9693f`. Importación EN y simplificación opcional publicadas. |
| 4. Mejorar el importador | Distinguir acciones, abrir Deck Log primero y explicar cambios de rareza. | HOCG-010 | [Completada](revisiones/HOCG-010-revision-01.md). |
| 5. Detalle y críticos | Validar críticos de las 2nd y unificar la ficha compartida. | HOCG-011 | [Completada](revisiones/HOCG-011-revision-final.md). |
| 6. Wishlist y PDF | Ocultar metas cumplidas, vaciar con confirmación y unificar la selección para el PDF. | HOCG-012 | [Publicada y verificada](../COORDINACION_AGENTES.md#2026-12-19--dot--cierre-hocg-012-y-selector-pdf). |
| Completado | Compartir colección mediante PDF compacto, seleccionar copias exactas y conservar respaldo JSON. | HOCG-016 | [Relevo y cierre verificado](briefs/HOCG-016-RELEVO-EXPORTAR-COLECCION-GEMINI.md); [refinamiento visual final](revisiones/exportar-coleccion-cantidad-rareza.md) publicado en Hosting `9177aa3` (`20261223-1`). Cerrado por el propietario. |
| Completado | Comparar mazos desde galería y compactar acciones de Studio. | HOCG-017 | [Publicación y revisión independiente](revisiones/HOCG-017-comparar-y-studio.md), `1b21c16` (Hosting `20261223-2`); ajuste complementario PDF directo/JSON secundario en `0396bdf` (Hosting `20261224-4`). Ambos cerrados por el propietario. |
| Completado | Cobertura exacta de colección y orden en ambos sentidos. | HOCG-018 | [Verificación y cierre](revisiones/HOCG-018-cobertura-trial.md), `cba6137`. |
| Completado | Regreso rápido al listado conservando filtros, foco y borradores. | HOCG-019 | [Verificación y cierre](revisiones/HOCG-019-volver-a-mazos.md), `4b7ac3b`. |
| Completado (web) | Registrar todas las copias o faltantes desde Studio y ambas previews, con fidelidad v4.1. | HOCG-020 | [Verificación y cierre](revisiones/HOCG-020-studio.md), `c6c4ea5` (`20261224-12`). SQLite local no forma parte de la entrega publicada. |
| Por evaluar | Comprobar la consistencia de los archivos del catálogo. | HOCG-007 | Evaluar el uso real del CSV. |

La planificación prioriza las cartas individuales. La valoración de productos sellados (HOCG-003) queda pospuesta por su uso ocasional según [DEC-006](DECISIONES.md#dec-006). Las ideas nuevas se incorporan al [backlog](BACKLOG.md) antes de comprometer una entrega.

## Flujo de trabajo

1. El planificador revisa el estado del repositorio y presenta el problema, la evidencia y su recomendación. Guarda los estudios que lo requieran en `investigaciones/`.
2. El propietario puede pedir cambios, aprobar el alcance o posponerlo. Las decisiones se registran en [DECISIONES.md](DECISIONES.md).
3. Para cada entrega se mantiene un único archivo en `briefs/`. Un borrador permite discutir el alcance. El ejecutor recibe la versión aprobada y comprueba que sigue siendo válida en su copia.
4. El revisor contrasta los criterios con evidencias y registra los pendientes en [revisiones/](revisiones/README.md). Si falla un criterio, el trabajo vuelve al ejecutor con el mismo identificador.

Los relevos entre Codex y Gemini se resumen en [COORDINACION_AGENTES.md](../COORDINACION_AGENTES.md).

### 2026-12-28 · Cierre de las últimas entregas

HOCG-018, HOCG-019 y HOCG-020 (web) quedan cerradas por Sebastián. No hay desarrollo ni despliegue web pendiente de estas entregas. Para nuevas iniciativas consultar el backlog; no reanudar el candidato SQLite sin un alcance y autorización propios.
