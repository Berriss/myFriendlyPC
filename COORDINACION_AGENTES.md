# Coordinación de Codex y Gemini en myFriendlyPC

Este archivo sirve para pasar contexto entre sesiones de Codex y agentes de Gemini gestionados desde Antigravity. Cada agente debe leerlo desde su copia del repositorio. No hay sincronización automática entre los chats.

| Agente | Modelo | Última intervención registrada |
| --- | --- | --- |
| OpenAI Codex | GPT-6 | Reconocimiento inicial del 16 de diciembre de 2026 |
| OpenAI Codex · Planificador | GPT-6 | HOCG-006B · Piloto de Workers verificado · 18 de diciembre de 2026 |
| OpenAI Codex · Desarrollador Hololive | GPT-6 | HOCG-006B · Piloto publicado en Git y Worker temporal probado y retirado · 18 de diciembre de 2026 |
| Gemini en Antigravity | Gemini (planificación y ejecución en Antigravity) | HOCG-023 · Saneamiento Oshi Stage Skill y seguridad UI pública (`0ca732f`, `?v=20261229-8`) publicado, verificado, cerrado (`DEC-028`) y relevo a Codex · 30 de diciembre de 2026 |

## Planificación compartida

Consultar el [roadmap](docs/ROADMAP.md) para el orden propuesto, el [backlog](docs/BACKLOG.md) para el estado y el brief de cada iniciativa, y las [decisiones](docs/DECISIONES.md) para confirmar el alcance aprobado. Antes de abrir otra iniciativa, buscar el mismo problema en el backlog. Si ya tiene identificador, usarlo también en la investigación, el brief y la revisión.

## Publicación y prueba de humo

Desde el 17 de diciembre de 2026, el propietario autoriza de forma recurrente al ejecutor «Desarrollador Hololive» a publicar las entregas aprobadas de este proyecto según [DEC-007](docs/DECISIONES.md#dec-007). Esta decisión posterior prevalece sobre las antiguas notas de entrega sin publicación. Respetar cualquier excepción que indique el propietario.

1. Revisar los cambios y las pruebas de [AGENTS.md](AGENTS.md). Hacer commit del alcance aprobado, preservando el trabajo ajeno y excluyendo datos privados, secretos y artefactos locales.
2. Hacer push normal a la rama de entrega en `origin` y comprobar que el SHA remoto coincide. Si falla el push, resolver la causa antes de desplegar. Evitar sobrescribir trabajo remoto.
3. Desplegar la versión subida al proyecto Firebase `hololive-ocg-tracker-sb`. Usar Hosting para la web. Incluir reglas o índices de Firestore solo si forman parte de los cambios aprobados. Comprobar que los archivos publicados corresponden al commit.
4. **Siempre después del despliegue**, abrir [la web publicada](https://hololive-ocg-tracker-sb.web.app) en un navegador con perfil limpio. Comparar la versión del HTML y los recursos modificados con el commit. Revisar carga del catálogo, navegación, consola y red (JavaScript con HTTP 200 y MIME correcto, sin HTML sustituto). Probar el flujo afectado en escritorio y móvil de 393 × 852, en claro y oscuro. Usar modo invitado aislado para pruebas con datos de ejemplo y evitar escrituras en cuentas reales.
5. Informar SHA, rama, URL, alcance desplegado, pruebas y límites. Ante una discrepancia de versión, reintentar sin caché. Si persiste o falla el flujo, informar el fallo y mantener la publicación pendiente de validación. Repetir la prueba tras cada nuevo despliegue.

## Cómo pasar una tarea

1. Leer [AGENTS.md](AGENTS.md) para las reglas de desarrollo y [README.md](README.md) para el uso de la aplicación. Las instrucciones del usuario delimitan el trabajo de cada sesión.
2. Revisar `git status --short --branch`, `git log -1 --oneline` y los cambios locales antes de editar. Si hay trabajo simultáneo, acordar quién modifica cada archivo compartido, sobre todo `static/index.html`, `static/css/styles.css` y `static/js/main.js`.
3. Al entregar, si el alcance permite actualizar este documento, añadir una entrada fechada con la plantilla de abajo. Distinguir lo comprobado de lo inferido y dejar constancia de las pruebas omitidas. Si se trabaja en otra copia, compartir la entrada con el siguiente agente.

## Relevo del 16 de diciembre de 2026 · Codex · GPT-6

**Estado** — Reconocimiento terminado sobre `main` en `1067210`. La referencia local `origin/main` apuntaba al mismo commit. Ya había cambios sin preparar en `AGENTS.md` y `README.md`. Se conservaron intactos. El único archivo creado fue este documento, con autorización del usuario. No hay una tarea de implementación asignada.

**Puntos de entrada**

- [main.js](static/js/main.js) orquesta las vistas. El estado compartido vive en [state.js](static/js/core/state.js). Las llamadas entre vistas pasan por [actions.js](static/js/core/actions.js). Cada dominio registra sus eventos.
- [apiFetch](static/js/core/api.js) usa la API local de [Axum](src/api.rs) o el adaptador [Firebase](static/js/firebase-cloud.js). Revisar ambos al cambiar contratos y consultar [firestore.rules](firestore.rules) cuando afecten a datos o permisos.
- [El importador](src/importer.rs) prioriza las ediciones originales y omite la recarga de una base poblada salvo sincronización forzada. Los [mazos de HoloArchive](scripts/load_deck_presets_sqlite.py) tienen un proceso de carga separado.

**Comprobaciones realizadas** — Lectura de Git, instrucciones, código, informes locales y SQLite en modo de solo lectura. El análisis estático encontró 48 módulos accesibles desde `main.js`, 7 vistas y 39 acciones registradas. No detectó ciclos, imports relativos sin extensión, cruces entre vistas hermanas ni acciones invocadas sin registro. Hay 6 pruebas unitarias y 6 de integración en el código. No se ejecutaron pruebas, servidor, navegador ni operaciones remotas.

### Hallazgos para contrastar antes de intervenir

| Tema | Evidencia al cierre |
| --- | --- |
| Catálogo | SQLite contiene 26 ediciones y 2.367 productos, de los cuales 2.304 son cartas y 63 son sellados. Al comparar por `productId`, el CSV de `resources/` difiere del JSON en 232 campos `tags` y 62 campos `subtype`. En ambos campos coinciden SQLite y los JSON de `resources/` y `static/data/`. |
| Precio de compra | Al vaciar el precio, [el modal](static/js/components/card-modal.js) envía `purchasePrice: null`. En `upsert_collection`, Rust conserva el valor previo mediante `Option::or`. El adaptador Firebase admite borrarlo. Falta reproducir el flujo y acordar cómo distinguir un campo omitido de uno vaciado. |
| Mazos recomendados | Los 115 mazos locales tienen una Oshi, 50 Main y 20 Cheer. Todos son Trial y sus dos listas de mulligan están vacías. [El respaldo estático](static/data/deck_presets.json) contiene `[]` y [el exportador](scripts/export_static_catalog.py) no lo genera. No se verificó el contenido de Firestore. |
| Deck Log | La importación directa local usa [fetch_decklog.py](scripts/fetch_decklog.py). En línea depende de `window.HOLOLIVE_DECKLOG_PROXY_URL`, sin configuración en el repositorio. El código identifica esta integración como fase 2. |

Estos hallazgos no implican que se haya acordado implementarlos. Para futuros cambios de código, aplicar la verificación completa de la sección 4 de [AGENTS.md](AGENTS.md).

## Aclaraciones confirmadas por el propietario (2026-12-16)

- Los `115` mazos recomendados de HoloArchive ya están cargados en Firestore.
- Al comenzar el reconocimiento no existía un roadmap formal. El [primer roadmap](docs/ROADMAP.md) recoge propuestas pendientes de priorización.
- La distribución de tareas entre Gemini y Codex es flexible y depende principalmente de la disponibilidad de tokens y la naturaleza de cada tarea.
- Existe un chat independiente en Antigravity dedicado a la planificación, investigación y elaboración de briefs, con posibilidad de incorporar agentes planificadores adicionales en Codex a futuro.
- Tanto Gemini como Codex pueden desempeñarse como desarrolladores o revisores según lo defina el propietario.
- Los hallazgos del reconocimiento inicial de Codex son observaciones técnicas sujetas a revisión y no tareas automáticamente aprobadas para implementación.

## Relevo del 16 de diciembre de 2026 · 23:00 (America/Santiago) · Gemini en Antigravity · Planificador

- **Agente:** Google Gemini en Antigravity
- **Modelo:** Gemini 4 (modo planificación y ejecución en Antigravity)
- **Entorno:** Antigravity sobre Linux local (`myFriendlyPC`)
- **Rol:** Planificador y gestor de funcionalidades (etapa de reconocimiento y coordinación)
- **Estado:** `COMPLETADO`
- **Rama y commit de partida:** `main` en `1067210` (`origin/main` en el mismo commit)
- **Objetivo:** Revisar `AGENTS.md`, `README.md` y `COORDINACION_AGENTES.md`, evaluar el protocolo multi-agente y el diagrama propuestos, registrar las aclaraciones del propietario y formalizar la incorporación de Gemini en `COORDINACION_AGENTES.md`.
- **Archivos involucrados:** Lectura de `AGENTS.md`, `README.md`, `COORDINACION_AGENTES.md` e historial Git. Edición exclusiva de `COORDINACION_AGENTES.md`.
- **Cambios preexistentes identificados:** Modificaciones locales sin commit en `AGENTS.md` y `README.md` (provenientes de la actualización documental previa de esta misma sesión de Gemini) y archivo sin seguimiento `COORDINACION_AGENTES.md` creado por OpenAI Codex. Todos los cambios previos se conservaron íntegramente.
- **Cambios realizados:** Actualización de la fila de Gemini en la tabla inicial, incorporación de las aclaraciones confirmadas por el propietario y registro de este relevo de incorporación en `COORDINACION_AGENTES.md`.
- **Decisiones técnicas y observaciones sobre el protocolo:**
  - El protocolo general y la separación de responsabilidades (`AGENTS.md` para arquitectura, `README.md` para producto, `COORDINACION_AGENTES.md` para coordinación operativa) son sólidos y coherentes.
  - Se sugiere unificar la plantilla detallada del brief (17 campos) y la plantilla compacta existente (6 puntos) en una versión media (8–10 líneas) junto con una política de ventana móvil (mantener últimos 5 relevos activos en este archivo) para controlar el consumo de tokens.
  - Para materializar el bloque *"Briefs y roadmap compartidos"* del diagrama cuando participen ambos planificadores, se recomienda alojar briefs activos o en revisión en `docs/briefs/<feature>.md` (usando un formato *Express* para fixes menores y *Completo* para módulos nuevos).
  - Se recomienda referenciar brevemente `COORDINACION_AGENTES.md` dentro de `AGENTS.md` cuando el propietario lo autorice, y mantener ejecución secuencial por defecto sobre `main` para desarrolladores salvo uso explícito de ramas o `git worktree`.
- **Pruebas ejecutadas y límites:** Inspección de solo lectura de Git (`git status`, `git log -n 5`, rama/commit) y revisión completa de `COORDINACION_AGENTES.md`, `AGENTS.md` y `README.md`. No se ejecutaron pruebas de código, servidor ni navegador al no haberse modificado código fuente.
- **Pendientes y siguiente paso recomendado:** Esperar validación del propietario sobre las mejoras propuestas al protocolo (plantilla unificada, ubicación `docs/briefs/`, referencia en `AGENTS.md`) y confirmación sobre si desea revisar alguno de los hallazgos iniciales de Codex (p. ej. `purchasePrice: null` en Rust vs Firebase) o iniciar una nueva funcionalidad.

## Relevo del 16 de diciembre de 2026 · Codex Planificador · GPT-6

- **Base y rol.** `main` en `1067210`. Este chat de Codex se incorpora como planificador junto a Gemini en Antigravity. El propietario elige quién planifica, ejecuta y revisa cada iniciativa.
- **Alcance autorizado.** Registro de incorporación y estructura de planificación en `docs/`. Se conservaron los relevos anteriores y las ediciones locales de `AGENTS.md` y `README.md`. `COORDINACION_AGENTES.md` ya estaba sin seguimiento de Git.
- **HOCG-002 · Wishlist.** Tanto [Mazos](static/js/views/decks/index.js#L619) como el [Comparador](static/js/views/decks/compare.js#L449) envían la cantidad requerida sin comprobar la meta activa. Con una copia propia y una meta de ocho, agregar faltantes de un mazo que exige cuatro puede reducir la meta a cuatro. Se propone conservar la mayor de ambas metas para el mismo producto.
- **HOCG-003 · Vendibles.** Los KPI globales cuentan copias de sellados, el desglose por edición incluye su valor pero excluye sus copias y [Mi Colección](static/js/views/collection.js#L245) lista solo cartas. Falta decidir cómo representar los sellados. [Evidencia y casos para reproducir ambos hallazgos](docs/investigaciones/2026-12-16-coleccion-wishlist.md).
- **Precisión sobre HoloArchive.** En SQLite los 115 mazos tienen `preset_type = recommended` y `tier = Trial`. Estos campos son distintos. El propietario confirmó la carga en Firestore. El respaldo estático vacío es otro asunto.
- **Verificación y límites.** Inspección estática y consultas de solo lectura en SQLite. Sin pruebas de ejecución, navegador ni acceso a producción. Los hallazgos siguen pendientes de reproducción funcional.
- **Siguiente paso.** El propietario revisará la propuesta [HOCG-001 · Borrar el precio de compra](docs/briefs/HOCG-001-precio-compra.md). Es el único brief preparado. La implementación queda pendiente de su decisión. Gemini puede revisar la misma propuesta usando ese identificador.

## 2026-12-16 · Codex Planificador · HOCG-001 aprobada

En `main` sobre `1067210`, el propietario aprobó el [brief v1.0](docs/briefs/HOCG-001-precio-compra.md) y asignó la implementación a «Desarrollador Hololive» según [DEC-002](docs/DECISIONES.md#dec-002). Codex Planificador se encarga de la documentación y de revisar CA-01 a CA-07 una vez recibida la entrega. HOCG-002 queda fuera del alcance.

## 2026-12-16 · Codex Planificador · Cierre de HOCG-001

Desarrollador Hololive entregó los cambios de `src/models.rs`, `src/api.rs` y el archivo nuevo `src/api/tests.rs` sobre `main` en `1067210`. Codex Planificador revisó la entrega y registró [7/7 criterios cumplidos](docs/revisiones/HOCG-001-revision-01.md). Pasaron 14 pruebas Rust y las ocho combinaciones de navegador del ejecutor. La comparación cloud se limitó al modo invitado. La base real quedó intacta. Cambios locales sin commit, push ni despliegue. HOCG-002 sigue pendiente de decisión.

## 2026-12-16 · Codex Planificador · HOCG-002 aprobada

El propietario aprobó [HOCG-002 v1.0](docs/briefs/HOCG-002-metas-wishlist.md) para «Desarrollador Hololive» y su revisión por Codex Planificador. Base `main` en `1067210` con HOCG-001 sin commit. Preservar las metas activas al agregar faltantes. La reserva de cartas sigue pospuesta. Para los siguientes briefs aprobados consultar [DEC-005](docs/DECISIONES.md#dec-005).

## 2026-12-16 · Codex Planificador · Cierre de HOCG-002

Desarrollador Hololive centralizó la actualización de metas en [decks/wishlist.js](static/js/views/decks/wishlist.js) y añadió [cinco pruebas](tests/deck-wishlist.test.mjs). Codex Planificador verificó [8/8 criterios](docs/revisiones/HOCG-002-revision-01.md), incluida la rotación libre entre mazos. El frontend tiene ahora 49 módulos y 39 acciones. Pasaron las 14 pruebas Rust. Se probaron SQLite temporal y el adaptador invitado. Si se interrumpe una escritura, el usuario puede reintentar sin sumar copias. Cambios locales sobre `1067210`, sin commit, push ni despliegue.

## 2026-12-18 · Codex Planificador · Cierre de HOCG-009

Desarrollador Hololive publicó `97027ad` en `main` y Firebase Hosting. [Revisión independiente](docs/revisiones/HOCG-009-revision-01.md) con 8/8 criterios, 15 pruebas Rust y 11 JavaScript. Los avisos EN suman impresiones por número y permiten guardar. Hay 51 módulos y 39 acciones. Las pruebas de humo de escritorio y móvil en ambos temas pasaron en modo invitado. Actualizar [la lista EN](static/js/views/decks/en-restrictions.js) cuando cambie el comunicado oficial.

HOCG-005 sigue pospuesta. Si se vuelven a importar las recetas de HoloArchive, revisar los [cambios de Fuwamoco y Shiori Core](docs/investigaciones/HOCG-009-restricciones-en.md) antes de sincronizar.

## 2026-12-18 · Codex Planificador · HOCG-006B aprobada

Sobre `97027ad`, el propietario aprobó iniciar la importación directa de Deck Log por el [piloto aislado de Cloudflare Workers](docs/briefs/HOCG-006B-worker-deck-log.md). Encargo enviado a «Desarrollador Hololive» y revisión a cargo de Codex Planificador. Ver [DEC-012](docs/DECISIONES.md#dec-012). Mantener Firebase, catálogo, precios, colección y Wishlist intactos.

Para la integración posterior, [la investigación](docs/investigaciones/HOCG-006B-impresiones-deck-log.md) documenta 2.219 coincidencias únicas de 2.282 identificadores EN y [63 excepciones](docs/investigaciones/HOCG-006B-excepciones-en.md). Conservar rareza y arte por defecto. Una edición distinta es intercambiable al importar si coinciden número, arte y rareza. «Simplificar rarezas» será opcional y reversible. Separar las líneas por impresión desde el principio y tener en cuenta la región incluso si el identificador coincide.

## 2026-12-18 · Codex Planificador · HOCG-006B · Piloto completado

[Revisión 01](docs/revisiones/HOCG-006B-worker-revision-01.md) con 6/6 criterios. Confirmé `006c90e` en `origin/main` y la coincidencia de las 21 líneas de 3WACT en local y en Cloudflare. Desarrollador Hololive recuperó la receta desde el Worker temporal autorizado por [DEC-013](docs/DECISIONES.md#dec-013) y verificó su retirada con HTTP 404. Sin cambios de Firebase ni servicio activo. La web aún no importa directamente los códigos. Siguiente etapa propuesta para [HOCG-006B](docs/BACKLOG.md) · identificar productos sin modificar el catálogo y probar la simplificación reversible.

## 2026-12-18 · Codex Planificador · Briefs para Gemini

[Instrucciones y tres briefs del motor HOCG-006B](docs/briefs/HOCG-006B-Gemini.md). Empezar por el índice auxiliar, continuar con la resolución fiel y terminar con la simplificación reversible. Revisar cada entrega por separado. El piloto remoto ya se retiró. Esta preparación no inicia otra ejecución ni publicación.

## 2026-12-18 · 03:00 (America/Santiago) · Gemini Planificador · Cierre de HOCG-006B (G1–G3)

Por agotamiento de tokens de Codex Planificador tras la entrega de G1, **Gemini Planificador** asumió la revisión independiente y conducción hasta cerrar los tres briefs de [HOCG-006B-Gemini.md](docs/briefs/HOCG-006B-Gemini.md) en coordinación directa con «Desarrollador Hololive» (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`), a quien el propietario extendió autorización recurrente para commit, push y despliegue (siguiendo [DEC-007](docs/DECISIONES.md#dec-007), con stage selectivo y sin despliegue a Hosting en esta etapa puramente de motor).

- **G1 · Índice auxiliar (`a534c8e` en `origin/main`):** Aprobado `5/5` (`G1-1`..`G1-5`). Entregados [build_decklog_en_index.py](scripts/build_decklog_en_index.py), [test_decklog_en_index.py](tests/test_decklog_en_index.py) (`6/6`), [decklog-index-contract.test.mjs](tests/decklog-index-contract.test.mjs) y [HOCG-006B-G1-indice-reporte.md](docs/investigaciones/HOCG-006B-G1-indice-reporte.md). El índice real derivado de Qrimpuff permanece fuera de Git y Hosting hasta confirmar redistribución.
- **G2 · Resolución fiel e inventario (`bdfe5ce` en `origin/main`):** Aprobado `6/6` (`G2-1`..`G2-6`). Entregados [decklog-resolver.js](static/js/views/decks/decklog-resolver.js) y [decklog-resolver.test.mjs](tests/decklog-resolver.test.mjs) (`7/7`).
- **G3 · Simplificación reversible (`f3ded23` en `origin/main`):** Aprobado `6/6` (`G3-1`..`G3-6`). Entregados [decklog-simplify.js](static/js/views/decks/decklog-simplify.js) y [decklog-simplify.test.mjs](tests/decklog-simplify.test.mjs) (`6/6`, con control sintético `3WACT` reconstruido sin reactivar el Worker ni incluir dumps externos).
- **Verificación final en `f3ded23`:** `25/25` pruebas JavaScript (`node --test --test-isolation=none tests/*.test.mjs`), `15/15` Rust (`cargo test --offline`), `6/6` Python (`tests/test_decklog_en_index.py`), `8/8` Worker (`pilots/decklog-worker/worker.test.mjs`), `node --check` OK y `53` ES Modules con DAG limpio. Sin cambios en UI, `static/index.html`, `main.js`, Firebase Hosting, Firestore, catálogo ni datos reales; todos los archivos previos de Codex en `docs/` y `COORDINACION_AGENTES.md` se preservaron intactos.
- **Pendientes antes de la integración web de HOCG-006B:** (1) aclarar distribución/atribución del índice real EN o generación propia sin tablas de terceros, (2) definir infraestructura permanente del proxy Deck Log EN para la web pública y (3) planificar la vista previa e interruptor «Simplificar rarezas» en *Mis Mazos* con guardado en SQLite/Firestore.

## 2026-12-18 · 03:15 (America/Santiago) · Gemini Planificador · DEC-014 y pase a G4

El propietario definió el camino de integración ([DEC-014](docs/DECISIONES.md#dec-014)): índice compacto `static/data/decklog_en_index.json` bajo términos MIT sin notificar al autor (`2A`), proxy web futuro en cuenta propia gratuita de Cloudflare Workers (`1A`, etapa G5) y commit documental limpio previo (`3`). Se redactó el [Brief G4](docs/briefs/HOCG-006B-G4-integracion-mis-mazos.md) y se envió directamente a «Desarrollador Hololive» (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`) para ejecutar primero el commit documental y luego implementar, verificar y publicar G4 con prueba de humo.

## 2026-12-19 · 02:45 (America/Santiago) · Gemini Planificador · Cierre de G4 y relevo a Codex Planificador

- **Rama y commit de partida:** `main` y `origin/main` sincronizados en `702c323` (tras commit documental previo `212fbb8`).
- **Cierre verificado de G4 (`702c323`, `6/6` criterios `G4-1`..`G4-6`):**
  - Entregados [decklog_en_index.json](static/data/decklog_en_index.json) (`2.282` claves EN, ~`108 KiB` gzip, sin campos prohibidos), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (MIT íntegra + atribución Qrimpuff), contrato retrocompatible `POST /api/import/decklog` ([fetch_decklog.py](scripts/fetch_decklog.py), [models.rs](src/models.rs), [api.rs](src/api.rs), [firebase-cloud.js](static/js/firebase-cloud.js)), UI modular [decklog-import-ui.js](static/js/views/decks/decklog-import-ui.js) en `#deck-import-modal` con toggle «Simplificar rarezas», normalización `.png`/`.webp` en [decklog-resolver.js](static/js/views/decks/decklog-resolver.js) y publicación en Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`).
  - Suites re-ejecutadas y aprobadas sobre `702c323`: `7/7` Python (`test_decklog_en_index.py` + `test_fetch_decklog.py`), `30/30` JS (`tests/*.test.mjs`), `8/8` Worker piloto (`pilots/decklog-worker/worker.test.mjs`), `16/16` Rust (`cargo test --offline`: `10` unitarias + `6` integración), `54` ES Modules activos y `39` acciones registradas.
  - Smoke en producción reportado por «Desarrollador Hololive» en Desktop (`1440×900`, Light/Dark) y Mobile (`393×852`) con HTTP `200` en `/data/decklog_en_index.json` y `0` errores de consola.
- **Estado Cloudflare listo para G5:**
  - El propietario creó su cuenta gratuita y el subdominio **`hololive-ocg-decklog-berris.workers.dev`**.
  - Sesión local de `wrangler` verificada como autenticada con permiso de escritura en Workers (`workers (write)`).
- **Hallazgo técnico clave para G5:** en [firebase-cloud.js](static/js/firebase-cloud.js#L2436-L2454), `POST /api/import/decklog` todavía exige `isCurrentUserAdmin()` (herencia de `preset-editor.js`) y no envía `Authorization: Bearer <firebaseIdToken>`. G5 debe abrir la consulta a cualquier usuario autenticado de Firebase enviando su ID Token al Worker (manteniendo `deckPresets` restringido a Admin + `firestore.rules`).
- **Archivos dejados en local para este relevo (sin commit/push):** `COORDINACION_AGENTES.md`, `docs/BACKLOG.md`, `docs/ROADMAP.md` y el borrador [HOCG-006B-G5-worker-permanente.md](docs/briefs/HOCG-006B-G5-worker-permanente.md).
- **Siguiente paso recomendado:** **Codex Planificador** revisa el borrador [HOCG-006B-G5-worker-permanente.md](docs/briefs/HOCG-006B-G5-worker-permanente.md) (incluyendo los 3 puntos finales de decisión), confirma con el propietario y despacha G5 a «Desarrollador Hololive» (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`).

## 2026-12-19 · Codex Planificador · G5 en producción

[DEC-015](docs/DECISIONES.md#dec-015) y [revisión G5](docs/revisiones/HOCG-006B-G5-revision-01.md). El chat verificado «Desarrollador Hololive» (`01a281a2-c3ec-7783-9cfd-0d25b3cab90b`) publicó `06b4e51` en Git, Cloudflare y Hosting. 71 pruebas correctas. 3WACT verificado en producción con Google, 4 y 2 ms de CPU. Borrador sin guardar. Revisar mensajes y equivalencias de simplificación según la revisión G5.

## 2026-12-19 · Codex Planificador · G5 validada y G6 preparado

[DEC-016](docs/DECISIONES.md#dec-016) cierra la infraestructura. El [brief G6](docs/briefs/HOCG-006B-G6-simplificacion.md) aborda la selección de bases multi-edición, el uso prioritario de las copias propias equivalentes y los mensajes en español. Pendiente de aprobación para desarrollo.

## 2026-12-19 · Codex Planificador · Cierre HOCG-006B

[G6 aceptada](docs/revisiones/HOCG-006B-G6-revision-01.md) en `1a9693f`. Desarrollador Hololive publicó Hosting y Codex Planificador verificó en producción 3WACT con Google, ocho sustituciones y reversibilidad. Dos Normal PC S se conservan por arte ambiguo. Sin guardado real. 73 pruebas aprobadas.

### 2026-12-19 · Codex Planificador · HOCG-010 cerrada

Publicado b5d4a16. Validé 3WACT con sesión autenticada y abrí el borrador simplificado sin guardar. [Revisión](docs/revisiones/HOCG-010-revision-01.md).

### 2026-12-19 · Codex Planificador · HOCG-011

[A revisada en seco](docs/revisiones/HOCG-011A-revision-01.md) en 490d4cd. Sin autorización de publicación aún. [B en maqueta](docs/maquetas/HOCG-011B.html).

### Codex Planificador · HOCG-011 publicada

DEC-020 sustituye el estado pendiente anterior. Datos 457df03 y ficha 5ee4b1d publicados y verificados. [Revisión final](docs/revisiones/HOCG-011-revision-final.md).

## 2026-12-19 · Dot · Cierre HOCG-012 y selector PDF

- **HOCG-012 base (`256e897`):** desplegada y validada en invitado. Las metas cumplidas salen de Pendientes y no se exportan. Vaciar Wishlist conserva las copias de Colección.
- **Selector PDF (`539890b`):** desplegado solo en [Firebase Hosting](https://hololive-ocg-tracker-sb.web.app/) por Desarrollador Hololive (DOT) en Antigravity CLI. Dot verificó en público la versión `20261219-10` y la coincidencia de los recursos CSS y JS con el commit. Pasaron las cinco pruebas automatizadas del exportador.
- **Prueba de humo de Dot:** en navegador invitado aislado, filtrar por Sakura mostró un único botón «Seleccionar las 2 pendientes» y el aviso «Incluye pendientes fuera del filtro». La vista previa incluyó a Sakura y Kazama con una copia cada una, y excluyó la meta cumplida de AZKi. No se hicieron escrituras en Firestore ni se tocaron cuentas reales. La comprobación independiente cubrió la vista previa en escritorio, no el diálogo de impresión ni una nueva matriz móvil.
- **Estado para retomar:** fase cerrada. No repetir commit, push ni despliegue de `539890b`. Deshacer agregados desde Mazos quedó fuera de la entrega. Dot mantiene directamente los cierres documentales de los encargos coordinados; esto no cambia los permisos de publicación.

## 2026-12-20 · Dot · Piloto local de importación por captura

- [Informe técnico](pilots/capture-import/README.md). Disponible en local: **Mis Mazos → Importar mazo → Captura (piloto)**. No se hizo commit, push ni despliegue.
- En los tres originales se detectaron 60 recortes en su zona correcta. Se verificaron 54 de 57 cantidades impresas y se propuso 1 Oshi por captura por regla. Las tres lecturas dudosas de la captura EN de 616 px (filas 11, 16 y 17; valores 2, 1 y 20) quedaron vacías y se corrigieron manualmente. Abrir un borrador sin guardarlo se verificó con datos sintéticos; aún no se ha medido el tiempo de armar toda esa receta frente a Studio.
- En esa ronda, el reconocimiento se probó con referencias sintéticas. Las coincidencias JP/EN en los originales eran visuales; la comparación automática entre capturas se evaluó en rondas posteriores, documentadas abajo.
- Siguiente paso: comparar el flujo asistido frente a ingresar el mismo mazo a mano, sin guardar ninguno. Mantener manual la selección de impresión y no publicar el piloto en este estado.

## 2026-12-20 · Dot · Corrección manual de cantidades en el piloto

- [Resultado y medición](pilots/capture-import/README.md): indicador de pendientes y salto a la siguiente cantidad con Enter, sin confirmar carta ni impresión. En la captura EN pequeña, corregir 2, 1 y 20 pasó de 151 Tab a 4 Tab y 4 Enter, sin contar teclear cantidades. No se midió tiempo humano.
- Los originales se utilizaron para revisión manual y borradores parciales sin guardar. La equivalencia JP/EN no se validó. En pruebas sintéticas se mantuvo la heurística y se dejaron las lecturas ambiguas para revisión manual.
- Cierre de esta mejora local: 87 pruebas reportadas por el ejecutor; el planificador repitió la prueba específica y verificó el diff. No se autoriza indexar arte oficial ni publicar. Sin commit, push ni despliegue.

## 2026-12-20 · Dot · Comparación visual entre capturas

- [Informe del piloto](pilots/capture-import/README.md). Comparador opcional en **Mis Mazos → Importar mazo → Captura (piloto)**. Circunscrito a capturas aportadas por el usuario: recortes y huellas solo en memoria; no usa corpus oficial externo. La sugerencia es de identidad, sin confirmar impresión ni cambiar cantidad.
- Con cuatro referencias anotadas en Shion EN y consultas de las otras dos capturas: 13 comparaciones, 4/4 coincidencias correctas de la misma ilustración, 8/8 descartes de otra carta y una abstención ante Blue Cheer con arte distinto. Esta muestra no estima precisión general ni verifica impresiones exactas.
- Pasaron pruebas sintéticas, borrador en Studio sin guardar y 91 pruebas reportadas. El planificador repitió las dos suites específicas. Sigue local, sin servicios externos, commit, push ni despliegue.

## 2026-12-20 · Dot · Ampliación de pruebas del importador

- [Informe y desglose](pilots/capture-import/README.md). Se evaluaron 12 de 15 PNG. Una franja clara hacía que se omitiera el mazo de Koyori entero; el cambio recuperó 20 recortes sin recalibrar OCR ni arte.
- Desarrollo EN: 98/118 → 118/118 recortes y 93/113 → 112/113 cantidades. Reserva EN: 80/81 recortes y 76/77 cantidades, sin cambios. El recorte ausente de Subaru se pudo recuperar manualmente y abrir en Studio sin guardar.
- Arte: 22/22 coincidencias con referencia y 33/33 abstenciones sin ella en controles seleccionados; cero falsos candidatos observados antes y después. Esto no valida la impresión exacta ni la precisión general.
- Siguiente cobertura sugerida: capturas JP completas nuevas y EN pequeñas de mazos independientes. Sin servicios externos, cambios a datos reales, commit, push ni despliegue.

## 2026-12-20 · Dot · Tanda de capturas japonesas

- [Informe del piloto](pilots/capture-import/README.md). De nueve imágenes nuevas, seis fueron exportaciones directas. En desarrollo se mantuvieron 90/90 recortes y las cantidades impresas subieron de 84/86 a 86/86 (Watame y Kronii). Se busca nuevamente el borde de la etiqueta solo si la lectura inicial se abstiene.
- En las dos exportaciones reservadas se mantuvieron 42/42 recortes y 40/40 cantidades. Los dos pósteres WGP y una captura incrustada no se segmentaron automáticamente. Se mantuvieron los resultados de EN pequeña y JP Kobo.
- Arte: 7 aciertos, 23 abstenciones y cero falsos candidatos en 30 controles evaluables; 10 controles no evaluados. No es validación de impresión exacta. Borrador en Studio verificado sin guardar; sin cambios en datos reales, commit, push ni despliegue.

## Relevo del piloto a Gemini

El [relevo del importador por captura](docs/briefs/RELEVO_PILOTO_CAPTURAS_GEMINI.md) resume el estado local, las métricas y los próximos casos de prueba.

## 2026-12-20 · 15:23 (America/Santiago) · Gemini Planificador · Cierre y publicación de HOCG-013 (Importador por captura)

- **Rama y commits en `origin/main`:** `57ba382` (piloto + índice visual `32×16` + UX «1 paso — Cargar y Listo») y **`905c55f`** (índice `16×8`, lector `xN`, banda alternativa `medium`-only, re-ranking contextual, aprendizaje `IndexedDB`, feedback global con snapshots diarios y rollback en Firestore).
- **Despliegue y prueba de humo:** publicado en [hololive-ocg-tracker-sb.web.app](https://hololive-ocg-tracker-sb.web.app) (`firestore:rules` + Hosting, `75` archivos). HTTP `200` + MIME válido en `/data/capture_art_index.json` (`16×8`, `2.304` cartas, `~720 KB` gzip), `capture-*.js`, `styles.css` y `main.js`. `0` errores de consola, `0` HTTP `>= 400`, Desktop (`1440×900`) y Mobile (`393×852`) en Light/Dark Mode verificados en modo invitado (`0` escrituras en Firestore, `0px` overflow horizontal).
- **Resultados y métricas del índice `16×8` (`2.304` cartas, cero imágenes en repo/Hosting):**
  - `EN (185)`: `184 high (99.5%) · 1 med · 0 unk` (`Shion EN 6/6`).
  - `JP (41)`: `41 high (100.0%) · 0 med · 0 unk` (`Kronii-JP 5/5`).
  - `PASS2 (87)`: `77 high (88.5%) · 8 med · 2 unk` (`97.7% high+med`).
  - Lector `xN` superior derecho: sintético OK, real `PASS2` `0/87` (*fail-closed*, contorno fino en esas capturas).
- **Verificaciones:** `node --check` OK · `62` ES Modules y `39` acciones con DAG limpio · `67/67` JS (`tests/*.test.mjs`) · `2/2` Python (`test_capture_art_index.py`, `test_consolidate_capture_feedback.py`) · `19/19` Rust (`cargo test --offline`).
- **Pendientes futuros (no bloqueantes):** revisar el workflow diario `.github/workflows/consolidate-capture-feedback-daily.yml` tras los primeros reportes reales, mejorar el lector `xN` para contornos finos (sin caja negra sólida) y evaluar el flujo futuro de fotos en playmat.

### 2026-12-20 · HOCG-013 · Publicación de mejoras de revisión

- **Publicado:** Firebase Hosting `fb0c5fc80f6a4c98` desde `235f2336105a441366561bd45ca2bafe071773b6` en `main` y `origin/main`. Solo cinco archivos del ajuste; no se cambiaron datos ni reglas de Firestore.
- **Flujo:** `Mis Mazos → Importar mazo → Captura (piloto)`. Miniatura de la impresión exacta; aceptar la impresión deja lista la fila solo con identidad, cantidad y sección válidas. Las pendientes se ordenan primero e indican el motivo; «Revisar N pendientes» enfoca la primera. El editor abre un borrador sin guardarlo.
- **Simplificar rarezas:** opcional y apagado por defecto. Reutiliza la regla de Deck Log solo cuando todas las alternativas EN convergen en el mismo producto; respeta decisiones manuales y exclusiones, con deshacer que no sobrescribe ediciones posteriores.
- **Verificación:** el equipo reportó 97 pruebas aprobadas y humo de producción como invitado en escritorio/móvil, claro/oscuro. DOT repitió la prueba en un perfil invitado aislado: cinco miniaturas reales de Ouro Kronii, navegación de pendientes, simplificación y deshacer, y borrador sin guardar; sin escrituras en Firestore.
- **Pendientes previos, sin cambios:** verificar snapshots tras los primeros aportes reales, mejorar `xN` de contorno fino y evaluar fotos de mazos sobre tapete.

### 2026-12-20 · HOCG-013 · Cierre del rediseño compacto

- **Publicado:** `8767848` en `main` y `origin/main`; Firebase Hosting live `987d10dbe35adcee`. El commit aísla cinco archivos de interfaz y pruebas. No se desplegaron cambios en reglas ni datos de Firestore.
- **Flujo:** en Captura (piloto), revisión compacta con lista y detalle fijo en escritorio y una columna en móvil. El ojo «Ver recorte» abre la vista previa sin confirmar y devuelve el foco con Escape. Elegir una impresión válida confirma la fila local en un paso y no la reordena; búsqueda manual cerrada de inicio.
- **Prueba independiente DOT:** sitio público, invitado aislado, captura real de Ollie e índice publicado, 24 recortes. En escritorio claro (1440 px) y móvil oscuro (393 px) se comprobó una miniatura real, que el ojo y las flechas no confirman, Escape devuelve el foco, y un clic/toque confirma sin mover la fila ni cambiar la cantidad. Sin guardar el mazo ni enviar feedback; no hubo escrituras ni errores de página. Los pendientes de snapshots, contorno fino y fotos físicas siguen separados.

### 2026-12-20 · HOCG-013 · Cierre de avisos y navegación

- **Publicado:** `93dc4ab` en `main` y `origin/main`; Firebase Hosting `0a95de3951097c05` (release `1797811360834000`). Cinco archivos del ajuste; sin cambios en Firestore, reglas ni catálogo.
- **Flujo:** «Segura» indica confianza de reconocimiento, no que la fila esté lista. Los avisos de revisión indican el paso pendiente; la vista previa cierra también al pulsar el fondo y devuelve el foco al ojo. «Ir a la siguiente carta pendiente» omite listas y excluidas; al terminar aparece «Abrir en el editor».
- **Verificación reportada por Codex:** 99 pruebas aprobadas y humo de producción como invitado en escritorio y móvil, claro y oscuro, con Gigi OSR ×1 e Iroha ×2. Sin guardar mazos ni escrituras en Firestore.

### 2026-12-21 · HOCG-015 · Cierre de la galería de Mazos

- **Publicado:** `f737af8` en `main` y `origin/main`; Firebase Hosting `1a38b321e873eac2`, release `1797823028471000`. El planificador verificó los recursos servidos y los ocho archivos aprobados.
- **Mis Mazos:** búsqueda por nombre u Oshi; receta completa diferenciada de cobertura; Ver, Editar y Simular visibles; Duplicar, Copiar y Eliminar en Más acciones.
- **Trial y Recomendados:** seis iconos de color accesibles y panel compacto con contador; filtros y permisos conservados.
- **Pruebas reportadas por Codex:** 101 en local y humo de producción aprobado en escritorio y móvil, claro y oscuro. Se verificaron la búsqueda, filtros, menú, cancelación de Eliminar y carga de los 116 recomendados. Permisos simulados en sesión aislada, sin guardar mazos, tocar Firestore ni modificar el importador.
- **Prueba independiente DOT:** producción, como invitado. El filtro Verde redujo los recomendados de 116 a 44 y Limpiar filtros restauró los 116. Buscar «Kanata» devolvió dos mazos y se abrió una receta con su guía. En Mis Mazos se confirmó el nuevo buscador; no se repitieron acciones de fichas privadas porque la sesión no tenía mazos. No se guardó ni modificó ningún mazo.


### 2026-12-22 · HOCG-016 · Exportar colección y relevo de cantidades a Gemini

- **Publicado y comprobado:** `a25926c`, Hosting `6c68901fb3917545` (PDF completo/parcial, foto/código/cantidad, cuatro órdenes, soporte normal/limitado y Cheer, JSON v1.0 separado). Codex 106 pruebas; [cierre con revisión independiente DOT](docs/revisiones/exportar-coleccion-cierre-tecnico.md).
- **Publicado y comprobado:** `143934c`, Hosting `dcb20d6852b2980d` (rareza por impresión, identidad canónica AI Koyori/La+ Darkness, A4 compacto de seis columnas, singular/plural). Codex 108 pruebas. En 57 impresiones edición 5→4, holomem 5→3, rareza 5→3, holomem/rareza 8→7 páginas. [Cierre con revisión independiente DOT](docs/revisiones/exportar-coleccion-pdf-compacto.md).
- **Local, no desplegado:** selección de cantidades individuales mediante clic izquierdo/derecho y `+`/`−`, independientes del inventario, validación de stock fresco y aviso en caso de conflicto, tipografía y estilo de Wishlist para vista previa e impresión. Se preserva JSON, rarezas, cuatro órdenes y cuadrícula compacta. `HEAD`/`origin/main` de partida `090547c`; seis archivos pendientes, incluido `export-selection.js` nuevo. Codex agotó cuota en ambos hilos sin informe final.
- **Evidencia revisada por DOT:** 15 archivos JS aprobados, diff limpio, cuatro perfiles locales con 72 módulos sin errores, PDFs ×1/×3/×4 y revisión ×2; reducción de stock bloquea impresión, 57 impresiones y 145 copias conservan páginas 4/3/3/7. Restauración en DB temporal aislada y regresión Wishlist. No publicar el refinamiento hasta autorización separada.
- **Siguiente paso:** [Relevo vigente HOCG-016 para desarrollador Gemini](docs/briefs/HOCG-016-RELEVO-EXPORTAR-COLECCION-GEMINI.md). Preparado a solicitud de Sebastián; aún no enviado a Antigravity ni reanudado Codex. Revisar trabajo existente, completar cierre/verificaciones faltantes y reportar antes de desplegar. Preservar cambios locales ajenos, catálogo, Firestore e importador por captura.

### 2026-12-22 · Gemini en Antigravity · HOCG-016 · Verificación local completada

- **Rama y commit de partida:** `main` (`origin/main`) en `090547c29b37341a568a471d4be0a2de0c24ea79`.
- **Estado:** verificación local completada sin cambios en código ni archivos ajenos. Sin commit, push ni despliegue.
- **Archivos del ajuste confirmados:** `static/index.html` (`?v=20261222-3`), `static/css/styles.css`, `static/js/views/collection/export-pdf.js`, `static/js/views/collection/export-ui.js`, `static/js/views/collection/export-selection.js` (nuevo, sin seguimiento Git) y `tests/collection-export.test.mjs`.
- **Verificaciones ejecutadas:**
  - `git diff --check -- static tests`: limpio (`0` errores).
  - `node --check` sobre `export-selection.js`, `export-ui.js` y `export-pdf.js`: OK.
  - Verificación estática del DAG ES Modules: `70` módulos (`72` recursos JS con scripts Firebase), `0` extensiones `.js` faltantes, `0` ciclos, `0` violaciones de capa y `39` acciones registradas en `main.js`.
  - `node --test --test-isolation=none tests/collection-export.test.mjs`: `9/9` aprobadas.
  - Logs locales `/tmp/hocg-collection-quantities.wqvrwp/after-final.log` y `long/after.log` confirmados (`72` módulos, `0` errores, `57` impresiones/`145` copias con `4/3/3/7` páginas; único `POST /api/collection/import` sobre `test.db` temporal en escritorio claro).
  - Inspección visual de `after-selector-one-393-dark.png` y `stock-warning-393-dark.png`: stepper legibles, aviso de conflicto de stock claro sin recortar selección, y botón `Descargar respaldo JSON` separado.
- **Pendientes / límites:** no se repitieron pruebas Rust/Worker ni suite JS completa (no se modificó backend/Worker y DOT ya ejecutó 15/15 archivos JS). Pendiente autorización explícita para commit selectivo, push y despliegue de Firebase Hosting.

### 2026-12-22 · Gemini en Antigravity · HOCG-016 · Publicación en Hosting (`f78670c`)

- **Commit y push selectivo:** `f78670cf0d495c537a7246c61b93bf7bd4713f8d` (`main` → `origin/main` verificado con `git ls-remote`). Solo los `6` archivos aprobados (`static/index.html`, `static/css/styles.css`, `static/js/views/collection/export-pdf.js`, `static/js/views/collection/export-ui.js`, `static/js/views/collection/export-selection.js`, `tests/collection-export.test.mjs`). Todos los demás cambios locales preservados intactos.
- **Despliegue:** únicamente Firebase Hosting (`--only hosting --project hololive-ocg-tracker-sb`) desde `git archive` limpio de `f78670c` (`/tmp/hocg-deploy-f78670c`, borrado al terminar). `83` archivos en `static`, `release complete`. Sin cambios en Firestore, reglas, catálogo, Worker ni datos reales.
- **Verificación en vivo (`https://hololive-ocg-tracker-sb.web.app`):**
  - `/` (`?v=20261222-3`): `HTTP/2 200`, `etag: "03b3825f3af6710d10e0b90375da307ee1c2b53381ba61a16651c74201207dea"`, `last-modified: Tue, 22 Dec 2026 04:00:14 GMT`.
  - `/css/styles.css?v=20261222-3`: `HTTP/2 200`, `text/css; charset=utf-8`, `last-modified: Tue, 22 Dec 2026 04:00:14 GMT`.
  - `/js/views/collection/export-selection.js`: `HTTP/2 200`, `text/javascript; charset=utf-8`.
  - `/js/views/collection/export-ui.js`: `HTTP/2 200`, `text/javascript; charset=utf-8`.
  - `/js/views/collection/export-pdf.js`: `HTTP/2 200`, `text/javascript; charset=utf-8`.
- **Límites:** `firebase-tools` no imprimió el ID numérico de release. Queda pendiente la prueba de humo visual/interactiva en navegador en modo invitado sobre producción (escritorio y móvil, PDF parcial y estilo Wishlist) para revisión independiente de DOT.

### 2026-12-22 · DOT · Verificación independiente de HOCG-016 publicado

- `f78670cf0d495c537a7246c61b93bf7bd4713f8d` coincide en `main` y `origin/main`; seis archivos aprobados. Hosting sirve `20261222-3`. El ejecutor verificó HTTP 200/MIME, no informó ID de release.
- Navegador de DOT, invitado: stepper 0→1, límite de una copia y clic derecho 1→0, persistencia de selección al filtrar, estilo de Wishlist de vista previa (seis columnas, rareza, badge oscuro), stock intacto. No se guardó, alteró ni envió inventario real.
- El PDF de varias copias y móvil fueron comprobados con fixtures locales; la revisión pública independiente utilizó una sola copia en escritorio. [Relevo y pruebas](docs/briefs/HOCG-016-RELEVO-EXPORTAR-COLECCION-GEMINI.md).

### 2026-12-23 UTC · DOT · Cierre definitivo HOCG-016

- Sebastián aprobó la opción A corregida y posteriormente dio por cerrada la entrega. Cantidad destacada, rareza con etiqueta y contorno, margen interior superior de 1,5 mm y separación entre filas de 1 mm; se conservan las seis columnas A4 y el estilo de Wishlist.
- Publicación exclusivamente en Hosting: `9177aa3375afa89ad5ccb9798e1f4dbe6be5d822`, versión `7a094960865ad2da`, release `1797987852731000`, web `20261223-1`. 110 pruebas reportadas (83 JS, 19 Rust, 8 Worker); paginación sin incremento en los cuatro órdenes de la muestra.
- DOT confirmó en producción como invitado la vista previa de una impresión, cantidad, etiqueta, espaciado y seis columnas; contrastó el PDF de prueba móvil del ejecutor. No repitió por separado humo móvil ni PDF público de varias impresiones. Sin modificar inventario, Firestore, catálogo, Wishlist o importador. [Revisión final y evidencia](docs/revisiones/exportar-coleccion-cantidad-rareza.md). Estado COMPLETADA; no quedan desarrollo ni publicación pendientes de esta entrega.

### 2026-12-24 UTC · DOT y Gemini Antigravity · HOCG-017

- Sebastián aprobó la maqueta, el desarrollo y luego el despliegue por Gemini para preservar cuota de Codex. Commit selectivo `1b21c16fa6f16fd541c6de5cbee14250f1a6f2f8` (siete recursos), `main` y `origin/main`; Hosting `20261223-2`, release confirmado por CLI sin ID interno.
- 110 pruebas (83 JS, 19 Rust, 8 Worker); DOT verificó ambos accesos, A=B rechazado, inversión, diferencias y barra compacta Studio como invitado en producción. Sin datos reales, Firestore, catálogo ni importador. [Revisión y límites](docs/revisiones/HOCG-017-comparar-y-studio.md).
- Sebastián dio por cerrado HOCG-017 tras la publicación y revisión independiente. Registrar [DEC-022](docs/DECISIONES.md#dec-022); no queda desarrollo ni despliegue pendiente de esta entrega.

### 2026-12-24 UTC · DOT y Gemini Antigravity · Cierre complementario HOCG-017

- PDF directo en cada tarjeta y vista previa; JSON en Más acciones. Commit selectivo `0396bdfcd2c46e1fcacab87bec563297e6831362`, Hosting `20261224-4`, 83 pruebas JS; revisión DOT en local y público sin escrituras. [Evidencia y límites](docs/revisiones/HOCG-017-comparar-y-studio.md). El propietario confirmó cierre ([DEC-023](docs/DECISIONES.md#dec-023)). Sin despliegues pendientes.

## Plantilla para el próximo relevo

~~~md
### AAAA-MM-DD · Agente · Modelo
- Rama y commit de partida
- Objetivo y estado
- Cambios previos de otros agentes y archivos propios
- Decisiones y motivos
- Verificaciones realizadas, resultados y límites
- Pendientes, preguntas y responsable del siguiente paso
~~~

### 2026-12-24 UTC · DOT · Cierre HOCG-018

- Sebastián dio por cerrada la cobertura de Trial y Recomendados por impresión exacta, con orden ascendente y descendente. Commit `cba61370e374fa3e2237d58e2221bcb4e71f8df9`, Firebase Hosting `b39e6fbdbb691e10`, release `1798266450942000`.
- Pasaron 88 pruebas JS y 19 Rust. La prueba pública como invitado cubrió escritorio y móvil. DOT verificó de forma independiente a 1363 px las 116 recetas, el selector y el filtro Kanata (2/116). El inventario se probó localmente con datos ficticios. Sin cambios en Firestore ni datos reales.

### 2026-12-28 UTC · DOT · HOCG-020 · Pausa y relevo

- Registro y regla privada publicados en `17e3dbd`; color Wishlist corregido en `572a9ad` (Hosting `22b38aa69d66ae55`). No repetir ambas publicaciones.
- Candidato local de seis recursos web para fidelidad v4.1: radio buttons, botones juntos con explicación y preview propio/Trial. DOT confirmó 90/90 JS, sintaxis, diff-check y capturas; no validó todavía UI actual con emulador. Revisar regresión de Wishlist invitado.
- Codex llegó a su límite; Sebastián pidió pausar y documentar, retomar tentativamente con Gemini. Sin commit, push, Hosting, cambios de reglas o datos reales de este ajuste. [Relevo vigente](docs/briefs/HOCG-020-RELEVO-MAQUETA-V41-GEMINI.md), [bitácora](docs/revisiones/HOCG-020-studio.md).

### 2026-12-28 UTC · DOT · Cierre HOCG-019 y HOCG-020

- HOCG-019: `4b7ac3b`, Hosting `fa876bab2489a5cd`, web `20261224-8`. 115 pruebas; DOT confirmó regreso al listado con filtro, orden, desplazamiento y foco, y protección del borrador. [Revisión](docs/revisiones/HOCG-019-volver-a-mazos.md).
- HOCG-020: Gemini retomó el relevo, corrigió Wishlist invitado y pasó 90/90 JS. DOT completó integración aislada en Firestore (Studio, ambas previews, reintento sin duplicar, UID aislados, inventario ficticio) y cotejó los seis recursos de la publicación `c6c4ea56932a9f05e9d4e7f866ffe08454b920dc` (`20261224-12`) contra los hashes probados. Publicación selectiva solo Hosting, sin nueva regla ni migración SQLite. DOT revisó en público las tres vistas, los CTAs, radio buttons en DOM, ambos temas y borró solo el mazo temporal de QA. [Cierre y límites](docs/revisiones/HOCG-020-studio.md).
- Sebastián solicitó cerrar formalmente los últimos desarrollos; HOCG-018, 019 y 020 web quedan COMPLETADAS, sin despliegues pendientes. [DEC-025](docs/DECISIONES.md#dec-025). No retomar tareas anteriores ni el prototipo SQLite sin nueva instrucción.

### 2026-12-29 · 00:50 (America/Santiago) · Gemini Planificador · Cierre de HOCG-021 y relevo a Codex

- **Rama y commit de partida:** `main` en `8462690` (`origin/main` sincronizado; sin cambios previos sin commit).
- **Objetivo y estado:** Registrar el cierre formal de **HOCG-021** (rediseño de navegación en la galería de Mazos) y dejar el repositorio listo para relevo a Codex Planificador. Estado: `COMPLETADO`.
- **Alcance entregado en `8462690` (solo frontend, sin cambios en Rust, SQLite ni `firestore.rules`):**
  - `static/index.html` (`?v=20261228-1`): encabezado unificado `.section-header-card.decks-gallery-hero-card` con las 3 acciones juntas arriba (`#open-deck-import-btn`, `#new-deck-btn`, `#gallery-compare-btn` como `.outlined-btn`) y las 2 pestañas primarias híbridas A + B integradas abajo (`#decks-tab-mine`, `#decks-tab-presets`) con ícono, badge numérico de alto contraste y descripción breve.
  - `static/css/styles.css`: estilos calibrados en Light/Dark Mode, grilla 3-col en móvil (`< 900px`) para `.deck-start` y cabecera de pestañas sin solapamiento en `393×852`.
  - `static/js/views/decks/index.js`: estado vacío guiado con botón `#decks-empty-browse-presets-btn` (*"Explorar Trial & Recomendados"*) enlazado a `setDecksGalleryTab("presets")`.
  - Preservados intactos: `#decks-auth-banner`, buscadores, tarjetas, retorno de foco (`gallery-return.js`, `compare.js`, `presets.js`) y botón Admin `#new-deck-preset-btn`.
- **Verificación y publicación:** Desarrollador Hololive ejecutó `node --check`, `node --test --test-isolation=none tests/*.test.mjs` (**90/90 pass**), desplegó solo Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`, `88` archivos en `static`) y verificó local + producción en `1440×900` y `393×852` (Light y Dark Mode, `0` errores consola/HTTP, `0px` overflow, modo invitado sin escrituras Firestore). Sebastián validó en producción y confirmó cierre OK.
- **Siguiente paso:** Relevo limpio a Codex Planificador. No quedan despliegues ni desarrollos pendientes de `HOCG-021`.

### 2026-12-29 · Planificador DOT · HOCG-022 · Decisión y primer lote

- Base main 8462690. Preservar entradas previas de Gemini sin commit. [DEC-026](docs/DECISIONES.md#dec-026) y [estado por lote](docs/ux/HOCG-022/README.md).
- Único ejecutor previsto Desarrollador Hololive. Empezar por [1A Trading](docs/ux/HOCG-022/01-trading.md). Planificador valida y mantiene el índice. No continuar con otros módulos antes de informar evidencia. Sin commit, push ni publicación.

### 2026-12-29 · 02:22 (America/Santiago) · Gemini Planificador · HOCG-022 · Cierre validado de Fase 1 (1A + 1B.1 + 1B.2 + 1C)

- **Base local:** `main` en `8462690`, preservando `1A` y `1B.1` validados previamente por DOT y sin publicar (`DEC-026`).
- **Lotes completados y verificados de forma independiente:**
  - **1B.2 (Simulador):** [brief](docs/ux/HOCG-022/02-simulador.md), [bitácora ejecutor](docs/ux/HOCG-022/qa-1b2/AVANCE.md) y [verificación independiente](docs/ux/HOCG-022/revision-serie/1b2-final.json) (`8/8` perfiles con `0` `BODY`, `8/8` negativos `Escape`, anunciador `#sim-live-status` `role="status"`).
  - **1C (Etiquetas por carta y foco en exportador de Colección):** [brief](docs/ux/HOCG-022/03-controles-exportacion.md), [bitácora ejecutor](docs/ux/HOCG-022/qa-1c/AVANCE.md) y [verificación independiente](docs/ux/HOCG-022/revision-serie/1c-final.json) (`8/8` perfiles con `aria-label` contextual por carta, `title` corregido en `#export-btn-top`, foco en `#collection-export-count` y retorno `Escape` intacto).
- **Suites en verde:** `90/90` pruebas JS, `19/19` pruebas Rust (`cargo test --offline`), `git diff --check` limpio, `0` escrituras y hashes de `1B.1` (`9f657963...`), `1B.2` (`4914f6a3...`) y `1C` (`9dd67f29...`, `2f7615d2...`) registrados en [docs/ux/HOCG-022/README.md](docs/ux/HOCG-022/README.md).
- **Siguiente paso:** transición a **Fase 2 (Tokens CSS y primitivas semánticas «Órbita»)** y **Fase 3 (Cabecera desplegable + Catálogo A/B)** tras ajuste de modelos a `Neon (High)`. Sin commit, push ni despliegue.

### 2026-12-29 · 02:40 (America/Santiago) · Gemini Planificador · HOCG-022 · Fase 2 validada e inicio Fase 3

- **Checkpoint local previo:** Fase 1 guardada en commit local `7698ddd` (`origin/main` intacto en `8462690`, sin push ni deploy bajo `DEC-026`).
- **Fase 2 (Tokens CSS «Órbita» v1) — VALIDADA localmente:** solo `static/css/styles.css` y `static/index.html` (`?v=20261229-4`), `0` `.js`, contrastes WCAG 2.2 verificados (claro/oscuro, `.tonal-btn` borde `2.22:1 → 3.90:1`, Wishlist Studio `8.01:1` / `9.54:1`), `maxDx320: 0`, `90/90` JS, `19/19` Rust y capturas revisadas en [qa-f2/AVANCE.md](docs/ux/HOCG-022/qa-f2/AVANCE.md).
- **Fase 3 (Cabecera desplegable + Catálogo A/B) — EN DESARROLLO:** [brief](docs/ux/HOCG-022/05-cabecera-catalogo.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue.

### 2026-12-29 · 02:51 (America/Santiago) · Gemini Planificador · HOCG-022 · Fase 3 validada e inicio Fase 4

- **Checkpoint local previo:** Fase 2 guardada en commit local `1e4ed5c` (`origin/main` en `8462690`, sin push ni deploy bajo `DEC-026`).
- **Fase 3 (Cabecera desplegable + Catálogo A/B) — VALIDADA localmente:** Catálogo `390×844` 1ª carta `y = 1138 → 398` (`-740px`, 2 cols), Mazos/Colección/Trading `y = 629 → 211`, Desktop `1280×900` 1ª carta `y = 672 → 306` (`5` cartas completas en fila 1), privacidad `Valor oculto`, persistencia `hocg-kpi-summary-open`, Modo Foco Studio/Simulador, `maxDx: 0`, `90/90` JS y `19/19` Rust. Revisión visual independiente en [docs/ux/HOCG-022/README.md](docs/ux/HOCG-022/README.md) (`## 19`).
- **Fase 4 (Colección y Wishlist) — EN DESARROLLO:** [brief](docs/ux/HOCG-022/06-coleccion-wishlist.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue.

### 2026-12-29 · 03:09 (America/Santiago) · Gemini Planificador · HOCG-022 · Fase 4 validada e inicio Fase 5

- **Checkpoint local previo:** Fase 3 guardada en commit local `0b10f4c` (`origin/main` en `8462690`, sin push ni deploy bajo `DEC-026`).
- **Fase 4 (Colección y Wishlist) — VALIDADA localmente:** Wishlist `1280×900` 1ª carta `y = 1013 → 544 px`, `390×844` `y = 1933 → 695 px` (`-1238px`), `.wishlist-clear-panel` separada al pie (`8/8`), Colección compactada (`balance 919 → 679 px`) con privacidad/vendible/`1C` intactos, `maxDx: 0`, `90/90` JS y `19/19` Rust. Detalle en [docs/ux/HOCG-022/README.md](docs/ux/HOCG-022/README.md) (`## 20`).
- **Fase 5 (Trading Registro B, Auditoría, micro-pulido Wishlist y regresión integral) — EN DESARROLLO:** [brief](docs/ux/HOCG-022/07-cierre-trading-auditoria.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue.

### 2026-12-29 · 03:18 (America/Santiago) · Gemini Planificador · HOCG-022 · Fases 1–5 COMPLETADAS localmente (pendiente de push/deploy)

- **Checkpoints locales sobre `origin/main` (`8462690`):** Fase 1 (`7698ddd`), Fase 2 (`1e4ed5c`), Fase 3 (`0b10f4c`), Fase 4 (`676714f`) y Fase 5 (commit local de cierre). **Sin push ni despliegue (`DEC-026`).**
- **Resumen verificado (`qa-f5/AVANCE.md`, `docs/ux/HOCG-022/README.md ## 21`):**
  - `56/56` combinaciones (`7` vistas × `320/390/1280/1440` × `light`/`dark`), **`maxDx: 0`**, `writes: 0`, `pageErrors: []`.
  - WCAG 2.2 claro/oscuro (`Wishlist Studio` `8.01:1`/`9.54:1`, `.tonal-btn` borde `3.90:1`/`5.35:1`).
  - Catálogo `390×844`: `y = 1138 → 398` (`-740px`); Mazos/Colección/Trading `390×844`: `y = 629 → 211`; Wishlist `390×844`: `y = 1933 → 688` (sin `"..."` en botones) y `1280×900`: `y = 1013 → 544` (zona destructiva al pie).
  - Auditoría con `#resync-db-btn` separado dentro de `#audit-admin-disclosure`; Trading con `1A` intacto y acabado Registro B; `HOCG-020`, `HOCG-021`, `1B.1`, `1B.2` y `1C` intactos.
  - **`90/90` JS** y **`19/19` Rust (`cargo test --offline`)** en verde; `git diff --check` limpio.
- **Siguiente paso:** revisión por Sebastián y autorización explícita para `git push` + `firebase deploy --only hosting` + prueba de humo en producción (`https://hololive-ocg-tracker-sb.web.app`).

### 2026-12-29 · 04:05 (America/Santiago) · Gemini Planificador · Cierre formal de HOCG-022 («Órbita» v1)

- **Publicación verificada:** `origin/main` en `2d7b582`, Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`, `88` archivos en `static`, `?v=20261229-7`), sin cambios en Rust, SQLite, Firestore ni reglas.
- **Prueba de humo en producción (Desarrollador Hololive + inspección visual Planificador):** modo invitado aislado (`0` escrituras Firestore), `0` errores consola/HTTP, `dx: 0` en Desktop (`1280×900`) y Mobile (`393×852`) claro/oscuro, Catálogo 1ª carta `y = 359 / 398 px`, resumen KPI desplegable + privacidad (`Valor oculto`), `116` presets en Mazos (`HOCG-021`), Wishlist al pie sin `"..."`, y retornos de foco `1A`/`1B.2`/`1C`.
- **Estado:** Sebastián validó en vivo y confirmó el cierre formal ([DEC-027](docs/DECISIONES.md#dec-027)). `HOCG-022` marcada como `COMPLETADA` en [docs/BACKLOG.md](docs/BACKLOG.md) y [docs/ux/HOCG-022/README.md](docs/ux/HOCG-022/README.md). Sin tareas ni despliegues pendientes.

### 2026-12-30 · 03:22 (America/Santiago) · Gemini Planificador · Cierre formal de HOCG-023 y relevo a Codex

- **Publicación y cierre verificados:** `main` / `origin/main` en `0ca732f` (más este commit documental de cierre), Firebase Hosting en `https://hololive-ocg-tracker-sb.web.app` (`?v=20261229-8`, `88` archivos en `static`), sin cambios en Firestore, `firestore.rules` ni esquema SQLite.
- **Pruebas y humo en producción:** `94/94` pruebas JS (`node --test --test-isolation=none tests/*.test.mjs`) y `20/20` pruebas Rust (`cargo test --offline`). Prueba de humo invitada en producción (`0` errores consola/HTTP, `0` escrituras Firestore, `dx: 0`): Watame `hBP07-001` y Sora `hEB01-001` renderizando `Oshi Stage Skill` sobre `Oshi Skill`, `#header-subtitle` eliminado y `0` menciones tecnológicas en UI pública (conservando `#view-audit` restringido a admin). Cierre formal registrado en [DEC-028](docs/DECISIONES.md#dec-028), [docs/BACKLOG.md](docs/BACKLOG.md) y [docs/briefs/HOCG-023-oshi-stage-skill-y-seguridad-ui.md](docs/briefs/HOCG-023-oshi-stage-skill-y-seguridad-ui.md).
- **Iniciativas cerradas desde el último turno de Codex:**
  - `HOCG-021` (`8462690`, `?v=20261228-1`): rediseño de navegación en galería de Mazos (pestañas híbridas A + B).
  - `HOCG-022` (`2d7b582` / cierre `3633f45`, `?v=20261229-7`, [DEC-027](docs/DECISIONES.md#dec-027)): rediseño integral «Órbita» v1 (Fases 1–5), limpiando la fila duplicada obsoleta en `docs/BACKLOG.md`.
  - `HOCG-023` (`0ca732f`, `?v=20261229-8`, [DEC-028](docs/DECISIONES.md#dec-028)): soporte `Oshi Stage Skill`, normalización de saltos en 6 Oshis antiguas y ocultamiento de stack tecnológico en UI pública.
- **Notas operativas y límites para Codex:**
  - Los artefactos locales de QA bajo `docs/ux/HOCG-022/` permanecen sin seguimiento en Git intencionalmente; no ejecutar `git add .` ni eliminarlos sin consultar al propietario.
  - En una base SQLite local ya poblada (`resources/hololive_ocg.db`), ejecutar `/api/resync` (o Auditoría → Re-sincronizar) para refrescar `effect_text` con `Oshi Stage Skill`. No se ejecutó `/api/resync` en este cierre documental.
  - Próximo ID libre en backlog: `HOCG-024`. Estado general: sin tareas abiertas ni despliegues pendientes.
- **Siguiente paso recomendado:** Codex Planificador puede retomar desde `HEAD` actual tras leer `AGENTS.md`, `COORDINACION_AGENTES.md`, `docs/BACKLOG.md` y `docs/DECISIONES.md`.
