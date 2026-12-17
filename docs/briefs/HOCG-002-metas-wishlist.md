# HOCG-002 · Proteger las metas de Wishlist al agregar faltantes

**Versión 1.0 · 16 de diciembre de 2026 · Aprobada para desarrollo**

Base de análisis `main` en `1067210` con HOCG-001 local sin commit. Prioridad propuesta P1, tamaño S. [Decisión DEC-004](../DECISIONES.md#dec-004) · [Seguimiento](../BACKLOG.md).

## Problema y alcance

Al agregar faltantes, [Mazos](../../static/js/views/decks/index.js) y el [Comparador](../../static/js/views/decks/compare.js) escriben la cantidad del mazo aunque la persona ya tenga una meta superior. [Reproducción previa](../investigaciones/2026-12-16-coleccion-wishlist.md#hocg-002) con Friendly PC (C), producto 690108, una copia propia y meta de ocho. Un mazo que pide cuatro reduce los pendientes de siete a tres.

Corregir únicamente la acción de agregar faltantes desde Vista previa (personal y recomendada), Studio y Comparador. Mantener el flujo actual sin pasos de confirmación adicionales.

## Reglas aprobadas

- **RF-01.** Para cada producto faltante, usar la cantidad total requerida por el mazo (una para la Oshi). Si la meta de ese mismo `productId` está activa, conservar la mayor entre esa meta y el total requerido. Si está inactiva, ignorar cualquier meta residual y activarla con el total requerido. Las copias propias solo se restan para calcular pendientes.
- **RF-02.** La operación debe ser repetible sin acumular cantidades entre mazos. Mantener la rotación libre de cartas de [DEC-003](../DECISIONES.md#dec-003). No reservar copias ni alterar la selección de faltantes o impresiones del Comparador.
- **RF-03.** Mantener las reducciones y eliminaciones manuales. Preservar las otras propiedades de colección y las metas de otras impresiones. No modificar objetivos si ya hay suficientes copias para el mazo.
- **RF-04.** Aplicar el mismo comportamiento en Rust/SQLite y en el adaptador Firebase. Si falla la consulta de la meta vigente, evitar sobrescribirla a ciegas e informar del error. Mantener los controles utilizables al terminar.

## Orientación técnica

Centralizar la regla en un único punto compartido por ambas acciones. Consultar datos vigentes al ejecutar la operación. El campo `wishlistTargetQty` de la diferencia del Comparador representa la receta B y no acredita la meta guardada. Evitar depender de una vista de Wishlist que podría no haberse abierto o estar filtrada. Evitar lecturas redundantes y escrituras si la meta ya alcanza. La estrategia concreta queda a criterio del ejecutor. Si se cambia un contrato, mantener la compatibilidad y la paridad entre entornos.

Conservar el DAG y las acciones existentes. No imponer un máximo global al guardado manual de colección. No incorporar reservas, migraciones, cambios de diseño ni dependencias nuevas. Actualizar la versión de los recursos afectados en `static/index.html`.

## Criterios de aceptación

Para CA-01 a CA-04 usar una copia propia y un mazo que requiere cuatro. En Comparador agregar la carta en el mazo B. Verificar la meta persistida tras volver a consultar y los pendientes de Wishlist.

| Criterio | Caso | Resultado |
| --- | --- | --- |
| CA-01 | Meta activa 8 | Conserva 8 y quedan 7 pendientes. |
| CA-02 | Meta activa 2 | Sube a 4 y quedan 3 pendientes. |
| CA-03 | Meta activa 4 | Sigue en 4 y quedan 3 pendientes. |
| CA-04 | Fuera de Wishlist con una meta residual 9 | Activa 4 y quedan 3 pendientes. |
| CA-05 | Repetir la acción y agregar desde un segundo mazo de cuatro | Sin acumulación. Con cuatro copias propias ambos mazos se cubren y no se crea una meta para esa carta. |
| CA-06 | Otra impresión del mismo número, por ejemplo 690109 con meta 6 | La otra meta sigue en 6. Se preservan cantidad, precio, notas, favorito, idioma y condición. |
| CA-07 | Reducir y quitar manualmente desde Wishlist tras agregar | La reducción persiste y restar desde una copia permite quitar la carta. |
| CA-08 | Meta cambiada después de abrir el mazo, Oshi faltante, y fallo de la operación | Se respeta el dato vigente. Para la Oshi se conserva una meta activa superior o se crea una de uno. Ante error se informa y permite reintentar. |

## Pruebas y entrega

1. Leer [AGENTS.md](../../AGENTS.md) y [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md). Revisar los cambios locales, preservar HOCG-001 y la documentación. Reproducir CA-01 antes de modificar y cubrir la regresión con pruebas repetibles.
2. Usar SQLite temporal y el adaptador cloud con datos aislados. Probar Vista previa, Studio y Comparador. Distinguir modo invitado de Firestore autenticado y evitar tocar producción o datos reales.
3. Cumplir la sección 4 de AGENTS.md, incluidos módulos, acciones, `node --check`, `cargo test --offline`, HTTP, consola y navegador en escritorio y móvil 393 × 852 con ambos temas. Si se toca Rust, comprobar el binario release.
4. Entregar al planificador los cambios, resultados por criterio, pruebas omitidas y limitaciones. Sin commit, push ni despliegue.
