# HOCG-005 · Clasificación y guías de mulligan

17 de diciembre de 2026 · Codex Planificador · Base `e73aecb` · [Backlog](../BACKLOG.md) · [Pospuesta por DEC-008](../DECISIONES.md#dec-008)

## Estado observado

La [galería pública](https://hololive-ocg-tracker-sb.web.app) devolvió 116 publicaciones de tipo `recommended` en modo invitado. Todas incluyen resumen y plan de juego, y 96 tienen opciones de reemplazo. Las 115 de HoloArchive llevan tier Trial y carecen de notas y listas de mulligan. La única de tier B, «Mono Kanata Base manual [Chocolat]», incluye notas y siete referencias iguales para ambos órdenes de salida. Tiene la misma composición que «Mono Kanata [Chocolat]».

El [generador de HoloArchive](../../scripts/build_holoarchive_presets.py#L295) fija Trial y listas vacías. Esos valores no acreditan un nivel competitivo. El [cargador local](../../scripts/load_deck_presets_sqlite.py#L97) actualiza esos campos por nombre al reimportar. Antes de ampliar la curaduría conviene decidir cómo conservar ediciones manuales.

## Qué mide el Simulador

El [editor](../../static/js/views/decks/preset-pickers.js) ya permite seleccionar cartas por orden de salida. El [Simulador](../../static/js/views/simulator/engine.js#L619) mide si aparece al menos una carta señalada en la apertura simulada tras los reemplazos. No evalúa si conviene conservar esa mano.

Prueba local con la composición de Mono Kanata y las siete referencias de la guía manual. Los códigos hBP01-009, hBP01-010, hBP01-104, hBP01-114, hBP06-090, hBP01-012 y hBP01-013 cubren 31 de 50 copias del Main, incluidas 11 de las 12 Debut. En 15.000 manos con robo natural, saliendo primero y semilla 20261217, el indicador fue 99,99 %. La métrica de mesa segura fue 81,44 % tanto con la lista como sin ella. Una lista amplia puede producir un porcentaje poco útil para decidir.

## Contexto aportado por el propietario

El documento de origen carecía de una guía de mulligan y de un tier explícito por receta. El propietario usa Trial de forma provisional para las 115 importaciones y asignó B a su versión manual de Mono Kanata por experiencia de juego. Quiere completar las fichas caso a caso, posiblemente con otros jugadores. Considera incierto el entorno global tras la llegada de Hololive Summer. Las tier lists informales del documento tienen valor contextual.

## Qué se puede comprobar

- La [sección oficial de mazos de torneo EN](https://en.hololive-official-cardgame.com/deck/tournament/) estaba vacía en la consulta. [HolocaArchive](https://holocaarchive.com/ja/metagame) publica resultados por Oshi para el entorno japonés y [KLXCards](https://klxcards.com/decks/methodology/) declara cobertura parcial. No se verificó una fuente con cobertura suficiente para clasificar las 115 recetas en el formato global.
- Las recetas de Fuwamoco y Shiori Core excedían el límite de ASMR Microphone. El seguimiento de las restricciones y la verificación de ambos reemplazos se documentaron en [HOCG-009](HOCG-009-restricciones-en.md).

## Propuesta para discutir

1. **Tier.** Mantener la revisión humana. Para contrastarla, registrar evento EN, fecha, cartas permitidas, enlace, posición, Oshi y lista cuando esté disponible. Si solo se conoce el Top 8, informar presencia en ese grupo. Calcular qué proporción de usuarios de un arquetipo llegó al Top 8 requiere saber cuántos lo jugaron en todo el torneo.
2. **Mulligan.** Probar en el chat con Mono Kanata. Recoger criterios del jugador sobre cinco manos de ejemplo. Reservar otras diez sin respuestas visibles para que el jugador y la IA decidan por separado si conservar o cambiar, tanto saliendo primero como segundo. Comparar motivos, desacuerdos y errores de reglas. Un acierto en Kanata solo aporta evidencia para esa lista. Validar la guía con quien juega cada mazo antes de publicarla.
3. **Revisión automática.** Considerar avisos de restricciones por formato y fecha, independientes del tier. No sustituir cartas automáticamente.

La prueba de mulligan queda pospuesta. Se mantienen los tiers y guías existentes.
