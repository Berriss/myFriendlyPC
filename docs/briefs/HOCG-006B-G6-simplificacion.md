# HOCG-006B · G6 · Simplificar rarezas usando primero la colección

19 de diciembre de 2026 · v1.0 · P1 · Base `06b4e51` · [Aprobado para desarrollo y publicación](../DECISIONES.md#dec-017). [DEC-016](../DECISIONES.md#dec-016) · [Evidencia de producción](../revisiones/HOCG-006B-G5-revision-01.md)

## Problema reproducible

En Mis Mazos, importar 3WACT en modo fiel y activar «Simplificar rarezas» produce cero cambios. De las seis líneas S/P, cinco muestran literalmente `sole_en_base_printing_for_card_number`. La sexta es Normal PC S ×2, con varios artes base.

El [generador](../../scripts/build_decklog_en_index.py) condiciona la verificación de una base única a que tenga un único producto resuelto. El [simplificador](../../static/js/views/decks/decklog-simplify.js) descarta las demás antes de consultar el [resolutor](../../static/js/views/decks/decklog-resolver.js), que ya admite repartir impresiones compartidas entre ediciones. En el índice de esta versión, las 42 entradas con estado `single_base_unresolved_product` remiten a una base `multi_edition`. Son candidatas a revisión, sin garantía de disponibilidad en cada catálogo.

## Comportamiento requerido

1. Mantener el modo fiel por defecto. Preservar la impresión original, incluidas S, P y artes alternativos. En ambos modos, entre productos equivalentes de una impresión, priorizar las copias propias disponibles. Desactivar la opción debe reconstruir el resultado fiel a partir de la receta original.
2. Solo al simplificar, aceptar una base documentada del mismo número aunque se comercialice en varias ediciones. Para el índice actual, evaluar también `single_base_unresolved_product` cuando hay una única impresión base EN, con un único manage_id candidato y entrada multi-edición coherente. Verificar juego, región, número, rareza base, referencia de arte, ediciones y candidatos activos mediante las reglas del resolutor. Una misma impresión compartida es válida si sus productos están vinculados inequívocamente. No generalizar a toda entrada con `verified: false`. No confiar en similitud visual, posesión o un único producto visible para resolver artes ambiguos.
3. Separar el cambio voluntario de rareza del reparto por edición. El primero puede cambiar arte y debe indicarse en la vista previa. Para el segundo exigir mismo número, arte y rareza de destino. Ante varios artes sin equivalencia verificada, productos contradictorios, base ausente o promo exclusiva, conservar el original y explicar por qué.
4. Reutilizar la asignación global de `resolveDeckLogRecipe` con el inventario completo del mazo. Reservar primero las coincidencias específicas dentro de esta ejecución. Repartir entre ediciones equivalentes hasta cubrir la demanda o agotar las copias propias. Asignar solo el faltante a un producto elegible con desempate estable, sin elegir por precio. Excluir productos ausentes del catálogo activo. Cada copia se usa una sola vez por mazo y se puede reutilizar en otro mazo. No reasignar mazos ya guardados.
5. En [la vista previa](../../static/js/views/decks/decklog-import-ui.js) mostrar cambios, cantidades, rarezas, diferencias de arte y motivos en español. Por ejemplo, «Se conserva la versión S porque hay varios artes base posibles». Usar un mensaje legible para motivos desconocidos. No mostrar códigos internos. Normalizar extensiones .png y .webp al comparar arte. Mantener trazabilidad de origen, avisos HOCG-009 y totales por número y zona.

## Control 3WACT

Resultados esperados con el índice de referencia y un catálogo de prueba con todos los equivalentes válidos. Registrar diferencias reales de disponibilidad. Evitar reglas especiales por código o producto.

| Carta | Cantidad | ID original → base | Resultado |
| --- | ---: | --- | --- |
| So, That Makes You My Enemy | 1 | 255 → 135 | S → U |
| Retro PC | 1 | 490 → 377 | S → C |
| Totsumachi | 1 | 786 → 667 | S → U |
| Sub PC | 3 | 570 → 19 | P → C |
| Chakimaru | 2 | 1682 → 845 | P → C |
| Normal PC | 2 | 251 | Mantener S mientras el vínculo con el arte base siga sin verificar |

## Criterios de aceptación

| ID | Prueba | Resultado exigido |
| --- | --- | --- |
| G6-1 | 3WACT con datos de control | En fiel, 5 S y 5 P en Main. Al simplificar, cinco líneas cambian, ocho copias en total. Permanecen dos S. Siempre 1/50/20. |
| G6-2 | Sub PC ×3 con tres propias solo del segundo producto elegible, luego con una 646608 y dos 718896 | En el primer caso asignar las tres al segundo. En el segundo repartir 1+2. Cero faltantes en ambos. Invertir el orden del catálogo conserva el resultado. |
| G6-3 | Friendly PC C 1702 ×4 con dos 707388 y dos 707411 | Repartir 2+2 en ambos modos. Si falta 707411 en el catálogo, excluir su inventario y mostrar dos faltantes. Otro mazo puede reutilizar las mismas copias. |
| G6-4 | Dos líneas convergen en cuatro copias de una base con dos propias | Dos cubiertas y dos faltantes. Sin doble conteo, pérdida de líneas ni alteración de límites EN. |
| G6-5 | Normal PC, promo sin base, base ausente, colisión y motivo desconocido | Conservar original y explicar el motivo en español. Ningún identificador técnico visible. Verificar también que una base única ya admitida sigue funcionando. |
| G6-6 | Alternar tres veces, abrir Studio y comprobar persistencia en entorno aislado | Recuperar el fiel exacto. Studio recibe los productos elegidos. Sin autoguardado. Guardar y reabrir solo en SQLite temporal o perfil de prueba. |
| G6-7 | Local y Hosting, escritorio y 393×852, claro y oscuro | Sin desbordamientos ni errores. Alternar no consulta al Worker ni a Firestore por carta. Verificar sustitución efectiva en web autenticada sin guardar. Indicar qué pruebas fueron simuladas. |

## Entrega

Mantener módulos puros y contrato del índice vigente. Preferir corrección en el consumidor compatible con la caché actual. Si cambia el generador, conservar compatibilidad anterior, probar determinismo y documentar diferencias. Sin cambios en Worker, cuotas, Firebase Auth, reglas, catálogo TCGplayer, colección, Wishlist ni editor Admin. No reabrir G5.

Añadir pruebas en tests/decklog-simplify.test.mjs, tests/decklog-resolver.test.mjs y tests/decklog-import-ui.test.mjs según corresponda. Ejecutar [AGENTS.md](../../AGENTS.md) sección 4, suites completas JS, Python, Rust y Worker, y versionar recursos. Tras aprobación aplicar [DEC-007](../DECISIONES.md#dec-007) al alcance web, verificar SHA y smoke de Hosting. Entregar resultados por criterio, comparación antes/después por producto y cualquier limitación.
