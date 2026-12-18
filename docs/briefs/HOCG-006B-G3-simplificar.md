# HOCG-006B · Gemini 3 de 3 · Simplificación reversible y validación

v1.0 · P1 · [Instrucciones comunes](HOCG-006B-Gemini.md) · Requiere el [motor fiel revisado](HOCG-006B-G2-impresiones.md).

## Objetivo

Preparar el comportamiento de «Simplificar rarezas» para la futura vista previa. Entregar la lógica y pruebas en memoria. El interruptor visual se implementará al integrar Mis Mazos.

## Trabajo

1. Mantener la receta original inmutable. Calcular desde ella cada vista con la opción desactivada por defecto. Conservar el resultado fiel y producir una lista explícita de cambios con línea, zona, número, cantidad, rareza, arte y productos antes y después.
2. Cuando se active, proponer la versión base documentada del mismo número disponible en el catálogo. Varias ediciones de una misma base verificada se pueden repartir con el motor anterior. Si hay varios artes base sin una referencia inequívoca, conservar el original e indicar la duda. Mantener una promo exclusiva sin base conocida y las impresiones pendientes de identificación. Evitar seleccionar por precio o por orden de llegada.
3. Si cambia el arte, marcarlo expresamente para revisión previa. Recalcular cobertura y faltantes desde cero, incluso cuando converjan varias rarezas en un producto. Agrupar solo al final por zona y producto. Conservar líneas de procedencia. No modificar las cantidades, el número, las zonas ni los excesos de HOCG-009.
4. Probar el flujo completo con datos sintéticos sin red y, si se dispone de la referencia reducida de 3WACT, contrastarla localmente con la [revisión del piloto](../revisiones/HOCG-006B-worker-revision-01.md). No reactivar el Worker. Si falta la muestra real, declarar el alcance simulado. No incorporar materiales de terceros al repositorio sin confirmar permisos.

## Aceptación

| ID | Prueba | Resultado exigido |
| --- | --- | --- |
| G3-1 | Abrir la receta sin opciones | Misma asignación fiel del brief 2. El control 3WACT conserva 1/50/20 y cinco copias S y cinco P en Main. |
| G3-2 | S con base C confirmada y cambio de ilustración | Solo al activar se propone C. Se detalla el cambio de arte y rareza. |
| G3-3 | Promo exclusiva, dos artes base posibles y línea pendiente | Sin sustitución silenciosa. Cada caso conserva el original y explica el motivo. |
| G3-4 | Dos variantes convergen en cuatro copias de una base con dos propias | Dos cubiertas y dos faltantes. Los totales por número y zona permanecen idénticos. |
| G3-5 | Activar, desactivar y repetir tres veces con los mismos datos | Resultado fiel restaurado exactamente, sin acumulación ni mutaciones. |
| G3-6 | Catálogos local y cloud simulados con igual entrada y luego con un producto ausente | Paridad con datos idénticos y diferencias explicables cuando falta el producto. Sin operaciones de Firebase. |

Entregar comparación de ambos modos, pendientes por causa y riesgos para la futura vista previa. Separar los resultados del motor de las tareas pendientes de interfaz, servicio y guardado.
