# HOCG-022 · Fase 5 · Trading (Registro B), Auditoría, Pulido Final y Regresión Integral («Órbita» v1)
29-12-2026 · base local `main` tras checkpoint de **Fase 4** (Colección compactada y Wishlist con 1ª carta `y = 1013 → 544` en `1280×900` y `y = 1933 → 695` en `390×844`, `.wishlist-clear-panel` al pie, `maxDx: 0`, `90/90` JS y `19/19` Rust). [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Objetivo
Cerrar la implementación completa de **HOCG-022 («Órbita» v1)** aplicando las últimas mejoras planificadas en **Trading** (Registro B), **Auditoría** (separación de diagnóstico vs operación administrativa), un **micro-pulido visual en Wishlist móvil** y la **regresión integral** de Fases 1–4 (`1A`, `1B.1`, `1B.2`, `1C`, `F2`, `F3`, `F4`), **sin alterar la lógica ni el layout validado de Mazos (`HOCG-020`/`HOCG-021`) ni Simulador**.

## Perímetro permitido antes de editar
- `static/index.html` (separar `#resync-db-btn` dentro de `<details class="orb-disclosure audit-admin-disclosure">` con explicación de alcance en `#view-audit`; bump `?v=20261229-7`).
- `static/css/styles.css` (micro-pulido `#wishlist-spotlight-actions` en `< 900px` para eliminar truncado `"¿Buscando comprar o..."`; compactación y acabado Registro B de `#view-trading` con `tabular-nums` y tokens `--orb-ok`/`--orb-danger`; estilos `.audit-admin-disclosure`; ajuste mínimo si algún elemento del Simulador supera `320px`).
- **Opcional y estrictamente acotado:** `static/js/views/audit.js` solo si requiere algún ajuste visual de clases; **NO** modificar lógica de permisos (`hasPermission`) ni llamadas API.
- Evidencia reproducible en `docs/ux/HOCG-022/qa-f5/` (`AVANCE.md`, script Playwright, JSON y capturas finales `390` oscuro / `1280` claro de `trading`, `audit`, `decks`, `studio`, `simulator` y `wishlist`).
- **Prohibido:** tocar `views/trading/editor.js` / `views/trading/index.js` (`1A`), `views/decks/*` (`1B.1`, `HOCG-020`, `HOCG-021`), `views/simulator/*` (`1B.2`), `components/card-ui.js` (`1C`), `views/collection/*` (`1C`), `views/catalog.js`, `views/kpis.js`, `src/`, SQLite, `firestore.rules`, `@media print`, `revision-serie/`, o hacer commit/push/deploy (`DEC-026`).

## Especificación exacta (seguir al pie de la letra)

### 1. Micro-pulido en Wishlist móvil (`#wishlist-spotlight-actions`)
- En `< 900px`: en las capturas `qa-f4/despues-wishlist-390-dark.png`, los textos `"¿Buscas nuevas cartas para..."` y `"¿Buscando comprar o..."` quedan truncados con puntos suspensivos encima de los botones. Ocultar `.wishlist-action-copy .muted-text` (y evitar el `ellipsis` en `strong`: ocultarlo en `<= 640px` o mostrar solo los 2 botones claros `+ Agregar cartas` y `Exportar PDF (N)` con padding equilibrado `10px 12px` sin textos cortados). En Desktop (`>= 900px`) se conserva intacto el copy completo.

### 2. Trading (`#view-trading`) — Acabado Registro B y compactación
- Preservar al 100% **`1A`** (modal `#trade-editor-modal`, `inert`, foco, ciclo Tab, Escape y retorno).
- Compactar `.trading-header-card`, `.trading-basis-bar`, `.trading-summary-strip` y `.trading-toolbar-card` en Mobile (`< 900px`) manteniendo visibles los 4 botones (`+ Compra`, `+ Venta`, `⇄ Intercambio`, `Exportar JSON`), el switch `Precios de HOY | Al cerrar trato` y los chips de veredicto (`Worth`, `Parejo`, `No Worth`).
- Afinar las tarjetas/filas de `#trading-list-container` con estilo **Registro B** (*Órbita*): superficies `--orb-surface`, borde `1px solid --orb-line`, cifras `tabular-nums`, veredictos con contraste WCAG 2.2 (`--orb-ok` / `--orb-danger`) y `dx: 0` en `320px`.

### 3. Auditoría (`#view-audit`) — Diagnóstico separado de operación administrativa
- Mantener `data-requires-permission="audit:access"` y la estructura de `#audit-stats-grid` y `#audit-examples-list`.
- Sacar el botón `#resync-db-btn` del encabezado de lectura de `.section-header-card` y ubicarlo dentro de una sección explícita y separada al final (o inmediatamente debajo de `.section-header-card`):
  ```html
  <details id="audit-admin-disclosure" class="orb-disclosure audit-admin-disclosure">
    <summary>Operaciones de administración (Re-sincronización)</summary>
    <div class="audit-admin-body">
      <p class="muted-text">Re-sincroniza el catálogo y precios desde <code>/resources</code> (local) o Cloud Firestore (web) sin modificar tu colección, mazos ni wishlist.</p>
      <button id="resync-db-btn" class="outlined-btn" type="button">Re-sincronizar /resources → SQLite</button>
    </div>
  </details>
  ```
- **Nunca pulsar `#resync-db-btn` durante las pruebas.** Verificar que permanece cerrado por defecto y operable por teclado (`Enter`/`Space`), preservando `audit:access` / `audit:resync`.

### 4. Mazos y Simulador — Verificación y no-regresión
- Confirmar visual y funcionalmente que `HOCG-020` (Studio + contraste rosa de Wishlist `8.01:1` / `9.54:1`), `HOCG-021` (pestañas híbridas A + B con conteos y descripciones), `1B.1` (`Importar mazo`) y `1B.2` (`Simulador`) permanecen 100% intactos y sin desbordamiento en `320px`–`1440px`.

## Criterios de aceptación y Regresión Integral (`qa-f5/`)
1. **Wishlist móvil limpio:** sin textos cortados con `...` en `#wishlist-spotlight-actions` a `390×844` y `320×844`, manteniendo 1ª carta en `<= 720px` (`390px`) y `<= 560px` (`1280px`).
2. **Trading (Registro B) y Auditoría:**
   - Trading renderiza con `dx: 0` en `320/390/1280/1440` (`light`/`dark`), cifras tabulares y estado con operaciones sintéticas ficticias visualmente nítido.
   - Auditoría muestra el informe diagnóstico sin el botón administrativo expuesto por defecto; `#audit-admin-disclosure` abre por teclado y expone alcance + `#resync-db-btn` (sin ejecutarlo).
3. **Regresión integral obligatoria de Fases 1–5 (correr TODOS):**
   - `node --test --test-isolation=none tests/*.test.mjs` (**90/90**).
   - `cargo test --offline` (**19/19**).
   - `git diff --check`.
   - Confirmar `maxDx: 0` en las **7 vistas** × `320/390/1280/1440` × `light`/`dark`, `0` errores JS, `0` escrituras.
   - Capturas finales en `docs/ux/HOCG-022/qa-f5/`: `trading-{390-dark,1280-light}.png` (con 1+ operación ficticia), `audit-{390-dark,1280-light}.png`, `wishlist-390-dark.png`, `decks-390-dark.png`, `studio-1280-light.png` y `simulator-390-dark.png`.
4. Documentar todo en `docs/ux/HOCG-022/qa-f5/AVANCE.md` y devolver el reporte final al Planificador. **NO hacer commit, push ni deploy (`DEC-026`).**
