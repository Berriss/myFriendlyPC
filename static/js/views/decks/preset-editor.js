import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml, fmtMoney } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { state } from "../../core/state.js";
import { evaluateDeckRules } from "./rules.js";

let editorEventsBound = false;
let editorCallbacks = {};

let draft = {
  id: null,
  oshiProductId: null,
  oshiCard: null,
  cards: [],
};

function renderPresetRecipeSummary() {
  const host = document.getElementById("preset-editor-recipe-summary");
  if (!host) return;

  const hasCards = Boolean(draft.oshiProductId || (draft.cards && draft.cards.length));
  if (!hasCards) {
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
    </div>`;

  document.getElementById("preset-clear-recipe-btn")?.addEventListener("click", () => {
    draft.oshiProductId = null;
    draft.oshiCard = null;
    draft.cards = [];
    renderPresetRecipeSummary();
  });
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

export function closeDeckPresetEditor() {
  document.getElementById("deck-preset-editor-modal")?.classList.add("hidden");
}

export function openDeckPresetEditor(existingPreset = null) {
  if (!hasPermission("decks:manage_presets")) {
    showSnackbar("Acceso restringido: solo el administrador puede gestionar mazos recomendados.");
    return;
  }

  draft = {
    id: existingPreset?.id ?? null,
    oshiProductId: existingPreset?.oshiProductId ? Number(existingPreset.oshiProductId) : null,
    oshiCard: existingPreset?.oshiCard ? { ...existingPreset.oshiCard } : null,
    cards: Array.isArray(existingPreset?.cards)
      ? existingPreset.cards.map((c) => ({ ...c }))
      : [],
  };

  const titleEl = document.getElementById("preset-editor-modal-title");
  if (titleEl) {
    titleEl.textContent = draft.id
      ? "Editar Mazo Trial / Recomendado"
      : "Publicar Mazo Trial / Recomendado";
  }

  populateMyDecksSelector();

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
  setVal("preset-summary-input", existingPreset?.summary || "");
  setVal("preset-mulligan-input", existingPreset?.mulligan || "");
  setVal("preset-gameplan-input", existingPreset?.gameplan || "");
  setVal("preset-upgrades-input", existingPreset?.upgrades || "");
  setDecklogStatus("");

  const isCloudNoProxy = Boolean(
    window.HololiveCloudBackend?.isCloudMode() && !window.HOLOLIVE_DECKLOG_PROXY_URL
  );
  const cloudHintEl = document.getElementById("preset-decklog-cloud-hint");
  if (cloudHintEl) {
    cloudHintEl.classList.toggle("hidden", !isCloudNoProxy);
  }

  renderPresetRecipeSummary();
  document.getElementById("deck-preset-editor-modal")?.classList.remove("hidden");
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
    draft.oshiProductId = detail.oshiProductId ? Number(detail.oshiProductId) : null;
    draft.oshiCard = detail.oshiCard ? { ...detail.oshiCard } : null;
    draft.cards = (detail.cards || []).map((c) => ({ ...c }));

    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && detail.name) {
      nameEl.value = detail.name;
    }
    const sumEl = document.getElementById("preset-summary-input");
    if (sumEl && !sumEl.value.trim() && detail.description) {
      sumEl.value = String(detail.description).slice(0, 300);
    }
    renderPresetRecipeSummary();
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
    const res = await apiFetch("/api/import/decklog", {
      method: "POST",
      body: JSON.stringify({ codeOrUrl: rawInput, region }),
    });

    draft.oshiProductId = res.oshiCard ? Number(res.oshiCard.productId) : null;
    draft.oshiCard = res.oshiCard ? { ...res.oshiCard } : null;
    draft.cards = (res.cards || []).map((c) => ({ ...c }));

    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && res.title) {
      nameEl.value = String(res.title).slice(0, 120);
    }
    const codeEl = document.getElementById("preset-decklog-code-input");
    if (codeEl && res.code) codeEl.value = res.code;
    const regEl = document.getElementById("preset-decklog-region-input");
    if (regEl && res.region) regEl.value = res.region;

    renderPresetRecipeSummary();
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
    draft.oshiProductId = parsed.oshiCard ? Number(parsed.oshiCard.productId) : null;
    draft.oshiCard = parsed.oshiCard ? { ...parsed.oshiCard } : null;
    draft.cards = parsed.cards || [];

    const nameEl = document.getElementById("preset-name-input");
    if (nameEl && !nameEl.value.trim() && parsed.name && parsed.name !== "Mazo importado") {
      nameEl.value = parsed.name;
    }
    renderPresetRecipeSummary();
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
    summary: (document.getElementById("preset-summary-input")?.value || "").trim().slice(0, 300),
    mulligan: (document.getElementById("preset-mulligan-input")?.value || "").trim().slice(0, 800),
    gameplan: (document.getElementById("preset-gameplan-input")?.value || "").trim().slice(0, 2000),
    upgrades: (document.getElementById("preset-upgrades-input")?.value || "").trim().slice(0, 1000),
    cards: (draft.cards || []).map((c) => ({
      productId: Number(c.productId),
      cardNumber: String(c.cardNumber || ""),
      zone: c.zone === "cheer" ? "cheer" : "main",
      quantity: Math.max(1, Math.min(50, Number(c.quantity || 1))),
    })),
  };

  const saveBtn = document.getElementById("preset-editor-save-btn");
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = "Guardando...";
  }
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
    closeDeckPresetEditor();
    showSnackbar(
      draft.id
        ? `Mazo recomendado "${saved.name}" actualizado`
        : `Mazo recomendado "${saved.name}" publicado`
    );
    await editorCallbacks.onPresetSaved?.(saved);
  } catch (err) {
    showSnackbar(`Error guardando mazo recomendado: ${err.message}`);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Guardar Mazo Recomendado";
    }
  }
}

export function bindPresetEditorEvents(callbacks = {}) {
  editorCallbacks = callbacks;
  if (editorEventsBound) return;
  editorEventsBound = true;

  document.getElementById("preset-editor-close")?.addEventListener("click", closeDeckPresetEditor);
  document.getElementById("preset-editor-cancel-btn")?.addEventListener("click", closeDeckPresetEditor);
  document.getElementById("deck-preset-editor-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "deck-preset-editor-modal") closeDeckPresetEditor();
  });

  document.getElementById("preset-load-my-deck-btn")?.addEventListener("click", handleLoadFromMyDeck);
  document.getElementById("preset-import-decklog-btn")?.addEventListener("click", handleImportDeckLog);
  document.getElementById("preset-parse-text-btn")?.addEventListener("click", handleParseRawRecipe);
  document.getElementById("preset-editor-form")?.addEventListener("submit", handleSavePreset);
}
