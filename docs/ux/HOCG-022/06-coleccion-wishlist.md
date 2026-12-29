# HOCG-022 · Fase 4 · Colección y Wishlist («Órbita» v1)
29-12-2026 · base local `main` tras checkpoint de **Fase 3** (Cabecera desplegable + Catálogo A/B validados: Catálogo 1ª carta `y = 1138 → 398` en `390×844`, Mazos/Colección/Trading `y = 629 → 211`, `5` cartas completas en Desktop `1280×900`, `maxDx: 0`, `90/90` JS y `19/19` Rust). [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Objetivo y problema medido
1. **Mi Colección (`#view-collection`):**
   - Ya se benefició del resumen KPI global colapsado (`y = 629 → 211` en `390×844`).
   - Faltan compactar la cabecera `.section-header-card` y `.collection-balance-strip` (en Mobile las 3 tarjetas de balance empujan las cartas hacia abajo), ordenar el `action-row` sin saltos ni desbordamiento, alinear la toolbar `.collection-binder-toolbar` con estilo *Órbita* (chips en 1 fila deslizable en móvil, `tabular-nums`, sin recortes), y verificar **privacidad**, **valor vendible**, **sets** y **exportador PDF/JSON** (`1C` intacto).
   - **Importante (DEC-026):** Colección **conserva visible su `.collection-balance-strip`** (porque es el centro de balance financiero del usuario), compactándola limpiamente.
2. **Mi Wishlist (`#view-wishlist`):**
   - En la línea base (`README.md ## 03`), la primera carta de Wishlist arrancaba en **`y = 2202` en Mobile (`390×844`)** y **`y = 1095` en Desktop (`1280×900`)**.
   - **Causa raíz en el DOM (`static/index.html` líneas 468–577):**
     - La acción **destructiva** `.wishlist-clear-panel` (*Vaciar Wishlist*) está ubicada **arriba del todo**, entre el encabezado y los botones primarios (`+ Agregar cartas`, `Exportar PDF`).
     - `#wishlist-spotlight-actions` ocupa dos tarjetas altas antes del resumen y los filtros.
     - `#wishlist-summary-strip` + `.wishlist-toolbar-card` (buscador + 3 selects + 2 filas de chips) empujan las cartas pendientes más allá del pliegue en Desktop y lejísimos en Mobile.

## Diseño aprobado «Órbita» v1 (seguir al pie de la letra)

### A. Mi Colección (`#view-collection`)
1. **Encabezado compacto (`.section-header-card`):**
   - Mantener título, subtítulo y los 4 controles exactos: `#open-wishlist-pdf-btn`, `#export-collection-btn`, `Importar JSON` (`#import-collection-input`) y `#view-owned-in-catalog-btn`.
   - En Mobile (`< 900px`): `action-row` en grilla limpia de **2×2 columnas** (`grid-template-columns: repeat(2, minmax(0, 1fr))`), botones compactos y legibles sin desbordar ni en `320px`.
2. **Balance compacto (`.collection-balance-strip`):**
   - Mantener las 3 tarjetas (`Total a Favor` con switch `Total | Vendible` + corte `≥ $5.000 ⚙`, `Cartas Registradas`, `Sets con Cartas`) con **privacidad (`MASKED_AMOUNT`) intacta**.
   - En Mobile (`< 900px`): layout más compacto (`is-primary` arriba a ancho completo, las otras 2 lado a lado abajo en `repeat(2, minmax(0, 1fr))`) reduciendo padding vertical y `font-size` para mostrar la toolbar y las primeras cartas mucho antes.
3. **Toolbar `.collection-binder-toolbar` y Galería A:**
   - `#collection-scope-chips` en 1 fila deslizable horizontalmente en móvil (con `overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none;`, igual que `#ownership-chips` en Catálogo, `dx: 0`).
   - `#collection-cards-container` hereda automáticamente el grid compacto de Galería A de Fase 3 (`5` cols en `1280px`, `2` cols en `390px`/`320px`), manteniendo **intactos** los `aria-label` de `1C`, los badges de propiedad y el stepper de Wishlist.
   - `#collection-sets-section`: bordes y contraste *Órbita*, `tabular-nums`, sin desborde en `320px`.

### B. Mi Wishlist (`#view-wishlist`)
1. **Reordenamiento de jerarquía (preservando TODOS los botones y confirmaciones):**
   - **1° Encabezado + Acciones primarias visibles inmediatamente:** `.wishlist-header-card` (compacta, con `Copiar lista` y `Exportar JSON` en `.outlined-btn`).
   - **2° `#wishlist-spotlight-actions` compacto:** mantener `+ Agregar cartas` (`#wishlist-open-add-btn`) y `Exportar PDF` (`#wishlist-open-pdf-btn`) como dos paneles limpios y compactos (en Mobile lado a lado o tiras delgadas sin relleno vertical excesivo; en Desktop una fila equilibrada).
   - **3° Toolbar priorizada (`.wishlist-toolbar-card`):**
     - Fila superior siempre visible: buscador `#wishlist-filter-q` + `Grid | Lista` (`#wishlist-view-grid` / `#wishlist-view-list`).
     - `#wishlist-status-chips` (*Pendientes / Todas / Completadas*) visible en 1 fila limpia.
     - **Filtros secundarios colapsables con `<details class="orb-disclosure wishlist-filters-disclosure">`:** envolver `.wishlist-selects-row` (*Edición, Rareza, Ordenar, Limpiar filtros*) y `#wishlist-category-chips` dentro de un `<details>` cerrado por defecto con `<summary>Filtros y categoría</summary>` (mostrando conteo si hay filtros activos mediante `#wishlist-secondary-filters-count` o texto limpio). Mantener `#wishlist-clear-filters-btn` funcionando igual (`disabled` cuando no hay filtros).
   - **4° Resumen compacto (`#wishlist-summary-strip`):** franja compacta y tabular (`gap: 8px`, `padding: 10px 12px`), sin empujar innecesariamente las cartas.
   - **5° Cartas pendientes (`#wishlist-items-container`):** **visibles mucho más arriba en `1280×900` y `390×844`**, respetando **exactamente** el contraste rosa *Órbita* de Wishlist (`--orb-wish-fg` / `--orb-wish-bg` / `--orb-wish-border`) y la paridad Grid/Lista.
   - **6° Zona destructiva separada y visible (`.wishlist-clear-panel`):** **mover `.wishlist-clear-panel` (con `#wishlist-empty-all-btn` y `#wishlist-clear-status`) al final de `#view-wishlist`**, después de `#wishlist-load-more-wrap`, manteniendo su borde de peligro claro/oscuro, texto explicativo y diálogo de confirmación `#wishlist-clear-dialog`. *Nunca* se oculta ni se mezcla con botones primarios: simplemente deja de bloquear el pliegue superior.

## Perímetro permitido antes de editar
- `static/index.html` (reordenamiento interno de `.wishlist-clear-panel` al final de `#view-wishlist`, `<details class="orb-disclosure wishlist-filters-disclosure">` para selects/categoría secundarios, bump `?v=20261229-6`).
- `static/css/styles.css` (compactación de `#view-collection` y `#view-wishlist` según diseño, chips deslizables en móvil, zona de peligro al pie, contraste WCAG 2.2 claro/oscuro en `--orb-*`).
- `static/js/views/wishlist/index.js` (solo si hace falta actualizar el contador de filtros secundarios en el `<summary>` de `wishlist-filters-disclosure` o abrirlo/mantener limpio `Limpiar filtros`; **no alterar lógica de negocio ni metas**).
- Evidencia reproducible en `docs/ux/HOCG-022/qa-f4/` (`AVANCE.md`, script Playwright, JSON y capturas antes/después).
- **Prohibido:** tocar `views/decks/*`, `views/trading/*`, `views/simulator/*`, `views/catalog.js`, `views/collection/export-*` (`1C`), `views/wishlist-pdf.js`, `views/wishlist/rules.js`, `views/wishlist/picker.js`, `src/`, SQLite, `firestore.rules`, `@media print`, `revision-serie/`, o hacer commit/push/deploy (`DEC-026`).

## Criterios de aceptación verificables
1. **Jerarquía y posición sobre el pliegue (medida en Playwright):**
   - **Wishlist `1280×900`:** la 1ª carta (`#wishlist-items-container > *`) baja drásticamente desde `y≈1095` hasta **`<= 560px`** (con `.wishlist-clear-panel` al pie, visible y separada).
   - **Wishlist `390×844`:** la 1ª carta baja drásticamente desde `y≈2202` hasta **`<= 760px`** (reducción `> 1400px`), con `#wishlist-open-add-btn` y `#wishlist-open-pdf-btn` visibles arriba sin scroll.
   - **Colección `390×844`:** `#collection-balance-strip` compacta (`is-primary` arriba + 2 cols abajo), sin desbordamiento en `320/390/1280/1440`.
2. **Funcionalidad y resguardos intactos:**
   - **Privacidad y modo vendible en Colección:** ocultar valor enmascara `#col-balance-main`, `#col-balance-equiv`, `#col-balance-sellable-sub` y sets; `Total ↔ Vendible` y filtro `Vendibles` siguen operando igual.
   - **Wishlist:** estado `pending`/`all`/`fulfilled`, `Grid ↔ Lista`, `<details>` de filtros secundarios operable por teclado (`Enter`/`Space`), `#wishlist-empty-all-btn` visible, separado al pie, habilitado cuando hay cartas y abre `#wishlist-clear-dialog` (cancelar sin borrar!).
   - **No-regresión de `1C`:** `#export-collection-btn` abre `#collection-export-dialog`, `select-visible`/`clear-selection` mantienen foco en `#collection-export-count`, `Escape` devuelve foco a `#export-collection-btn`.
   - `maxDx: 0` en `320`, `390`, `1280` y `1440` (`light` y `dark`), `0` errores JS, `0` escrituras.
3. **Suites y entregables (`qa-f4/`):**
   - `node --check` en los JS tocados, `node --test --test-isolation=none tests/*.test.mjs` (**90/90**), `cargo test --offline` (**19/19**), `git diff --check`.
   - Capturas comparativas `antes` vs `despues` en `collection` (`390` oscuro y `1280` claro) y `wishlist` (`390` oscuro, `1280` claro y pie con `.wishlist-clear-panel`).
   - Documentar coordenadas `y` antes/después en `docs/ux/HOCG-022/qa-f4/AVANCE.md`. **No avanzar a Fase 5 ni hacer commit/push/deploy.**
