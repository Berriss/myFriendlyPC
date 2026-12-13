import { apiFetch, showSnackbar } from "../../core/api.js";
import { actions } from "../../core/actions.js";
import { escapeHtml } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import { renderSimulatorBoard } from "./board-ui.js";
import {
  analyzeDeckProbabilities,
  applyInteractiveMulligan,
  createInteractiveHand,
  drawInteractiveTurn,
  evaluateCurrentHandStatus,
  expandMainDeckCards,
  keepInteractiveHand,
} from "./engine.js";

let simulatorEventsBound = false;

function getPresetOriginLabel(preset) {
  const tier = String(preset?.tier || "A");
  const type = String(preset?.presetType || "recommended").toLowerCase() === "trial" ? "Trial" : "Recomendado";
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

async function activateDeckInSimulator(deckOrRef, mode = "user") {
  const resolvedMode = mode === "preset" ? "preset" : "user";
  state.simulator.isLoading = true;
  renderSimulator();

  try {
    const fullDeck = await resolveFullDeck(deckOrRef, resolvedMode);
    const expanded = expandMainDeckCards(fullDeck);
    state.simulator.deck = fullDeck;
    state.simulator.deckMode = resolvedMode;
    state.simulator.expandedCards = expanded;
    resetSimulatorSession();

    if (expanded.length >= 7) {
      state.simulator.analysis = analyzeDeckProbabilities(expanded, { iterations: 15000 });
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

  if (!state.simulator.deck) {
    const preferredUser =
      (state.decks || []).find((d) => Number(d.mainCount || 0) >= 7) ||
      (state.decks || [])[0];
    if (preferredUser) {
      await activateDeckInSimulator(preferredUser, "user");
      return;
    }
  }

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

  const { sourceFilter, q } = state.simulator.picker;
  const query = String(q || "").trim().toLowerCase();
  const matches = (entry) => {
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
  state.simulator.picker.q = "";

  const searchEl = document.getElementById("sim-picker-search");
  if (searchEl) searchEl.value = "";

  document.querySelectorAll("#sim-picker-source-tabs [data-sim-source]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-sim-source") === "all");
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
  if (!hs || hs.phase !== "mulligan_decision") return;
  state.simulator.handState = applyInteractiveMulligan(hs);
  finalizeOpeningIfReady();
  renderSimulator();
}

function handleActionKeep() {
  const hs = state.simulator.handState;
  if (!hs || hs.phase !== "mulligan_decision" || hs.mustMulligan) return;
  state.simulator.handState = keepInteractiveHand(hs);
  finalizeOpeningIfReady();
  renderSimulator();
}

function handleActionDrawTurn() {
  const hs = state.simulator.handState;
  if (!hs) return;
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

function handleActionNewHand() {
  if (!state.simulator.deck || (state.simulator.expandedCards?.length || 0) < 7) return;
  dealNewInteractiveHand();
  renderSimulator();
}

function handleActionResetSession() {
  if (!state.simulator.deck || (state.simulator.expandedCards?.length || 0) < 7) return;
  resetSimulatorSession();
  dealNewInteractiveHand();
  renderSimulator();
}

export function bindSimulatorEvents() {
  if (simulatorEventsBound) return;
  simulatorEventsBound = true;

  const root = document.getElementById("simulator-root");
  root?.addEventListener("click", (e) => {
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
    if (e.target.closest("#sim-new-hand-btn")) {
      handleActionNewHand();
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

  document.getElementById("sim-picker-list")?.addEventListener("click", async (e) => {
    const row = e.target.closest("[data-sim-pick-id]");
    if (!row) return;
    const mode = row.getAttribute("data-sim-pick-mode") === "preset" ? "preset" : "user";
    const id = row.getAttribute("data-sim-pick-id") || "";
    if (!id) return;
    closeSimulatorDeckPicker();
    await activateDeckInSimulator({ id }, mode);
  });

  // Desktop keyboard shortcuts when Simulador is active
  document.addEventListener("keydown", (e) => {
    if (state.activeView !== "simulator") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const tag = document.activeElement?.tagName || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) {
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
    if (key === "m" && hs.phase === "mulligan_decision") {
      e.preventDefault();
      handleActionMulligan();
    } else if (key === "k" && hs.phase === "mulligan_decision" && !hs.mustMulligan) {
      e.preventDefault();
      handleActionKeep();
    } else if (
      (key === "d" || (e.code === "Space" && tag !== "BUTTON")) &&
      hs.phase !== "mulligan_decision" &&
      hs.currentTurn < hs.maxTurns &&
      (hs.deckRemaining?.length || 0) > 0
    ) {
      e.preventDefault();
      handleActionDrawTurn();
    } else if (key === "n") {
      e.preventDefault();
      handleActionNewHand();
    }
  });
}
