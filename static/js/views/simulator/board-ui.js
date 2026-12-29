/**
 * Renderizado visual del Simulador v2:
 * - Barra Ir 1° / Ir 2°, Robo natural vs Con motor (Soporte) y Piezas Clave
 * - KPIs intuitivos (con % de Mulligan recomendado si aplica) y Timeline adaptado por turno
 * - Abanico interactivo con badges apilados a la izquierda, acciones inline y bandeja de resolución
 * - Pila colapsable "Usadas / En mesa", "+1 Carta extra" y "↶ Deshacer"
 *
 * Regla de nomenclatura: holomems, Debut, 1st y 2nd en género femenino; usar siempre "hacer Bloom".
 */

import { escapeHtml } from "../../core/formatters.js";
import {
  normalizeCardNumber,
  evaluateCurrentHandStatus,
  canUndoInteractive,
} from "./engine.js";
import { checkSupportPlayable, isCardEligibleForSpec } from "./effects.js";
import {
  buildEligibleKeyPieces,
  cardMatchesKeyTarget,
  computeKeyPieceSensitivity,
  getHolomemLevelLabel,
} from "./key-pieces.js";

function formatBadgeText(deck, mode) {
  if (mode === "preset") {
    const tier = String(deck?.tier || "A");
    const type =
      String(deck?.presetType || "recommended").toLowerCase() === "trial"
        ? "Trial"
        : "Recomendado";
    return `${tier} · ${type}`;
  }
  return "Mi Mazo";
}

function fmtPctPair(val) {
  const num = Number(val || 0);
  return `<strong>${Math.round(num)}%</strong> <span class="sim-exact">(${num.toFixed(1)}%)</span>`;
}

function fmtApproxCards(val) {
  const num = Number(val || 0);
  const rounded = Math.round(num);
  const unit = rounded === 1 ? "carta" : "cartas";
  return `~${rounded} ${unit} <span class="sim-kpi-exact">(${num.toFixed(1)} prom.)</span>`;
}

function buildTurnCardSpec(col, useLimEngine, turnOrder) {
  const limVal = useLimEngine ? col.limitedEnginePct : col.limitedPct;
  const limLabel = useLimEngine ? "LIMITED 🔍" : "LIMITED";
  if (col.turn === 0) {
    return {
      goal: "Mulligan",
      primaryLabel: "Mano ideal",
      primaryVal: col.strongKeepPct,
      barClass: "is-bar-opening",
      sec1Label: "Mesa ≥2 Debuts/PC",
      sec1Val: col.stableStagePct,
      sec2Label: "PC setup",
      sec2Val: col.debutPcPct,
    };
  }
  if (col.turn === 1) {
    if (turnOrder === "first") {
      return {
        goal: "Setup 1° (sin LIM)",
        primaryLabel: "Mesa ≥2 Debuts/PC",
        primaryVal: col.stableStagePct,
        barClass: "is-bar-opening",
        sec1Label: "1st lista p/ T2",
        sec1Val: col.line1stPct,
        sec2Label: "LIM lista p/ T2",
        sec2Val: limVal,
      };
    }
    return {
      goal: "Setup 2°",
      primaryLabel: limLabel,
      primaryVal: limVal,
      barClass: "is-bar-limited",
      sec1Label: "Mesa ≥2 Debuts/PC",
      sec1Val: col.stableStagePct,
      sec2Label: "1st lista",
      sec2Val: col.line1stPct,
    };
  }
  if (col.turn === 2) {
    return {
      goal: "Bloom 1st",
      primaryLabel: "Hacer Bloom a 1st",
      primaryVal: col.line1stPct,
      barClass: "is-bar-first",
      sec1Label: "2nd lista",
      sec1Val: col.line2ndPct,
      sec2Label: limLabel,
      sec2Val: limVal,
    };
  }
  return {
    goal: "Bloom 2nd",
    primaryLabel: "Hacer Bloom a 2nd",
    primaryVal: col.line2ndPct,
    barClass: "is-bar-second",
    sec1Label: "Bloom 1st",
    sec1Val: col.line1stPct,
    sec2Label: limLabel,
    sec2Val: limVal,
  };
}

function getTurnGuideText(handState, turnOrder) {
  if (!handState) return "";
  if (handState.phase === "mulligan_decision") {
    if (handState.mustForcedMulligan) {
      const nextSize = Math.max(1, (handState.penaltyHandSize || 7) - 1);
      return `Regla oficial: tras el 1° Mulligan sigues sin ninguna Debut; devuelve la mano y roba ${nextSize} cartas.`;
    }
    if (handState.mustMulligan) {
      return "Apertura sin ninguna Debut: realiza el 1° Mulligan libre devolviendo todo y robando 7 cartas.";
    }
    return "Apertura válida: usa tu 1° Mulligan libre (7 cartas) o Conserva la mano para jugar.";
  }
  if (handState.pendingAction) {
    return handState.pendingAction.message || "Completa la selección pendiente del Soporte.";
  }
  if (handState.currentTurn === 0) {
    const t1Note =
      turnOrder === "first"
        ? "Recuerda: yendo 1° no puedes usar LIMITED en T1."
        : "Yendo 2° sí puedes activar 1 LIMITED en T1.";
    return `Mano lista: pulsa cartas para bajar/activar efectos o + Robar Turno 1. ${t1Note}`;
  }
  if (handState.currentTurn < handState.maxTurns && (handState.deckRemaining?.length || 0) > 0) {
    return `Turno ${handState.currentTurn} en juego (${handState.hand.length} en mano · ${handState.used?.length || 0} en mesa).`;
  }
  return `Simulación en Turno ${handState.currentTurn} (${handState.hand.length} en mano). Prueba otra apertura o usa +1 Carta extra.`;
}

function renderEmptySimulatorBoard(quickPicks = []) {
  const quickHtml = quickPicks.length
    ? `
      <div class="sim-empty-picks">
        <span class="sim-empty-picks-label">Sugerencias rápidas para probar ahora</span>
        <div class="sim-empty-picks-grid">
          ${quickPicks
            .map(
              (item) => `
              <button
                class="sim-quick-pick-btn"
                type="button"
                data-sim-quick-pick-mode="${escapeHtml(item.mode)}"
                data-sim-quick-pick-id="${escapeHtml(String(item.id))}"
              >
                ${
                  item.oshiImageUrl
                    ? `<img src="${escapeHtml(item.oshiImageUrl)}" alt="${escapeHtml(item.oshiName || item.name)}" loading="lazy" />`
                    : `<span class="sim-thumb-fallback">★</span>`
                }
                <span class="sim-quick-pick-meta">
                  <strong>${escapeHtml(item.name)}</strong>
                  <span>${escapeHtml(formatBadgeText(item, item.mode))} · ${item.mainCount || 0} Main</span>
                </span>
              </button>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  return `
    <section class="panel-card sim-empty-card">
      <div class="sim-empty-hero">
        <div class="sim-deck-back is-large"><img src="/img/card-back-hocg.png" alt="Dorso Hololive OCG" /></div>
        <div>
          <span class="modal-kicker">Main Deck (50) · Mulligan Oficial · Curva T1 → T3 · Piezas Clave</span>
          <h2>Simulador de Mano Inicial</h2>
          <p class="muted-text">
            Evalúa probabilidades reales e interactivas de tu mazo: apertura de 7 cartas, 1° Mulligan libre y forzado oficial, resolución de Soportes de robo/búsqueda, comparación Ir 1° / Ir 2°, seguimiento de Piezas Clave y conexión para hacer Bloom <strong>Debut → 1st → 2nd</strong>.
          </p>
          <div class="sim-empty-actions">
            <button id="sim-open-picker-btn" class="filled-btn" type="button">Elegir mazo para simular</button>
          </div>
        </div>
      </div>
      ${quickHtml}
    </section>`;
}

function renderTooSmallDeckState(deck, mode, totalMainCount) {
  const oshiUrl = deck?.oshiCard?.imageUrl || deck?.oshiImageUrl || "";
  return `
    <section class="panel-card sim-empty-card">
      <div class="sim-empty-hero">
        ${
          oshiUrl
            ? `<img class="sim-header-oshi" src="${escapeHtml(oshiUrl)}" alt="${escapeHtml(deck?.name || "Mazo")}" />`
            : `<div class="sim-header-oshi-fallback">★</div>`
        }
        <div>
          <span class="dcmp-origin-pill is-${mode === "preset" ? "preset" : "user"}">${escapeHtml(formatBadgeText(deck, mode))}</span>
          <h2>${escapeHtml(deck?.name || "Mazo incompleto")}</h2>
          <p class="muted-text">
            Este mazo tiene <strong>${totalMainCount}</strong> cartas en el Main Deck. Necesitas al menos <strong>7 cartas</strong> para repartir una mano inicial (y 50 cartas para probabilidades estándar oficiales).
          </p>
          <div class="sim-empty-actions">
            <button id="sim-back-home-btn" class="outlined-btn" type="button">← Volver</button>
            <button id="sim-change-deck-btn" class="filled-btn" type="button">Elegir otro mazo</button>
          </div>
        </div>
      </div>
    </section>`;
}

function renderKeyPiecesDrawer(simState) {
  if (!simState.keyPiecesDrawerOpen) return "";
  const { cards, groups } = buildEligibleKeyPieces(simState.expandedCards || []);
  const selectedIds = new Set((simState.keyTargets || []).map((t) => t.id));
  const atLimit = (simState.keyTargets || []).length >= 3;
  const query = String(simState.keyPiecesQuery || "").trim().toLowerCase();
  const filteredCards = query
    ? cards.filter(
        (c) =>
          c.label.toLowerCase().includes(query) ||
          c.cardNumber.toLowerCase().includes(query)
      )
    : cards;

  return `
    <section class="panel-card sim-key-drawer" aria-label="Selector de Piezas Clave">
      <div class="sim-key-drawer-head">
        <div>
          <strong>🎯 Elegir Piezas Clave (${selectedIds.size}/3)</strong>
          <span class="muted-text">Evalúa probabilidad por turno y sensibilidad de copias (−1 / Actual / +1)</span>
        </div>
        <div class="sim-key-drawer-actions">
          ${
            selectedIds.size > 0
              ? `<button id="sim-clear-keys-btn" class="outlined-btn compact-action-btn" type="button">Limpiar</button>`
              : ""
          }
          <button id="sim-close-key-drawer-btn" class="tonal-btn compact-action-btn" type="button">Listo</button>
        </div>
      </div>

      ${
        groups.length > 0
          ? `<div class="sim-key-groups-row">
              <span class="sim-key-sublabel">Grupos de Soporte:</span>
              <div class="chip-row">
                ${groups
                  .map((g) => {
                    const active = selectedIds.has(g.id);
                    const disabled = !active && atLimit;
                    return `
                      <button
                        type="button"
                        class="filter-chip ${active ? "active" : ""}"
                        data-sim-toggle-key="${escapeHtml(g.id)}"
                        ${disabled ? "disabled" : ""}
                      >
                        ${active ? "✓ " : ""}${escapeHtml(g.label)} (${g.copies})
                      </button>`;
                  })
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="sim-key-search-row">
        <input
          id="sim-key-search-input"
          type="search"
          value="${escapeHtml(simState.keyPiecesQuery || "")}"
          placeholder="Buscar carta del mazo (nombre, Debut, 1st, 2nd, Spot, código)..."
        />
      </div>

      <div class="sim-key-cards-grid">
        ${filteredCards
          .map((c) => {
            const active = selectedIds.has(c.id);
            const disabled = !active && atLimit;
            return `
              <button
                type="button"
                class="sim-key-pick-card ${active ? "is-selected" : ""}"
                data-sim-toggle-key="${escapeHtml(c.id)}"
                ${disabled ? "disabled" : ""}
                title="${escapeHtml(c.fullName)} (${escapeHtml(c.cardNumber)})"
              >
                ${
                  c.imageUrl
                    ? `<img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.label)}" loading="lazy" />`
                    : `<span class="sim-key-pick-fallback">${escapeHtml(c.cardNumber)}</span>`
                }
                <span class="sim-key-pick-info">
                  <strong>${escapeHtml(c.label)}</strong>
                  <span>${escapeHtml(c.cardNumber)} · ×${c.copies}</span>
                </span>
                ${active ? `<span class="sim-key-pick-check">✓</span>` : ""}
              </button>`;
          })
          .join("")}
      </div>
    </section>`;
}

function renderKeyResultsSection(simState, deckSignature) {
  const targets = simState.keyTargets || [];
  const results = simState.analysis?.keyResults || [];
  if (!targets.length || !results.length) return "";

  return `
    <section class="sim-key-results-section" aria-label="Probabilidades de Piezas Clave">
      <div class="sim-key-results-grid">
        ${results
          .map((res, idx) => {
            const target = targets[idx] || { id: res.id, kind: res.kind, label: res.label };
            const sens = computeKeyPieceSensitivity(simState.expandedCards || [], target, {
              simMode: simState.simMode,
              turnOrder: simState.turnOrder,
              currentAnalysis: simState.analysis,
              deckSignature,
            });
            const [p0, p1, p2, p3] = res.pctByTurn || [0, 0, 0, 0];
            return `
              <article class="panel-card sim-key-result-card">
                <div class="sim-key-result-head">
                  <div>
                    <span class="sim-key-target-title">🎯 ${escapeHtml(res.label)}</span>
                    <span class="sim-key-copies-pill">${res.deckCopies} en mazo</span>
                  </div>
                  <button
                    type="button"
                    class="sim-key-remove-btn"
                    data-sim-remove-key="${escapeHtml(target.id)}"
                    title="Quitar Pieza Clave"
                  >✕</button>
                </div>

                <div class="sim-key-turns-row">
                  <div class="sim-key-turn-cell"><span>Ap. (7)</span><strong>${Math.round(p0)}%</strong><em>(${p0.toFixed(1)}%)</em></div>
                  <div class="sim-key-turn-cell"><span>T1 (8)</span><strong>${Math.round(p1)}%</strong><em>(${p1.toFixed(1)}%)</em></div>
                  <div class="sim-key-turn-cell"><span>T2 (9)</span><strong>${Math.round(p2)}%</strong><em>(${p2.toFixed(1)}%)</em></div>
                  <div class="sim-key-turn-cell"><span>T3 (10)</span><strong>${Math.round(p3)}%</strong><em>(${p3.toFixed(1)}%)</em></div>
                </div>

                <div class="sim-key-sens-box">
                  <span class="sim-key-sens-title">Sensibilidad de copias (${simState.simMode === "engine" ? "Con motor" : "Natural"}) — Ap. / T1</span>
                  <div class="sim-key-sens-rows">
                    ${sens.rows
                      .map((row) => {
                        const tag =
                          row.delta < 0 ? "−1" : row.delta > 0 ? "+1" : "Actual";
                        if (row.disabled) {
                          return `
                            <div class="sim-key-sens-pill is-disabled">
                              <span>${tag}</span>
                              <strong>${escapeHtml(row.reason || "—")}</strong>
                            </div>`;
                        }
                        const sp0 = row.pctByTurn?.[0] ?? 0;
                        const sp1 = row.pctByTurn?.[1] ?? 0;
                        return `
                          <div class="sim-key-sens-pill ${row.delta === 0 ? "is-current" : ""}">
                            <span>${tag} (${row.copies})</span>
                            <strong>${Math.round(sp0)}% / ${Math.round(sp1)}%</strong>
                          </div>`;
                      })
                      .join("")}
                  </div>
                </div>
              </article>`;
          })
          .join("")}
      </div>
    </section>`;
}

function renderCardActionBar(selectedCard, handState, turnOrder) {
  if (!selectedCard || handState.pendingAction) return "";
  const spec = selectedCard.effectSpec;
  const playable = spec
    ? checkSupportPlayable(selectedCard, {
        turnOrder,
        currentTurn: handState.currentTurn,
        turnLimitedUsed: Boolean(handState.turnLimitedUsed),
        handSize: (handState.hand || []).length,
        deckCount: (handState.deckRemaining || []).length,
      })
    : null;
  const lockedByMulligan = Boolean(handState.mustMulligan);

  return `
    <div class="sim-card-action-bar" role="region" aria-label="Acciones de carta seleccionada">
      <div class="sim-card-action-info">
        <strong>${escapeHtml(selectedCard.name)}</strong>
        <span>${escapeHtml(selectedCard.cardNumber || selectedCard.category)}${spec ? ` · ${escapeHtml(spec.shortLabel)}` : ""}</span>
      </div>
      <div class="sim-card-action-btns">
        ${
          spec
            ? `<button
                type="button"
                class="filled-btn compact-action-btn"
                data-sim-play-effect="${escapeHtml(selectedCard.uid)}"
                ${playable.ok && !lockedByMulligan ? "" : "disabled"}
                title="${escapeHtml(playable.reason || spec.shortLabel)}"
              >▶ Usar efecto (${escapeHtml(spec.shortLabel)})</button>`
            : ""
        }
        <button
          type="button"
          class="tonal-btn compact-action-btn"
          data-sim-lower-card="${escapeHtml(selectedCard.uid)}"
          ${lockedByMulligan ? "disabled" : ""}
          title="Mover carta fuera de la mano hacia Usadas / En mesa"
        >⬇ Usar / Bajar</button>
        <button
          type="button"
          class="outlined-btn compact-action-btn"
          data-sim-card-zoom="${Number(selectedCard.productId)}"
        >🔍 Ver carta</button>
        <button
          type="button"
          class="sim-action-close-btn"
          data-sim-deselect-card
          type="button"
          title="Cerrar acciones"
        >✕</button>
      </div>
      ${
        playable && !playable.ok
          ? `<div class="sim-action-reason-note">⚠ ${escapeHtml(playable.reason)}</div>`
          : ""
      }
    </div>`;
}

function renderResolutionTray(handState) {
  const pa = handState?.pendingAction;
  if (!pa) return "";

  if (pa.type === "return_bottom") {
    const hand = handState.hand || [];
    return `
      <div class="sim-resolution-tray is-return-tray" role="region" aria-label="Devolver carta al fondo">
        <div class="sim-res-head">
          <div>
            <strong>${escapeHtml(pa.sourceCard?.name || "Soporte")}</strong>
            <p>${escapeHtml(pa.message)}</p>
          </div>
          <button id="sim-cancel-pending-btn" class="tonal-btn compact-action-btn" type="button">↶ Deshacer</button>
        </div>
        <div class="sim-res-grid">
          ${hand
            .map(
              (c) => `
              <button
                type="button"
                class="sim-res-card is-eligible"
                data-sim-return-uid="${escapeHtml(c.uid)}"
                title="Devolver ${escapeHtml(c.name)} al fondo del mazo"
              >
                ${
                  c.imageUrl
                    ? `<img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" />`
                    : `<span class="sim-res-fallback">${escapeHtml(c.name)}</span>`
                }
                <span class="sim-res-name">${escapeHtml(c.name)}</span>
              </button>`
            )
            .join("")}
        </div>
      </div>`;
  }

  const chosenSet = new Set(Object.values(pa.selectedByBucket || {}).flat());
  const totalSelected = chosenSet.size;
  const maxTotal = pa.spec?.totalPickMax;

  let cardsHtml = "";
  let searchFilterHtml = "";
  if (pa.type === "look_top") {
    cardsHtml = (pa.candidates || [])
      .map((c) => {
        const picked = chosenSet.has(c.uid);
        const eligible = isCardEligibleForSpec(pa.spec, c, { ignorePairing: true });
        return `
          <button
            type="button"
            class="sim-res-card ${picked ? "is-picked" : eligible ? "is-eligible" : "is-ineligible"}"
            data-sim-toggle-candidate="${escapeHtml(c.uid)}"
            ${eligible || picked ? "" : "disabled"}
            title="${escapeHtml(c.name)}${c.cardNumber ? ` (${escapeHtml(c.cardNumber)})` : ""}"
          >
            ${picked ? `<span class="sim-res-check">✓</span>` : ""}
            ${
              c.imageUrl
                ? `<img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" />`
                : `<span class="sim-res-fallback">${escapeHtml(c.name)}</span>`
            }
            <span class="sim-res-name">${escapeHtml(c.name)}</span>
          </button>`;
      })
      .join("");
  } else {
    // search_deck: agrupar copias idénticas por cardNumber para interfaz limpia
    const groupsMap = new Map();
    for (const c of pa.candidates || []) {
      const code = normalizeCardNumber(c.cardNumber) || String(c.productId);
      if (!groupsMap.has(code)) {
        groupsMap.set(code, { sample: c, uids: [], pickedUids: [] });
      }
      const g = groupsMap.get(code);
      g.uids.push(c.uid);
      if (chosenSet.has(c.uid)) g.pickedUids.push(c.uid);
    }

    const catOrder = new Map([
      ["debut", 1],
      ["first", 2],
      ["second", 3],
      ["limited", 4],
      ["support", 5],
    ]);
    const sortedGroups = Array.from(groupsMap.values()).sort((a, b) => {
      const ca = catOrder.get(a.sample.category) || 9;
      const cb = catOrder.get(b.sample.category) || 9;
      if (ca !== cb) return ca - cb;
      return String(a.sample.name || "").localeCompare(String(b.sample.name || ""), "es");
    });

    if (pa.spec?.isExtraSearch || sortedGroups.length > 6) {
      searchFilterHtml = `
        <div class="sim-res-search-row">
          <input
            id="sim-res-search-input"
            type="search"
            placeholder="Filtrar mazo (nombre, Debut, 1st, 2nd, Spot, código)..."
          />
        </div>`;
    }

    if (sortedGroups.length === 0) {
      cardsHtml = `<p class="muted-text" style="margin:6px 0;">No quedan cartas elegibles en el mazo.</p>`;
    } else {
      cardsHtml = sortedGroups
        .map((g) => {
          const pickedCount = g.pickedUids.length;
          const nextUnpickedUid = g.uids.find((id) => !chosenSet.has(id));
          const toggleUid =
            pickedCount > 0 && (!nextUnpickedUid || maxTotal === 1)
              ? g.pickedUids[g.pickedUids.length - 1]
              : nextUnpickedUid || g.pickedUids[0];
          const lastPickedUid = g.pickedUids[g.pickedUids.length - 1] || "";
          const levelLabel = getHolomemLevelLabel(g.sample);
          const hay = `${g.sample.name || ""} ${levelLabel} ${g.sample.cardNumber || ""} ${g.sample.category || ""}`
            .trim()
            .toLowerCase();

          return `
            <div
              class="sim-res-group-tile ${pickedCount > 0 ? "is-picked" : "is-eligible"}"
              data-sim-res-hay="${escapeHtml(hay)}"
            >
              <button
                type="button"
                class="sim-res-card-inner"
                data-sim-toggle-candidate="${escapeHtml(toggleUid)}"
                title="${escapeHtml(g.sample.name)}${levelLabel ? ` (${escapeHtml(levelLabel)})` : ""} (×${g.uids.length} en mazo)"
              >
                <span class="sim-res-copies-pill">×${g.uids.length}</span>
                ${pickedCount > 0 ? `<span class="sim-res-check">✓ ${pickedCount}</span>` : ""}
                ${
                  g.sample.imageUrl
                    ? `<img src="${escapeHtml(g.sample.imageUrl)}" alt="${escapeHtml(g.sample.name)}" />`
                    : `<span class="sim-res-fallback">${escapeHtml(g.sample.name)}</span>`
                }
                ${levelLabel ? `<span class="sim-res-level-tag">${escapeHtml(levelLabel)}</span>` : ""}
                <span class="sim-res-name">${escapeHtml(g.sample.name)}</span>
              </button>
              ${
                pickedCount > 0 && (maxTotal || 1) > 1
                  ? `<button type="button" class="sim-res-unpick-btn" data-sim-toggle-candidate="${escapeHtml(lastPickedUid)}" title="Quitar 1">−1</button>`
                  : ""
              }
            </div>`;
        })
        .join("");
    }
  }

  return `
    <div class="sim-resolution-tray" role="region" aria-label="Resolver efecto de soporte">
      <div class="sim-res-head">
        <div>
          <strong>${escapeHtml(pa.sourceCard?.name || "Soporte")} · ${escapeHtml(pa.spec?.shortLabel || "")}</strong>
          <p>${escapeHtml(pa.message)}</p>
        </div>
        <span class="sim-res-counter">${totalSelected}${maxTotal ? ` / ${maxTotal}` : ""} selec.</span>
      </div>
      ${searchFilterHtml}
      <div class="sim-res-grid">
        ${cardsHtml}
      </div>
      <div class="sim-res-actions">
        ${
          totalSelected > 0
            ? `<button id="sim-confirm-pending-btn" class="filled-btn compact-action-btn" type="button">✓ Confirmar (${totalSelected})</button>`
            : ""
        }
        <button id="sim-skip-pending-btn" class="outlined-btn compact-action-btn" type="button">
          ${pa.type === "look_top" ? "Ninguna — devolver al fondo" : "Sin selección — barajar mazo"}
        </button>
        <button id="sim-cancel-pending-btn" class="tonal-btn compact-action-btn" type="button">↶ Cancelar</button>
      </div>
    </div>`;
}

/**
 * Renderiza el tablero completo del Simulador dentro de #simulator-root.
 */
export function renderSimulatorBoard(simState, { quickPicks = [] } = {}) {
  const root = document.getElementById("simulator-root");
  if (!root) return;

  if (simState.isLoading) {
    root.innerHTML = `
      <section class="panel-card sim-empty-card">
        <p class="muted-text" style="margin:0;text-align:center;padding:24px 0;">Preparando mazo y calculando probabilidades...</p>
      </section>`;
    return;
  }

  if (!simState.deck) {
    root.innerHTML = renderEmptySimulatorBoard(quickPicks);
    return;
  }

  const expandedCount = simState.expandedCards?.length || 0;
  if (expandedCount < 7 || !simState.analysis || !simState.handState) {
    root.innerHTML = renderTooSmallDeckState(simState.deck, simState.deckMode, expandedCount);
    return;
  }

  const { deck, deckMode, analysis, handState, session } = simState;
  const { totals, turnTable } = analysis;
  const turnOrder = simState.turnOrder === "second" ? "second" : "first";
  const simMode = simState.simMode === "engine" ? "engine" : "natural";
  const keyTargets = simState.keyTargets || [];
  const status = evaluateCurrentHandStatus(handState);
  const oshiImg = deck?.oshiCard?.imageUrl || deck?.oshiImageUrl || "";
  const oshiName = deck?.oshiCard?.name || deck?.oshiName || "Sin Oshi asignada";
  const badgeText = formatBadgeText(deck, deckMode);
  const deckSignature = `${deckMode}:${deck.id || deck.name || "deck"}`;

  const mulliganList =
    turnOrder === "second"
      ? deck?.mulliganSecond || deck?.mulliganFirst || []
      : deck?.mulliganFirst || deck?.mulliganSecond || [];
  const mulliganSet = new Set(
    (Array.isArray(mulliganList) ? mulliganList : [])
      .map((m) => normalizeCardNumber(typeof m === "string" ? m : m?.cardNumber))
      .filter(Boolean)
  );

  const pills = [
    { key: "debut", label: "Debut", inHand: status.counts.debut, total: totals.debut },
    { key: "first", label: "1st", inHand: status.counts.first, total: totals.first },
    { key: "second", label: "2nd", inHand: status.counts.second, total: totals.second },
    { key: "support", label: "Support", inHand: status.counts.support, total: totals.support },
    { key: "limited", label: "LIMITED", inHand: status.counts.limited, total: totals.limited },
  ];

  const hand = handState.hand || [];
  const used = handState.used || [];
  const count = hand.length;
  const mid = (count - 1) / 2;
  const freshDeal =
    handState.lastAction === "new_hand" ||
    handState.lastAction === "mulligan_free" ||
    handState.lastAction === "mulligan_forced";
  const justDrewTurn =
    handState.lastAction === `draw_t${handState.currentTurn}` ? handState.currentTurn : 0;

  const selectedCard =
    handState.selectedCardUid
      ? hand.find((c) => c.uid === handState.selectedCardUid) || null
      : null;

  const returnPending = handState.pendingAction?.type === "return_bottom";

  const cardsHtml = hand
    .map((card, i) => {
      const offset = i - mid;
      const angle = offset * (count <= 7 ? 3.2 : 2.1);
      const arcY = Math.round(offset * offset * (count <= 7 ? 2.2 : 1.15));
      const isJustDrawn = justDrewTurn > 0 && card.drawnAtTurn === justDrewTurn;
      const isKey = keyTargets.some((t) => cardMatchesKeyTarget(card, t));
      const isMul = mulliganSet.has(card.normalizedCardNumber);
      const isSelected = handState.selectedCardUid === card.uid;

      const cardClasses = [
        "sim-fan-card",
        `is-cat-${card.category}`,
        card.drawnAtTurn > 0 || card.isExtraDraw ? "is-turn-drawn" : "",
        isJustDrawn ? "is-just-drawn" : "",
        isKey ? "is-key-match" : "",
        isSelected ? "is-selected" : "",
        returnPending ? "is-return-pickable" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const badgesTl = [
        card.hasSearchOrDraw
          ? `<span class="sim-search-badge" title="Efecto de búsqueda o robo">🔍</span>`
          : "",
        isKey
          ? `<span class="sim-key-badge" title="Pieza Clave objetivo">🎯</span>`
          : "",
        isMul
          ? `<span class="sim-mulligan-badge" title="Recomendada en Mulligan">★</span>`
          : "",
      ]
        .filter(Boolean)
        .join("");

      const turnBadgeHtml = card.isExtraDraw
        ? `<span class="sim-turn-badge is-extra" title="Carta extra">+E</span>`
        : card.drawnAtTurn > 0
          ? `<span class="sim-turn-badge is-t${card.drawnAtTurn}">T${card.drawnAtTurn}</span>`
          : "";

      return `
        <button
          class="${cardClasses}"
          type="button"
          ${returnPending ? `data-sim-return-uid="${escapeHtml(card.uid)}"` : `data-sim-select-uid="${escapeHtml(card.uid)}"`}
          style="--card-idx:${i};--card-angle:${angle.toFixed(2)}deg;--card-arc-y:${arcY}px;"
          title="${escapeHtml(card.name)}${card.cardNumber ? ` (${escapeHtml(card.cardNumber)})` : ""} — Clic para acciones"
        >
          ${badgesTl ? `<span class="sim-card-badges-tl">${badgesTl}</span>` : ""}
          ${turnBadgeHtml}
          ${
            card.imageUrl
              ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" />`
              : `<div class="sim-card-fallback"><strong>${escapeHtml(card.name)}</strong><span>${escapeHtml(card.cardNumber || card.category)}</span></div>`
          }
        </button>`;
    })
    .join("");

  let primaryActionsHtml = "";
  const pendingLock = Boolean(handState.pendingAction);
  if (handState.phase === "mulligan_decision") {
    const mulliganLabel = handState.mustForcedMulligan
      ? `↻ Mulligan forzado a ${Math.max(1, (handState.penaltyHandSize || 7) - 1)} cartas`
      : "↻ Devolver todo y robar 7 (Mulligan)";
    primaryActionsHtml = `
      <button id="sim-mulligan-btn" class="sim-btn-mulligan" type="button" ${pendingLock ? "disabled" : ""}>${mulliganLabel}</button>
      <button id="sim-keep-btn" class="outlined-btn sim-btn-keep" type="button" ${handState.mustMulligan || pendingLock ? "disabled" : ""}>Conservar mano</button>`;
  } else {
    const canDrawNext =
      !pendingLock &&
      handState.currentTurn < handState.maxTurns &&
      (handState.deckRemaining?.length || 0) > 0;
    const drawLabel = canDrawNext
      ? `+ Robar Turno ${handState.currentTurn + 1}`
      : `✓ Turno ${handState.currentTurn} completado (${hand.length} cartas)`;
    primaryActionsHtml = `
      <button id="sim-draw-turn-btn" class="filled-btn sim-btn-turn" type="button" ${canDrawNext ? "" : "disabled"}>${drawLabel}</button>
      <button id="sim-extra-draw-btn" class="outlined-btn sim-btn-extra" type="button" ${!pendingLock && (handState.deckRemaining?.length || 0) > 0 ? "" : "disabled"}>+1 Carta extra${handState.extraDrawsCount > 0 ? ` (${handState.extraDrawsCount})` : ""}</button>
      <button id="sim-extra-search-btn" class="outlined-btn sim-btn-extra-search" type="button" ${!pendingLock && (handState.deckRemaining?.length || 0) > 0 ? "" : "disabled"} title="Simular búsqueda libre en todo el mazo por efecto de una holomem en el campo">🔍 Buscar carta extra</button>
      <button id="sim-undo-btn" class="tonal-btn sim-btn-undo" type="button" ${canUndoInteractive(handState) ? "" : "disabled"} title="Deshacer última acción (Z o Ctrl+Z)">↶ Deshacer</button>`;
  }

  const mcLabel =
    simMode === "engine"
      ? `${Math.round((analysis.iterations || 10000) / 1000)}k manos · Con motor`
      : `${Math.round((analysis.iterations || 15000) / 1000)}k manos · Natural`;

  root.innerHTML = `
    <section class="sim-header-card">
      <div class="sim-header-deck">
        <button id="sim-back-home-btn" class="outlined-btn compact-action-btn sim-back-btn" type="button" title="Volver a la vista inicial del Simulador">← Volver</button>
        <div class="sim-header-thumb" ${deck?.oshiProductId ? `data-sim-card-zoom="${Number(deck.oshiProductId)}"` : ""}>
          ${
            oshiImg
              ? `<img src="${escapeHtml(oshiImg)}" alt="${escapeHtml(oshiName)}" />`
              : `<div class="sim-thumb-fallback">★</div>`
          }
        </div>
        <div class="sim-header-meta">
          <div class="sim-header-title-row">
            <h2>${escapeHtml(deck.name || "Mazo")}</h2>
            <span class="dcmp-origin-pill is-${deckMode === "preset" ? "preset" : "user"}">${escapeHtml(badgeText)}</span>
          </div>
          <p class="sim-header-sub">
            Main Deck ${totals.total} cartas · Mano inicial 7 · ${escapeHtml(oshiName)}
          </p>
        </div>
        <button id="sim-change-deck-btn" class="outlined-btn compact-action-btn" type="button">Cambiar mazo</button>
      </div>
      <div class="sim-header-session">
        <span class="sim-session-count">Manos probadas: <strong>${session.handsDealt}</strong></span>
        <button id="sim-reset-session-btn" class="tonal-btn sim-reset-btn" type="button">↻ Reiniciar conteo</button>
      </div>
    </section>

    <section class="sim-mode-toolbar" aria-label="Configuración de turno, cálculo y piezas clave">
      <div class="sim-toolbar-group">
        <span class="sim-toolbar-label">Turno</span>
        <div class="segmented-view sim-segmented" role="group" aria-label="Orden de turno">
          <button type="button" class="seg-btn ${turnOrder === "first" ? "active" : ""}" data-sim-turn-order="first">1° Primero</button>
          <button type="button" class="seg-btn ${turnOrder === "second" ? "active" : ""}" data-sim-turn-order="second">2° Segundo</button>
        </div>
      </div>
      <div class="sim-toolbar-group sim-toolbar-calc-group">
        <span class="sim-toolbar-label">Cálculo</span>
        <div class="segmented-view sim-segmented" role="group" aria-label="Modo de cálculo">
          <button type="button" class="seg-btn ${simMode === "natural" ? "active" : ""}" data-sim-mode="natural">Robo natural</button>
          <button type="button" class="seg-btn ${simMode === "engine" ? "active" : ""}" data-sim-mode="engine">Con motor (Soporte)</button>
        </div>
      </div>
      <div class="sim-toolbar-group sim-toolbar-key-group">
        <button id="sim-toggle-key-drawer-btn" type="button" class="tonal-btn sim-key-toggle-btn ${simState.keyPiecesDrawerOpen ? "is-open" : ""}" aria-expanded="${simState.keyPiecesDrawerOpen ? "true" : "false"}">
          🎯 Piezas clave (${keyTargets.length}/3)
        </button>
      </div>
    </section>

    ${
      totals.total !== 50
        ? `<div class="sim-nonstandard-banner">Este mazo tiene ${totals.total} cartas en el Main Deck (estándar oficial: 50). La simulación funciona igual sobre esas ${totals.total} cartas.</div>`
        : ""
    }

    <div class="sim-pills-row" aria-label="Cartas en mano vs total en Main Deck">
      ${pills
        .map(
          (p) => `
          <div class="sim-cat-pill is-cat-${p.key} ${p.inHand === 0 ? "is-zero" : ""}">
            <span class="sim-pill-dot" aria-hidden="true"></span>
            <span class="sim-pill-name">${p.label}</span>
            <strong class="sim-pill-count">${p.inHand}/${p.total}</strong>
          </div>`
        )
        .join("")}
    </div>

    ${renderKeyPiecesDrawer(simState)}

    <section class="sim-kpi-grid" aria-label="KPIs de probabilidad del mazo">
      <article class="sim-kpi-card is-kpi-debut">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">Apertura y Mulligan</span>
          <span class="sim-kpi-badge">Exacto · 7 cartas</span>
        </div>
        <div class="sim-kpi-value">${fmtApproxCards(analysis.avgDebutOpening)}</div>
        <div class="sim-kpi-sub">Mesa segura (≥2 Debuts o PC): ${fmtPctPair(analysis.stableOpeningPct)} · Riesgo ≤6: ${fmtPctPair(analysis.forcedPenalty6OrLessPct)}</div>
        <div class="sim-kpi-session">
          Partes con Debut: ${fmtPctPair(analysis.openingHasDebutPct)}${
            analysis.mulliganTargetsCount > 0
              ? ` · ★ Mulligan (${turnOrder === "first" ? "1°" : "2°"}): ${fmtPctPair(analysis.openingHasMulliganPct)}`
              : ` · Tus pruebas (≤6): <strong>${session.forced6Count} de ${session.handsCompleted}</strong>`
          }
        </div>
      </article>

      <article class="sim-kpi-card is-kpi-curve">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">Curva para hacer Bloom</span>
          <span class="sim-kpi-badge">${escapeHtml(mcLabel)}</span>
        </div>
        <div class="sim-kpi-value"><strong>${Math.round(analysis.connect1stByT2Pct)}%</strong> <span class="sim-kpi-exact">(${analysis.connect1stByT2Pct.toFixed(1)}%)</span></div>
        <div class="sim-kpi-sub">Hacer Bloom a 1st en T2 · Hacer Bloom a 2nd en T3: ${fmtPctPair(analysis.connect2ndByT3Pct)}</div>
        <div class="sim-kpi-session">En tus pruebas: <strong>T2 ${session.t2HitCount}/${session.t2Reached}</strong> · <strong>T3 ${session.t3HitCount}/${session.t3Reached}</strong></div>
      </article>

      <article class="sim-kpi-card is-kpi-limited">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">${totals.limitedEngine > 0 ? "Motor LIMITED (Búsqueda/Robo)" : "LIMITED en Apertura"}</span>
          <span class="sim-kpi-badge">${turnOrder === "first" ? "1°: bloqueada en T1" : "2°: activa en T1"}</span>
        </div>
        <div class="sim-kpi-value">${fmtApproxCards(totals.limitedEngine > 0 ? analysis.avgLimitedEngineOpening : analysis.avgLimitedOpening)}</div>
        <div class="sim-kpi-sub">En 7 cartas: ${fmtPctPair(totals.limitedEngine > 0 ? analysis.openingHasLimitedEnginePct : analysis.openingHasLimitedPct)} · En T1: ${fmtPctPair(totals.limitedEngine > 0 ? analysis.t1HasLimitedEnginePct : analysis.t1HasLimitedPct)}</div>
        <div class="sim-kpi-session">Mano ideal (Mesa + LIM 🔍): ${fmtPctPair(analysis.strongOpeningPct)} · Tus pruebas: <strong>${session.limitedOpeningHits} de ${session.handsDealt}</strong></div>
      </article>
    </section>

    ${renderKeyResultsSection(simState, deckSignature)}

    <section class="sim-turn-strip" aria-label="Progresión táctica por turno">
      ${turnTable
        .map((col) => {
          const spec = buildTurnCardSpec(col, totals.limitedEngine > 0, turnOrder);
          const barWidth = Math.max(0, Math.min(100, Number(spec.primaryVal || 0))).toFixed(1);
          return `
          <div class="sim-turn-col ${col.turn === handState.currentTurn ? "is-active" : ""}">
            <div class="sim-turn-head-row">
              <span class="sim-turn-col-head">${escapeHtml(col.label)}</span>
              <span class="sim-turn-goal-pill">${escapeHtml(spec.goal)}</span>
            </div>
            <div class="sim-turn-primary">
              <span>${escapeHtml(spec.primaryLabel)}</span>
              <span class="sim-turn-primary-val">${fmtPctPair(spec.primaryVal)}</span>
            </div>
            <div class="sim-turn-bar-track" aria-hidden="true">
              <div class="sim-turn-bar-fill ${spec.barClass}" style="width:${barWidth}%"></div>
            </div>
            <div class="sim-turn-secondary">
              <span>${escapeHtml(spec.sec1Label)} <b>${Math.round(spec.sec1Val)}%</b> <em class="sim-exact">(${spec.sec1Val.toFixed(1)}%)</em></span>
              <span>${escapeHtml(spec.sec2Label)} <b>${Math.round(spec.sec2Val)}%</b> <em class="sim-exact">(${spec.sec2Val.toFixed(1)}%)</em></span>
            </div>
          </div>`;
        })
        .join("")}
    </section>

    <section class="sim-table-stage">
      <div class="sim-stage-topbar">
        <div class="sim-stage-legend">
          <span class="sim-search-badge is-legend" aria-hidden="true">🔍</span>
          <span>Búsqueda/robo</span>
          ${keyTargets.length > 0 ? `<span class="sim-key-badge is-legend" aria-hidden="true">🎯</span><span>Pieza clave</span>` : ""}
          ${mulliganSet.size > 0 ? `<span class="sim-mulligan-badge is-legend" aria-hidden="true">★</span><span>Mulligan</span>` : ""}
        </div>
        <div class="sim-live-status is-${status.statusTone}">${escapeHtml(status.statusText)}</div>
      </div>

      ${renderResolutionTray(handState)}
      ${renderCardActionBar(selectedCard, handState, turnOrder)}

      <div
        class="sim-hand-fan ${freshDeal ? "is-fresh-deal" : ""} ${count > 7 ? "is-expanded-hand" : ""}"
        data-deal-id="${handState.dealId}"
      >
        ${cardsHtml}
      </div>

      <div class="sim-stage-footer">
        <div class="sim-deck-zones-row">
          <div class="sim-deck-counter-wrap">
            <div class="sim-deck-back"><img src="/img/card-back-hocg.png" alt="Dorso Hololive OCG" /></div>
            <div class="sim-deck-counter-text">
              <strong>Mazo: ${handState.deckRemaining.length}</strong>
              <span>${escapeHtml(handState.lastLog || getTurnGuideText(handState, turnOrder))}</span>
            </div>
          </div>

          <button
            id="sim-toggle-used-btn"
            class="sim-used-zone-btn ${simState.usedExpanded ? "is-open" : ""} ${used.length > 0 ? "has-cards" : ""}"
            type="button"
            aria-expanded="${simState.usedExpanded ? "true" : "false"}"
          >
            <span class="sim-used-zone-icon" aria-hidden="true">📋</span>
            <span class="sim-used-zone-text">
              <strong>Usadas / En mesa</strong>
              <span>${simState.usedExpanded ? "Ocultar cartas ▴" : "Desplegar zona ▾"}</span>
            </span>
            <span class="sim-used-zone-count">${used.length}</span>
          </button>
        </div>

        <div class="sim-controls-stack">
          <div class="sim-actions-row">
            ${primaryActionsHtml}
            <button id="sim-new-hand-btn" class="sim-btn-newhand" type="button" ${pendingLock ? "disabled" : ""}>↻ Nueva mano</button>
          </div>
          <span class="sim-shortcuts-hint hide-sm">Atajos: M Mulligan · K Conservar · D / Espacio Robar turno · Z Deshacer · N Nueva mano</span>
        </div>
      </div>

      ${
        simState.usedExpanded
          ? `<div class="sim-used-drawer">
              <div class="sim-used-drawer-head">
                <strong>Usadas / En mesa (${used.length})</strong>
                <span class="muted-text">Las Debuts y 1sts aquí cuentan para tu mesa y curva de Bloom.</span>
              </div>
              ${
                used.length === 0
                  ? `<p class="muted-text" style="margin:4px 0 0;">Aún no has bajado ni resuelto cartas en esta mano.</p>`
                  : `<div class="sim-used-strip">
                      ${used
                        .map(
                          (u) => `
                          <button type="button" class="sim-used-thumb" data-sim-card-zoom="${Number(u.productId)}" title="${escapeHtml(u.name)} (${u.zoneDest === "stage" ? "Mesa/Stage" : "Usada"})">
                            ${
                              u.imageUrl
                                ? `<img src="${escapeHtml(u.imageUrl)}" alt="${escapeHtml(u.name)}" />`
                                : `<span>${escapeHtml(u.name)}</span>`
                            }
                            <span class="sim-used-tag is-${u.zoneDest === "stage" ? "stage" : "used"}">${u.zoneDest === "stage" ? "Mesa" : "Usada"}</span>
                          </button>`
                        )
                        .join("")}
                    </div>`
              }
            </div>`
          : ""
      }
    </section>`;
}
