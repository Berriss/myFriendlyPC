# HOCG-006B · G4 · Integración en Mis Mazos e Índice Estático EN

18 de diciembre de 2026 · Planificación de Gemini · v1.0 · [DEC-014](../DECISIONES.md#dec-014) · P1

## Pre-paso obligatorio: Commit documental limpio

Antes de tocar archivos de código o datos para **G4**:
1. Revisar `git status --short --branch` y confirmar que los únicos cambios previos son `COORDINACION_AGENTES.md` y los archivos de planificación bajo `docs/`.
2. Hacer `git add` selectivo de `COORDINACION_AGENTES.md` y `docs/`, crear commit limpio (p. ej. `docs(planning): record HOCG-006B decisions, G1-G3 closure and G4 brief`) y hacer `git push origin main`.
3. Verificar `git status --short` limpio antes de iniciar el trabajo técnico de **G4**.

---

## Objetivo

Integrar en **Mis Mazos** (`#deck-import-modal`) la importación de recetas **Bushiroad Deck Log (EN)** con **vista previa interactiva**, cálculo fiel por defecto, interruptor reversible **«Simplificar rarezas»** y botón **«Abrir en Studio»**, apoyándose en el motor puro ya verificado (`G1`–`G3`), el índice estático `static/data/decklog_en_index.json` y el backend local existente (`POST /api/import/decklog`).

En **G4** aún no se despliega el Worker permanente remoto (reservado para **G5** cuando el propietario cree su cuenta gratuita de Cloudflare). La app web debe quedar funcional con respaldo limpio cuando `window.HOLOLIVE_DECKLOG_PROXY_URL` no esté configurado.

---

## Alcance técnico

### 1. Índice estático EN y cumplimiento MIT (`2A`)
- Obtener localmente en carpeta temporal fuera de Git (p. ej. `resources/.holoarchive_work/decklog_g1/`) `hocg_cards.json` y `hocg_products.json` si no están disponibles.
- Ejecutar `scripts/build_decklog_en_index.py --compact --catalog resources/cards_cleaned.json --output static/data/decklog_en_index.json ...` (ver [HOCG-006B-G1-indice-reporte.md](../investigaciones/HOCG-006B-G1-indice-reporte.md)).
- Verificar que `static/data/decklog_en_index.json` pase `assert_no_forbidden_keys` (sin URLs de imagen, textos, precios ni datos de usuarios) y quede en ~`108 KiB` gzip.
- Crear `THIRD_PARTY_NOTICES.md` en la raíz del repositorio con la licencia **MIT** íntegra y atribución de `Qrimpuff/hocg-fan-sim-assets` (`commit ef28b1ac80953f3131756b2e94b01afd45621ac8`), sin contactar al autor.
- Confirmar que tanto el servidor local Rust como Firebase Hosting (`firebase.json`) sirven `/data/decklog_en_index.json` con HTTP `200`.

### 2. Contrato retrocompatible de `POST /api/import/decklog` (Local + adaptador Cloud)
- **En `scripts/fetch_decklog.py`:**
  - Mantener intactos todos los campos actuales (`code`, `region`, `title`, `oshiCardNumber`, `cards`) para que `preset-editor.js` no cambie ni se rompa.
  - Agregar al JSON de salida:
    - `gameTitleId`: entero leído de `payload.get("game_title_id")` (esperado `8` para Hololive EN).
    - `lines`: arreglo ordenado desde origen (`p_list` → `"oshi"`, `list` → `"main"`, `sub_list` → `"cheer"`), donde cada línea conserva exactamente el contrato de `pilots/decklog-worker/normalize.mjs`: `{ zone, cardNumber, quantity, manage_id (string), rare, img }`.
- **En `src/models.rs` y `src/api.rs`:**
  - Extender `DeckLogImportResponse` con `game_title_id: Option<i64>` (`#[serde(default)]`) y `lines: Vec<DeckLogLine>` (`#[serde(default)]`) preservando `cards` y `oshi_card_number` exactamente igual.
  - Agregar prueba unitaria en `scripts/` o `tests/` / `src/api/tests.rs` verificando `parse_decklog_payload` con `manage_id` como texto y conservación de líneas repetidas por impresión (ej. `Friendly PC 1231 C` vs `1702 C` vs `1354 S`).
- **En `static/js/firebase-cloud.js`:**
  - En el handler de `POST /api/import/decklog`, propagar `gameTitleId` y `lines` cuando el endpoint configurado en `window.HOLOLIVE_DECKLOG_PROXY_URL` los devuelva, manteniendo el error claro actual cuando no exista proxy configurado.

### 3. Interfaz en Mis Mazos (`static/js/views/decks/decklog-import-ui.js` + `static/index.html` + `static/css/styles.css`)
- **Arquitectura modular (`AGENTS.md`):**
  - Crear `static/js/views/decks/decklog-import-ui.js` respetando el DAG estricto (puede importar `./decklog-simplify.js`, `./decklog-resolver.js`, `./rules.js`, `./en-restrictions.js`, `./studio-history.js`, `../../core/api.js`, `../../core/formatters.js`, `../../core/state.js`; cero lógica nueva en `main.js` y cero imports entre vistas hermanas).
  - Exportar `bindDeckLogImportEvents()` e invocarla desde `static/js/views/decks/index.js`.
  - Si necesita acciones cruzadas (`setDeckSubView`, `renderDeckPanel`, etc.), usar callbacks/helpers dentro de `views/decks/` o `actions.*` registradas.
- **Modal `#deck-import-modal` (`static/index.html`):**
  - Incorporar un selector superior de 2 pestañas/modos: **`Lista / JSON`** (comportamiento actual preservado al 100%, abierto por defecto o recordado limpiamente) | **`Bushiroad Deck Log (EN)`**.
  - En **`Bushiroad Deck Log (EN)`**:
    - Input para código EN (ej. `3WACT`) o enlace `https://decklog-en.bushiroad.com/view/...` + botón **`Traer receta`** + botón **`↻ Actualizar`**.
    - Validación previa en cliente: aceptar solo código alfanumérico EN o URL de `decklog-en.bushiroad.com/view/...`; rechazar rutas JP (`decklog.bushiroad.com` o `/ja/view/`) y otros dominios antes de llamar a `/api/import/decklog` con mensaje claro en español.
    - Caché temporal de `15` minutos en memoria/`sessionStorage` por `(region, code)` para evitar consultas repetidas (`↻ Actualizar` fuerza recarga).
    - Carga *lazy* (una sola vez por sesión) de `/data/decklog_en_index.json` + proyección del catálogo activo (desde `apiFetch("/api/cards?item_category=card&per_page=5000")` o paginación existente / catálogo en memoria en Cloud, con cache en sesión y **cero lecturas por carta en Firestore**).
    - **Vista previa interactiva:**
      - Resumen: título de la receta, Oshi, totales `Oshi / Main / Cheer`, copias propias cubiertas vs faltantes y **avisos `HOCG-009`** sin bloquear la importación.
      - Interruptor **«Simplificar rarezas»** (desactivado por defecto `simplifyRarities = false`), que recalcula en vivo llamando a `buildSimplifiedDeckLogView(...)`.
      - Listado claro de cartas agrupadas por zona y detalle de cambios cuando la simplificación está activa: badge visible para líneas con **`requiresArtReview` (`artChanged`)** y bloque explícito para líneas **`pending`** o **`keptOriginal`** mostrando su motivo (sin sustituciones silenciosas).
      - Botón **`Abrir en Studio`**: construye el borrador editable de `state.editingDeck` con las cartas asignadas (`assigned` de la vista activa: fiel o simplificada), marca `isDirty = true`, cierra `#deck-import-modal` y abre `#deck-builder-studio` **sin guardar automáticamente en SQLite ni Firestore**. Si hay líneas `pending`, informar cuántas quedaron sin asignar para que el usuario las revise en Studio.
    - **Respaldo en modo Web sin proxy (`window.HOLOLIVE_DECKLOG_PROXY_URL` vacío):**
      - Mostrar aviso claro explicando que la consulta directa en línea requiere configurar el proxy Cloudflare (etapa G5), más un acordeón/cuadro opcional **"Pegar JSON normalizado de receta"** para poder probar la vista previa fiel y «Simplificar rarezas» también en Web, y acceso directo para volver a `Lista / JSON`.
- **Versión y docs:** actualizar `?v=YYYYMMDD-N` en `static/index.html` y actualizar en `AGENTS.md` el conteo de ES Modules (`54`).

---

## Criterios de aceptación (`G4-1` a `G4-6`)

| ID | Criterio | Verificación exigida |
| --- | --- | --- |
| `G4-1` | Índice estático compacto y aviso MIT | `static/data/decklog_en_index.json` sin campos prohibidos (`assert_no_forbidden_keys`), `THIRD_PARTY_NOTICES.md` con licencia MIT, HTTP 200 en `/data/decklog_en_index.json`. |
| `G4-2` | Contrato backend local retrocompatible | `fetch_decklog.py` y `POST /api/import/decklog` devuelven `gameTitleId` y `lines` conservando `manage_id` texto e impresiones separadas, sin romper `preset-editor.js`. |
| `G4-3` | Vista previa fiel y toggle reversible en vivo | Por defecto muestra asignación fiel; al activar «Simplificar rarezas» recalcula cobertura, marca `requiresArtReview`, conserva `pending`/`keptOriginal` con motivo y mantiene `HOCG-009`; al desactivar restaura modo fiel. |
| `G4-4` | «Abrir en Studio» sin autoguardado y flujo legacy intacto | Carga borrador en `#deck-builder-studio` con cambio sin guardar (`dirty`), `0` escrituras en BD/Firestore hasta pulsar Guardar; `Lista / JSON` sigue intacto. |
| `G4-5` | Modo Web sin proxy y validación de regiones | Rechaza URL JP/ajena antes de consultar; en modo Web sin proxy muestra mensaje claro sin errores de consola y permite probar con JSON normalizado o volver a `Lista / JSON`. |
| `G4-6` | Verificación integral, navegador y publicación (`DEC-007`) | Pasan `node --check`, DAG/acciones, `cargo test --offline`, `cargo build --release --offline`, `tests/*.test.mjs`, `test_decklog_en_index.py`, `worker.test.mjs`, prueba visual Desktop (`1440×900`) y Mobile (`393×852`) en Light y Dark Mode, despliegue a Firebase Hosting y prueba de humo en `https://hololive-ocg-tracker-sb.web.app`. |

---

## Fuera de alcance en G4
- Crear cuenta o desplegar el proxy permanente de Cloudflare Workers (queda para **G5**).
- Soporte de Deck Log JP (`gameTitleId: 9`), traducción automática de nombres o edición de `deckPresets`.
- Modificaciones en `firestore.rules` o datos reales de usuario en Firestore/SQLite.
