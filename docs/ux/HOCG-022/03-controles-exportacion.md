# HOCG-022 · 1C · Etiquetas accesibles por carta, título de exportador y foco en selección PDF
29-12-2026 · base `8462690` + lotes locales validados `1A`, `1B.1` (`static/js/views/decks/index.js` SHA-256 `9f6579634a2c02a2ba2e01d59ba3d3059b682588a23c1a2382ea56d65a133a18`) y `1B.2` (`static/js/views/simulator/index.js` SHA-256 `4914f6a31454ad4505e8b0c7009fac41423cb891d91664a99c41ec9853c2ec92`), rama `main`. [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Punto de partida
En la línea base independiente (`revision-serie/flujo.cjs 1c antes` → `revision-serie/1c-antes.json`):
1. En vista Tabla del Catálogo (`#view-mode-table`), los botones `−` y `+` (`[data-adjust]`) de `renderCardTableRow` en `static/js/components/card-ui.js` carecen de `aria-label` (`plus: null`), y en vista Cuadrícula (`renderCardTile` / `renderCardWishControlHtml`) usan etiquetas genéricas (`"Sumar copia"`, `"Restar copia"`, `"Favorita"`) sin identificar la carta ni impresión.
2. En el encabezado global, `#export-btn-top` conserva `title="Abrir exportador de colección (JSON)"` aunque abre `#collection-export-dialog` (exportador de PDF y respaldo JSON) y carece de `type="button"`.
3. En `#collection-export-dialog` en modo `partial` (*Elegir cartas*), al pulsar `#collection-export-select-visible` o `#collection-export-clear-selection`, el botón pulsado pasa a `disabled = true` en `renderSelection()` y el navegador pierde el foco hacia `BODY` (`add: "BODY"`, `clear: "BODY"` en `8/8` perfiles).

## Perímetro permitido antes de editar
- `static/js/components/card-ui.js` (nombres accesibles contextualizados por carta/impresión en controles de cantidad, favorita y Wishlist en tabla y tarjetas, sin cambiar clases, dimensiones ni comportamiento).
- `static/js/views/collection/export-ui.js` (tras `updateControls()` en `#collection-export-select-visible` y `#collection-export-clear-selection`, si el botón quedó `disabled`, mover foco con `{ preventScroll: true }` al resumen `#collection-export-count` sin salir del diálogo).
- `static/index.html` (`type="button"` y `title="Exportar colección (PDF y respaldo JSON)"` en `#export-btn-top` manteniendo su texto visible `Respaldo`; `tabindex="-1"` en `<p id="collection-export-count" role="status" tabindex="-1"></p>`; bump `?v=20261229-3` en CSS/JS).
- `static/css/styles.css` (únicamente estilo de anillo de foco claro/oscuro visible en `#collection-export-count:focus` / `:focus-visible` sin desplazar layout ni alterar alturas).
- Evidencia reproducible del ejecutor en `docs/ux/HOCG-022/qa-1c/` (`AVANCE.md`, script reproducible, resultados JSON y capturas).
- **Prohibido:** revertir o alterar los archivos validados de `1A` (`views/trading/*`, `main.js`), `1B.1` (`views/decks/index.js`) o `1B.2` (`views/simulator/*`), tocar `export-rules.js` / `export-selection.js` / `export-pdf.js`, tocar `revision-serie/`, ejecutar escrituras en SQLite/Firestore o publicar (`DEC-026`).

## Criterios de aceptación
1. **Etiquetas accesibles por carta (`static/js/components/card-ui.js`):**
   - Definir helper limpio con `escapeHtml` que identifique la carta (p. ej. `${nombre} · ${cardNumber} · ${rarity}` omitiendo partes vacías).
   - En `renderCardTableRow(c)` y `renderCardTile(c)`: `[data-adjust][data-delta="-1"]` lleva `aria-label="Restar copia de <carta>"` y `[data-adjust][data-delta="1"]` lleva `aria-label="Sumar copia de <carta>"`.
   - En `renderCardTile(c)`: botón `[data-toggle-fav]` lleva `aria-label` con el estado y el identificador de la carta (`Marcar como favorita: <carta>` / `Quitar de favoritas: <carta>`).
   - En `renderCardWishControlHtml(c)`: botones `[data-wish-add]` y `[data-wish-delta]` incluyen `<carta>` en `aria-label` respetando `Quitar de Wishlist` cuando `wishQty <= 1`.
2. **Título del botón superior (`#export-btn-top`):**
   - `title="Exportar colección (PDF y respaldo JSON)"` y `type="button"`, manteniendo estructura e icono actuales y cero cambio geométrico en `.topbar`.
3. **Foco contenido en `#collection-export-dialog`:**
   - `#collection-export-count` tiene `tabindex="-1"` y foco visible de alto contraste en Light y Dark Mode sin modificar márgenes ni reflujo.
   - Al pulsar `#collection-export-select-visible` y quedar deshabilitado, el foco pasa a `#collection-export-count` (`12 impresiones · 12 copias` en fixture), permaneciendo dentro de `#collection-export-dialog`.
   - Al pulsar `#collection-export-clear-selection` y quedar deshabilitado, el foco pasa a `#collection-export-count` (`0 impresiones · 0 copias`), `#collection-export-download` queda `disabled`, y pulsar `Escape` a continuación cierra el `<dialog>` y devuelve el foco a `#export-collection-btn` (o `#export-btn-top` si se abrió desde arriba).
4. **Verificación y entregables (`qa-1c/`):**
   - `node --check` en archivos JS tocados, `node --test --test-isolation=none tests/*.test.mjs` (**90/90 pass**), `cargo test --offline` (para cerrar Fase 1 con Rust verificado), `git diff --check`, y hashes intactos de `1B.1` (`views/decks/index.js`) y `1B.2` (`views/simulator/index.js`).
   - Matriz Playwright en Brave aislado (`320`, `390`, `1280`, `1440` × `light`/`dark`, `writes: 0`, `dx: 0`, `0` errores JS, `0` caídas a `BODY`) documentada en `docs/ux/HOCG-022/qa-1c/AVANCE.md`. **No avanzar a Fase 2 ni hacer commit/push/deploy.**
