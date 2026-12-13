/**
 * Orquestador y eventos del módulo Simulador v2.
 * Respeta el DAG estricto de AGENTS.md sin importar vistas hermanas.
 */

import { apiFetch, showSnackbar } from "../../core/api.js";
import { actions } from "../../core/actions.js";
import { escapeHtml } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import { renderSimulatorBoard } from "./board-ui.js";
import {
  normalizeCardNumber,
  isMainDeckSimCard,
  analyzeDeckProbabilities,
  applyInteractiveMulligan,
  createInteractiveHand,
  drawInteractiveTurn,
  drawExtraInteractiveCard,
  openExtraDeckSearch,
  evaluateCurrentHandStatus,
  expandMainDeckCards,
  keepInteractiveHand,
  selectInteractiveCard,
  playCardToUsedPile,
  activateSupportFromHand,
  togglePendingCandidate,
  confirmPendingAction,
  cancelPendingAction,
  resolveReturnToBottomCard,
  undoInteractiveStep,
  canUndoInteractive,
} from "./engine.js";
import {
  buildEligibleKeyPieces,
  clearKeyPieceSensitivityCache,
} from "./key-pieces.js";

let simulatorEventsBound = false;
const cardMetaCache = new Map();

function getPresetOriginLabel(preset) {
  const tier = String(preset?.tier || "A");
  const type =
    String(preset?.presetType || "recommended").toLowerCase() === "trial"
      ? "Trial"
      : "Recomendado";
  return `${tier} · ${type}`;
}

function getQuickPickSuggestions() {
  const userDecks = (state.decks || [])
    .filter((d) => Number(d.mainCount || 0) >= 7)
    .slice(0, 2)
    .map((d) => ({ ...d, mode: "user" }));

  const presets = (state.deckPresets || [])
    .filter((p) => Number(p.mainCount || 0) >= 7)
    .slice(0, 4)
    .map((p) => ({ ...p, mode: "preset" }));

  return [...userDecks, ...presets].slice(0, 4);
}

function resetSimulatorSession() {
  state.simulator.session = {
    handsDealt: 0,
    handsCompleted: 0,
    forced6Count: 0,
    limitedOpeningHits: 0,
    t2Reached: 0,
    t2HitCount: 0,
    t3Reached: 0,
    t3HitCount: 0,
  };
}

function getDeckMulliganCardNumbers(deck, turnOrder) {
  if (!deck) return [];
  const list =
    turnOrder === "second"
      ? deck.mulliganSecond || deck.mulliganFirst || []
      : deck.mulliganFirst || deck.mulliganSecond || [];
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => normalizeCardNumber(typeof item === "string" ? item : item?.cardNumber))
    .filter(Boolean);
}

function recalculateDeckAnalysis() {
  const expanded = state.simulator.expandedCards || [];
  if (expanded.length < 7) {
    state.simulator.analysis = null;
    return;
  }
  state.simulator.analysis = analyzeDeckProbabilities(expanded, {
    turnOrder: state.simulator.turnOrder,
    simMode: state.simulator.simMode,
    mulliganCardNumbers: getDeckMulliganCardNumbers(
      state.simulator.deck,
      state.simulator.turnOrder
    ),
    keyTargets: state.simulator.keyTargets || [],
  });
}

function dealNewInteractiveHand() {
  const expanded = state.simulator.expandedCards || [];
  if (expanded.length < 7) {
    state.simulator.handState = null;
    return;
  }
  const nextHand = createInteractiveHand(expanded);
  const openingEval = evaluateCurrentHandStatus(nextHand);
  state.simulator.session.handsDealt += 1;
  const useEngineLim = (state.simulator.analysis?.totals?.limitedEngine || 0) > 0;
  if (useEngineLim ? openingEval.hasLimitedEngine : openingEval.hasLimited) {
    state.simulator.session.limitedOpeningHits += 1;
  }
  state.simulator.handState = nextHand;
}

function finalizeOpeningIfReady() {
  const hs = state.simulator.handState;
  if (!hs || hs.countedOpeningFinal) return;
  if (hs.phase === "ready_for_turns" || hs.phase === "turns") {
    hs.countedOpeningFinal = true;
    state.simulator.session.handsCompleted += 1;
    if (hs.hadForcedPenalty) {
      state.simulator.session.forced6Count += 1;
    }
  }
}

function recordTurnProgressIfReached() {
  const hs = state.simulator.handState;
  if (!hs) return;
  if (hs.currentTurn >= 2 && !hs.countedT2) {
    hs.countedT2 = true;
    state.simulator.session.t2Reached += 1;
    if (evaluateCurrentHandStatus(hs).hasConnected1st) {
      state.simulator.session.t2HitCount += 1;
    }
  }
  if (hs.currentTurn >= 3 && !hs.countedT3) {
    hs.countedT3 = true;
    state.simulator.session.t3Reached += 1;
    if (evaluateCurrentHandStatus(hs).hasConnected2nd) {
      state.simulator.session.t3HitCount += 1;
    }
  }
}

function renderSimulator() {
  renderSimulatorBoard(state.simulator, {
    quickPicks: getQuickPickSuggestions(),
  });
}

async function ensureDeckSourcesLoaded() {
  const needDecks = !Array.isArray(state.decks) || state.decks.length === 0;
  const needPresets = !Array.isArray(state.deckPresets) || state.deckPresets.length === 0;
  if (!needDecks && !needPresets) return;

  await Promise.all([
    needDecks ? actions.loadDecks?.() : Promise.resolve(),
    needPresets ? actions.loadDeckPresets?.() : Promise.resolve(),
  ]);
}

async function resolveFullDeck(deckOrRef, mode) {
  if (deckOrRef && Array.isArray(deckOrRef.cards)) {
    return deckOrRef;
  }
  const id = deckOrRef?.id;
  if (!id) throw new Error("Mazo no válido.");
  const endpoint =
    mode === "preset"
      ? `/api/deck-presets/${encodeURIComponent(id)}`
      : `/api/decks/${encodeURIComponent(id)}`;
  return apiFetch(endpoint);
}

/**
 * Enriquece `tags`, `subtype` y `specialRules` de las cartas del Main Deck desde `/api/cards/:pid`
 * (sin modificar los endpoints Rust/Firestore de `/api/decks` ni `/api/deck-presets`).
 */
async function enrichDeckCardMetadata(fullDeck) {
  const cards = Array.isArray(fullDeck?.cards) ? fullDeck.cards : [];
  if (!cards.length) return fullDeck;

  const missingPids = [];
  const seen = new Set();
  for (const item of cards) {
    if (!isMainDeckSimCard(item)) continue;
    const pid = Number(item.productId || 0);
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    if (cardMetaCache.has(pid)) continue;
    if (
      item.tags !== undefined &&
      item.subtype !== undefined &&
      item.specialRules !== undefined
    ) {
      cardMetaCache.set(pid, {
        tags: item.tags || "",
        subtype: item.subtype || "",
        specialRules: item.specialRules || "",
      });
      continue;
    }
    missingPids.push(pid);
  }

  if (missingPids.length > 0) {
    await Promise.all(
      missingPids.map(async (pid) => {
        try {
          const detail = await apiFetch(`/api/cards/${pid}`);
          if (detail) {
            cardMetaCache.set(pid, {
              tags: detail.tags || "",
              subtype: detail.subtype || "",
              specialRules: detail.specialRules || "",
            });
          }
        } catch (_) {
          // Falla silenciosa: conservamos datos base de la carta sin bloquear el simulador
        }
      })
    );
  }

  const enrichedCards = cards.map((item) => {
    const meta = cardMetaCache.get(Number(item.productId || 0));
    if (!meta) return item;
    return {
      ...item,
      tags: item.tags ?? meta.tags,
      subtype: item.subtype ?? meta.subtype,
      specialRules: item.specialRules ?? meta.specialRules,
    };
  });

  return {
    ...fullDeck,
    cards: enrichedCards,
  };
}

async function activateDeckInSimulator(deckOrRef, mode = "user") {
  const resolvedMode = mode === "preset" ? "preset" : "user";
  state.simulator.isLoading = true;
  renderSimulator();

  try {
    const rawDeck = await resolveFullDeck(deckOrRef, resolvedMode);
    const fullDeck = await enrichDeckCardMetadata(rawDeck);
    const expanded = expandMainDeckCards(fullDeck);

    clearKeyPieceSensitivityCache();
    state.simulator.deck = fullDeck;
    state.simulator.deckMode = resolvedMode;
    state.simulator.expandedCards = expanded;
    state.simulator.keyTargets = [];
    state.simulator.keyPiecesDrawerOpen = false;
    state.simulator.keyPiecesQuery = "";
    state.simulator.usedExpanded = false;
    resetSimulatorSession();

    if (expanded.length >= 7) {
      recalculateDeckAnalysis();
      dealNewInteractiveHand();
    } else {
      state.simulator.analysis = null;
      state.simulator.handState = null;
    }
  } catch (err) {
    showSnackbar(`Error al cargar el mazo en Simulador: ${err.message}`);
  } finally {
    state.simulator.isLoading = false;
    renderSimulator();
  }
}

/**
 * Vuelve a la vista inicial de bienvenida/descripción del Simulador sin cargar un mazo automáticamente.
 */
function exitSimulatorToWelcome() {
  clearKeyPieceSensitivityCache();
  state.simulator.deck = null;
  state.simulator.expandedCards = [];
  state.simulator.analysis = null;
  state.simulator.handState = null;
  state.simulator.keyTargets = [];
  state.simulator.keyPiecesDrawerOpen = false;
  state.simulator.keyPiecesQuery = "";
  state.simulator.usedExpanded = false;
  resetSimulatorSession();
  renderSimulator();
}

/**
 * Redirecciona desde Mazos o desde el selector hacia el módulo Simulador cargando el mazo elegido.
 */
export async function openSimulatorWithDeck(deckOrRef, mode = "user") {
  if (!deckOrRef) return;
  state.simulator.initialized = true;
  state.simulator.isLoading = true;
  actions.switchView?.("simulator");
  await activateDeckInSimulator(deckOrRef, mode);
}

/**
 * Inicializa la vista Simulador al navegar desde el rail lateral o barra inferior.
 * Siempre inicia en la pantalla de bienvenida/descripción salvo que ya haya un mazo activo en sesión.
 */
export async function initSimulatorView() {
  state.simulator.initialized = true;
  if (state.simulator.isLoading) {
    renderSimulator();
    return;
  }

  try {
    await ensureDeckSourcesLoaded();
  } catch (_) {}

  renderSimulator();
}

function closeSimulatorDeckPicker() {
  document.getElementById("simulator-deck-picker-modal")?.classList.add("hidden");
}

function renderPickerGroup(title, entries, mode) {
  if (!entries.length) return "";
  return `
    <div class="dcmp-picker-group">
      <div class="dcmp-picker-group-title">${escapeHtml(title)}</div>
      <div class="dcmp-picker-group-list">
        ${entries
          .map((item) => {
            const originBadge = mode === "preset" ? getPresetOriginLabel(item) : "Mi Mazo";
            const oshiText = item.oshiName || "Sin Oshi asignada";
            const hasOshi = Boolean(item.oshiProductId || item.oshiName);
            return `
              <button
                class="dcmp-picker-row"
                type="button"
                data-sim-pick-mode="${mode}"
                data-sim-pick-id="${escapeHtml(String(item.id))}"
              >
                <div class="dcmp-picker-thumb">
                  ${
                    item.oshiImageUrl
                      ? `<img src="${escapeHtml(item.oshiImageUrl)}" alt="${escapeHtml(oshiText)}" loading="lazy" />`
                      : `<span class="dcmp-thumb-fallback">★</span>`
                  }
                </div>
                <div class="dcmp-picker-main">
                  <div class="dcmp-picker-top">
                    <strong>${escapeHtml(item.name || "Mazo")}</strong>
                    <span class="dcmp-origin-pill is-${mode}">${escapeHtml(originBadge)}</span>
                  </div>
                  <div class="dcmp-picker-sub">
                    <span>${escapeHtml(oshiText)}${item.oshiColor ? ` · ${escapeHtml(item.oshiColor)}` : ""}</span>
                    <span>${hasOshi ? 1 : 0} · ${Number(item.mainCount || 0)} · ${Number(item.cheerCount || 0)}</span>
                  </div>
                </div>
              </button>`;
          })
          .join("")}
      </div>
    </div>`;
}

function renderSimulatorPickerList() {
  const listEl = document.getElementById("sim-picker-list");
  if (!listEl) return;

  const { sourceFilter, color, q } = state.simulator.picker;
  const query = String(q || "").trim().toLowerCase();
  const colorFilter = String(color || "").trim().toLowerCase();

  const matches = (entry) => {
    if (colorFilter) {
      const oshiColor = String(entry.oshiColor || "").trim().toLowerCase();
      if (!oshiColor || !oshiColor.includes(colorFilter)) return false;
    }
    if (!query) return true;
    const hay = `${entry.name || ""} ${entry.oshiName || ""} ${entry.oshiColor || ""} ${entry.tier || ""}`.toLowerCase();
    return hay.includes(query);
  };

  const users = sourceFilter === "preset" ? [] : (state.decks || []).filter(matches);
  const presets = sourceFilter === "user" ? [] : (state.deckPresets || []).filter(matches);

  if (!users.length && !presets.length) {
    listEl.innerHTML = `<div class="dcmp-picker-empty">No se encontraron mazos con ese filtro.</div>`;
    return;
  }

  listEl.innerHTML =
    renderPickerGroup("Mis Mazos", users, "user") +
    renderPickerGroup("Trial & Recomendados", presets, "preset");
}

/**
 * Abre el modal selector de mazo para el Simulador.
 */
export async function openSimulatorDeckPicker() {
  const modal = document.getElementById("simulator-deck-picker-modal");
  if (!modal) return;

  state.simulator.picker.sourceFilter = "all";
  state.simulator.picker.color = "";
  state.simulator.picker.q = "";

  const searchEl = document.getElementById("sim-picker-search");
  if (searchEl) searchEl.value = "";

  document.querySelectorAll("#sim-picker-source-tabs [data-sim-source]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-sim-source") === "all");
  });
  document.querySelectorAll("#sim-picker-color-chips [data-sim-picker-color]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-sim-picker-color") === "");
  });

  modal.classList.remove("hidden");

  const listEl = document.getElementById("sim-picker-list");
  if (listEl) listEl.innerHTML = `<div class="dcmp-picker-empty">Cargando mazos disponibles...</div>`;
  try {
    await ensureDeckSourcesLoaded();
  } catch (err) {
    showSnackbar(`Error al cargar mazos: ${err.message}`);
  }
  renderSimulatorPickerList();
  searchEl?.focus();
}

function handleActionMulligan() {
  const hs = state.simulator.handState;
  if (!hs || hs.phase !== "mulligan_decision" || hs.pendingAction) return;
  state.simulator.handState = applyInteractiveMulligan(hs);
  finalizeOpeningIfReady();
  renderSimulator();
}

function handleActionKeep() {
  const hs = state.simulator.handState;
  if (!hs || hs.phase !== "mulligan_decision" || hs.mustMulligan || hs.pendingAction) return;
  state.simulator.handState = keepInteractiveHand(hs);
  finalizeOpeningIfReady();
  renderSimulator();
}

function handleActionDrawTurn() {
  const hs = state.simulator.handState;
  if (!hs || hs.pendingAction) return;
  if (hs.phase === "mulligan_decision" && hs.mustMulligan) return;
  if (hs.currentTurn >= hs.maxTurns || !(hs.deckRemaining?.length > 0)) return;
  if (hs.phase === "mulligan_decision") {
    state.simulator.handState = keepInteractiveHand(hs);
    finalizeOpeningIfReady();
  }
  state.simulator.handState = drawInteractiveTurn(state.simulator.handState);
  recordTurnProgressIfReached();
  renderSimulator();
}

function handleActionExtraDraw() {
  const hs = state.simulator.handState;
  if (!hs || hs.pendingAction || hs.mustMulligan || !(hs.deckRemaining?.length > 0)) return;
  if (hs.phase === "mulligan_decision") {
    state.simulator.handState = keepInteractiveHand(hs);
    finalizeOpeningIfReady();
  }
  state.simulator.handState = drawExtraInteractiveCard(state.simulator.handState);
  renderSimulator();
}

function handleActionExtraSearch() {
  const hs = state.simulator.handState;
  if (!hs || hs.pendingAction || hs.mustMulligan || !(hs.deckRemaining?.length > 0)) return;
  if (hs.phase === "mulligan_decision") {
    state.simulator.handState = keepInteractiveHand(hs);
    finalizeOpeningIfReady();
  }
  state.simulator.handState = openExtraDeckSearch(state.simulator.handState);
  renderSimulator();
}

function handleActionUndo() {
  const hs = state.simulator.handState;
  if (!hs || !canUndoInteractive(hs)) return;
  state.simulator.handState = undoInteractiveStep(hs);
  renderSimulator();
}

function handleActionNewHand() {
  if (!state.simulator.deck || (state.simulator.expandedCards?.length || 0) < 7) return;
  // Registrar apertura válida vista antes de repartir una mano nueva
  const hs = state.simulator.handState;
  if (hs && !hs.countedOpeningFinal && !hs.mustMulligan) {
    hs.countedOpeningFinal = true;
    state.simulator.session.handsCompleted += 1;
    if (hs.hadForcedPenalty) {
      state.simulator.session.forced6Count += 1;
    }
  }
  dealNewInteractiveHand();
  renderSimulator();
}

function handleActionResetSession() {
  if (!state.simulator.deck || (state.simulator.expandedCards?.length || 0) < 7) return;
  resetSimulatorSession();
  dealNewInteractiveHand();
  renderSimulator();
}

function toggleKeyTargetById(targetId) {
  const id = String(targetId || "");
  if (!id) return;
  const current = [...(state.simulator.keyTargets || [])];
  const idx = current.findIndex((t) => t.id === id);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    if (current.length >= 3) {
      showSnackbar("Puedes seleccionar hasta 3 Piezas Clave a la vez.");
      return;
    }
    const { cards, groups } = buildEligibleKeyPieces(state.simulator.expandedCards || []);
    const found =
      groups.find((g) => g.id === id) ||
      cards.find((c) => c.id === id);
    if (!found) return;
    current.push({
      id: found.id,
      kind: found.kind,
      cardNumber: found.cardNumber || "",
      subtype: found.subtype || "",
      label: found.label,
    });
  }
  state.simulator.keyTargets = current;
  recalculateDeckAnalysis();
  renderSimulator();
}

function filterKeyDrawerGridInPlace(query) {
  state.simulator.keyPiecesQuery = query;
  const grid = document.querySelector("#simulator-root .sim-key-cards-grid");
  if (!grid) return;
  const { cards } = buildEligibleKeyPieces(state.simulator.expandedCards || []);
  const selectedIds = new Set((state.simulator.keyTargets || []).map((t) => t.id));
  const atLimit = selectedIds.size >= 3;
  const q = String(query || "").trim().toLowerCase();
  const filtered = q
    ? cards.filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.cardNumber.toLowerCase().includes(q)
      )
    : cards;

  grid.innerHTML = filtered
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
    .join("");
}

export function bindSimulatorEvents() {
  if (simulatorEventsBound) return;
  simulatorEventsBound = true;

  const root = document.getElementById("simulator-root");
  root?.addEventListener("input", (e) => {
    if (e.target.id === "sim-key-search-input") {
      filterKeyDrawerGridInPlace(e.target.value);
    } else if (e.target.id === "sim-res-search-input") {
      const q = String(e.target.value || "").trim().toLowerCase();
      root.querySelectorAll(".sim-resolution-tray .sim-res-group-tile").forEach((el) => {
        const hay = el.getAttribute("data-sim-res-hay") || "";
        el.classList.toggle("hidden", Boolean(q) && !hay.includes(q));
      });
    }
  });

  root?.addEventListener("click", (e) => {
    if (e.target.closest("#sim-back-home-btn")) {
      exitSimulatorToWelcome();
      return;
    }
    if (e.target.closest("#sim-open-picker-btn") || e.target.closest("#sim-change-deck-btn")) {
      openSimulatorDeckPicker();
      return;
    }
    if (e.target.closest("#sim-reset-session-btn")) {
      handleActionResetSession();
      return;
    }
    if (e.target.closest("#sim-mulligan-btn")) {
      handleActionMulligan();
      return;
    }
    if (e.target.closest("#sim-keep-btn")) {
      handleActionKeep();
      return;
    }
    if (e.target.closest("#sim-draw-turn-btn")) {
      handleActionDrawTurn();
      return;
    }
    if (e.target.closest("#sim-extra-draw-btn")) {
      handleActionExtraDraw();
      return;
    }
    if (e.target.closest("#sim-extra-search-btn")) {
      handleActionExtraSearch();
      return;
    }
    if (e.target.closest("#sim-undo-btn")) {
      handleActionUndo();
      return;
    }
    if (e.target.closest("#sim-new-hand-btn")) {
      handleActionNewHand();
      return;
    }
    if (e.target.closest("#sim-toggle-used-btn")) {
      state.simulator.usedExpanded = !state.simulator.usedExpanded;
      renderSimulator();
      return;
    }

    // Controles de turno 1°/2° y Robo natural / Con motor
    const turnOrderBtn = e.target.closest("[data-sim-turn-order]");
    if (turnOrderBtn) {
      const nextOrder = turnOrderBtn.getAttribute("data-sim-turn-order") === "second" ? "second" : "first";
      if (state.simulator.turnOrder !== nextOrder) {
        state.simulator.turnOrder = nextOrder;
        recalculateDeckAnalysis();
        renderSimulator();
      }
      return;
    }

    const simModeBtn = e.target.closest("[data-sim-mode]");
    if (simModeBtn) {
      const nextMode = simModeBtn.getAttribute("data-sim-mode") === "engine" ? "engine" : "natural";
      if (state.simulator.simMode !== nextMode) {
        state.simulator.simMode = nextMode;
        recalculateDeckAnalysis();
        renderSimulator();
      }
      return;
    }

    // Piezas clave
    if (e.target.closest("#sim-toggle-key-drawer-btn")) {
      state.simulator.keyPiecesDrawerOpen = !state.simulator.keyPiecesDrawerOpen;
      renderSimulator();
      return;
    }
    if (e.target.closest("#sim-close-key-drawer-btn")) {
      state.simulator.keyPiecesDrawerOpen = false;
      renderSimulator();
      return;
    }
    if (e.target.closest("#sim-clear-keys-btn")) {
      state.simulator.keyTargets = [];
      recalculateDeckAnalysis();
      renderSimulator();
      return;
    }
    const toggleKeyBtn = e.target.closest("[data-sim-toggle-key]") || e.target.closest("[data-sim-remove-key]");
    if (toggleKeyBtn) {
      const id =
        toggleKeyBtn.getAttribute("data-sim-toggle-key") ||
        toggleKeyBtn.getAttribute("data-sim-remove-key");
      toggleKeyTargetById(id);
      return;
    }

    // Acciones interactivas de cartas en mano y bandeja de resolución
    const returnUidBtn = e.target.closest("[data-sim-return-uid]");
    if (returnUidBtn) {
      const uid = returnUidBtn.getAttribute("data-sim-return-uid");
      state.simulator.handState = resolveReturnToBottomCard(state.simulator.handState, uid);
      renderSimulator();
      return;
    }

    const selectUidBtn = e.target.closest("[data-sim-select-uid]");
    if (selectUidBtn) {
      const uid = selectUidBtn.getAttribute("data-sim-select-uid");
      state.simulator.handState = selectInteractiveCard(state.simulator.handState, uid);
      renderSimulator();
      return;
    }
    if (e.target.closest("[data-sim-deselect-card]")) {
      state.simulator.handState = selectInteractiveCard(state.simulator.handState, null);
      renderSimulator();
      return;
    }

    const playEffectBtn = e.target.closest("[data-sim-play-effect]");
    if (playEffectBtn) {
      const uid = playEffectBtn.getAttribute("data-sim-play-effect");
      state.simulator.handState = activateSupportFromHand(
        state.simulator.handState,
        uid,
        { turnOrder: state.simulator.turnOrder }
      );
      finalizeOpeningIfReady();
      renderSimulator();
      return;
    }

    const lowerCardBtn = e.target.closest("[data-sim-lower-card]");
    if (lowerCardBtn) {
      const uid = lowerCardBtn.getAttribute("data-sim-lower-card");
      state.simulator.handState = playCardToUsedPile(state.simulator.handState, uid);
      finalizeOpeningIfReady();
      renderSimulator();
      return;
    }

    const toggleCandidateBtn = e.target.closest("[data-sim-toggle-candidate]");
    if (toggleCandidateBtn) {
      const uid = toggleCandidateBtn.getAttribute("data-sim-toggle-candidate");
      state.simulator.handState = togglePendingCandidate(state.simulator.handState, uid);
      renderSimulator();
      return;
    }

    if (e.target.closest("#sim-confirm-pending-btn")) {
      state.simulator.handState = confirmPendingAction(state.simulator.handState);
      renderSimulator();
      return;
    }
    if (e.target.closest("#sim-skip-pending-btn")) {
      const hs = state.simulator.handState;
      if (hs?.pendingAction) {
        const emptyBuckets = {};
        for (const bId of Object.keys(hs.pendingAction.selectedByBucket || {})) {
          emptyBuckets[bId] = [];
        }
        state.simulator.handState = confirmPendingAction({
          ...hs,
          pendingAction: {
            ...hs.pendingAction,
            selectedByBucket: emptyBuckets,
          },
        });
        renderSimulator();
      }
      return;
    }
    if (e.target.closest("#sim-cancel-pending-btn")) {
      state.simulator.handState = cancelPendingAction(state.simulator.handState);
      renderSimulator();
      return;
    }

    const quickBtn = e.target.closest("[data-sim-quick-pick-id]");
    if (quickBtn) {
      const mode = quickBtn.getAttribute("data-sim-quick-pick-mode") === "preset" ? "preset" : "user";
      const id = quickBtn.getAttribute("data-sim-quick-pick-id") || "";
      if (id) activateDeckInSimulator({ id }, mode);
      return;
    }

    const cardEl = e.target.closest("[data-sim-card-zoom]");
    if (cardEl) {
      const pid = Number(cardEl.getAttribute("data-sim-card-zoom"));
      if (pid > 0) actions.openCardModal?.(pid);
    }
  });

  // Picker modal events
  document.getElementById("sim-picker-close")?.addEventListener("click", closeSimulatorDeckPicker);
  document.getElementById("sim-picker-cancel")?.addEventListener("click", closeSimulatorDeckPicker);
  document.getElementById("simulator-deck-picker-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "simulator-deck-picker-modal") closeSimulatorDeckPicker();
  });

  document.getElementById("sim-picker-search")?.addEventListener("input", (e) => {
    state.simulator.picker.q = e.target.value;
    renderSimulatorPickerList();
  });

  document.getElementById("sim-picker-source-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sim-source]");
    if (!btn) return;
    const src = btn.getAttribute("data-sim-source") || "all";
    state.simulator.picker.sourceFilter = src;
    document.querySelectorAll("#sim-picker-source-tabs [data-sim-source]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-sim-source") === src);
    });
    renderSimulatorPickerList();
  });

  document.getElementById("sim-picker-color-chips")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sim-picker-color]");
    if (!btn) return;
    const col = btn.getAttribute("data-sim-picker-color") || "";
    state.simulator.picker.color = col;
    document.querySelectorAll("#sim-picker-color-chips [data-sim-picker-color]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-sim-picker-color") === col);
    });
    renderSimulatorPickerList();
  });

  document.getElementById("sim-picker-list")?.addEventListener("click", async (e) => {
    const row = e.target.closest("[data-sim-pick-id]");
    if (!row) return;
    const mode = row.getAttribute("data-sim-pick-mode") === "preset" ? "preset" : "user";
    const id = row.getAttribute("data-sim-pick-id") || "";
    if (!id) return;
    closeSimulatorDeckPicker();
    await activateDeckInSimulator({ id }, mode);
  });

  // Atajos de teclado Desktop cuando el Simulador está activo
  document.addEventListener("keydown", (e) => {
    if (state.activeView !== "simulator") return;

    const tag = document.activeElement?.tagName || "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      document.activeElement?.isContentEditable
    ) {
      return;
    }

    const anyModalOpen = [
      "card-modal-backdrop",
      "simulator-deck-picker-modal",
      "exchange-rate-modal",
      "shutdown-modal",
      "signout-modal",
    ].some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
    if (anyModalOpen) return;

    const hs = state.simulator.handState;
    if (!hs) return;

    const key = String(e.key || "").toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === "z") {
      if (canUndoInteractive(hs)) {
        e.preventDefault();
        handleActionUndo();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (key === "z" && canUndoInteractive(hs)) {
      e.preventDefault();
      handleActionUndo();
    } else if (key === "m" && hs.phase === "mulligan_decision" && !hs.pendingAction) {
      e.preventDefault();
      handleActionMulligan();
    } else if (
      key === "k" &&
      hs.phase === "mulligan_decision" &&
      !hs.mustMulligan &&
      !hs.pendingAction
    ) {
      e.preventDefault();
      handleActionKeep();
    } else if (
      (key === "d" || (e.code === "Space" && tag !== "BUTTON")) &&
      !hs.pendingAction &&
      !(hs.phase === "mulligan_decision" && hs.mustMulligan) &&
      hs.currentTurn < hs.maxTurns &&
      (hs.deckRemaining?.length || 0) > 0
    ) {
      e.preventDefault();
      handleActionDrawTurn();
    } else if (key === "n" && !hs.pendingAction) {
      e.preventDefault();
      handleActionNewHand();
    }
  });
}
