import { renderEnWarnings } from "./en-restrictions-ui.js";
import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml, fmtMoney } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { state } from "../../core/state.js";
import {
  bindPresetPickersEvents,
  loadPresetTechCatalog,
  reconcileMulliganSelections,
  renderPresetMulliganEditor,
  renderPresetReplacementOptions,
  rerenderPresetPickersCurrency,
  resetPresetPickersUi,
} from "./preset-pickers.js";
import { evaluateDeckRules } from "./rules.js";

const SUMMARY_MAX_LEN = 400;

let editorEventsBound = false;
let editorCallbacks = {};
let editorDirty = false;
let editorReturnTarget = "gallery";

let draft = {
  id: null,
  oshiProductId: null,
  oshiCard: null,
  cards: [],
  replacementOptions: [],
  mulliganFirst: [],
  mulliganSecond: [],
};

function updatePresetDirtyBadge() {
  const badge = document.getElementById("preset-editor-dirty-badge");
  if (!badge) return;
  badge.classList.remove("is-dirty", "is-cloud-saved");
  if (editorDirty) {
    badge.textContent = "Cambios sin guardar";
    badge.classList.add("is-dirty");
  } else if (draft.id) {
    badge.textContent = "Editando";
    badge.classList.add("is-cloud-saved");
  } else {
    badge.textContent = "Nuevo recomendado";
  }
}

function setPresetEditorDirty(dirty) {
  editorDirty = Boolean(dirty);
  updatePresetDirtyBadge();
}

function updateSummaryCounter() {
  const input = document.getElementById("preset-summary-input");
  const counter = document.getElementById("preset-summary-counter");
  if (!counter) return;
  const len = String(input?.value || "").length;
  counter.textContent = `${len} / ${SUMMARY_MAX_LEN}`;
}

function setSaveButtonsState(saving) {
  const label = saving
    ? "Guardando..."
    : draft.id
      ? "Guardar cambios"
      : "Guardar Mazo Recomendado";
  for (const id of ["preset-editor-save-btn", "preset-editor-save-top-btn"]) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.disabled = saving;
    btn.textContent = label;
  }
}

function renderPresetRecipeSummary() {
  const host = document.getElementById("preset-editor-recipe-summary");
  if (!host) return;

  const hasCards = Boolean(draft.oshiProductId || (draft.cards && draft.cards.length));
  if (!hasCards && !draft.unresolvedCodes?.length) {
    host.innerHTML = `
      <div class="preset-recipe-empty muted-text">
        Todavía no has cargado una receta. Usa <strong>Mis Mazos</strong>, importa un código de <strong>Bushiroad Deck Log</strong> o pega una lista/JSON arriba.
      </div>`;
    return;
  }

  const rules = evaluateDeckRules(draft);
  const oshiLabel = draft.oshiCard
    ? `${draft.oshiCard.name} (${draft.oshiCard.cardNumber || "Oshi"})`
    : draft.oshiProductId
      ? `Oshi #${draft.oshiProductId}`
      : "Sin Oshi";

  host.innerHTML = `
    <div class="preset-recipe-summary-box">
      <div class="preset-recipe-summary-top">
        ${
          draft.oshiCard?.imageUrl
            ? `<img class="preset-recipe-thumb" src="${escapeHtml(draft.oshiCard.imageUrl)}" alt="${escapeHtml(oshiLabel)}" />`
            : ""
        }
        <div class="preset-recipe-meta">
          <strong>Oshi: ${escapeHtml(oshiLabel)}</strong>
          <div class="preset-recipe-counts">
            <span class="deck-legality-pill ${rules.isLegal ? "legal-ok" : "legal-wip"}">
              ${rules.hasOshi ? 1 : 0}/1 Oshi · ${rules.mainCount}/50 Main · ${rules.cheerCount}/20 Cheer
            </span>
            <span>Precio estimado: <strong>${fmtMoney(rules.totalCostUsd)}</strong></span>
          </div>
          ${
            rules.violations.length
              ? `<div class="preset-recipe-warn">${escapeHtml(rules.violations[0])}</div>`
              : ""
          }
        </div>
        <button id="preset-clear-recipe-btn" class="text-btn danger" type="button">Limpiar receta</button>
      </div>
      ${renderEnWarnings(rules.enRestrictions)}
    </div>`;

  document.getElementById("preset-clear-recipe-btn")?.addEventListener("click", () => {
    applyRecipeUpdate({ oshiCard: null, cards: [] }, true);
  });
}

function applyRecipeUpdate({ oshiCard = null, cards = [], unresolvedCodes = [] } = {}, markDirty = true) {
  draft.unresolvedCodes = unresolvedCodes;
  draft.oshiProductId = oshiCard ? Number(oshiCard.productId) : null;
  draft.oshiCard = oshiCard ? { ...oshiCard } : null;
  draft.cards = Array.isArray(cards) ? cards.map((c) => ({ ...c })) : [];

  const reconciled = reconcileMulliganSelections(
    draft.cards,
    draft.mulliganFirst,
    draft.mulliganSecond
  );
  draft.mulliganFirst = reconciled.mulliganFirst;
  draft.mulliganSecond = reconciled.mulliganSecond;

  renderPresetRecipeSummary();
  renderPresetMulliganEditor(draft);
  if (markDirty) setPresetEditorDirty(true);
}

function populateMyDecksSelector() {
  const select = document.getElementById("preset-source-my-deck");
  if (!select) return;
  const decks = state.decks || [];
  if (!decks.length) {
    select.innerHTML = `<option value="">No tienes mazos guardados aún</option>`;
    return;
  }
  select.innerHTML =
    `<option value="">Selecciona uno de tus mazos...</option>` +
    decks
      .map(
        (d) =>
          `<option value="${escapeHtml(String(d.id))}">${escapeHtml(d.name)} (${d.oshiProductId ? 1 : 0}·${d.mainCount}·${d.cheerCount})</option>`
      )
      .join("");
}

function setDecklogStatus(msg = "", isError = false) {
  const el = document.getElementById("preset-decklog-status");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("hidden", !msg);
  el.classList.toggle("is-error", Boolean(isError && msg));
}

export function isPresetEditorOpen() {
  const viewEl = document.getElementById("deck-preset-editor-view");
  return Boolean(viewEl && !viewEl.classList.contains("hidden"));
}

export function rerenderPresetEditorCurrency() {
  if (!isPresetEditorOpen()) return;
  renderPresetRecipeSummary();
  rerenderPresetPickersCurrency(draft);
}

export function closeDeckPresetEditor({ force = false, target = null } = {}) {
  const isOpen = isPresetEditorOpen();
  if (!force && isOpen && editorDirty) {
    const ok = window.confirm(
      "Tienes cambios sin guardar en este mazo recomendado. ¿Salir sin guardar?"
    );
    if (!ok) return false;
  }

  editorDirty = false;
  updatePresetDirtyBadge();

  if (isOpen || target) {
    const dest =
      target ||
      (editorReturnTarget === "preview" && state.previewDeck && state.previewDeckMode === "preset"
        ? "preview"
        : "gallery");
    actions.setDeckSubView?.(dest);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  return true;
}

export function openDeckPresetEditor(existingPreset = null, { returnTo = "gallery" } = {}) {
  if (!hasPermission("decks:manage_presets")) {
    showSnackbar("Acceso restringido: solo el administrador puede gestionar mazos recomendados.");
    return;
  }

  editorReturnTarget = returnTo === "preview" ? "preview" : "gallery";

  const cards = Array.isArray(existingPreset?.cards)
    ? existingPreset.cards.map((c) => ({ ...c }))
    : [];
  const reconciledMulligan = reconcileMulliganSelections(
    cards,
    existingPreset?.mulliganFirst,
    existingPreset?.mulliganSecond
  );

  draft = {
    id: existingPreset?.id ?? null,
    oshiProductId: existingPreset?.oshiProductId ? Number(existingPreset.oshiProductId) : null,
    oshiCard: existingPreset?.oshiCard ? { ...existingPreset.oshiCard } : null,
    cards,
    replacementOptions: Array.isArray(existingPreset?.replacementOptions)
      ? existingPreset.replacementOptions.map((opt) => ({
          ...opt,
          note: String(opt?.note || ""),
        }))
      : [],
    mulliganFirst: reconciledMulligan.mulliganFirst,
    mulliganSecond: reconciledMulligan.mulliganSecond,
  };

  const titleEl = document.getElementById("preset-editor-title");
  if (titleEl) {
    titleEl.textContent = draft.id
      ? `Editar: ${existingPreset?.name || "Mazo Recomendado"}`
      : "Publicar Mazo Trial / Recomendado";
  }

  const backBtn = document.getElementById("preset-editor-back-btn");
  if (backBtn) {
    backBtn.textContent =
      editorReturnTarget === "preview" ? "← Volver al mazo" : "← Trial & Recomendados";
  }

  populateMyDecksSelector();
  resetPresetPickersUi();

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? "";
  };

  setVal("preset-name-input", existingPreset?.name || "");
  setVal("preset-type-input", existingPreset?.presetType || "recommended");
  setVal("preset-tier-input", existingPreset?.tier || "A");
  setVal("preset-difficulty-input", existingPreset?.difficulty || "Intermedio");
  setVal("preset-playstyle-input", existingPreset?.playstyle || "");
  setVal("preset-decklog-code-input", existingPreset?.decklogCode || "");
  setVal("preset-decklog-region-input", existingPreset?.decklogRegion || "en");
  setVal("preset-decklog-raw-input", existingPreset?.decklogCode || "");
  setVal("preset-raw-recipe-text", "");
  setVal("preset-summary-input", String(existingPreset?.summary || "").slice(0, SUMMARY_MAX_LEN));
  setVal("preset-mulligan-input", existingPreset?.mulligan || "");
  setVal("preset-gameplan-input", existingPreset?.gameplan || "");
  setVal("preset-upgrades-input", existingPreset?.upgrades || "");
  setDecklogStatus("");
  updateSummaryCounter();

  const cloud = Boolean(window.HololiveCloudBackend?.isCloudMode());
  document.getElementById("preset-decklog-cloud-hint")?.classList.toggle("hidden", !cloud);
  const jp = document.querySelector('#preset-decklog-region-input option[value="jp"]');
  if (jp) jp.disabled = cloud;

  setSaveButtonsState(false);
  setPresetEditorDirty(false);
  renderPresetRecipeSummary();
  renderPresetMulliganEditor(draft);
  renderPresetReplacementOptions(draft);
  actions.setDeckSubView?.("preset-editor");
  window.scrollTo({ top: 0, behavior: "smooth" });
  loadPresetTechCatalog(draft, { resetPage: true });
}

async function handleLoadFromMyDeck() {
  const select = document.getElementById("preset-source-my-deck");
  const deckId = select?.value;
  if (!deckId) {
    showSnackbar("Selecciona primero uno de tus mazos guardados.");
    return;
  }
  const btn = document.getElementById("preset-load-my-deck-btn");
  if (btn) btn.disabled = true;
  try {
    const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && detail.name) {
      nameEl.value = detail.name;
    }
    const sumEl = document.getElementById("preset-summary-input");
    if (sumEl && !sumEl.value.trim() && detail.description) {
      sumEl.value = String(detail.description).slice(0, SUMMARY_MAX_LEN);
      updateSummaryCounter();
    }
    applyRecipeUpdate(
      { oshiCard: detail.oshiCard || null, cards: detail.cards || [] },
      true
    );
    showSnackbar(`Receta cargada desde "${detail.name}"`);
  } catch (err) {
    showSnackbar(`Error cargando mazo: ${err.message}`);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleImportDeckLog() {
  const rawInput = document.getElementById("preset-decklog-raw-input")?.value.trim() || "";
  const region = document.getElementById("preset-decklog-region-input")?.value || "";
  if (!rawInput) {
    showSnackbar("Ingresa un código (ej. 3WACT) o URL de Deck Log.");
    return;
  }

  const btn = document.getElementById("preset-import-decklog-btn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Consultando...";
  }
  setDecklogStatus("Consultando Bushiroad Deck Log...");

  try {
    const editing = draft;
    const res = await apiFetch("/api/import/decklog", {
      method: "POST",
      body: JSON.stringify({ codeOrUrl: rawInput, region }),
    });
    if (draft !== editing || !hasPermission("decks:manage_presets")) return;

    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && res.title) {
      nameEl.value = String(res.title).slice(0, 120);
    }
    const codeEl = document.getElementById("preset-decklog-code-input");
    if (codeEl && res.code) codeEl.value = res.code;
    const regEl = document.getElementById("preset-decklog-region-input");
    if (regEl && res.region) regEl.value = res.region;

    applyRecipeUpdate(res);

    const unresolved = Array.isArray(res.unresolvedCodes) ? res.unresolvedCodes : [];
    if (unresolved.length) {
      setDecklogStatus(
        `Receta "${res.code}" importada, pero faltan en el catálogo local: ${unresolved.join(", ")}.`,
        true
      );
    } else {
      setDecklogStatus(
        `✓ Deck Log ${res.code} (${String(res.region || "en").toUpperCase()}) cargado correctamente.`
      );
    }
    showSnackbar(`Receta importada desde Deck Log (${res.code})`);
  } catch (err) {
    setDecklogStatus(err.message, true);
    showSnackbar(`Deck Log: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Traer receta";
    }
  }
}

async function handleParseRawRecipe() {
  const rawText = document.getElementById("preset-raw-recipe-text")?.value || "";
  if (typeof editorCallbacks.parseRawDeckInput !== "function") return;
  const btn = document.getElementById("preset-parse-text-btn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Procesando...";
  }
  try {
    const parsed = await editorCallbacks.parseRawDeckInput(rawText);
    if (!parsed) return;

    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && parsed.name && parsed.name !== "Mazo importado") {
      nameEl.value = parsed.name;
    }
    applyRecipeUpdate(parsed);
    showSnackbar(`Lista cargada (${draft.cards.length} líneas de cartas).`);
  } catch (err) {
    showSnackbar(`Error procesando lista/JSON: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Cargar lista / JSON";
    }
  }
}

async function handleSavePreset(e) {
  e.preventDefault();
  if (!hasPermission("decks:manage_presets")) {
    showSnackbar("Acceso restringido: solo el administrador puede guardar mazos recomendados.");
    return;
  }

  const name = document.getElementById("preset-name-input")?.value.trim() || "";
  if (!name) {
    showSnackbar("Ingresa un nombre para el mazo recomendado.");
    document.getElementById("preset-name-input")?.focus();
    return;
  }
  if (!draft.oshiProductId && !(draft.cards && draft.cards.length)) {
    showSnackbar("Carga una receta antes de publicar el mazo.");
    return;
  }

  const payload = {
    name: name.slice(0, 120),
    presetType: document.getElementById("preset-type-input")?.value || "recommended",
    tier: document.getElementById("preset-tier-input")?.value || "A",
    difficulty: document.getElementById("preset-difficulty-input")?.value || "Intermedio",
    playstyle: (document.getElementById("preset-playstyle-input")?.value || "").trim().slice(0, 60),
    oshiProductId: draft.oshiProductId ? Number(draft.oshiProductId) : null,
    oshiCardNumber: String(draft.oshiCard?.cardNumber || "").trim().slice(0, 32),
    decklogCode: (document.getElementById("preset-decklog-code-input")?.value || "").trim().slice(0, 32),
    decklogRegion: document.getElementById("preset-decklog-region-input")?.value || "",
    summary: (document.getElementById("preset-summary-input")?.value || "").trim().slice(0, SUMMARY_MAX_LEN),
    mulligan: (document.getElementById("preset-mulligan-input")?.value || "").trim().slice(0, 800),
    gameplan: (document.getElementById("preset-gameplan-input")?.value || "").trim().slice(0, 2000),
    upgrades: (document.getElementById("preset-upgrades-input")?.value || "").trim().slice(0, 1000),
    replacementOptions: (draft.replacementOptions || []).slice(0, 30).map((item) => ({
      productId: Number(item.productId),
      cardNumber: String(item.cardNumber || "").trim().slice(0, 32),
      note: String(item.note || "").trim().slice(0, 400),
    })),
    mulliganFirst: (draft.mulliganFirst || []).slice(0, 25).map((item) => ({
      productId: Number(item.productId),
      cardNumber: String(item.cardNumber || "").trim().slice(0, 32),
    })),
    mulliganSecond: (draft.mulliganSecond || []).slice(0, 25).map((item) => ({
      productId: Number(item.productId),
      cardNumber: String(item.cardNumber || "").trim().slice(0, 32),
    })),
    cards: (draft.cards || []).map((c) => ({
      productId: Number(c.productId),
      cardNumber: String(c.cardNumber || ""),
      zone: c.zone === "cheer" ? "cheer" : "main",
      quantity: Math.max(1, Math.min(50, Number(c.quantity || 1))),
    })),
  };

  const wasUpdate = Boolean(draft.id);
  const returnTo = editorReturnTarget;
  setSaveButtonsState(true);
  try {
    const saved = draft.id
      ? await apiFetch(`/api/deck-presets/${encodeURIComponent(draft.id)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        })
      : await apiFetch("/api/deck-presets", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    closeDeckPresetEditor({ force: true, target: returnTo });
    showSnackbar(
      wasUpdate
        ? `Mazo recomendado "${saved.name}" actualizado`
        : `Mazo recomendado "${saved.name}" publicado`
    );
    await editorCallbacks.onPresetSaved?.(saved, returnTo);
  } catch (err) {
    showSnackbar(`Error guardando mazo recomendado: ${err.message}`);
  } finally {
    setSaveButtonsState(false);
  }
}

export function bindPresetEditorEvents(callbacks = {}) {
  editorCallbacks = callbacks;
  bindPresetPickersEvents({
    getDraft: () => draft,
    onChange: () => setPresetEditorDirty(true),
  });
  if (editorEventsBound) return;
  editorEventsBound = true;

  document.getElementById("preset-editor-back-btn")?.addEventListener("click", () => {
    closeDeckPresetEditor();
  });
  document.getElementById("preset-editor-cancel-btn")?.addEventListener("click", () => {
    closeDeckPresetEditor();
  });
  document.getElementById("preset-editor-cancel-bottom-btn")?.addEventListener("click", () => {
    closeDeckPresetEditor();
  });

  document.getElementById("preset-load-my-deck-btn")?.addEventListener("click", handleLoadFromMyDeck);
  document.getElementById("preset-import-decklog-btn")?.addEventListener("click", handleImportDeckLog);
  document.getElementById("preset-parse-text-btn")?.addEventListener("click", handleParseRawRecipe);

  const formEl = document.getElementById("preset-editor-form");
  formEl?.addEventListener("submit", handleSavePreset);
  formEl?.addEventListener("input", (e) => {
    if (e.target.id === "preset-tech-search" || e.target.id === "preset-mulligan-search-input") return;
    if (e.target.id === "preset-summary-input") updateSummaryCounter();
    setPresetEditorDirty(true);
  });
  formEl?.addEventListener("change", () => {
    setPresetEditorDirty(true);
  });
}
