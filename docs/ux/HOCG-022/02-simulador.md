# HOCG-022 · 1B.2 · Continuidad de foco, anuncio de fase y retorno en Simulador
29-12-2026 · base `8462690` + lotes locales validados `1A` y `1B.1` (`static/js/views/decks/index.js` SHA-256 `9f6579634a2c02a2ba2e01d59ba3d3059b682588a23c1a2382ea56d65a133a18`), rama `main`. [Decisión](../../DECISIONES.md#dec-026): desarrollo estrictamente local por etapas, **sin commit, push ni despliegue**. Un solo ejecutor: `Desarrollador Hololive`. Estado inicial: `BRIEF LISTO`.

## Punto de partida
En la línea base independiente (`revision-serie/flujo.cjs 1b2 antes` → `revision-serie/1b2-antes.json`), tanto cerrar `#simulator-deck-picker-modal` con `Escape` (`cancel`) como regenerar `#simulator-root` tras elegir mazo (`[data-sim-pick-id]`), abrir/usar/cerrar Piezas Clave (`#sim-toggle-key-drawer-btn`, `[data-sim-toggle-key]`, `#sim-close-key-drawer-btn`), conservar mano (`#sim-keep-btn`), robar turno (`#sim-draw-turn-btn`) y deshacer (`#sim-undo-btn`) pierden el foco hacia `BODY` en `8/8` perfiles (`390`, `1280`, `320`, `1440` × `light`/`dark`), porque `renderSimulatorBoard()` reemplaza `root.innerHTML` sin restituir el control equivalente o la siguiente fase, y `#simulator-deck-picker-modal` se oculta sin restaurar su disparador.

## Perímetro permitido antes de editar
- `static/js/views/simulator/index.js` (gestión de foco tras `renderSimulator()`, memoria de disparador y transición `visible → oculto` en `#simulator-deck-picker-modal`, actualización de anunciador de fase/turno).
- `static/js/views/simulator/board-ui.js` (solo atributos ARIA como `aria-expanded` en `#sim-toggle-key-drawer-btn` si faltan, sin cambiar layout ni textos de botones).
- `static/index.html` (región persistente `role="status" aria-live="polite" aria-atomic="true"` visualmente oculta dentro de `#view-simulator` fuera de `#simulator-root` para anunciar cambios de mano/fase/turno, y bump de `?v=20261229-2` si aplica).
- `static/css/styles.css` únicamente si se requiere clase `.sr-only` / `.visually-hidden` reutilizable sin alterar ninguna caja visible ni geometría existente.
- Evidencia reproducible del ejecutor en `docs/ux/HOCG-022/qa-1b2/` (`AVANCE.md`, script de matriz y resultados `antes.json`/`despues.json` + capturas).
- **Prohibido:** revertir o tocar los cambios validados de `1A` (`views/trading/*`, `main.js`, anillos CSS) y `1B.1` (`views/decks/index.js`), importar vistas hermanas, alterar probabilidades/motor (`engine.js`, `effects.js`, `key-pieces.js`), ejecutar escrituras reales en SQLite/Firestore o publicar (`DEC-026`).

## Reglas de foco y aceptación
1. **Selector de mazo (`#simulator-deck-picker-modal`):**
   - Guardar el disparador real al abrir (`#sim-open-picker-btn` o `#sim-change-deck-btn`).
   - Al pasar de **visible → oculto** por cancelación (`Escape`, `#sim-picker-close`, `#sim-picker-cancel` o clic en fondo), restaurar foco (`{ preventScroll: true }`) al disparador si sigue visible.
   - **Guardia anti-regresión obligatoria (lección 1B.1):** pulsar `Escape` en Simulador o en cualquier otra vista cuando `#simulator-deck-picker-modal` ya estaba oculto **nunca** debe robar ni mover el foco actual (`attributeOldValue: true` verificando que antes no tenía `hidden`).
   - Al elegir un mazo (`[data-sim-pick-id]` o `[data-sim-quick-pick-id]`), no devolver foco al botón del modal cerrado: al terminar la carga y renderizar el tablero, enfocar con `{ preventScroll: true }` la acción primaria activa de la fase inicial (`#sim-keep-btn:not(:disabled)` → `#sim-mulligan-btn:not(:disabled)` → `#sim-draw-turn-btn:not(:disabled)` → `#sim-change-deck-btn`).
2. **Piezas Clave y controles de barra:**
   - `#sim-toggle-key-drawer-btn` expone `aria-expanded="true|false"` y conserva el foco en `#sim-toggle-key-drawer-btn` al abrir/alternar.
   - `[data-sim-toggle-key="<id>"]` restituye el foco exactamente al mismo botón `[data-sim-toggle-key="<id>"]` tras recalcular y re-renderizar (si quedara `disabled`, caer a `#sim-close-key-drawer-btn`).
   - `#sim-close-key-drawer-btn` cierra el panel y devuelve el foco a `#sim-toggle-key-drawer-btn`.
   - `#sim-clear-keys-btn` (que desaparece al vaciar) mueve el foco a `#sim-key-search-input` o `#sim-close-key-drawer-btn`; `[data-sim-remove-key]` mueve al siguiente `[data-sim-remove-key]` o a `#sim-toggle-key-drawer-btn`.
   - `[data-sim-turn-order]`, `[data-sim-mode]`, `#sim-toggle-used-btn` y `#sim-reset-session-btn` conservan el foco en el propio control regenerado; `#sim-back-home-btn` enfoca `#sim-open-picker-btn`.
3. **Transiciones de fase, turnos y bandeja interactiva (cero caída a `BODY`):**
   - `#sim-mulligan-btn`: si sigue en `mulligan_decision`, mantiene foco en `#sim-mulligan-btn`; si pasa a fase de turnos, mueve foco a `#sim-draw-turn-btn:not(:disabled)`.
   - `#sim-keep-btn`: al pasar de `mulligan_decision` a `turns`, mueve foco a `#sim-draw-turn-btn:not(:disabled)`.
   - `#sim-draw-turn-btn`: al robar T1 y T2 mantiene foco en `#sim-draw-turn-btn`; al completar T3 (cuando `#sim-draw-turn-btn` queda `disabled`), mueve foco a `#sim-new-hand-btn:not(:disabled)` (o `#sim-extra-draw-btn:not(:disabled)`).
   - `#sim-undo-btn`: mientras siga presente y `:not(:disabled)`, mantiene foco en `#sim-undo-btn`; si al deshacer vuelve a `mulligan_decision` o queda `disabled`, mueve foco al control primario activo de la fase restituida (`#sim-keep-btn:not(:disabled)` → `#sim-mulligan-btn:not(:disabled)` → `#sim-draw-turn-btn:not(:disabled)` → `#sim-new-hand-btn`).
   - `#sim-new-hand-btn` y `#sim-extra-draw-btn` conservan foco en sí mismos (o `#sim-new-hand-btn` si el mazo llega a 0 cartas).
   - Al abrir bandeja de resolución (`#sim-extra-search-btn` o `[data-sim-play-effect]` con `pendingAction`), enfocar `#sim-res-search-input` o el primer botón habilitado de `.sim-resolution-tray`; al confirmar/omitir/cancelar (`#sim-confirm-pending-btn`, `#sim-skip-pending-btn`, `#sim-cancel-pending-btn`, `[data-sim-return-uid]`), devolver foco a `#sim-draw-turn-btn:not(:disabled)` o `#sim-new-hand-btn`.
   - Selección de carta en mano (`[data-sim-select-uid]` / `[data-sim-deselect-card]` / `[data-sim-lower-card]`): conservar foco en la carta o control activo equivalente sin caer a `BODY`.
4. **Anuncio accesible de fase y turno:**
   - Actualizar una región persistente `role="status" aria-live="polite" aria-atomic="true"` en `#view-simulator` cuando cambie la acción/turno de la mano (`Keep`, `Mulligan`, `Turno 1..3`, `Carta extra`, `Deshacer`, `Nueva mano`), usando nomenclatura femenina vigente (*una Debut*, *hacer Bloom*).
5. **Verificación y entregables (`qa-1b2/`):**
   - Comprobar `node --check`, `node --test --test-isolation=none tests/*.test.mjs` (90/90), `git diff --check` y que el SHA-256 de `static/js/views/decks/index.js` siga intacto (`9f657963...`).
   - Probar en Brave aislado (`320`, `390`, `1280`, `1440` × `light`/`dark`, sin escrituras ni servicios externos) tanto el recorrido completo (incluyendo T1→T2→T3, deshacer hasta `mulligan_decision` y negativos de `Escape` fuera del selector) como compatibilidad con `revision-serie/flujo.cjs 1b2 final` (`0` `BODY`, `0` errores JS, `0` escrituras, sin incrementar `dx`).
   - Registrar bitácora en `docs/ux/HOCG-022/qa-1b2/AVANCE.md` y devolver evidencia al Planificador. **No avanzar a 1C ni hacer commit/push/deploy.**
