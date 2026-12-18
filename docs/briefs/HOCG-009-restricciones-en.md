# HOCG-009 · Advertencias de restricciones competitivas EN

**Versión 1.0 · 17 de diciembre de 2026 · Aprobada para desarrollo y publicación**

Base `main` en `e73aecb`. P2 · M. [DEC-009](../DECISIONES.md#dec-009) · [Investigación y recetas de referencia](../investigaciones/HOCG-009-restricciones-en.md) · [Seguimiento](../BACKLOG.md).

## Objetivo

Avisar cuando una lista exceda los máximos de la [edición inglesa](https://en.hololive-official-cardgame.com/news_detail/deck-construction-rules/). El propietario aprueba avisos informativos sin bloquear el guardado. Un mazo casual o histórico puede estar completo y exceder una restricción EN al mismo tiempo.

## Comportamiento

- **RF-01.** Módulo puro versionado en `static/js/views/decks/`. Desde el 20 de noviembre de 2026, IRyS (hBP01-030) y ASMR Microphone (hBP07-101) admiten una copia **cada una**. Mantener juntos fecha, fuente y máximos. Agrupar por número de carta dentro de cada mazo, sumando impresiones. Independiente del nombre, etiqueta LIMITED, región de Deck Log, colección y otros mazos.
- **RF-02.** Compartir la evaluación entre local y cloud en el flujo de [rules.js](../../static/js/views/decks/rules.js). Separar el resultado de `isLegal`, `violations`, límites estructurales y persistencia. Recalcular al cargar o cambiar la receta. Si hay cartas sin identificar, indicar revisión EN incompleta y conservar los excesos conocidos. Evitar certificar legalidad integral.
- **RF-03.** Indicador textual en las tarjetas afectadas de Mis Mazos y Trial & Recomendados. En vista previa, Studio y editor de recomendados, mostrar cada exceso con nombre, código, cantidad, máximo, vigencia y enlace oficial. Ejemplo de aviso breve «ASMR Microphone · hBP07-101 · 2 copias · Máximo EN 1». Mantener visible el estado estructural. Aviso legible sin depender solo del color, sin diálogos ni confirmaciones.
- **RF-04.** Ocultar el llenado rápido ×4 en buscador, lienzo y modal para ambas cartas, incluido el atajo equivalente. Mantener suma y resta manual, arrastre y los límites estándar. No impedir guardar, reabrir, copiar, comparar, simular, importar o exportar por un exceso EN. No sustituir ni reducir cartas automáticamente.
- **RF-05.** Validar los resultados de las vías de importación ya disponibles, incluida la carga desde listas, JSON y Deck Log. No ampliar conectores. No cambiar esquemas, reglas, autenticación, tiers, mulligan ni datos reales. Fuwamoco y Shiori Core ya fueron corregidos. Usar copias aisladas para reproducir sus versiones anteriores.

## Criterios de aceptación

| ID | Comprobación | Resultado |
| --- | --- | --- |
| CA-01 | Una de cada una, otra IRyS con código distinto y un segundo mazo | Sin aviso indebido ni acumulación entre mazos. |
| CA-02 | Dos impresiones del mismo número y dos excesos simultáneos | Una advertencia por número, con suma, límite, fecha y fuente correctos. |
| CA-03 | Mazo completo 1/50/20 con exceso y mazo en construcción | Aviso independiente del estado estructural. Guardar y reabrir conserva las cantidades y el aviso, sin pasos extra. |
| CA-04 | Mis Mazos y recomendados, vista previa, Studio y editor de recomendados | Indicadores y detalle coherentes en cada superficie. Una carta sin identificar produce revisión incompleta. |
| CA-05 | Agregar y quitar, deshacer y rehacer, importar y aplicar cambios del comparador | Avisos actualizados inmediatamente. Copiar, simular y exportar siguen disponibles. |
| CA-06 | Controles de edición | Sin ×4 ni relleno equivalente en restringidas. Se puede añadir la segunda a mano. Friendly PC conserva ×4 y las copias ilimitadas sus excepciones. |
| CA-07 | Copias de Fuwamoco y Shiori Core antes y después del cambio de DEC-008 | Aviso con dos ASMR Microphone que desaparece al sustituir una por Sub PC. Las recetas originales quedan intactas. |
| CA-08 | Paridad local y cloud, escritorio y móvil 393 × 852, claro y oscuro | Avisos legibles, sin desbordamiento ni regresiones de navegación, controles o guardado. |

## Entrega y publicación

Seguir [AGENTS.md](../../AGENTS.md) y [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md). Respetar el DAG, versiones de recursos y modularidad. Añadir pruebas repetibles. Usar SQLite temporal y datos aislados en cloud. Distinguir invitado de autenticado. Ejecutar la verificación de la sección 4 de AGENTS.md.

Conforme a DEC-007, hacer commit solo de la implementación y sus pruebas, push, comprobar SHA remoto, desplegar Hosting y ejecutar la prueba de humo en la web publicada. Preservar los cambios de planificación del otro chat. Comunicar al planificador SHA, URL, resultados por criterio, pruebas y limitaciones. El planificador registra la revisión.
