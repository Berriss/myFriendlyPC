# Roadmap de Hololive OCG Tracker

El 16 de diciembre de 2026 se verificaron HOCG-001 y HOCG-002 en el entorno local. El orden de las demás iniciativas sigue en evaluación.

| Orden sugerido | Resultado buscado | Iniciativas | Próxima decisión |
| --- | --- | --- | --- |
| 1. Preservar las decisiones del usuario | Poder borrar el precio de compra en ambos entornos y conservar las metas de Wishlist al agregar faltantes. | HOCG-001, HOCG-002 | Verificación completada para [precio de compra](revisiones/HOCG-001-revision-01.md) y [metas de Wishlist](revisiones/HOCG-002-revision-01.md). |
| 2. Revisar las restricciones de torneos EN | Detectar excesos sin bloquear el guardado. | HOCG-009 | [Publicación verificada](revisiones/HOCG-009-revision-01.md). HOCG-004 y HOCG-005 quedan pospuestas. |
| 3. Importación web prioritaria | Abrir una receta de Bushiroad en Studio desde un código o enlace, preservando impresiones. | HOCG-006B | Motor `G1–G3` cerrado (`17/17`). Aprobada [DEC-014](DECISIONES.md#dec-014): en desarrollo [G4](briefs/HOCG-006B-G4-integracion-mis-mazos.md) (índice estático MIT + vista previa en *Mis Mazos*); G5 desplegará proxy Cloudflare propio. |
| Por evaluar | Comprobar la consistencia de los archivos del catálogo. | HOCG-007 | Evaluar el uso real del CSV. |

La planificación prioriza las cartas individuales. La valoración de productos sellados (HOCG-003) queda pospuesta por su uso ocasional según [DEC-006](DECISIONES.md#dec-006). Las ideas nuevas se incorporan al [backlog](BACKLOG.md) antes de comprometer una entrega.

## Flujo de trabajo

1. El planificador revisa el estado del repositorio y presenta el problema, la evidencia y su recomendación. Guarda los estudios que lo requieran en `investigaciones/`.
2. El propietario puede pedir cambios, aprobar el alcance o posponerlo. Las decisiones se registran en [DECISIONES.md](DECISIONES.md).
3. Para cada entrega se mantiene un único archivo en `briefs/`. Un borrador permite discutir el alcance. El ejecutor recibe la versión aprobada y comprueba que sigue siendo válida en su copia.
4. El revisor contrasta los criterios con evidencias y registra los pendientes en [revisiones/](revisiones/README.md). Si falla un criterio, el trabajo vuelve al ejecutor con el mismo identificador.

Los relevos entre Codex y Gemini se resumen en [COORDINACION_AGENTES.md](../COORDINACION_AGENTES.md).
