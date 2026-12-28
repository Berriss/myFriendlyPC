# HOCG-013 · Huellas visuales, feedback y evaluación futura

Fecha: 2026-12-20. Estado: observaciones para retomar; no se inició desarrollo.

## Huella visual actual

- El importador toma una banda del arte (habitualmente x=12 %, y=18 %, ancho=76 %, alto=25 % de la carta detectada). La alternativa Pass 2 comienza más abajo y solo se intenta si la principal queda sin candidato. El recorte se reduce a 16 × 8 píxeles; son 128 muestras RGB y 384 valores normalizados durante el cálculo. Como descriptor de 8 bits por canal ocupa 384 bytes antes de Base64; el aporte no guarda la captura original.
- Compara distancia de color (65 %) y similitud de los cambios de luminancia en horizontal y vertical (35 %); prueba desplazamientos de hasta una celda. Menor distancia es mejor. La confianza categórica usa umbrales y separación de candidatos; no es una probabilidad calibrada. El contexto puede reordenar candidatos no seguros.
- El arte compartido permite comparar capturas EN y JP sin depender del idioma, pero no basta para distinguir impresiones con la misma ilustración. No sustituye la lectura de cantidades ni la confirmación manual de la impresión.
- Referencia: [reglas visuales](../../static/js/views/decks/capture-visual-rules.js) y [feedback de captura](../../static/js/views/decks/capture-feedback.js).

## Qué guarda el consolidado

- Los aportes voluntarios combinan el descriptor con la identidad confirmada, región, sección y datos de la pasada. Son ejemplos etiquetados, no imágenes de entrenamiento completas. El script enlaza aportes aceptados a `snapshotId` y guarda metadatos y conteos del lote en `captureKnowledgeSnapshots/{dayKey}`; no actualiza el índice de catálogo ni incorpora esos aportes al ranking global.
- **Antes:** leer `pendingRead` en el paso del workflow o contar `captureFeedback` con `status=pending` mediante acceso administrador en solo lectura. **Después:** `entryCount` son aceptados, `flaggedCount` duplicados y `rejectedCount` inválidos. Revisar que se aplicaron las escrituras: el resumen de GitHub se imprime antes de escribir y no reemplaza la comprobación en Firestore.
- La clave del snapshot es la fecha del aporte, no un ID único de ejecución. Repetir una consolidación del mismo día con aportes tardíos puede sobrescribir los conteos del día; un acumulado por suma de snapshots no es un histórico fiable hoy. Si no hay aportes pendientes no se crea un snapshot nuevo. La consulta pública del 20/12 no devolvió snapshots ni ejecuciones del workflow; no permite inferir que hubiera cero aportes pendientes.
- Referencia: [workflow diario](../../.github/workflows/consolidate-capture-feedback-daily.yml) y [consolidador](../../scripts/consolidate_capture_feedback.py).

## Siguiente trabajo propuesto

1. Verificar en solo lectura la primera corrida con aportes reales. Registrar por ID de ejecución: fecha UTC, límites del lote, pendientes leídos, aceptados, duplicados e inválidos, snapshots afectados y pendientes restantes con el mismo corte temporal. Distinguir el plan del resultado aplicado. Cubrir reintentos, aportes tardíos y no contar dos veces la misma huella.
2. Probar fuera de producción una señal opcional de reordenamiento del Top 3 basada en descriptores aceptados y deduplicados. Mantener el índice actual como línea base, limitar la influencia del feedback y dejar fuera etiquetas contradictorias y huellas de procedencia dudosa.
3. Comparar base y variante sobre capturas reservadas, separadas por mazo y sin casi duplicados entre ajuste y evaluación. Medir aciertos Top 1/Top 3, ausencia o abstención, falsos candidatos y resultados por idioma/formato. No promover si aumenta el error; conservar confirmación manual y abstención. Si en el futuro se quiere mostrar un porcentaje, calibrarlo contra resultados reales antes de llamarlo probabilidad.

## Auditoría de casos reales y calibración (HOCG-014)

**Estado: pendiente de diseño.** Evaluar una sección **Auditoría → Importación por captura**, inicialmente de solo lectura y para administradores. No se ha iniciado la auditoría ni el desarrollo. No modifica la consolidación, las reglas de Firestore, el índice global ni las puntuaciones.

### Inventario y calidad de las muestras

- Inventariar todos los casos reales disponibles: capturas del piloto y aportes voluntarios registrados hasta la fecha de corte. Separar sintéticos, capturas sin anotación y aportes históricos incompletos; distinguir una revisión de la calidad de la muestra de una validación de la carta exacta.
- Contar casos, mazos distintos y aportes pendientes/aceptados/duplicados/rechazados. Buscar copias exactas y casi duplicados, etiquetas contradictorias, cartas ambiguas, recortes defectuosos y sesgos de cobertura por idioma, resolución, formato, sección y pasada. No inferir que un aporte aceptado por el consolidador tiene identidad visual verificada.
- Registrar, donde exista, fecha o lote UTC, origen, versión del reconocedor/índice, metadatos técnicos de captura, Top 3 con distancias y margen, identidad confirmada y motivo de revisión. Marcar los metadatos ausentes como tales; su captura futura sería un cambio independiente y no deberá añadir imágenes originales ni identificadores personales a la telemetría.
- Mantener ejemplos de fallos, abstenciones y correcciones: medir solo sobre aportes confirmados puede sesgar los resultados. La primera vista mostraría agregados y motivos de exclusión; no expondría huellas, capturas originales ni datos de usuario.

### Evaluación antes de calibrar

- Congelar una reserva verificable por **mazo o grupo de mazos casi idénticos**; para medir evolución, reservar días posteriores completos evitando cruces del mismo grupo. Etiquetar la referencia de forma independiente antes de puntuar. No usar esa reserva para elegir pesos o umbrales; si se usa para ajustar, crear una reserva nueva.
- Comparar versión actual y candidata sobre la misma reserva. Reportar denominadores, Top 1/Top 3, falsas sugerencias (especialmente las marcadas como seguras), abstenciones y cobertura. Separar por idioma y calidad cuando haya suficientes muestras. No mostrar similitud como un porcentaje de certeza sin validar la calibración.
- Automatizar primero el informe, no el despliegue. El primer entregable es el inventario agregado, los casos no evaluables, las reglas de deduplicación y un protocolo repetible base/candidata. Cualquier cambio productivo requiere decisión posterior; no se confirma una impresión automáticamente.
