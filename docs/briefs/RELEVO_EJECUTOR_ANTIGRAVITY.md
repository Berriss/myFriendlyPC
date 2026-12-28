# Relevo para Nuevo Ejecutor en Antigravity CLI — My Friendly PC (`hololive-ocg-tracker`)

> **Estado vigente (2026-12-28):** [HOCG-020 · Fidelidad v4.1 y previsualizaciones](HOCG-020-RELEVO-MAQUETA-V41-GEMINI.md) completada, publicada en `c6c4ea5` (Hosting `20261224-12`) y cerrada por Sebastián; [verificación DOT](../revisiones/HOCG-020-studio.md). HOCG-018 y HOCG-019 también cerradas. No hay relevo activo ni despliegue pendiente de estas entregas; no migrar SQLite sin nueva decisión.

> **Relevo histórico (2026-12-22):** [HOCG-016 · Exportar colección y cantidades parciales](HOCG-016-RELEVO-EXPORTAR-COLECCION-GEMINI.md). El último ajuste queda local; revisar y continuar solo cuando Sebastián lo indique. La información de Git y pendientes de este documento anterior es histórica.

> **Piloto de capturas (2026-12-20):** para su estado actualizado y las pruebas JP/EN, ver el [relevo para Gemini](RELEVO_PILOTO_CAPTURAS_GEMINI.md).

**Fecha del relevo:** 2026-12-19 (America/Santiago)

**Actualización de Dot (2026-12-19):** `539890b` está publicado y verificado. Ver el [cierre de HOCG-012](../../COORDINACION_AGENTES.md#2026-12-19--dot--cierre-hocg-012-y-selector-pdf).
**Propósito:** Permitir que un nuevo ejecutor en Antigravity CLI continúe el trabajo sin acceso a este chat, contrastando lo ejecutado aquí con [AGENTS.md](../../AGENTS.md), la documentación vigente y el estado actual de Git.

---

## 1. Estado verificado

### Rama y commits
- **Rama actual:** `main`
- **`HEAD` local:** `539890bbfc65b61ac08e160d4d3a4d4f40af962a` (`539890b`)
- **`origin/main` (referencia local):** `539890bbfc65b61ac08e160d4d3a4d4f40af962a` (`539890b`) — `0` commits por delante / `0` por detrás.
- **Último commit en `HEAD`:** `539890b` — `fix(wishlist): unificar selección global del PDF de pendientes` (2026-12-19).
  - Archivos tocados por `539890b`: `static/css/styles.css`, `static/index.html` (cache busting de `/css/styles.css` a `?v=20261219-10`), `static/js/views/wishlist-pdf.js`, `tests/wishlist-pdf.test.mjs`.

### Cambios locales sin commit que hay que preservar
No descartar, revertir ni sobrescribir estos archivos (pertenecen a la planificación y revisiones de otros hilos/agentes):

- **Modificados (`M`):**
  - `COORDINACION_AGENTES.md`
  - `docs/BACKLOG.md`
  - `docs/DECISIONES.md`
  - `docs/ROADMAP.md`
- **Sin seguimiento (`??`):**
  - `docs/briefs/CONTEXTO_DOT.md`
  - `docs/briefs/HOCG-006B-G5-worker-permanente.md`
  - `docs/briefs/HOCG-006B-G6-simplificacion.md`
  - `docs/briefs/HOCG-010-importador-ux.md`
  - `docs/briefs/HOCG-011-detalle.md`
  - `docs/briefs/MIGRACION_PLANIFICADOR.md`
  - `docs/investigaciones/HOCG-011-criticos.csv`
  - `docs/maquetas/`
  - `docs/revisiones/HOCG-006B-G5-revision-01.md`
  - `docs/revisiones/HOCG-006B-G6-revision-01.md`
  - `docs/revisiones/HOCG-010-revision-01.md`
  - `docs/revisiones/HOCG-011-revision-final.md`
  - `docs/revisiones/HOCG-011-seguimiento-zoom.md`
  - `docs/revisiones/HOCG-011A-revision-01.md`
  - `docs/briefs/RELEVO_EJECUTOR_ANTIGRAVITY.md` *(este archivo)*

### Qué está en local, qué llegó al remoto y qué se verificó en producción

| Capa | Estado | Alcance / Evidencia |
| --- | --- | --- |
| **Local (sin commit)** | Verificado en `git status --short` | Cambios documentales listados arriba + este relevo. Sin cambios sin commit en código fuente (`src/`, `static/`, `scripts/`, `tests/`). |
| **Remoto (`origin/main`)** | Verificado en `git rev-parse` / `git log` | Hasta `539890b`. Incluye `212fbb8` (docs), `702c323` (`HOCG-006B G4`), `06b4e51` (`G5`), `1a9693f` (`G6`), `b5d4a16` (`HOCG-010`), `490d4cd`/`457df03`/`5ee4b1d` (`HOCG-011`), `c039f82` (`fix Kiara hBP01-067`), `256e897` (`HOCG-012`) y `539890b` (ajuste del selector PDF de Wishlist). |
| **Producción — verificado en este chat** | Verificado solo hasta `702c323` | `HOCG-006B G4` desplegado en `https://hololive-ocg-tracker-sb.web.app` con `?v=20261218-1` y smoke test en modo invitado (Desktop `1440×900` y Mobile `393×852`, Light y Dark Mode). |
| **Producción — registrado por otros agentes** | Registrado en [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md) *(no re-verificado en este chat)* | `06b4e51` (`G5`), `1a9693f` (`G6`), `b5d4a16` (`HOCG-010`), `457df03` y `5ee4b1d` (`HOCG-011`). |
| **Producción — `c039f82`, `256e897` y `539890b`** | **Verificado por Dot** | Kiara y Wishlist base verificadas en pruebas anteriores. El selector `539890b` está publicado en Hosting (`20261219-10`); Dot verificó el filtro y la vista previa como invitado. Sin cambios en Firestore en esta publicación. |

---

## 2. Trabajos pendientes

1. **HOCG-012 y selector PDF de Wishlist — cerrados**
   - `256e897` y `539890b` están en `main` y publicados. No repetir commit, push, despliegue ni la prueba de humo como trabajo pendiente.
   - Verificación de `539890b`: un botón masivo con aviso fuera del filtro; vista previa incluye las dos pendientes y excluye la meta cumplida en sesión de invitado. Cualquier mejora posterior requiere nuevo alcance.

2. **Documentación local sin commitear**
   - Los archivos `M` y `??` enumerados en la sección 1 permanecen solo en local.
   - **Siguiente paso seguro:** acordar con el propietario / planificador cuándo consolidarlos mediante un commit selectivo (sin mezclarlos con código ni artefactos).

3. **Iniciativas pospuestas o por evaluar (no aprobadas para ejecutar)**
   - Ver estado actualizado en [BACKLOG.md](../BACKLOG.md) y [ROADMAP.md](../ROADMAP.md): `HOCG-003`, `HOCG-004`, `HOCG-005`, `HOCG-007`, `HOCG-008`. No iniciar ninguna sin aprobación explícita.

---

## 3. Reglas para ejecutar

### Documentos a leer primero (en orden)
1. [AGENTS.md](../../AGENTS.md) — arquitectura modular obligatoria (`core/ <- components/ <- views/ <- main.js`), convenciones de dominio y verificación mínima.
2. [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md) — protocolo entre agentes, relevos recientes y checklist de publicación/prueba de humo.
3. [DECISIONES.md](../DECISIONES.md) — alcance aprobado (`DEC-001` a `DEC-020`).
4. [BACKLOG.md](../BACKLOG.md) y [ROADMAP.md](../ROADMAP.md) — estado e IDs de iniciativas.
5. El brief específico de la tarea antes de editar cualquier archivo (p. ej., los briefs en `docs/briefs/`).

### Pruebas y verificaciones mínimas antes de cerrar cambios de código
Seguir [AGENTS.md §4](../../AGENTS.md#4-verificación-mínima-obligatoria-y-notas-operativas):
- `node --check` sobre todo archivo `.js` nuevo o modificado.
- Verificación estática del DAG de ES Modules (extensiones `.js` explícitas, cero ciclos, cero imports entre vistas hermanas y todas las claves `actions.*` registradas en `static/js/main.js`).
- `node --test --test-isolation=none tests/*.test.mjs` *(incluye las pruebas de Deck Log, restricciones, Wishlist y `wishlist-pdf.test.mjs` introducida/actualizada en `256e897` y `539890b`)*.
- `cargo test --offline` (y `cargo build --release --offline` si se modifica `src/` antes de iniciar `./hocg start`).
- Cuando se toque el pipeline o el Worker de Deck Log: `python3 -m unittest tests/test_decklog_en_index.py tests/test_fetch_decklog.py -v` y `node --test --test-isolation=none pilots/decklog-worker/worker.test.mjs` (más la suite del Worker permanente si aplica).
- Verificación en navegador (Desktop y Mobile `393×852`, Light y Dark Mode): HTTP `200` con MIME válido en `.js`, `0` errores de consola/HTTP, `0px` de desbordamiento horizontal y `0` escrituras residuales en `resources/hololive_ocg.db` o cuentas reales.

### Acciones que requieren aprobación explícita
- **Alcance funcional nuevo o cambios fuera del brief:** requieren decisión del propietario ([DEC-001](../DECISIONES.md#dec-001), [DEC-005](../DECISIONES.md#dec-005)).
- **Commit, push y despliegue en Firebase Hosting:** rige [DEC-007](../DECISIONES.md#dec-007) y el protocolo de [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md#publicación-y-prueba-de-humo) (commit selectivo → push normal → verificar SHA remoto → deploy solo del alcance aprobado → prueba de humo obligatoria en la web pública). **Respetar cualquier freno o excepción del propietario** (`539890b` ya fue autorizado, publicado y verificado; este documento no autoriza otra publicación).
- **Firestore (`firestore.rules`, índices o escritura de datos reales):** nunca incluir en un despliegue ni ejecutar escrituras sin autorización explícita en el alcance de la entrega.

---

## 4. Contexto que no está en el repo

- **Historial y verificación:** el chat del IDE ejecutó directamente HOCG-006B G4 (`702c323`). Los trabajos posteriores fueron de otros hilos. Para el estado actualizado de Wishlist prevalece el cierre de Dot enlazado arriba.
- **Hallazgo real resuelto en `G4` (no revertir):** la API en vivo de Bushiroad Deck Log EN devuelve rutas `.png` en `lines[].img`, mientras que `static/data/decklog_en_index.json` guarda rutas `.webp` en `art.ref`. Por eso `static/js/views/decks/decklog-resolver.js` compara el directorio/stem con `normalizeImageRefStem()`. Si se vuelve a igualdad exacta de string, se rompen las líneas en vivo con `contradictory_image_ref` (como ocurrió al probar `3WACT`).
- **Base SQLite local (`resources/hololive_ocg.db`):** contiene los `115` mazos recomendados `[Chocolat]` de HoloArchive. Al cerrar pruebas E2E locales, no borrar esos presets y asegurarse de restaurar cualquier mazo, trade o cambio de colección creado durante las pruebas (en la verificación de `G4` se confirmó `decks count = 0` tras cerrar Studio sin guardar).
- **Trampas técnicas conocidas:**
  - `./hocg start` prioriza `target/release/hololive-ocg-tracker`; tras editar `src/` hay que recompilar con `cargo build --release --offline`.
  - Los tests de Node que importan módulos dependientes de `static/js/core/state.js` requieren definir `globalThis.localStorage` antes del `import`.
  - Con los cambios documentales locales sin commit en `COORDINACION_AGENTES.md` y `docs/`, hacer **siempre** `git add` selectivo (nunca `git add -A` ni `git add .`).
  - Al cambiar HTML/JS/CSS bajo `static/`, actualizar los query params `?v=YYYYMMDD-N` correspondientes en `static/index.html`.
- **Seguridad y privacidad:** no incluir tokens, claves, credenciales ni datos personales en briefs, commits ni reportes. Ejecutar las pruebas de humo en modo invitado aislado.
