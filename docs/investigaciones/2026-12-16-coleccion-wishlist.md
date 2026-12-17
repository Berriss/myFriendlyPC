# Colección y Wishlist · Hallazgos del 16 de diciembre de 2026

Codex Planificador · `main` en `1067210` · [Backlog](../BACKLOG.md)

HOCG-002 se reprodujo en navegador con datos aislados. HOCG-003 sigue pendiente de validación funcional.

## HOCG-002

### Agregar faltantes reduce una meta activa superior

La [Wishlist](../../static/js/views/wishlist/rules.js#L18) calcula pendientes restando las copias propias a la meta total. [Mazos](../../static/js/views/decks/index.js#L619) y [Comparador](../../static/js/views/decks/compare.js#L449) envían la cantidad requerida por el mazo como nueva meta. [Rust](../../src/api.rs#L794) y [Firebase](../../static/js/firebase-cloud.js#L2223) aplican el valor recibido cuando está presente.

**Validación del 16 de diciembre de 2026.** Se prepararon mazos de prueba en memoria con cuatro copias de Friendly PC (C), `productId 690108`, y una copia propia. Se pulsó dos veces el botón de agregar faltantes en Vista previa y, por separado, en el Comparador con la carta como incorporación al mazo B. Se consultó la colección tras cada acción en Brave, con SQLite temporal y con el adaptador cloud en modo invitado aislado.

| Meta inicial | Meta observada | Pendientes observadas | Meta propuesta |
| --- | --- | --- | --- |
| 8 | 4 | 3, antes eran 7 | 8 |
| 2 | 4 | 3 | 4 |
| 4 | 4 | 3 | 4 |
| Inactiva, con valor guardado de 9 | 4 | 3 | 4 |

Los 16 escenarios dieron el mismo resultado para cada meta inicial. Repetir la acción mantuvo la meta en cuatro. Se conservaron la cantidad propia, el precio, las notas y la meta de seis de otra impresión, Friendly PC (S), `productId 690109`. No se probaron Firestore autenticado ni el botón de Studio por separado.

**Propuesta para decidir.** Al agregar faltantes, conservar el máximo entre la meta activa del mismo producto y las copias requeridas por el mazo. Si la carta está fuera de Wishlist, usar solo las copias requeridas. Mantener la reducción manual desde Wishlist. Evitar que una regla global impida al usuario reducir su meta deliberadamente.

## HOCG-003

### Los productos sellados tienen distinto alcance según el indicador

| Superficie | Monto vendible | Copias vendibles |
| --- | --- | --- |
| KPI global en [Rust](../../src/api.rs#L291) y [Firebase](../../static/js/firebase-cloud.js#L1861) | Cartas y sellados | Cartas y sellados. El conteo de distintas solo incluye cartas. |
| Ediciones en [Rust](../../src/api.rs#L486) y [Firebase](../../static/js/firebase-cloud.js#L1946) | Cartas y sellados | Solo cartas |
| [Listado de Mi Colección](../../static/js/views/collection.js#L245) | El filtro pide solo cartas | Solo cartas |

**Caso para reproducir.** Usar una carta de 6 USD y un sellado de 12 USD de la misma edición, una unidad de cada uno y un corte de 5 USD. Se prevén 18 USD y dos copias en el KPI, 18 USD y una copia en la edición, y solo la carta en el listado. Repetir con un sellado como única posesión de la edición y comprobar la [etiqueta de la edición](../../static/js/views/collection.js#L390).

**Propuesta para decidir.** Conservar el valor patrimonial de los sellados y mostrar su contribución por separado, o limitar la vista vendible a cartas y explicitar el alcance. Evaluar el efecto en los totales anteriores antes de elegir. Mantener el corte por precio unitario y la privacidad de los montos.
