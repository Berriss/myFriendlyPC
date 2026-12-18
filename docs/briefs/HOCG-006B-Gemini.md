# HOCG-006B · Encargo para Gemini en Antigravity

18 de diciembre de 2026 · Planificación de Codex · v1.0 · Base de referencia `006c90e` · P1

## Mensaje para iniciar el trabajo

Gemini, actúa como desarrollador de myFriendlyPC. Empieza por el brief 1 del motor de importación EN de Bushiroad Deck Log. Trabaja por entregas independientes. Devuelve la evidencia del primer brief a Codex Planificador para revisión antes de continuar. Si ya hay avances de otro agente, contrasta el estado de Git y coordina los archivos compartidos. Conserva todos los cambios ajenos.

| Orden | Brief | Entrega verificable |
| --- | --- | --- |
| 1 | [Índice auxiliar](HOCG-006B-G1-indice.md) | Generador reproducible e informe de cobertura |
| 2 | [Resolución fiel](HOCG-006B-G2-impresiones.md) | Líneas asignadas a productos existentes y pendientes explícitos |
| 3 | [Simplificación y validación](HOCG-006B-G3-simplificar.md) | Dos vistas reversibles de la receta y pruebas del flujo completo en memoria |

## Contexto y límites comunes

Leer [AGENTS.md](../../AGENTS.md), [coordinación](../../COORDINACION_AGENTES.md), [DEC-010 a DEC-013](../DECISIONES.md#dec-010), [investigación](../investigaciones/HOCG-006B-impresiones-deck-log.md) y [revisión del piloto](../revisiones/HOCG-006B-worker-revision-01.md). Revisar `git status -sb` y `git log -1 --oneline`. Los tres briefs forman la siguiente etapa de HOCG-006B. El piloto ya terminó y el Worker se retiró. La autorización temporal se agotó con esa prueba.

- Trabajar sin infraestructura nueva, consultas a cuentas de jugadores ni escrituras de datos reales. Sin desplegar, reclamar cuentas, activar Blaze o modificar reglas, sincronización TCGplayer, precios, inventario, Wishlist, mazos o recomendados. DEC-007 está dirigida a «Desarrollador Hololive». Este encargo a Gemini cubre preparación local y pruebas. La publicación se coordina por separado.
- Solo Deck Log EN. Dejar para otra entrega la interfaz de Mis Mazos, el servicio permanente, autenticación, caché y guardado. Mantener intacto el piloto y los importadores actuales. Los ejemplos deben poder ejecutarse sin red, cuentas o archivos de /tmp existentes.
- Usar el [contrato del Worker](../../pilots/decklog-worker/normalize.mjs). La receta contiene `title, code, region, gameTitleId, lines`. Cada línea conserva `zone, cardNumber, quantity, manage_id, rare, img`. Usar posición de origen como identificador estable dentro de la receta. Las zonas son `oshi`, `main` y `cheer`. La imagen es una referencia textual.
- Propuesta de módulos puros en `static/js/views/decks/` con imports relativos .js, sin dependencias de DOM, red, almacenamiento ni vistas hermanas. Pasar catálogo e inventario como argumentos. Mantener el DAG. Aplicar las comprobaciones y versiones de AGENTS.md que correspondan a cada cambio. No añadir dependencias al frontend.

## Entrega de cada brief

Informar base Git, archivos, decisiones, comandos reproducibles, resultado por criterio con evidencia, pruebas omitidas y límites. Ejecutar los tests nuevos, `cargo test --offline`, `node --test --test-isolation=none tests/*.test.mjs` y `node --test --test-isolation=none pilots/decklog-worker/worker.test.mjs`. Para cambios web cumplir la sección 4 de AGENTS.md, incluido navegador local en ambos temas y tamaños. Usar SQLite temporal y catálogo de prueba para cloud. Distinguir pruebas simuladas de observaciones reales. No declarar verificado un entorno que no se probó.
