# Coordinación de Codex y Gemini en myFriendlyPC

Este archivo sirve para pasar contexto entre sesiones de Codex y agentes de Gemini gestionados desde Antigravity. Cada agente debe leerlo desde su copia del repositorio. No hay sincronización automática entre los chats.

| Agente | Modelo | Última intervención registrada |
| --- | --- | --- |
| OpenAI Codex | GPT-6 | Reconocimiento inicial del 16 de diciembre de 2026 |
| OpenAI Codex · Planificador | GPT-6 | HOCG-002 verificada y cerrada · 16 de diciembre de 2026 |
| OpenAI Codex · Desarrollador Hololive | GPT-6 | Implementación local de HOCG-002 y pruebas · 16 de diciembre de 2026 |
| Gemini en Antigravity | Gemini 4 (planificación y ejecución en Antigravity) | Incorporación y revisión de protocolo del 16 de diciembre de 2026 |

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
