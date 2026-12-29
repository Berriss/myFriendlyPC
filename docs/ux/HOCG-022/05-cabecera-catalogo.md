# HOCG-022 · Fase 3 · Cabecera Desplegable (KPIs) y Catálogo (Galería A / Registro B)
29-12-2026 · base local `main` tras checkpoint de **Fase 2** (Tokens CSS «Órbita» v1 validados con WCAG 2.2 `0` fallos, `0` desbordes en `320–1440px`, `90/90` JS y `19/19` Rust). [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Objetivo y problema medido
En las capturas verificadas de Fase 2 (`qa-f2/despues-catalog-1280-light.png`, `qa-f2/despues-decks-390-dark.png`, `qa-f2/despues-trading-390-dark.png`):
- La franja de 4 tarjetas `.kpi-grid` ocupa permanentemente el tercio superior en Desktop y **casi toda la pantalla en Mobile (`390×844`)**, empujando Catálogo hasta `y≈1074`, Mazos y Trading hasta `y≈611`.
- En Catálogo, las 7 listas desplegables + 2 filas de chips siempre abiertas impiden ver las cartas arriba del pliegue en Desktop y saturan la exploración visual (**Galería A**).
- En la vista **Lista** (Registro B), se puede mejorar legibilidad, alineación tabular y comportamiento en anchos pequeños sin perder ningún control (`Restar/Sumar copia`, `Wishlist`, `Favorita`, detalle por clic).

## Diseño aprobado «Órbita» v1 (seguir al pie de la letra)

### 1. Resumen KPI Global Desplegable (`.orb-disclosure.global-kpi-disclosure`)
- En `static/index.html`: envolver `<section class="kpi-grid">` dentro de:
  ```html
  <details id="global-kpi-disclosure" class="orb-disclosure global-kpi-disclosure">
    <summary id="global-kpi-summary" class="global-kpi-summary">
      <span class="global-kpi-summary-label">Resumen de colección</span>
      <span id="global-kpi-summary-line" class="global-kpi-summary-line">Cargando…</span>
      <span id="global-kpi-summary-badge" class="global-kpi-summary-badge hidden"></span>
    </summary>
    <!-- <section class="kpi-grid" ...> intacta adentro -->
  </details>
  ```
- **Por defecto cerrado** (`open` ausente cuando no hay preferencia en `localStorage`). Persistir preferencia en `localStorage` bajo `"hocg-kpi-summary-open"` (`"true"` | `"false"`).
- **Resumen en vivo (`static/js/views/kpis.js`):** actualizar `#global-kpi-summary-line` en `renderKpis(k)` respetando **privacidad y moneda/valoración vendible**:
  - Formato normal (total): `12 copias · $50.00 USD` (o CLP según `state.currency`).
  - Formato vendible (`sellable`): `12 copias · Vendible $50.00 USD` (con el corte o badge discreto).
  - Formato privado (`isCollectionValueHidden() === true`): `12 copias · Valor oculto`.
  - Si `k.wishlistCount > 0` mostrar `#global-kpi-summary-badge` (`2 wish`) o mantenerlo limpio y compacto en 1 fila (`min-height: 44px`).
- **Accesos rápidos fuera del desplegable:** `#privacy-value-toggle-btn` (ocultar valores), `#currency-usd`/`#currency-clp` y `#theme-toggle-top` **permanecen siempre visibles en 1 clic** dentro de `.top-app-bar`.
- **Modo Foco (Studio y Simulador):** actualizar `static/css/styles.css` líneas ~2146–2147 (`body.is-deck-studio-focus` y `body.is-simulator-focus`) para ocultar **`> .global-kpi-disclosure`** (además de mantener `> .kpi-grid` por seguridad).
- **Compactar `.top-app-bar` en Mobile (`< 900px`):** mantener todos los controles existentes sin ocultar ninguno, reduciendo padding vertical y gaps excesivos para que el encabezado + resumen colapsado + vista activa queden arriba del pliegue en `390×844`.

### 2. Catálogo — Toolbar Priorizada + Filtros Colapsables + Galería A / Registro B
- **Preservar al 100%** los IDs, eventos, modos (`Infinito` | `Paginado`, `Grid` | `Lista`), chips de alcance (`Todo`, `Mi Colección`, `Faltantes`, `Favoritas`, `Wishlist`), chips de color, `Limpiar filtros`, `Exportar Wishlist PDF` y labels accesibles de `1C`.
- **Toolbar priorizada en `static/index.html` + `static/js/views/catalog.js`:**
  - Fila superior compacta y prioritaria: buscador `#filter-q`, botón **`#toggle-filters-btn`** (**visible también en Desktop**, quitando la restricción `.mobile-only-flex` o reemplazándola por control unificado con contador de filtros activos `Filtros (N)` y `aria-expanded`), switcher `Grid | Lista` (`Galería` / `Lista` o mantener `Grid` / `Lista` con sus IDs) y `Infinito | Paginado`.
  - **En Desktop y Mobile**, la sección de filtros avanzados (`#advanced-filters`: Edición, Tipo, Rareza, Bloom, Producto, Ordenar, Precio USD y `Limpiar filtros`) y la fila secundaria de colores (`#color-chips`) **inician colapsadas** detrás de `#toggle-filters-btn` (con excepción: `#ownership-chips` permanece visible en una sola fila deslizable horizontalmente en móvil sin romper `dx: 0`), **mostrando el badge `#mobile-filters-count` con el total de filtros activos dentro del panel (avanzados + color si aplica)** para que nunca se oculte un filtro aplicado sin avisar.
  - *Opcional limpio:* si `color` tiene un filtro activo o el usuario pulsa `Restablecer filtros`, el contador y el estado `has-active-filters` del botón `#toggle-filters-btn` reflejan claramente qué está activo. Mantener `#clear-filters-btn` accesible dentro del panel y el botón `Restablecer filtros` en estado vacío.
  - *Atención:* mantener `resetFilters()` funcionando igual sin errores.
- **Galería A (`.cards-grid`):**
  - En Desktop (`>= 1200px`): `repeat(auto-fill, minmax(195px, 1fr))` con `gap: 12px` para que quepan **5–6 cartas por fila** con ilustración dominante estilo *Órbita* (manteniendo legible nombre, código, precio, y los controles `En colección` + `Wishlist`).
  - En Mobile (`< 900px`): mantener **2 columnas** (`repeat(2, minmax(0, 1fr))`, `gap: 10px`) con padding compacto en `.card-body` para que **la primera fila de cartas sea visible arriba del pliegue en `390×844`**.
- **Registro B (`.cards-table-wrap` / `.cards-table`):**
  - Mantener `<table>` semántica con scroll horizontal contenido dentro de `.cards-table-wrap` (nunca desbordando `document.documentElement`), encabezados claros, alineación `tabular-nums` en precios y cantidades, y buen contraste en Claro y Oscuro sobre `--orb-surface` / `--orb-surface-subtle`.
  - En `renderCardTableRow(c)` (`static/js/components/card-ui.js`, opcional si suma valor visual sin romper `1C`): se permite añadir miniatura pequeña opcional (`32×44px`) en la celda de carta si queda limpio en ambos temas, **preservando exactamente los `aria-label` de `1C`**.

## Perímetro permitido antes de editar
- `static/index.html` (`#global-kpi-disclosure`, unificación de `#toggle-filters-btn` + contenedor colapsable de filtros secundarios en Catálogo, bump `?v=20261229-5`).
- `static/js/views/kpis.js` (actualizar `#global-kpi-summary-line` y `#global-kpi-summary-badge` respetando privacidad/moneda/vendible).
- `static/js/main.js` (solo inicializar y persistir `hocg-kpi-summary-open` en `localStorage` para `#global-kpi-disclosure`, sin añadir lógica ajena).
- `static/js/views/catalog.js` (mostrar/ocultar panel de filtros secundarios unificado Desktop+Mobile, incluir `color` en el badge de `#toggle-filters-btn`, y preservar `scrollMode`, `viewMode`, `resetFilters()` e `IntersectionObserver`).
- `static/css/styles.css` (estilos de `.global-kpi-disclosure`, modo foco Studio/Simulador, compactación `.top-app-bar` en móvil, toolbar y panel de filtros colapsable en Desktop+Mobile, retícula Galería A y pulido Registro B).
- `static/js/components/card-ui.js` (solo si se agrega miniatura en tabla preservando **exactamente** los `aria-label` de `1C`).
- Evidencia reproducible en `docs/ux/HOCG-022/qa-f3/` (`AVANCE.md`, script Playwright, JSON y capturas antes/después).
- **Prohibido:** tocar `views/decks/*`, `views/trading/*`, `views/simulator/*`, `views/collection/*`, `views/wishlist/*`, `src/`, SQLite, `firestore.rules`, `@media print`, `revision-serie/`, o hacer commit/push/deploy (`DEC-026`).

## Criterios de aceptación verificables
1. **Posición sobre el pliegue (medida en Playwright):**
   - **Mobile `390×844` (Catálogo, ambos temas):** con resumen KPI cerrado por defecto, el inicio de la **primera carta** (`#cards-container .card-tile`) baja drásticamente desde `y≈1074` hasta **`<= 540px`** (visible arriba del pliegue sin scrollear).
   - **Mobile `390×844` (Mazos / Colección / Trading):** inicio de vista **`<= 240px`** (antes `611px`).
   - **Desktop `1280×900` (Catálogo, ambos temas):** 1ª fila completa de **5 cartas** visible por encima del pliegue, con retícula equilibrada y sin recortes en controles.
2. **Privacidad, moneda y modo vendible en resumen colapsado:**
   - Al activar `#privacy-value-toggle-btn`, `#global-kpi-summary-line` muestra **`Valor oculto`** (cero filtración de montos).
   - Al cambiar `USD ↔ CLP` o `Total ↔ Vendible` (abriendo el desplegable), el `<summary>` refleja el valor y moneda vigentes al instante.
   - Al recargar la página, `#global-kpi-disclosure` conserva su estado (`open`/`closed`) guardado en `localStorage`.
3. **Catálogo funcional y no-regresión:**
   - Abrir/cerrar `#toggle-filters-btn` en Desktop y Mobile funciona con teclado (`Enter`/`Space`), actualiza `aria-expanded`, muestra `#mobile-filters-count` correcto (incluye filtros avanzados + color activo).
   - Cambiar `Grid ↔ Lista` (A ↔ B) conserva búsqueda, filtros y cantidades; `aria-label` de `1C` intactos en tabla y cuadrícula.
   - Modo Foco en Studio y Simulador oculta `#global-kpi-disclosure` por completo.
   - `0` desborde horizontal en `320`, `390`, `1280` y `1440` (`light` y `dark`), `0` errores JS, `0` escrituras.
4. **Suites y entregables (`qa-f3/`):**
   - `node --check` en los JS modificados, `node --test --test-isolation=none tests/*.test.mjs` (**90/90**), `cargo test --offline` (**19/19**), `git diff --check`.
   - Capturas comparativas `antes` (checkpoint Fase 2) vs `despues` en `catalog` (`Grid` y `Lista`, `390` oscuro y `1280` claro), `decks` (`390` oscuro), `trading` (`390` oscuro) y `kpi-abierto` (`1280` claro).
   - Documentar mediciones `y` exactas en `docs/ux/HOCG-022/qa-f3/AVANCE.md`. **No avanzar a Fase 4 ni hacer commit/push/deploy.**
