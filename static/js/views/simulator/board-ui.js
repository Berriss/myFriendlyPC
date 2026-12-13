import { escapeHtml } from "../../core/formatters.js";
import { evaluateCurrentHandStatus } from "./engine.js";

function formatBadgeText(deck, mode) {
  if (mode === "preset") {
    const tier = String(deck?.tier || "A");
    const type = String(deck?.presetType || "recommended").toLowerCase() === "trial" ? "Trial" : "Recomendado";
    return `${tier} · ${type}`;
  }
  return "Mi Mazo";
}

function getTurnGuideText(handState) {
  if (!handState) return "";
  if (handState.phase === "mulligan_decision") {
    if (handState.mustForcedMulligan) {
      const nextSize = Math.max(1, (handState.penaltyHandSize || 7) - 1);
      return `Regla oficial: tras el 1° Mulligan sigues con 0 Debut; devuelve la mano y roba ${nextSize} cartas.`;
    }
    if (handState.mustMulligan) {
      return "Apertura con 0 Debut: realiza el 1° Mulligan libre devolviendo todo y robando 7 cartas.";
    }
    return "Apertura válida: puedes usar tu 1° Mulligan libre (7 cartas) o Conservar mano para iniciar Turno 1.";
  }
  if (handState.currentTurn === 0) {
    return "Mano lista: pulsa + Robar Turno 1 (o Espacio) para ver tu robo inicial y conectar tu línea.";
  }
  if (handState.currentTurn < handState.maxTurns && (handState.deckRemaining?.length || 0) > 0) {
    return `Turno ${handState.currentTurn} en juego (${handState.hand.length} cartas vistas). Puedes avanzar hasta Turno 3.`;
  }
  return `Simulación completada hasta Turno ${handState.currentTurn} (${handState.hand.length} cartas). Prueba otra apertura con Nueva mano.`;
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
        <div class="sim-deck-back is-large" aria-hidden="true"><span>◇</span></div>
        <div>
          <span class="modal-kicker">Main Deck (50) · Mulligan Oficial · Curva T1 → T3</span>
          <h2>Simulador de Mano Inicial</h2>
          <p class="muted-text">
            Evalúa probabilidades reales e interactivas de tu mazo: apertura de 7 cartas, 1° Mulligan libre y forzado oficial, robos de Turno 1 a Turno 3 y conexión de linaje <strong>Debut → 1st → 2nd</strong>.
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
            <button id="sim-change-deck-btn" class="filled-btn" type="button">Elegir otro mazo</button>
          </div>
        </div>
      </div>
    </section>`;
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
        <p class="muted-text" style="margin:0;text-align:center;padding:24px 0;">Preparando mazo y calculando probabilidades (15.000 manos)...</p>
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
  const status = evaluateCurrentHandStatus(handState);
  const oshiImg = deck?.oshiCard?.imageUrl || deck?.oshiImageUrl || "";
  const oshiName = deck?.oshiCard?.name || deck?.oshiName || "Sin Oshi asignada";
  const badgeText = formatBadgeText(deck, deckMode);

  const pills = [
    { key: "debut", label: "Debut", inHand: status.counts.debut, total: totals.debut },
    { key: "first", label: "1st", inHand: status.counts.first, total: totals.first },
    { key: "second", label: "2nd", inHand: status.counts.second, total: totals.second },
    { key: "support", label: "Support", inHand: status.counts.support, total: totals.support },
    { key: "limited", label: "LIMITED", inHand: status.counts.limited, total: totals.limited },
  ];

  const hand = handState.hand || [];
  const count = hand.length;
  const mid = (count - 1) / 2;
  const freshDeal =
    handState.lastAction === "new_hand" ||
    handState.lastAction === "mulligan_free" ||
    handState.lastAction === "mulligan_forced";
  const justDrewTurn =
    handState.lastAction === `draw_t${handState.currentTurn}` ? handState.currentTurn : 0;

  const cardsHtml = hand
    .map((card, i) => {
      const offset = i - mid;
      const angle = offset * (count <= 7 ? 3.2 : 2.1);
      const arcY = Math.round(offset * offset * (count <= 7 ? 2.2 : 1.15));
      const isJustDrawn = justDrewTurn > 0 && card.drawnAtTurn === justDrewTurn;
      const cardClasses = [
        "sim-fan-card",
        `is-cat-${card.category}`,
        card.drawnAtTurn > 0 ? "is-turn-drawn" : "",
        isJustDrawn ? "is-just-drawn" : "",
      ]
        .filter(Boolean)
        .join(" ");

      return `
        <button
          class="${cardClasses}"
          type="button"
          data-sim-card-zoom="${card.productId}"
          style="--card-idx:${i};--card-angle:${angle.toFixed(2)}deg;--card-arc-y:${arcY}px;"
          title="${escapeHtml(card.name)}${card.cardNumber ? ` (${escapeHtml(card.cardNumber)})` : ""} — Clic para ver carta"
        >
          ${
            card.hasSearchOrDraw
              ? `<span class="sim-search-badge" title="Efecto de búsqueda o robo">🔍</span>`
              : ""
          }
          ${
            card.drawnAtTurn > 0
              ? `<span class="sim-turn-badge is-t${card.drawnAtTurn}">T${card.drawnAtTurn}</span>`
              : ""
          }
          ${
            card.imageUrl
              ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" />`
              : `<div class="sim-card-fallback"><strong>${escapeHtml(card.name)}</strong><span>${escapeHtml(card.cardNumber || card.category)}</span></div>`
          }
        </button>`;
    })
    .join("");

  let primaryActionsHtml = "";
  if (handState.phase === "mulligan_decision") {
    const mulliganLabel = handState.mustForcedMulligan
      ? `↻ Mulligan forzado a ${Math.max(1, (handState.penaltyHandSize || 7) - 1)} cartas`
      : "↻ Devolver todo y robar 7 (Mulligan)";
    primaryActionsHtml = `
      <button id="sim-mulligan-btn" class="sim-btn-mulligan" type="button">${mulliganLabel}</button>
      <button id="sim-keep-btn" class="outlined-btn sim-btn-keep" type="button" ${handState.mustMulligan ? "disabled" : ""}>Conservar mano</button>`;
  } else {
    const canDrawNext = handState.currentTurn < handState.maxTurns && (handState.deckRemaining?.length || 0) > 0;
    const drawLabel = canDrawNext
      ? `+ Robar Turno ${handState.currentTurn + 1}`
      : `✓ Turno ${handState.currentTurn} completado (${hand.length} cartas)`;
    primaryActionsHtml = `
      <button id="sim-draw-turn-btn" class="filled-btn sim-btn-turn" type="button" ${canDrawNext ? "" : "disabled"}>${drawLabel}</button>`;
  }

  root.innerHTML = `
    <section class="sim-header-card">
      <div class="sim-header-deck">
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

    <section class="sim-kpi-grid" aria-label="KPIs de probabilidad del mazo">
      <article class="sim-kpi-card is-kpi-debut">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">Debut · Apertura</span>
          <span class="sim-kpi-badge">Exacto · 7 cartas</span>
        </div>
        <div class="sim-kpi-value">${analysis.avgDebutOpening.toFixed(1)} cartas</div>
        <div class="sim-kpi-sub">≥1 Debut inicial: <strong>${analysis.openingHasDebutPct.toFixed(1)}%</strong> · ≤6 cartas: <strong>${analysis.forcedPenalty6OrLessPct.toFixed(1)}%</strong></div>
        <div class="sim-kpi-session">En tus pruebas (≤6): <strong>${session.forced6Count}</strong> de <strong>${session.handsCompleted}</strong></div>
      </article>

      <article class="sim-kpi-card is-kpi-curve">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">Curva 1st en Turno 2</span>
          <span class="sim-kpi-badge">15k manos · hOCG</span>
        </div>
        <div class="sim-kpi-value">${analysis.connect1stByT2Pct.toFixed(1)}%</div>
        <div class="sim-kpi-sub">Debut T1 → 1st T2 · Curva 2nd T3: <strong>${analysis.connect2ndByT3Pct.toFixed(1)}%</strong></div>
        <div class="sim-kpi-session">En tus pruebas (T2 / T3): <strong>${session.t2HitCount}/${session.t2Reached}</strong> · <strong>${session.t3HitCount}/${session.t3Reached}</strong></div>
      </article>

      <article class="sim-kpi-card is-kpi-limited">
        <div class="sim-kpi-head">
          <span class="sim-kpi-title">LIMITED · Apertura</span>
          <span class="sim-kpi-badge">Exacto + T1</span>
        </div>
        <div class="sim-kpi-value">${analysis.avgLimitedOpening.toFixed(1)} cartas</div>
        <div class="sim-kpi-sub">≥1 LIMITED inicial: <strong>${analysis.openingHasLimitedPct.toFixed(1)}%</strong> (en T1: <strong>${analysis.t1HasLimitedPct.toFixed(1)}%</strong>)</div>
        <div class="sim-kpi-session">En tus pruebas: <strong>${session.limitedOpeningHits}</strong> de <strong>${session.handsDealt}</strong></div>
      </article>
    </section>

    <section class="sim-turn-strip" aria-label="Progresión de probabilidades por turno">
      ${turnTable
        .map(
          (col) => `
          <div class="sim-turn-col ${col.turn === handState.currentTurn ? "is-active" : ""}">
            <div class="sim-turn-col-head">${escapeHtml(col.label)}</div>
            <div class="sim-turn-col-metrics">
              <span>Debut <b>${col.debutPct.toFixed(0)}%</b></span>
              <span>1st <b>${col.line1stPct.toFixed(1)}%</b></span>
              <span>2nd <b>${col.line2ndPct.toFixed(1)}%</b></span>
              <span>LIM <b>${col.limitedPct.toFixed(1)}%</b></span>
            </div>
          </div>`
        )
        .join("")}
    </section>

    <section class="sim-table-stage">
      <div class="sim-stage-topbar">
        <div class="sim-stage-legend">
          <span class="sim-search-badge is-legend" aria-hidden="true">🔍</span>
          <span>Cartas con efecto de búsqueda o robo</span>
        </div>
        <div class="sim-live-status is-${status.statusTone}">${escapeHtml(status.statusText)}</div>
      </div>

      <div
        class="sim-hand-fan ${freshDeal ? "is-fresh-deal" : ""} ${count > 7 ? "is-expanded-hand" : ""}"
        data-deal-id="${handState.dealId}"
      >
        ${cardsHtml}
      </div>

      <div class="sim-stage-footer">
        <div class="sim-deck-counter-wrap">
          <div class="sim-deck-back" aria-hidden="true"><span>◇</span></div>
          <div class="sim-deck-counter-text">
            <strong>Mazo: ${handState.deckRemaining.length}</strong>
            <span>${escapeHtml(getTurnGuideText(handState))}</span>
          </div>
        </div>

        <div class="sim-controls-stack">
          <div class="sim-actions-row">
            ${primaryActionsHtml}
            <button id="sim-new-hand-btn" class="sim-btn-newhand" type="button">↻ Nueva mano</button>
          </div>
          <span class="sim-shortcuts-hint hide-sm">Atajos: M Mulligan · K Conservar · D / Espacio Robar turno · N Nueva mano</span>
        </div>
      </div>
    </section>`;
}
