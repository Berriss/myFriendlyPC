# HOCG-022 · Fase 2 · Sistema Semántico, Tokens y Primitivas CSS «Órbita» v1
29-12-2026 · base local `main` en checkpoint **`7698ddd`** (`8462690` + Fase 1 completa `1A`/`1B.1`/`1B.2`/`1C` validada). [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Objetivo
Introducir la capa de tokens semánticos **«Órbita» v1** (`--orb-*`), alinear sobre ella los tokens vigentes `--md-sys-color-*` y `--ui-*` en claro y oscuro, y añadir las primitivas reutilizables necesarias para Fases 3–5, **sin romper la geometría ni el layout de ninguna vista**, preservando al 100% `HOCG-020` (Studio), `HOCG-021` (pestañas de Mazos), el contraste rosa de Wishlist y todos los flujos de Fase 1.

## Perímetro permitido antes de editar
- `static/css/styles.css` (capa `:root` y `[data-theme="dark"]` con `--orb-*` + mapeo limpio de `--md-sys-color-*` y `--ui-*`, cifras tabulares, `:focus-visible` global acotado, refinamiento de bordes/radios/sombras flotantes y primitivas `.orb-*` opt-in para Fases 3–5).
- `static/index.html` (únicamente bump `?v=20261229-4` en `/css/styles.css` y `/js/main.js`).
- Evidencia reproducible del ejecutor en `docs/ux/HOCG-022/qa-f2/` (`AVANCE.md`, script de contraste WCAG 2.2 + recorrido multi-vista `320/390/1280/1440 × light/dark`, resultados JSON y capturas antes/después).
- **Prohibido:** modificar archivos `.js`, alterar HTML de vistas/controles, cambiar reglas de impresión PDF (`@media print`, `#deck-pdf-print-root`, `#wishlist-pdf-print-root`, `#collection-pdf-print-root`), tocar `src/`, SQLite o `firestore.rules`, tocar `docs/ux/HOCG-022/revision-serie/`, o hacer commit/push/deploy (`DEC-026`).

## Especificación exacta de diseño («Órbita» v1 — seguir al pie de la letra)

### 1. Tokens semánticos `--orb-*` (Light Mode `:root` y Dark Mode `[data-theme="dark"]`)
Declarar en `:root` y `[data-theme="dark"]` dentro de `static/css/styles.css`:

| Token semántico | Light (`:root`) | Dark (`[data-theme="dark"]`) |
| :--- | :--- | :--- |
| `--orb-bg` | `#f2f6fa` | `#0c141f` |
| `--orb-surface` | `#ffffff` | `#152232` |
| `--orb-surface-subtle` | `#eaf1f8` | `#111c2a` |
| `--orb-surface-raised` | `#e3ecf5` | `#19283b` |
| `--orb-text` | `#132a40` | `#edf5ff` |
| `--orb-muted` | `#455c71` | `#b1c5da` |
| `--orb-accent` | `#1357a6` | `#91ccff` |
| `--orb-on-accent` | `#ffffff` | `#062c43` |
| `--orb-line` | `#cfdce8` | `#35495f` |
| `--orb-line-strong` | `#647c93` | `#6f8aa6` |
| `--orb-ok` | `#096448` | `#75e5be` |
| `--orb-ok-bg` | `#dff4ec` | `#0d3328` |
| `--orb-danger` | `#a52234` | `#ffabb7` |
| `--orb-danger-bg` | `#fde8eb` | `#5c1623` |
| `--orb-wish-fg` | `#87234d` | `#ffe0ed` |
| `--orb-wish-bg` | `#fff0f5` | `#602143` |
| `--orb-wish-border` | `#c2366f` | `#f472b6` |
| `--orb-focus` | `#1357a6` | `#91ccff` |
| `--orb-radius-control` | `8px` | `8px` |
| `--orb-radius-group` | `14px` | `14px` |
| `--orb-radius-pill` | `9999px` | `9999px` |
| `--orb-space-1` .. `--orb-space-6` | `4px`, `8px`, `12px`, `16px`, `24px`, `32px` | igual |
| `--orb-shadow-float` | `0 12px 32px rgba(6, 24, 43, 0.16)` | `0 16px 40px rgba(3, 11, 22, 0.52)` |

### 2. Alineación limpia de `--md-sys-color-*` y `--ui-*` sobre `--orb-*`
- `--md-sys-color-background` y `--md-sys-color-surface` → `var(--orb-bg)`.
- `--md-sys-color-surface-container-lowest` → `var(--orb-surface)` (en Dark Mode pasa de `#0b0e12` a `#152232`, elevando limpiamente las tarjetas sobre el fondo `#0c141f`).
- `--md-sys-color-surface-container-low` → `var(--orb-surface-subtle)` (`#eaf1f8` / `#111c2a`).
- `--md-sys-color-surface-container` → `var(--orb-surface-raised)` (`#e3ecf5` / `#19283b`).
- `--md-sys-color-surface-container-high` → `#dae5f0` (Light) / `#21334a` (Dark).
- `--md-sys-color-surface-container-highest` → `#cfdce8` (Light) / `#2a3f59` (Dark).
- `--md-sys-color-on-background` y `--md-sys-color-on-surface` → `var(--orb-text)`.
- `--md-sys-color-on-surface-variant` → `var(--orb-muted)`.
- `--md-sys-color-outline-variant` → `var(--orb-line)`.
- `--md-sys-color-outline` → `var(--orb-line-strong)`.
- `--md-sys-color-primary` → `var(--orb-accent)`, `--md-sys-color-on-primary` → `var(--orb-on-accent)`.
- `--md-sys-color-primary-container` → `#dbeafb` (Light) / `#1b3654` (Dark); `--md-sys-color-on-primary-container` → `#0e3562` (Light) / `#e2f1ff` (Dark).
- `--md-sys-color-owned-text` → `var(--orb-ok)`, `--md-sys-color-owned-tint` → `var(--orb-ok-bg)`, `--md-sys-color-owned-border` → `#17805d` (Light) / `#3ecf9e` (Dark).
- `--md-sys-color-error` → `var(--orb-danger)`, `--md-sys-color-on-error` → `#ffffff` (Light) / `#4d0714` (Dark), `--md-sys-color-error-container` → `var(--orb-danger-bg)`, `--md-sys-color-on-error-container` → `#5c0c18` (Light) / `#ffe3e7` (Dark).
- `--md-sys-color-wish-tint` → `var(--orb-wish-bg)`, `--md-sys-color-wish-text` → `var(--orb-wish-fg)`, `--md-sys-color-wish-border` → `var(--orb-wish-border)`.
- Tokens `--ui-*`: mantener todos los nombres vigentes, `--ui-control-active-bg: var(--orb-accent)`, `--ui-control-active-fg: var(--orb-on-accent)`, `--ui-control-active-glow: none`, `--md-elev-3: var(--orb-shadow-float)`, y calibrar outlined/tonal/chip/page-btn/track/text-btn garantizando `>= 4.5:1` en texto y `>= 3:1` en bordes interactivos en ambos temas.

### 3. Reglas transversales seguras y primitivas `.orb-*` (opt-in para Fases 3–5)
1. `font-variant-numeric: tabular-nums;` en `body`.
2. `:focus-visible` limpio (`outline: 3px solid var(--orb-focus); outline-offset: 2px;`) preservando los anillos de `1A` (`Trading`) y `1C` (`#collection-export-count`).
3. Protección estricta de Wishlist y Studio (`HOCG-020` / `HOCG-021`): nunca pisar `.wish-toggle-btn`, `.wish-stepper-box`, `#deck-builder-studio #deck-add-missing-wishlist-btn` (`#87234d`/`#fff0f5` `8.01:1` claro; `#ffe0ed`/`#602143` `9.54:1` oscuro) ni `.inventory-actions .is-preview`.
4. Primitivas `.orb-surface`, `.orb-eyebrow`, `.orb-disclosure`, `.orb-dense-row` en bloque dedicado al final de `styles.css`.

## Criterios de aceptación y QA (`docs/ux/HOCG-022/qa-f2/`)
1. Auditoría programática de contraste WCAG 2.2 en Brave aislado (`light` y `dark`) sobre texto principal, secundario, `.filled-btn`, `.tonal-btn`, `.outlined-btn`, `.seg-btn.active`, `.filter-chip.active`, `.decks-primary-tab.active`, `:disabled` y Wishlist Studio CTA (`>= 8:1` claro, `>= 9:1` oscuro).
2. Barrido de las 7 vistas en `320/390/1280/1440 × light/dark` (`0` errores, `0` escrituras, `tabular-nums`, sin desborde en `390/1280/1440` ni empeoramiento en `320`) + capturas antes (`7698ddd`) vs después (`catalog`, `collection`, `decks`/Studio, `trading`).
3. `node --test --test-isolation=none tests/*.test.mjs` (`90/90`), `cargo test --offline` (`19/19`), `git diff --check`, `0` archivos `.js` modificados. Bitácora en `docs/ux/HOCG-022/qa-f2/AVANCE.md`. Sin commit/push/deploy ni avanzar a Fase 3.
