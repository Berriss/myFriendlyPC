# Reglas de Arquitectura y Contexto — Hololive OCG Tracker (`myFriendlyPC`)

## Regla de Oro: Desarrollo Modular Obligatorio

Toda modificación, corrección o nueva funcionalidad en este repositorio **DEBE** seguir la arquitectura modular por dominio y capas. Queda estrictamente prohibido volver a archivos monolíticos (como `static/js/app.js`) o acumular lógica de vistas, reglas de negocio o listeners específicos dentro de `static/js/main.js`.

### Mapa Rápido del Repositorio

| Área | Estado y Punto de Entrada |
|---|---|
| **Frontend** | `54` ES Modules nativos sin bundler (`static/js/{core,components,views,main.js}`), `7` vistas (`catalog`, `collection`, `wishlist`, `decks`, `simulator`, `trading`, `audit`), `39` acciones en `core/actions.js`. |
| **Cloud / Auth** | `static/js/firebase-config.js` + `static/js/firebase-cloud.js` + `firestore.rules` (Hosting: `https://hololive-ocg-tracker-sb.web.app`). |
| **Backend Local** | Rust + Axum + SQLite 3 (`src/{main,lib,api,models,sanitizer,importer,db/*}.rs`, `127.0.0.1:8080`). |
| **Datos SQLite** | `resources/hololive_ocg.db` — `10` tablas, `26` ediciones, `2.367` cartas, `115` mazos recomendados (`deck_presets`). |
| **Tests & CLI** | 16 pruebas Rust (10 unitarias y 6 de integración), 32 JavaScript del tracker y 8 del Worker permanente. Ver sección 4. `./hocg` gestiona la operación local y el despliegue. |

---

## 1. Frontend (`static/js/`, `static/css/`, `static/index.html`) — ES Modules Nativos

### Reglas técnicas no negociables
- **ES Modules nativos del navegador (`<script type="module">`):** Cero bundlers y cero toolchain Node/Vite. Todo `import` relativo debe incluir la extensión explícita `.js`.
- **Integración Firebase clásica:** Mantener `static/js/firebase-config.js` y `static/js/firebase-cloud.js` como `<script>` clásicos en `static/index.html` inmediatamente antes de `<script type="module" src="/js/main.js?v=...">`. Al modificar HTML, JS o CSS de `static/`, actualizar el query param `?v=YYYYMMDD-N` correspondiente en `static/index.html`.
- **Sin dependencias circulares (DAG estricto por capas — 54 ES Modules activos):**
  ```text
  core/  <──  components/  <──  views/  <──  main.js
  ```
  1. `static/js/core/` (**10 módulos**): `actions.js`, `api.js`, `constants.js`, `currency.js`, `formatters.js`, `privacy.js`, `roles.js`, `state.js`, `theme.js`, `valuation.js`. Utilidades puras, estado, roles, privacidad, tema, moneda, valoración vendible y cliente API. **Prohibido importar `components/` o `views/`.**
  2. `static/js/components/` (**2 módulos**): `card-ui.js`, `card-modal.js` (`card-modal.js` → `card-ui.js` sin ciclos). Solo importan desde `core/` (y `components/` en DAG).
  3. `static/js/views/` (**41 módulos**): solo importan desde `core/` y `components/`. **Prohibido importar entre vistas hermanas.**
     - Vistas simples (`5`): `kpis.js`, `catalog.js`, `collection.js`, `wishlist-pdf.js`, `audit.js`.
     - Submódulos de dominio (`rules` / utilidades puras ← UI / subvistas ← `index.js`):
       - `views/decks/` (`24`): `en-restrictions.js`, `en-restrictions-ui.js`, `decklog-resolver.js`, `decklog-simplify.js`, `wishlist.js`, `rules.js`, `charts.js`, `presets-rules.js`, `studio-history.js`, `deck-pdf-rules.js`, `compare-rules.js`, `preset-pickers.js`, `presets.js`, `preview.js`, `deck-pdf.js`, `compare.js`, `studio-compare.js`, `studio-dnd.js`, `studio-canvas.js`, `studio-browser.js`, `decklog-import-ui.js`, `studio.js`, `preset-editor.js`, `index.js` (`en-restrictions` / `decklog-resolver` ← `en-restrictions-ui` / `decklog-simplify` / `rules` / `charts` / `presets-rules` / `studio-history` / `deck-pdf-rules` ← `compare-rules` / `wishlist` ← `compare` / `studio-compare` / `preset-pickers` / `presets` / `preview` / `deck-pdf` / `studio-dnd` / `studio-canvas` / `studio-browser` / `decklog-import-ui` ← `studio` / `preset-editor` ← `index`).
       - `views/simulator/` (`5`): `effects.js`, `engine.js`, `key-pieces.js`, `board-ui.js`, `index.js` (`effects` ← `engine` ← `key-pieces` ← `board-ui` ← `index`).
       - `views/trading/` (`4`): `rules.js`, `picker.js`, `editor.js`, `index.js` (`rules` ← `picker` / `editor` ← `index`).
       - `views/wishlist/` (`3`): `rules.js`, `picker.js`, `index.js` (`rules` ← `picker` ← `index`).
  4. `static/js/main.js` (**1 módulo orquestador**): solo bootstrap (`document.readyState`, `initTheme()`, `initPrivacy()`, `HololiveCloudBackend.initPromise`, `configureRuntimeEnvironmentUI()`, `updateCurrencyUI()`), `registerActions({...})`, `switchView()` (protegida por `canAccessView()` + `syncStudioFocusMode()`), `rerenderCurrencyViews()`, `rerenderPrivacyViews()`, `onValuationUpdated`, `window.onFirebaseAuthChanged` / `window.onCloudDataChanged` (debounce `120ms` + `runtime.suppressCloudCardsReloadUntil`), `setupInfiniteObserver()`, `updateScrollModeUI()` y `bindGlobalEvents()`.
- **Comunicación entre vistas vía `core/actions.js`:** Cualquier llamada cruzada entre vistas o desde `core/`/`components/` hacia vistas superiores debe invocarse mediante `actions.<accion>?.(...)` y registrarse explícitamente en `registerActions({...})` dentro de `static/js/main.js` (**39 acciones registradas** actualmente).
- **Estado mutable compartido:** Todo estado global o transitorio compartido entre módulos vive dentro de `state` o `runtime` en `static/js/core/state.js` (nunca reasignar `export let` entre módulos).
- **Eventos descentralizados (`bind*Events`):** Cada vista y componente registra sus propios listeners del DOM en su función exportada `bind*Events()` (incluyendo `bindValuationEvents()` y `bindDeckStudioEvents()` / `bindDeckPresetsEvents()` / `bindPresetEditorEvents()` / `bindWishlistPickerEvents()` / `bindTradePickerEvents()` / `bindTradeEditorEvents()` delegadas desde su `index.js`), invocadas desde `bindGlobalEvents()` en `static/js/main.js`. En `main.js` solo quedan `[data-view]`, cierre con `Escape` de modales y `#scroll-top-btn`.

### Cómo agregar nuevas funcionalidades en Frontend
- **Nueva vista o feature grande:** crear un módulo dedicado `static/js/views/<feature>.js` o subcarpeta `static/js/views/<feature>/` separando cálculos/reglas puras (`rules.js` / `engine.js`), subcomponentes y orquestación (`index.js`).
- **Nuevo componente reutilizable:** ubicarlo en `static/js/components/<component>.js`.
- **Cohesión:** Si un módulo crece o mezcla responsabilidades distintas, dividirlo antes de añadir lógica. Reutilizar helpers compartidos (`formatters.js`, `api.js`, `card-ui.js`) en lugar de duplicar código.

---

## 2. Convenciones de Dominio, UX y Diseño Vigentes

- **Vistas y Roles (`core/roles.js` + `firestore.rules`):** Existen 7 vistas: `catalog`, `collection`, `wishlist`, `decks`, `simulator`, `trading`, `audit`. `audit` exige el permiso `audit:access` y la gestión de Mazos Trial/Recomendados (`deckPresets`) exige `decks:manage_presets` (rol `admin`: en modo cloud requiere email verificado `sebastianberr@gmail.com`; en modo local se asume `admin`). `firebase.json` excluye `data/audit_report.json` de Hosting.
- **Scroll Infinito por defecto y Controles de Alto Contraste (`styles.css` + `core/state.js`):**
  - `state.scrollMode` inicia en `"infinite"` por defecto (persistido en `localStorage` bajo `"hocg-scroll-mode"`), con alternancia a `"paged"` (`renderPagination` con saltos `«` / `»`).
  - Toggles (`mode-switch`, `segmented-view`), chips, paginación y botones `outlined`/`tonal` utilizan tokens `--ui-*` en `static/css/styles.css` calibrados para Light Mode (`:root`) y Dark Mode (`[data-theme="dark"]`).
  - Mantener diseño responsivo validado en Desktop (`>= 900px`) y Mobile (`393×852`, iPhone 16) sin desbordamiento horizontal ni desplazamientos de layout al alternar controles.
- **Moneda, Privacidad y Valor Vendible (`core/currency.js`, `core/privacy.js`, `core/valuation.js`):**
  - Conversión **USD ↔ CLP** persistida en `"hocg-currency"` usando `state.exchangeRate`.
  - Botón global de privacidad (`#privacy-value-toggle-btn`, persistido en `"hocg-hide-collection-value"`) que enmascara tanto el valor bruto como el valor vendible, costo, neto y subtotales de sets en KPIs (`views/kpis.js`) y Mi Colección (`views/collection.js`).
  - **Valor Vendible con Corte Configurable (`core/valuation.js`):**
    - Estado en `state.valuation` persistido en `localStorage` (`"hocg-valuation-mode"`: `"total"` | `"sellable"`, `"hocg-sellable-cutoff-value"`: `5000`, `"hocg-sellable-cutoff-currency"`: `"CLP"` | `"USD"`).
    - **Regla de negocio:** evalúa el **precio unitario de mercado por carta** (`effective_price >= cutoff`, nunca el subtotal acumulado de múltiples copias) y convierte dinámicamente `CLP ↔ USD` con `state.exchangeRate.rateClpPerUsd`.
    - Switch sincronizado `Total | Vendible` + modal `#sellable-cutoff-modal` (presets + monto editable) en KPI global (`views/kpis.js`, con re-sync único protegido por flag si la tasa real difiere del fallback inicial) y en el balance de Mi Colección (`views/collection.js`).
    - Filtro `Vendibles` (`data-col-scope="sellable"`, `#collection-scope-sellable-btn`) + barra contextual `#collection-sellable-bar` usando `min_price` en `GET /api/cards`, y tarjetas de sets (`renderEditionsGrid`) mostrando copias/valor vendible cuando el modo `sellable` está activo.
- **Wishlist Unificada en Toda la App:**
  - **Módulo dedicado (`views/wishlist/`):** Paneles destacados separados para acciones primarias (`+ Agregar cartas`, `📄 Exportar PDF`), filtros contextuales con conteos en chips y `<select>` dinámicos de edición/rareza, **sin** filtro de Prioridad ni tarjeta de Presupuesto Pendiente, y botón `Limpiar filtros` siempre visible en posición fija (`disabled` cuando no hay filtros). En el modal Quick-Add (`picker.js`), cada carta no listada parte con selector borrador en `×1`.
  - **Controles Wishlist en todos los listados y modal:**
    - `renderCardWishControlHtml()`, `updateCardWishlist()` y `syncUpdatedCardAcrossViews()` en `static/js/components/card-ui.js` unifican Catálogo Grid, Catálogo Lista y Mi Colección; `card-modal.js` hace lo propio en `#modal-wish-control` sincronizado con `#m-wish-target` / `#m-wish-target-group`.
    - El botón `+ Wishlist` alterna a un stepper multi-copia (`− ×N +`) con **paridad de dimensiones** (`38px` en tiles, `118×34px` en tabla `.cards-table`, `184×38px` en modal, `108×38px` + `128×38px` en Quick-Add). **Restar (`−`) cuando la meta está en `×1` quita la carta de Wishlist** (clase `.is-remove-step`).
  - **Integración con Mazos (`views/decks/`):** `evaluateDeckRules()` entrega `requiredQty` (`1` para Oshi, `qty` para cartas de Main/Cheer) y `addMissingToWishlist()` en `views/decks/wishlist.js` consulta la colección por `productId` desde Vista previa, Studio y Comparador. Si las copias propias o la meta activa ya alcanzan, omite la escritura. En otro caso activa la cantidad total requerida sin sumar mazos ni reutilizar metas inactivas. Se permite reducir o quitar metas manualmente.
  - **Exportador PDF (`views/wishlist-pdf.js`):** Selector + vista previa con layout tipo playmat de 5 columnas paginado, sin precios ni encabezados/pies de navegador.
- **Mazos y Trading:**
  - **Deck Builder (`views/decks/`):**
    - **Studio Playmat Invertido, Modo Foco y UX Responsive (`studio*.js`, `styles.css`):** Al editar en `#deck-builder-studio`, `body.is-deck-studio-focus` oculta `.kpi-grid` (y en `< 900px` la barra `.bottom-nav` global). En Desktop muestra el Canvas Playmat a la izquierda con franja de métricas compacta y layout de **2 columnas** (`Oshi Holomem` protagonista con arte grande, `LIFE` y caja `Oshi Skills` a la izquierda; `Main Deck` con agrupación unificada `Holomem` + `Support` + `Support · LIMITED` arriba a la derecha en hasta 5 columnas y badge circular de copias + `Cheer Deck` abajo), vistas **`Visual` (por defecto cuando no existe `"hocg-deck-view"` en `localStorage`)** + `Lista` y scroll independiente frente al panel derecho compacto (`Buscar Cartas` con fila única de puntos de color y selects compactos Tipo/Bloom/`★ LIM` | `Notas`). En Mobile (`< 900px`, validado en `393×852`) ofrece topbar en 1 fila con menú `⋮`, franja sticky `#deck-mobile-status-bar`, barra inferior fija `#deck-mobile-bottom-bar` (`Mi Mazo | Buscar Cartas | Stats`) y filtros móviles colapsados por defecto (`Filtros (N)`).
    - **Interacción Multi-Modal Unificada & Historial (`studio-dnd.js`, `studio-history.js`, `card-modal.js`):** Drag & Drop nativo HTML5 en Desktop (`pointer: fine`) con auto-routing por zona y suelta a la derecha para quitar; **simetría Clic izquierdo (`+1` / `Shift+Ctrl: ×4|+5`) y Clic derecho (`−1` / `Shift+Ctrl: quitar todo`) tanto en el Lienzo del Mazo como en el Buscador derecho** (con botón `🔍` dedicado para abrir el detalle); historial Undo/Redo en memoria (`<= 40` pasos, `Ctrl+Z` / `Ctrl+Y` y botones `↶`/`↷`); y barra fija `#modal-deck-studio-bar` en el Modal de Carta integrada mediante `core/actions.js`.
    - Validación estándar `1 Oshi · 50 Main · 20 Cheer`: `isUnlimitedCopyCard()` solo marca como ilimitadas a las **Cheer** y a las **Debut Holomem/Buzz con regla Extra** (`you may include any number`), evitando falsos positivos en Support (`Friendly PC` `hBP05-074`, `Dual-Monitor PC` `hBP03-086`).
    - Botón rápido **`×4`** (`canQuickFillMax4()` / `getQuickFillMax4Delta()`) en buscador derecho, Canvas izquierdo (Visual/Lista) y barra del modal para todas las cartas del Main Deck con tope de 4 copias (excluye Oshi, Cheer y Debut ilimitadas), respetando límites de `cardNumber` y tope de 50 Main.
    - Filtros compactos (`Holomem / Buzz`, `Support`, `LIMITED`, `Bloom Level`), vista previa estilo Bushiroad (`preview.js`), gráficos separados de color y **Cheer Ratio** (`charts.js`), y CTAs prominentes de "Agregar cartas faltantes a mi Wishlist" en Vista Previa (`.deck-wishlist-cta-banner` + `#preview-add-missing-wishlist-btn`) y Studio (`#deck-add-missing-wishlist-btn.is-studio`).
    - **Exportador PDF de Mazos (`views/decks/deck-pdf-rules.js` + `deck-pdf.js`):** accesible desde Preview (*Mis Mazos* y *Trial & Recomendados*) y Studio (`#studio-export-pdf-btn` / `#mobile-menu-pdf-btn`), con impresión aislada en `#deck-pdf-print-root` + `body.printing-deck-pdf` (sin interferir con `#wishlist-pdf-print-root`):
      - **Modo 1 (`Solo Deck Sheet`, default):** póster en 1 sola página con fondo pastel adaptado al color de la Oshi (*Pastel de la Oshi*, *Pastel Hololive*, *Blanco ahorro de tinta*), Oshi grande + `LIFE` + `Oshi Skills` ajustado al alto del texto, `Main Deck` en `4`/`5`/`6`/`7` columnas adaptativas (`4` columnas por defecto hasta 20 cartas distintas) con círculo azul en `>= 2` copias y cascada horizontal continua de las 20 Cheers.
      - **Modos 2 y 3 (`Deck Sheet + Proxies`, `Solo Proxies`):** hojas `3×3` a tamaño físico real (`63×88 mm` o `62×87 mm`, Carta/A4, `0 mm`/`2 mm`, líneas de corte, marca `"PROXY"`, presets *Solo faltantes* con fallback automático a *Sin Cheers* al 100%, *Sin Cheers*, *Mazo completo* y resolución hi-res `_in_1000x1000.jpg` → `_400w.jpg` → `_200w.jpg`).
    - **Comparador Visual de Mazos (`views/decks/{compare-rules.js, compare.js, studio-compare.js}`):** accesible desde `#deck-preview-view` (`⇄ Comparar`, tanto en *Mis Mazos* como en *Trial & Recomendados*) con selector inteligente (`#deck-compare-picker-modal`: *★ Misma Oshi* → *Mismo color* → *Otros*) y sub-vista `#deck-compare-view` (emparejamiento por `zone:cardNumber` preservando rarezas distintas, curvas lado a lado, bloques `−`/`+`/`=` + CTA de Wishlist e inversión A⇄B); además de la 3ª pestaña en vivo `⇄ Comparar` en `#deck-builder-studio` para aplicar cambios preservando la rareza existente del usuario con soporte Undo/Redo.
  - **Mazos Trial & Recomendados (`views/decks/{presets-rules.js, preset-pickers.js, presets.js, preset-editor.js}`):**
    - Sub-pestaña pública `Trial & Recomendados` con filtros de **Color**, **Tier** (`S`, `A`, `B`, `C`, `Fun`, `Trial`) y **Precio estimado de armado**, sin mostrar dinero faltante ni en tarjetas ni en detalle (en Preview solo muestra cartas que tienes/faltan + CTA Wishlist y botón **"Usar como base (Copiar y Editar)"**).
    - Creación/edición/eliminación restringida a `decks:manage_presets` (Admin), usando sub-vista inline `#deck-preset-editor-view` dentro de `view-decks` (mismo formulario unificado para crear y modificar), resumen breve de hasta **400 caracteres**, carga desde *Mis Mazos*, lista/JSON o **Bushiroad Deck Log** (EN/JP local mediante `scripts/fetch_decklog.py`, solo EN en web mediante el Worker compartido con Mis Mazos), selector de **Mulligan Recomendado** desde la receta cargada (`1° Partir primero` / `2° Partir segundo`, consultable en el modal informativo `#preset-mulligan-modal`) y selector de catálogo para **Opciones de Reemplazo (Techs)** con explicación individual por carta.
  - **Trading (`views/trading/`):** Operaciones `buy`, `sell`, `trade` evaluadas en vivo (`Worth` / `Parejo` / `No Worth`) comparando `"now"` (precios de hoy) vs `"deal"` (al cerrar trato), picker paginado (`picker.js`), toolbar compacto sin chips duplicados, UX móvil por tabs y sincronización/reversión en Colección y Wishlist.
  - **Simulador (`views/simulator/{effects.js, engine.js, key-pieces.js, board-ui.js, index.js}`):**
    - Módulo independiente (`data-view="simulator"`, `#view-simulator`, redirección desde Mazos vía `actions.openSimulatorWithDeck`), con pantalla de inicio *welcome-first* y Modo Foco (`body.is-simulator-focus` ocultando `.kpi-grid` manteniendo `.bottom-nav`).
    - Simulación exclusiva del Main Deck (50 cartas), reglas oficiales de Mulligan (1° libre a 7 y forzado a `6`, `5`, `4`... si persisten ninguna Debut), avance de hasta 3 turnos (`T1`, `T2`, `T3`), resolución interactiva de Soportes de robo/búsqueda/reinicio (4 patrones con soporte para parser `[#Tag]` en `effects.js`), zona destacada `Usadas / En mesa` para bajar/usar cualquier carta (incluidas Holomems/Tools/Mascots/Fans antes de `Manager-chan` / `Borderline Evil Robot`), búsqueda libre en todo el mazo desde `+1 Carta extra` (`+E`) y `↶ Deshacer` (25 pasos).
    - Modos `Ir 1° / Ir 2°` (yendo 1° restringe `LIMITED` en T1; integración visual/estadística con `mulliganFirst`/`mulliganSecond` de presets) y `Robo natural / Con motor`, `🎯 Piezas Clave` con sensibilidad `−1 / Actual / +1`, etiquetas de nivel Holomem, motor hipergeométrico + Monte Carlo (15.000/10.000 manos) con normalización de linajes (`Ouro Kuronii` → `Ouro Kronii`, dúos `FUWAMOCO` / `SorAZ` / `miComet` / `LAMBDUCK`, exclusión de `Spot`), abanico animado en Desktop, UX móvil con mesa arriba del pliegue sin solapamiento con `#scroll-top-btn`, halos por categoría y badges apilados a la izquierda (`🔍`/`🎯`/`★` arriba, `T1`..`T3`/`+E` abajo).
    - **Regla de nomenclatura en español:** usar siempre género **femenino** para holomems/Debut/1st/2nd (*una Debut*, *la 1st*, *la 2nd*) y usar siempre **"hacer Bloom"** (nunca *"evolucionar"* ni *"bloomear"*).

---

## 3. Backend Rust (`src/`), Paridad Local ↔ Cloud y Scripts (`scripts/`)

- **Backend Rust (`src/`):** Mantener separación modular definida en `src/lib.rs`:
  - `src/main.rs`: bootstrap del servidor Axum (`127.0.0.1:8080`), archivos estáticos e inicio con `resources/` → SQLite.
  - `src/sanitizer.rs`: parser RFC 4180, limpieza HTML/typos y reconciliación/overrides (`Holomem`, colores, `Bloom Level`, además de `tags` y `subtype` de Soportes faltantes entre sets —notablemente *Ayakashi Vermilion* `hBP07` y Promos, además de `hBP06`, `hSD10`, `hSD11`—, reflejada también en `scripts/fetch_and_sanitize_tcgcsv.py` y `static/js/firebase-cloud.js`).
  - `src/importer.rs`: carga/re-sincronización desde `resources/` hacia SQLite y seed de `exchange_rate_config`.
  - `src/db/{mod.rs, sqlite.rs}`: conexión y esquema SQLite (`resources/hololive_ocg.db`, actualmente **26 ediciones**, **2.367 cartas**, **115 mazos recomendados**) con 10 tablas: `editions`, `cards`, `collection` (`quantity_normal`, `quantity_foil`, `condition`, `language`, `purchase_price`, `is_favorite`, `is_wishlist`, `wishlist_target_qty`, `notes`, `updated_at`), `decks`, `deck_cards`, `deck_presets`, `deck_preset_cards`, `audit_summary`, `exchange_rate_config`, `trades`.
  - `src/models.rs` y `src/api.rs`: modelos DTO y router bajo `/api` (`/health`, `/shutdown`, `/kpis`, `/editions`, `/cards`, `/cards/{product_id}`, `/collection/{product_id}`, `/collection/{product_id}/adjust`, `/collection/export`, `/collection/import`, `/audit`, `/resync`, `/exchange-rate`, `/exchange-rate/refresh`, `/decks`, `/decks/{deck_id}`, `/deck-presets`, `/deck-presets/{preset_id}`, `/import/decklog`, `/trades`, `/trades/{trade_id}`). `GET /api/kpis` y `GET /api/editions` aceptan `?min_unit_price_usd=<f64>` sin cambios de esquema SQLite. Sin dependencias HTTP externas nuevas en `Cargo.toml`: `/import/decklog` invoca `scripts/fetch_decklog.py` vía `tokio::process::Command`.
- **Paridad obligatoria Local ↔ Firebase (`static/js/firebase-cloud.js` + `firestore.rules`):**
  - Mantener paridad entre endpoints de `src/api.rs` y `firebase-cloud.js` + reglas en `firestore.rules`:
    - Públicas solo lectura: `editions/{groupId}`, `metadata/catalog`, `metadata/prices`, `metadata/exchangeRate`.
    - Pública lectura / escritura Admin (`isAdmin()` + `isValidDeckPreset()`): `deckPresets/{presetId}` (con fallback a `static/data/deck_presets.json` y `pushLocalDeckPresetsToFirestore`).
    - Solo lectura Admin: `metadata/audit`.
    - Privadas por usuario (`users/{userId}`): `collection/{productId}`, `decks/{deckId}`, `settings/{settingId}`, `trades/{tradeId}`.
  - En `GET /api/kpis` y `GET /api/editions`, tanto Rust (`compute_kpis_with_cutoff`, `get_editions`) como `firebase-cloud.js` deben procesar `?min_unit_price_usd=<f64>` en paridad 1:1 (`sellableMarketValueUsd`, `sellableUniqueCards`, `sellableTotalCopies`, `sellableMinUnitPriceUsd` en KPIs; `sellableValueUsd`, `sellableTotalCopies` en ediciones) evaluando precio unitario efectivo `>= min_unit_price_usd` sin cambios de esquema.
  - En `POST /api/collection/{productId}`, tanto Rust como `firebase-cloud.js` deben preservar los campos existentes cuando se envían actualizaciones parciales (p. ej. `{ isWishlist, wishlistTargetQty }`). Omitir `purchasePrice` conserva el precio, enviar `null` lo borra y enviar `0` registra costo cero.
- **Deck Log EN en web**. En `POST /api/import/decklog`, reservar la consulta directa a usuarios registrados. Tratar las sesiones anónimas como invitados y mantener la entrada manual. Verificar el destino HTTPS exacto antes de enviar el ID Token y rechazar redirecciones. Mis Mazos y Admin comparten caché en memoria por sesión (15 minutos) y cuota global por usuario (5 en 60 segundos). Conservar las migraciones SQLite del [Worker](workers/decklog-en-proxy/README.md). Publicar y verificar el Worker antes de activar Hosting.
- **Scripts y GitHub Actions:**
  - `scripts/fetch_and_sanitize_tcgcsv.py`, `scripts/fetch_clp_rate.py`, `scripts/fetch_decklog.py`, `scripts/export_static_catalog.py`, `scripts/sync_tcgcsv_to_firestore.py`, `scripts/sync_clp_rate_to_firestore.py`, `scripts/firebase_admin_helper.py`.
  - Workflows: `.github/workflows/sync-tcgcsv-daily.yml` (`30 20 * * *` UTC) y `.github/workflows/sync-clp-rate-daily.yml` (`0 13 * * *` UTC).
- **CLI y Deploy:** `./hocg` gestiona operación local y deploy (`start`, `stop`, `status`, `toggle`, `update`, `deploy`, `install-desktop`). En entornos sin binario global `firebase`, desplegar con `npx -y firebase-tools@latest deploy --only hosting` (o `firestore,hosting`) `--project hololive-ocg-tracker-sb` (producción: https://hololive-ocg-tracker-sb.web.app).

---

## 4. Verificación Mínima Obligatoria y Notas Operativas

Antes de dar por terminado cualquier cambio que afecte al código frontend/backend:
1. Ejecutar `node --check` sobre todos los archivos `.js` nuevos o modificados.
2. Confirmar ausencia de imports sin extensión `.js`, cero dependencias circulares entre módulos, cero imports entre vistas hermanas y que toda clave `actions.<prop>` invocada esté registrada en `static/js/main.js` (si se valida por regex en CLI, excluir la coincidencia de import `"actions.js"`).
3. Ejecutar `cargo test --offline` (6 pruebas de saneamiento, 4 de API en `src/api/tests.rs` y 6 de integración con SQLite) y `node --test --test-isolation=none tests/deck-wishlist.test.mjs` (5 pruebas de Wishlist). Para Deck Log ejecutar también `node --test --test-isolation=none tests/*.test.mjs` y las [pruebas del Worker](workers/decklog-en-proxy/README.md).
4. Verificar en navegador (`http://127.0.0.1:8080` en local y/o Firebase Preview/Hosting en cambios web) que todos los módulos `.js` responden HTTP `200` con `Content-Type` JavaScript válido (`0` respuestas `404`, `0` rewrites a `text/html`), `0` errores en consola y flujo funcional/visual validado en Desktop y Mobile (`393×852`), Light y Dark Mode.

**Publicación de entregas aprobadas.** Seguir el [protocolo de publicación y prueba de humo](COORDINACION_AGENTES.md#publicación-y-prueba-de-humo) de [DEC-007](docs/DECISIONES.md#dec-007). Hacer commit, push normal, verificar el SHA remoto y desplegar solo el alcance aprobado. Tras cada despliegue, comprobar siempre la versión y el flujo afectado en la web pública e informar el resultado.

### Pitfalls conocidos al verificar
- **Imports Node de `static/js/`:** `static/js/core/state.js` lee `localStorage.getItem(...)` al evaluarse; en tests unitarios ad-hoc con Node ES Modules, definir `globalThis.localStorage` antes de importar módulos que dependan de `state.js`.
- **Binario local `./hocg`:** `./hocg start` prioriza `target/release/hololive-ocg-tracker` sobre `target/debug/`; tras modificar archivos en `src/`, recompilar `cargo build --release --offline` antes de iniciar `./hocg start`.
- **Limpieza de BD local tras E2E:** si las pruebas en local modifican `collection`, `decks`, `deck_presets` o `trades`, restaurar el estado limpio en `resources/hololive_ocg.db` antes de cerrar la tarea.
