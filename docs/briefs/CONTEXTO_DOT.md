# Contexto Dot: My Friendly PC

> **Estado vigente (2026-12-28 UTC):** HOCG-016 a HOCG-020 cerradas por Sebastián. Última entrega web: [HOCG-020 v4.1](../revisiones/HOCG-020-studio.md), `c6c4ea5`, Hosting `20261224-12`. Las tres vistas y la integración con emulador fueron verificadas por DOT. No queda desarrollo web ni despliegue pendiente; SQLite local separado y sin migración autorizada. Consultar [backlog](../BACKLOG.md) para otras iniciativas.

> **Piloto de capturas (2026-12-20):** para su estado actualizado y las pruebas JP/EN, ver el [relevo para Gemini](RELEVO_PILOTO_CAPTURAS_GEMINI.md).

**Preparado por Dot · 19 de diciembre de 2026.** Punto de entrada para agentes que retomen el Hololive OCG Tracker. Este archivo resume el contexto; no reemplaza las reglas del repositorio ni autoriza cambios o despliegues.

> **Estado actualizado (2026-12-19):** este documento conserva la fotografía inicial y no indica trabajo pendiente. HOCG-011B ya está publicada (`5ee4b1d`); HOCG-012 y su selector PDF (`539890b`) también. Para retomar, lee [Coordinación](../../COORDINACION_AGENTES.md#2026-12-19--dot--cierre-hocg-012-y-selector-pdf) y el [relevo actualizado](RELEVO_EJECUTOR_ANTIGRAVITY.md).

## Qué leer primero

- [AGENTS.md](../../AGENTS.md): arquitectura y verificaciones obligatorias. [README.md](../../README.md): funciones y uso local.
- [Coordinación entre agentes](../../COORDINACION_AGENTES.md): relevos y protocolo de trabajo. [Backlog](../BACKLOG.md), [decisiones](../DECISIONES.md) y [roadmap](../ROADMAP.md): estado, alcance aprobado y prioridades.
- Para una tarea concreta, abre solo el brief, la decisión y los archivos pertinentes. Verifica primero la rama, el último commit y los cambios locales. Preserva el trabajo sin commit de otros agentes.

## Mapa rápido

El tracker reúne catálogo, colección, Wishlist, mazos, simulador, Trading y auditoría. El frontend usa módulos JavaScript nativos; la versión local usa Rust, Axum y SQLite, y la versión en línea usa Firebase Hosting y Firestore. Conserva la arquitectura modular y la paridad local/nube cuando corresponda. Para desarrollo y pruebas, sigue AGENTS.md.

## Entregas anteriores cerradas: HOCG-017 a HOCG-020

- HOCG-018: cobertura exacta y orden bidireccional, `cba6137` ([revisión](../revisiones/HOCG-018-cobertura-trial.md)).
- HOCG-019: navegación de retorno, preservación de filtros, posición y protección de borradores, `4b7ac3b` ([revisión](../revisiones/HOCG-019-volver-a-mazos.md)).
- HOCG-020: registro de todas las copias o faltantes, CTAs y radio buttons conforme v4.1 en Studio y previews, `c6c4ea5` ([revisión](../revisiones/HOCG-020-studio.md)).


2026-12-24 UTC: comparador desde galería y barra compacta de Studio publicados y verificados. El propietario dio por cerrado el desarrollo. Commit `1b21c16fa6f16fd541c6de5cbee14250f1a6f2f8`, web `20261223-2`, Hosting únicamente; 110 pruebas previas más revisión independiente de DOT en modo invitado. No quedan despliegues de HOCG-017 pendientes. [Resumen técnico](../revisiones/HOCG-017-comparar-y-studio.md) y [DEC-022](../DECISIONES.md#dec-022). Ajuste complementario cerrado por el propietario el 24 de diciembre: PDF directo en Mis Mazos y vista previa, JSON en Más acciones; commit `0396bdfcd2c46e1fcacab87bec563297e6831362`, Hosting `20261224-4`, 83 pruebas JS y revisión DOT, [DEC-023](../DECISIONES.md#dec-023). Sin Firestore ni datos reales. El siguiente bloque describe el estado histórico del 19 de diciembre, no una tarea activa.

## Punto de pausa: HOCG-011

Este estado corresponde a la revisión del 19 de diciembre. Confirma si cambió antes de retomar.

- **A: críticos de cartas.** El relevo del ejecutor registró el commit `457df03` en `main`, su publicación y la verificación en producción. No repetir el despliegue como paso de diagnóstico.
- **B: ficha compartida.** Quedó trabajo local sin commit en `static/index.html`, `static/css/styles.css`, `static/js/components/card-modal.js` y `static/js/main.js`, además del nuevo `static/js/components/card-detail.js`. Ya hay imagen ampliable, Baton Pass y presentación separada de efectos. Dot verificó la sintaxis de los tres JavaScript; la revisión no incluyó una prueba en navegador.
- **Siguiente verificación sugerida.** Contrastar el [brief HOCG-011](HOCG-011-detalle.md), la [maqueta B](../maquetas/HOCG-011B.html) y [DEC-020](../DECISIONES.md#dec-020). Probar la ficha en escritorio y móvil, en temas claro y oscuro; revisar foco y Escape, y verificar una carta con dos artes y crítico. No dar por comprobado lo que solo se vio en el código.

## Cómo tomar un nuevo encargo

Usa el identificador existente del backlog y limita la revisión al alcance pedido. Entrega qué se comprobó, qué falta y el siguiente paso. No infieras permiso para editar, publicar o reanudar una tarea solo por leer este documento.
