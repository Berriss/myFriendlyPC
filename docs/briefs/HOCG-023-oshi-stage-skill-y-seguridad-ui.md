# HOCG-023 — Saneamiento de Cartas Oshi (`Oshi Stage Skill` + saltos) y Eliminación de Exposición Tecnológica en UI Pública

- **Fecha:** 2026-12-29 (America/Santiago)
- **Base:** `main` / `origin/main` en `3633f45`
- **Estado:** `COMPLETADA` (`0ca732f`, Hosting `?v=20261229-8`, [DEC-028](../DECISIONES.md#dec-028))
- **Ejecutor:** `Desarrollador Hololive` (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`)
- **Autorización del propietario:** Sebastián aprobó iniciar desarrollo y **hacer `git commit`, `git push` y desplegar inmediatamente a Firebase Hosting** (`https://hololive-ocg-tracker-sb.web.app`) con prueba de humo en producción.

---

## 1. Contexto y Diagnóstico

### Parte A — `Oshi Stage Skill` ausente en cartas Oshi
1. TCGplayer / TCGCSV entrega `Oshi Skill` (`166/166`) y `SP Oshi Skill` (`150/166`), pero **no expone ningún campo `Oshi Stage Skill`** en su JSON ni CSV.
2. En el catálogo actual (`26` ediciones, `166` impresiones Oshi) faltan exactamente **6 cartas Oshi únicas (`16` impresiones)** en *Extra Booster: Summer hologram* (`hEB01`) y *Diva Fever* (Set 7, `hBP07`). Las otras 4 Oshis de `hBP07` (`hBP07-002`, `hBP07-003`, `hBP07-005`, `hBP07-007`) usan `SP Oshi Skill` normal.
3. Además, **6 Oshis antiguas** (`hYS01-001..004` y `hSD01-001..002`) vienen sin salto de línea `\n` antes de `[1/Turn]` / `[1/Game]`, impidiendo que `card-detail.js` las renderice como bloque estructurado de habilidad.
4. `static/js/components/card-detail.js` (`renderEffects`) solo reconoce `(?:SP )?Oshi Skill:` y no `Oshi Stage Skill:`.

### Parte B — Exposición de stack tecnológico en UI pública
Por seguridad, Sebastián solicitó quitar `"Tracker online · Firebase Hosting + Cloud Firestore · Datos TCGCSV"` (y el equivalente local `"Tracker local de colección · Rust + SQLite · Datos TCGCSV"`) y eliminar menciones innecesarias a `Firebase`, `Cloud Firestore` y `TCGCSV` en textos públicos de la interfaz.

---

## 2. Especificación Técnica

### Parte A — `Oshi Stage Skill` y normalización de Oshis (paridad Local ↔ Cloud, **sin migración de esquema SQLite**)

#### 2.1 Tabla verificada oficial EN (`en.hololive-official-cardgame.com`) por `cardNumber`
Aplicar en paridad 1:1 en `src/sanitizer.rs`, `scripts/fetch_and_sanitize_tcgcsv.py` y `static/js/firebase-cloud.js` siempre que no exista ya `Oshi Stage Skill` / `extOshiStageSkill` desde upstream:

| `cardNumber` | Oshi (impresiones) | Valor exacto de `Oshi Stage Skill` |
| :--- | :--- | :--- |
| `hEB01-001` | Tokino Sora (`OSR`, `OUR`, `SEC`) | `"Seaside Venus\nAt the end of your turn, if your center holomem and collab holomem are <Tokino Sora>, put the top card of your deck as holo Power. Additionally, if you have a 2nd holomem on your stage, draw 1 card."` |
| `hEB01-002` | Houshou Marine (`OSR`, `OUR`, `SEC`) | `"Return of the Seductress\nAt the beginning of your performance phase, if you have a collab holomem, you may bloom your center holomem <Houshou Marine> that bloomed this turn once more using a blue holomem from your hand."` |
| `hEB01-003` | Hakui Koyori (`OSR`, `OUR`, `SEC`) | `"\"Koyo Color Observation\"-- Assistants Only\nIncrease the number of cards revealed from the top of your deck by your Oshi Skill and the abilities of your yellow <Hakui Koyori> by +1 for each <Koyori's Assistants> on your stage."` |
| `hBP07-001` | Tsunomaki Watame (`OSR`, `OUR`) | `"Hoof, Hoof, Live\nWhen your <Tsunomaki Watame> used Arts, put the top card of your deck as holo Power."` |
| `hBP07-004` | Akai Haato (`OSR`, `OUR`) | `"Haachama Now\n[1/Turn] During your turn, when your <Akai Haato> is returned from your stage to your deck by your ability, draw 2 cards."` |
| `hBP07-006` | AZKi (`OSR`, `OUR`, `SEC`) | `"ETERNiTY FRONTiER\nYour center holomem <AZKi> gets Arts+20 for each of your holo Power."` |

#### 2.2 Lectura futura nativa, normalización de saltos y orden canónico
- **Upstream futuro:** en `src/sanitizer.rs` y `scripts/fetch_and_sanitize_tcgcsv.py`, leer también `Oshi Stage Skill` / `extOshiStageSkill` antes de consultar el mapa de overrides por `cardNumber`.
- **Normalización de saltos en skills Oshi** (`hYS01-001..004`, `hSD01-001..002` y cualquier Oshi futura): si `oshi_skill` o `sp_oshi_skill` es de una sola línea sin `\n` y contiene ` [1/Turn] ` o ` [1/Game] `, insertar `\n` justo antes de `[1/Turn]` / `[1/Game]` (p. ej. `"[holo Power: -2] White Baton\n[1/Turn] During this turn..."`).
- **Composición canónica en `effect_text` / `effectText`** (orden oficial impreso en la carta):
  1. `Oshi Stage Skill: {oshi_stage_skill}` (si existe)
  2. `Oshi Skill: {oshi_skill}` (si existe)
  3. `SP Oshi Skill: {sp_oshi_skill}` (si existe)
- **Sin migración de esquema SQLite:** no añadir columnas nuevas a la tabla `cards` de SQLite (toda la app y endpoints `cards`, `decks`, `deck-presets` consumen `effect_text` / `effectText`).
- **Regenerar archivos estáticos/recursos:** ejecutar `python3 scripts/fetch_and_sanitize_tcgcsv.py --sanitize-only && python3 scripts/export_static_catalog.py` para actualizar `resources/cards_cleaned.json`, `resources/cards_cleaned.csv`, `resources/audit_report.json` y `static/data/cards_cleaned.json`.
- **Reconciliación inmediata en cliente web (`static/js/firebase-cloud.js`):** durante hidratación/reconciliación del catálogo, aplicar de forma idempotente la misma inyección de `Oshi Stage Skill:` (si `cardNumber` está en los 6 códigos y `effectText` aún no contiene `Oshi Stage Skill:`) y la misma normalización `\n[1/Turn]` / `\n[1/Game]` en `Oshi Holomem` (incluyendo `oshiSkill` / `spOshiSkill` y `effectText`), para que producción lo muestre de inmediato sin esperar al sync nocturno de Firestore.

#### 2.3 Renderizado en todas las vistas
- **`static/js/components/card-detail.js`** (`renderEffects(c)` — usado por Modal de Carta en Catálogo, Colección, Wishlist, Mazos, Preview, Studio, Simulador y `wishlist-pdf.js`):
  - Actualizar `split` y regex para reconocer `Oshi Stage Skill:` además de `Oshi Skill:` y `SP Oshi Skill:`, renderizando `<section><b>Oshi Stage Skill</b><h3 lang="en">...</h3><p lang="en">...</p></section>`.
- **`static/js/core/formatters.js`** (`formatEffectTextHtml(text)` — usado por caja `Oshi Skills` en Studio `studio-canvas.js`, Deck Sheet PDF `deck-pdf.js` y `audit.js`):
  - Destacar con `<strong>` limpio las etiquetas de inicio de línea `Oshi Stage Skill:`, `Oshi Skill:` y `SP Oshi Skill:` sin romper tokens de Cheer ni referencias `<...>`.

---

### Parte B — Eliminación de exposición tecnológica en UI pública
- **`static/index.html`:**
  - Eliminar el texto y elemento `<p class="app-subtitle" id="header-subtitle">Tracker local de colección · Rust + SQLite · Datos TCGCSV</p>` (no debe renderizarse ni en local ni en online).
  - En `#firebase-auth-btn` (línea ~92): cambiar `title` a texto neutro (p. ej. `"Conectar cuenta de Google para sincronizar en la nube"`).
  - En el texto de ayuda de notas del Studio (línea ~1139): reemplazar `"se sincronizan con Cloud Firestore"` por `"se sincronizan en la nube"`.
- **`static/js/core/api.js`:**
  - En `configureRuntimeEnvironmentUI()`: eliminar la asignación `"Tracker online · Firebase Hosting + Cloud Firestore · Datos TCGCSV"`.
  - Sustituir menciones a `"Cloud Firestore"` y `"Firebase"` en `authBtn.title`, `updateTradesAuthStatus`, `updateDecksAuthStatus` y mensajes de sincronización por redacción neutra (`"en la nube"` / `"sincronizado con tu cuenta"`).
- **`static/js/views/decks/index.js`:**
  - Línea ~367: reemplazar `"Firebase Cloud Firestore"` por `"la nube"`.
- **`static/js/components/card-detail.js`:**
  - Línea ~82 (`renderSecondary` → Información técnica): reemplazar `"TCGCSV · ${esc(c.productId)}"` por `"ID · ${esc(c.productId)}"`.
- **Nota:** `#view-audit` requiere `data-requires-permission="audit:access"` (solo Admin), por lo que no se expone a usuarios ni invitados.

---

## 3. Pruebas, Cache-Bust y Publicación

1. **Pruebas unitarias nuevas/ampliadas:**
   - Rust (`src/sanitizer.rs`): verificar las 6 Oshis (`16` impresiones) con `Oshi Stage Skill`, las 6 normalizadas (`hYS01-001..004`, `hSD01-001..002`), lectura nativa de `Oshi Stage Skill` y orden canónico en `effect_text`.
   - JS (`tests/`): verificar `renderEffects()` (`card-detail.js`), `formatEffectTextHtml()` (`formatters.js`), reconciliación idempotente de `firebase-cloud.js`, y ausencia de `"Firebase Hosting"`, `"Cloud Firestore"`, `"Rust + SQLite"` y `"TCGCSV"` en header/modal público.
2. **Cache-bust:** bump `?v=20261229-8` en `static/index.html`.
3. **Verificaciones obligatorias:**
   - `node --check` en los JS modificados.
   - `node --test --test-isolation=none tests/*.test.mjs`.
   - `cargo test --offline`.
   - `git diff --check`.
4. **Verificación visual en navegador:**
   - Modal de carta de `hBP07-001` (Watame) y `hEB01-001` (Sora) mostrando `Oshi Stage Skill` + `Oshi Skill`.
   - Caja `Oshi Skills` en Studio y vista previa PDF de mazo con `Oshi Stage Skill`.
   - Header sin subtítulo tecnológico (Desktop y Mobile `393×852`, Light y Dark Mode).
5. **Commit selectivo, push y despliegue inmediato:**
   - Hacer `git commit` selectivo **sin** incluir los archivos temporales no versionados bajo `docs/ux/HOCG-022/`.
   - `git push origin main` y verificar `git ls-remote origin refs/heads/main`.
   - `npx -y firebase-tools@latest deploy --only hosting --project hololive-ocg-tracker-sb --non-interactive` (solo Hosting, sin tocar reglas ni datos reales en Firestore).
   - Prueba de humo en vivo sobre `https://hololive-ocg-tracker-sb.web.app` (modo invitado aislado, `0` escrituras Firestore, assets `?v=20261229-8` con HTTP `200` y MIME correcto, `0` errores consola/HTTP, `Oshi Stage Skill` visible en `hBP07-001` / `hEB01-001`, y cero texto `"Firebase Hosting"`, `"Cloud Firestore"`, `"Rust + SQLite"` ni `"TCGCSV"` en el DOM público).
   - Reportar SHA, pruebas, capturas/resultados del smoke test y límites.
