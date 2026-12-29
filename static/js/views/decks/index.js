import { bindRegistration } from "./register-collection.js";
import { bindGalleryCompareEvents, openGalleryCompare } from "./gallery-compare.js";
import { bindGalleryMenus } from "./gallery-menu.js";
import { filterMyDecks } from "./gallery-rules.js";
import { renderEnBadge } from "./en-restrictions-ui.js";
import { actions } from "../../core/actions.js";
import {
  apiFetch,
  showSnackbar,
  triggerGoogleSignIn,
  updateDecksAuthStatus,
} from "../../core/api.js";
import { HIGH_RARITIES } from "../../core/constants.js";
import { downloadJsonFile, escapeHtml, fmtMoney } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { bindGalleryOrigin } from "./gallery-return.js";
import { state, runtime } from "../../core/state.js";
import {
  bindDeckPdfEvents,
} from "./deck-pdf.js";
import {
  bindDeckCompareEvents,
  renderDeckCompareView,
} from "./compare.js";
import {
  bindDeckLogImportEvents,
  resetDeckLogImportModalState,
  prefillDeckLogEnCode,
} from "./decklog-import-ui.js";
import {
  bindPresetEditorEvents,
  closeDeckPresetEditor,
  hasPresetDraft,
  openDeckPresetEditor,
  rerenderPresetEditorCurrency,
} from "./preset-editor.js";
import { bindCaptureImportEvents, resetCaptureImport } from "./capture-import-ui.js";
import { buildPresetClonePayload } from "./presets-rules.js";
import {
  bindDeckPresetsEvents,
  renderDeckPresetsView,
  setDecksGalleryTab,
  updateDeckGalleryTabCounts,
} from "./presets.js";
import {
  bindDeckPreviewEvents,
  closeDeckPreview,
  openDeckPresetPreview,
  openDeckPreview,
  renderDeckPreview,
} from "./preview.js";
import { evaluateDeckRules } from "./rules.js";
import { addMissingToWishlist } from "./wishlist.js";
import {
  bindDeckStudioEvents,
  closeDeckEditor,
  openDeckEditor,
  renderDeckBrowserGrid,
  renderDeckPanel,
  resetDeckBrowserFilters,
  resetEditingDeckHistory,
  selectOshiForDeck,
  setDeckDirty,
  setDeckMobilePane,
  setDeckRightTab,
  setDeckSubView,
  setDeckZoneTab,
  syncDeckBrowserCardsInPlace,
} from "./studio.js";

export { renderDeckPresetsView, rerenderPresetEditorCurrency };

function syncDeckOwnedInCollectionObject(deckObj, productId, nextOwned) {
  if (!deckObj) return false;
  let changed = false;
  const pidNum = Number(productId);
  if (deckObj.oshiCard && Number(deckObj.oshiCard.productId) === pidNum) {
    deckObj.oshiCard.ownedQuantity = nextOwned;
    changed = true;
  }
  for (const list of [
    deckObj.cards,
    deckObj.replacementOptions,
    deckObj.mulliganFirst,
    deckObj.mulliganSecond,
  ]) {
    for (const item of list || []) {
      if (Number(item.productId) === pidNum) {
        item.ownedQuantity = nextOwned;
        changed = true;
      }
    }
  }
  return changed;
}

export function syncEditingDeckOwnedCount(productId, nextOwned) {
  if (nextOwned === undefined || nextOwned === null) return;
  const touchedStudio = syncDeckOwnedInCollectionObject(state.editingDeck, productId, nextOwned);
  const touchedPreview = syncDeckOwnedInCollectionObject(state.previewDeck, productId, nextOwned);
  const touchedCompareA = syncDeckOwnedInCollectionObject(state.deckCompare.deckA, productId, nextOwned);
  const touchedCompareB = syncDeckOwnedInCollectionObject(state.deckCompare.deckB, productId, nextOwned);
  const touchedStudioRef = syncDeckOwnedInCollectionObject(state.deckCompare.studioRefDeck, productId, nextOwned);
  let touchedBrowser = false;
  if (state.deckBuilder.browserPage?.items) {
    for (const card of state.deckBuilder.browserPage.items) {
      if (Number(card.productId) === Number(productId)) {
        card.totalOwned = nextOwned;
        touchedBrowser = true;
      }
    }
  }
  if (state.activeView === "decks") {
    if ((touchedStudio || touchedBrowser || touchedStudioRef) && state.editingDeck && !document.getElementById("deck-builder-studio")?.classList.contains("hidden")) {
      renderDeckPanel();
      if (state.deckBuilder.browserPage) renderDeckBrowserGrid(state.deckBuilder.browserPage);
    }
    if (touchedPreview && state.previewDeck && !document.getElementById("deck-preview-view")?.classList.contains("hidden")) {
      renderDeckPreview(state.previewDeck);
    }
    if ((touchedCompareA || touchedCompareB) && !document.getElementById("deck-compare-view")?.classList.contains("hidden")) {
      renderDeckCompareView();
    }
  }
}

export async function loadDecks() {
  try {
    const decks = await apiFetch("/api/decks");
    state.decks = decks;
    const isCloud = Boolean(window.HololiveCloudBackend?.isCloudMode());
    const user = window.HololiveCloudBackend?.getCurrentUser();
    updateDecksAuthStatus(user, isCloud);
    renderDecksList(decks);
    updateDeckGalleryTabCounts();
  } catch (err) {
    showSnackbar(`Error cargando mazos: ${err.message}`);
  }
}

let presetRequest = 0;
export async function loadDeckPresets() {
  const request = ++presetRequest;
  try {
    const presets = await apiFetch("/api/deck-presets");
    if (request !== presetRequest) return;
    state.deckPresets = Array.isArray(presets) ? presets : [];
    renderDeckPresetsView();
  } catch (err) {
    if (request !== presetRequest) return;
    state.deckPresets = state.deckPresets.map(p => ({ ...p, coverageExact: false }));
    renderDeckPresetsView();
    showSnackbar(`Error cargando mazos recomendados: ${err.message}`);
  }
}

export async function refreshLocalPresetCoverage() {
  if (state.activeView !== "decks" || window.HololiveCloudBackend?.isCloudMode()) return;
  await loadDeckPresets();
  const previous = state.previewDeck;
  if (!previous || state.previewDeckMode !== "preset" || document.getElementById("deck-preview-view")?.classList.contains("hidden")) return;
  try {
    const fresh = await apiFetch(`/api/deck-presets/${encodeURIComponent(previous.id)}`);
    if (state.previewDeck !== previous) return;
    state.previewDeck = fresh;
    renderDeckPreview(fresh);
  } catch {
    if (state.previewDeck === previous) renderDeckPreview({ ...previous, coverageExact: false });
  }
}


export function handleDecksAuthRoleChanged() {
  if (!hasPermission("decks:manage_presets")) {
    closeDeckPresetEditor({ force: true, target: "gallery" });
  }
  renderDeckPresetsView();
  if (state.previewDeck && !document.getElementById("deck-preview-view")?.classList.contains("hidden")) {
    renderDeckPreview(state.previewDeck);
  }
}

export function renderDecksList(decks) {
  const host = document.getElementById("decks-grid");
  if (!host) return;
  const query = String(state.decksMineSearch || "").trim();
  const filtered = filterMyDecks(decks, query);
  const clear = document.getElementById("decks-mine-clear");
  clear.disabled = !query;
  document.getElementById("decks-mine-results").textContent = `${filtered.length} de ${decks.length} mazos`;
  if (!decks.length) {
    host.innerHTML = `
      <div class="panel-card deck-gallery-empty" style="grid-column:1/-1;">
        <p class="muted-text" style="margin:0;">Aún no tienes mazos creados. Pulsa <strong>Crear mazo desde cero</strong> o <strong>Importar mazo</strong> para comenzar a armar tu primer deck.</p>
        <div class="deck-gallery-empty-actions">
          <button id="decks-empty-browse-presets-btn" class="filled-btn" type="button">Explorar Trial &amp; Recomendados</button>
        </div>
      </div>`;
    document.getElementById("decks-empty-browse-presets-btn")?.addEventListener("click", () => {
      setDecksGalleryTab("presets");
    });
    return;
  }

  if (!filtered.length) {
    host.innerHTML = '<div class="panel-card deck-gallery-empty"><h3>Sin coincidencias</h3><p class="muted-text">Prueba otro nombre u Oshi.</p><button class="outlined-btn" id="decks-mine-empty-clear" type="button">Limpiar búsqueda</button></div>';
    document.getElementById("decks-mine-empty-clear").addEventListener("click", clearMineSearch);
    return;
  }
  host.innerHTML = filtered
    .map((d) => {
      const isComplete = Boolean(d.oshiProductId) && d.mainCount === 50 && d.cheerCount === 20;
      const cov = Math.min(100, Number(d.ownedCoveragePct || 0));
      return `
        <article class="deck-gallery-card" data-open-deck="${escapeHtml(String(d.id))}">
          <div class="deck-gallery-top">
            ${
              d.oshiImageUrl
                ? `<img class="deck-gallery-thumb" src="${escapeHtml(d.oshiImageUrl)}" alt="${escapeHtml(d.oshiName || d.name)}" loading="lazy" />`
                : `<div class="deck-gallery-thumb-placeholder">Sin Oshi</div>`
            }
            <div class="deck-gallery-info">
              <h3 class="deck-gallery-title" title="${escapeHtml(d.name)}">${escapeHtml(d.name)}</h3>
              <div class="card-sub-meta">
                <span>Oshi: ${escapeHtml(d.oshiName || "Sin elegir")}</span>
              </div>
              <div class="deck-gallery-badges">
                <span class="deck-legality-pill ${isComplete ? "legal-ok" : "legal-wip"}">
                  ${isComplete ? "Receta completa (1·50·20)" : `Receta incompleta · ${d.oshiProductId ? 1 : 0}/1 · ${d.mainCount}/50 · ${d.cheerCount}/20`}
                </span>
                ${d.oshiColor ? `<span class="attr-chip">${escapeHtml(d.oshiColor)}</span>` : ""}
              </div>
            </div>
          </div>
          ${renderEnBadge(d)}
          <div class="deck-gallery-coverage">
            <div><span>Cobertura de colección</span><strong>${cov.toFixed(0)}%</strong></div>
            <div class="md3-progress-track" role="progressbar" aria-label="Cobertura de colección" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${cov}">
              <div class="md3-progress-fill ${cov >= 100 ? "is-complete" : ""}" style="width:${cov}%"></div>
            </div>
          </div>
          <dl class="deck-gallery-metrics">
            <div><dt>Valor estimado</dt><dd>${fmtMoney(d.estimatedCostUsd)}</dd></div>
            <div><dt>Faltante estimado</dt><dd>${fmtMoney(d.missingCostUsd ?? 0)}</dd></div>
          </dl>
          ${d.updatedAt ? `<small class="muted-text">Actualizado ${escapeHtml(String(d.updatedAt).slice(0, 10))}</small>` : ""}
          <div class="deck-gallery-actions">
            <button class="deck-mini-btn deck-gallery-primary" data-deck-action="edit" data-deck-id="${escapeHtml(String(d.id))}" type="button">Editar</button>
            <button class="deck-mini-btn" data-deck-action="simulate" data-deck-id="${escapeHtml(String(d.id))}" type="button">Simular</button>
            <button class="deck-mini-btn" data-deck-action="preview" data-deck-id="${escapeHtml(String(d.id))}" type="button">Ver</button>
            <button class="deck-mini-btn deck-gallery-export-btn" data-deck-action="export-pdf" data-deck-id="${escapeHtml(String(d.id))}" type="button">📄 Exportar PDF</button>
          </div>
          <details class="deck-gallery-more"><summary aria-label="Más acciones para ${escapeHtml(d.name)}">Más acciones</summary><div class="deck-gallery-menu">
            <button class="deck-mini-btn" data-deck-action="duplicate" data-deck-id="${escapeHtml(String(d.id))}" type="button">Duplicar</button>
            <button class="deck-mini-btn" data-deck-action="copy" data-deck-id="${escapeHtml(String(d.id))}" type="button">Copiar</button>
            <button class="deck-mini-btn" data-deck-action="export-json" data-deck-id="${escapeHtml(String(d.id))}" type="button">Exportar JSON</button>
            <button class="deck-mini-btn" data-deck-action="compare" data-deck-id="${escapeHtml(String(d.id))}" type="button">Comparar con…</button>
            <hr><button class="deck-mini-btn danger" data-deck-action="delete" data-deck-id="${escapeHtml(String(d.id))}" type="button">Eliminar</button>
          </div></details>
        </article>`;
    })
    .join("");

  host.querySelectorAll("[data-open-deck]").forEach((cardEl) => {
    cardEl.addEventListener("click", (e) => {
      if (e.target.closest("[data-deck-action], .deck-gallery-more")) return;
      openDeckPreview(cardEl.getAttribute("data-open-deck"));
    });
  });

  bindGalleryMenus(host);
  host.querySelectorAll("[data-deck-action]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const deckId = btn.getAttribute("data-deck-id");
      const action = btn.getAttribute("data-deck-action");
      if (action === "preview") {
        await openDeckPreview(deckId);
      } else if (action === "edit") {
        await openDeckEditor(deckId);
      } else if (action === "simulate") {
        await actions.openSimulatorWithDeck?.({ id: deckId }, "user");
      } else if (action === "compare") {
        await openGalleryCompare(btn.closest("details").querySelector("summary"), "user", deckId);
      } else if (action === "export-pdf") {
        btn.closest("details")?.removeAttribute("open");
        try {
          const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
          actions.openDeckPdfModal?.(detail);
        } catch (err) {
          showSnackbar(`Error al exportar PDF: ${err.message}`);
        }
      } else if (action === "export-json") {
        btn.closest("details")?.removeAttribute("open");
        try {
          const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
          exportDeckAsJson(detail);
        } catch (err) {
          showSnackbar(`Error al exportar JSON: ${err.message}`);
        }
      } else if (action === "duplicate") {
        await duplicateDeckById(deckId);
      } else if (action === "copy") {
        try {
          const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
          await copyDeckTextToClipboard(detail);
        } catch (err) {
          showSnackbar(`Error al copiar mazo: ${err.message}`);
        }
      } else if (action === "delete") {
        await deleteDeckById(deckId);
        if (btn.isConnected) btn.focus({preventScroll:true});
      }
    });
  });
}

export async function saveCurrentDeck() {
  if (!state.editingDeck) return false;
  const nameInput = document.getElementById("deck-name-input");
  const name = nameInput.value.trim();
  if (!name) {
    document.getElementById("deck-stats-modal")?.classList.add("hidden");
    showSnackbar("Ingresa un nombre para el mazo");
    nameInput.focus();
    return false;
  }

  const desc = document.getElementById("deck-desc-input")?.value.trim() || "";
  const payload = {
    name,
    oshiProductId: state.editingDeck.oshiProductId ? Number(state.editingDeck.oshiProductId) : null,
    description: desc,
    cards: (state.editingDeck.cards || []).map((c) => ({
      productId: Number(c.productId),
      zone: c.zone === "cheer" ? "cheer" : "main",
      quantity: Number(c.quantity || 1),
    })),
  };

  const saveBtn = document.getElementById("save-deck-btn");
  const statsSaveBtn = document.getElementById("deck-stats-save-btn");
  if (saveBtn) saveBtn.disabled = true;
  if (statsSaveBtn) statsSaveBtn.disabled = true;
  try {
    const saved = state.editingDeck.id
      ? await apiFetch(`/api/decks/${encodeURIComponent(state.editingDeck.id)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        })
      : await apiFetch("/api/decks", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    document.getElementById("deck-stats-modal")?.classList.add("hidden");
    state.editingDeck = null;
    state.previewDeck = null;
    resetEditingDeckHistory();
    setDeckDirty(false);
    setDeckSubView("gallery");
    await loadDecks();
    window.scrollTo({ top: 0, behavior: "smooth" });
    const user = window.HololiveCloudBackend?.getCurrentUser();
    const isCloud = window.HololiveCloudBackend?.isCloudMode();
    showSnackbar(
      user && isCloud
        ? `☁ Mazo "${saved.name}" guardado en Firebase Cloud Firestore`
        : `Mazo "${saved.name}" guardado correctamente`
    );
    return true;
  } catch (err) {
    showSnackbar(`Error guardando mazo: ${err.message}`);
    return false;
  } finally {
    if (saveBtn) saveBtn.disabled = false;
    if (statsSaveBtn) statsSaveBtn.disabled = false;
  }
}

export async function duplicateDeckById(deckId) {
  try {
    const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
    const copyPayload = {
      name: `${detail.name} (Copia)`.slice(0, 120),
      oshiProductId: detail.oshiProductId || null,
      description: detail.description || "",
      cards: (detail.cards || []).map((c) => ({
        productId: c.productId,
        zone: c.zone,
        quantity: c.quantity,
      })),
    };
    const created = await apiFetch("/api/decks", {
      method: "POST",
      body: JSON.stringify(copyPayload),
    });
    await loadDecks();
    showSnackbar(`Mazo duplicado: "${created.name}"`);
  } catch (err) {
    showSnackbar(`Error duplicando mazo: ${err.message}`);
  }
}

export async function deleteDeckById(deckId) {
  const ok = window.confirm("¿Eliminar este mazo de forma permanente?");
  if (!ok) return;
  try {
    await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`, { method: "DELETE" });
    if (state.editingDeck && String(state.editingDeck.id) === String(deckId)) {
      state.editingDeck = null;
      resetEditingDeckHistory();
      setDeckDirty(false);
      setDeckSubView("gallery");
    }
    if (state.previewDeck && String(state.previewDeck.id) === String(deckId)) {
      state.previewDeck = null;
      setDeckSubView("gallery");
    }
    await loadDecks();
    showSnackbar("Mazo eliminado");
  } catch (err) {
    showSnackbar(`Error eliminando mazo: ${err.message}`);
  }
}

function getResolvedDeckMeta(deck) {
  const inStudio =
    deck === state.editingDeck &&
    !document.getElementById("deck-builder-studio")?.classList.contains("hidden");
  const name = inStudio
    ? document.getElementById("deck-name-input")?.value.trim() || deck?.name || "Hololive OCG Deck"
    : deck?.name || "Hololive OCG Deck";
  const description = inStudio
    ? document.getElementById("deck-desc-input")?.value.trim() || deck?.description || ""
    : deck?.description || "";
  return { name, description };
}

function formatDeckAsText(deck) {
  const { name } = getResolvedDeckMeta(deck);
  const lines = [`Nombre: ${name}`];
  if (deck.oshiCard) {
    lines.push(`Oshi: ${deck.oshiCard.cardNumber || deck.oshiCard.productId} ${deck.oshiCard.name}`);
  } else if (deck.oshiProductId) {
    lines.push(`Oshi: ${deck.oshiProductId}`);
  }
  lines.push("", "// Main Deck");
  for (const c of (deck.cards || []).filter((x) => x.zone !== "cheer")) {
    lines.push(`${c.quantity} ${c.cardNumber || c.productId} ${c.name || ""}`.trim());
  }
  const cheers = (deck.cards || []).filter((x) => x.zone === "cheer");
  if (cheers.length) {
    lines.push("", "// Cheer Deck");
    for (const c of cheers) {
      lines.push(`${c.quantity} ${c.cardNumber || c.productId} ${c.name || ""}`.trim());
    }
  }
  return lines.join("\n");
}

export async function copyDeckTextToClipboard(deck) {
  if (!deck) return;
  const text = formatDeckAsText(deck);
  try {
    await navigator.clipboard.writeText(text);
    showSnackbar("Lista del mazo copiada al portapapeles");
  } catch (_) {
    showSnackbar("No se pudo copiar automáticamente; usa Exportar JSON.");
  }
}

export function exportDeckAsJson(deck) {
  if (!deck) return;
  const { name, description } = getResolvedDeckMeta(deck);
  const payload = {
    version: "hocg-deck-1.0",
    name,
    oshiProductId: deck.oshiProductId || null,
    oshiCardNumber: deck.oshiCard?.cardNumber || null,
    description,
    cards: (deck.cards || []).map((c) => ({
      productId: c.productId,
      cardNumber: c.cardNumber || "",
      zone: c.zone || "main",
      quantity: c.quantity,
    })),
  };
  downloadJsonFile(`${name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "deck"}.json`, payload);
  showSnackbar("Archivo JSON del mazo descargado");
}

async function resolveCardForImport(codeOrPid) {
  const token = String(codeOrPid || "").trim();
  if (!token) return null;
  if (/^\d+$/.test(token)) {
    try {
      return await apiFetch(`/api/cards/${token}`);
    } catch (_) {}
  }
  const res = await apiFetch(`/api/cards?q=${encodeURIComponent(token)}&per_page=25`);
  const exact = (res.items || []).filter(
    (c) => String(c.cardNumber || "").toUpperCase() === token.toUpperCase()
  );
  const pool = exact.length ? exact : res.items || [];
  if (!pool.length) return null;
  // Prefer standard non-parallel printings first when multiple rarities share the same code
  return pool.find((c) => !HIGH_RARITIES.has(c.rarity)) || pool[0];
}

export async function parseRawDeckInput(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    showSnackbar("Pega una lista o carga un archivo primero");
    return null;
  }

  let parsedName = "Mazo importado";
  let parsedDesc = "";
  let oshiCard = null;
  const importedEntries = [];
  const unresolvedCodes = [];
  const cache = new Map();
  async function cachedResolve(code) {
    const key = String(code || "").trim().toUpperCase();
    if (!cache.has(key)) {
      const card = await resolveCardForImport(code);
      if (!card) unresolvedCodes.push(key);
      cache.set(key, card);
    }
    return cache.get(key);
  }

  if (trimmed.startsWith("{")) {
    const json = JSON.parse(trimmed);
    if (json.name) parsedName = String(json.name).slice(0, 120);
    if (json.description) parsedDesc = String(json.description).slice(0, 1000);
    const oshi = json.oshiProductId || json.oshiCardNumber;
    if (oshi) oshiCard = await cachedResolve(oshi);
    for (const row of json.cards || []) {
      const card = await cachedResolve(row.productId || row.cardNumber);
      if (card) {
        importedEntries.push({
          card,
          quantity: Math.max(1, Number(row.quantity || 1)),
          zone: row.zone === "cheer" || card.cardType === "Cheer" ? "cheer" : "main",
        });
      }
    }
  } else {
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("//") || line.startsWith("#")) continue;
      const nameMatch = line.match(/^Nombre\s*:\s*(.+)$/i);
      if (nameMatch) {
        parsedName = nameMatch[1].trim().slice(0, 120);
        continue;
      }
      const oshiMatch = line.match(/^Oshi\s*:\s*([A-Za-z0-9-]+|\d+)/i);
      if (oshiMatch) {
        oshiCard = await cachedResolve(oshiMatch[1]);
        continue;
      }
      const rowMatch = line.match(/^(\d+)\s*[xX×]?\s+([A-Za-z0-9-]+|\d+)/);
      if (rowMatch) {
        const qty = Math.max(1, Number(rowMatch[1]));
        const card = await cachedResolve(rowMatch[2]);
        if (card) {
          if (card.cardType === "Oshi Holomem") oshiCard = card;
          else {
            importedEntries.push({
              card,
              quantity: qty,
              zone: card.cardType === "Cheer" ? "cheer" : "main",
            });
          }
        }
      }
    }
  }

  const cards = [];
  for (const entry of importedEntries) {
    const existing = cards.find(
      (c) => Number(c.productId) === Number(entry.card.productId) && c.zone === entry.zone
    );
    if (existing) {
      existing.quantity += entry.quantity;
    } else {
      cards.push({
        productId: Number(entry.card.productId),
        zone: entry.zone,
        quantity: entry.quantity,
        ownedQuantity: entry.card.totalOwned ?? 0,
        name: entry.card.name,
        cardNumber: entry.card.cardNumber || "",
        cardType: entry.card.cardType || "",
        bloomLevel: entry.card.bloomLevel || "",
        color: entry.card.color || "",
        rarity: entry.card.rarity || "",
        effectText: entry.card.effectText || "",
        imageUrl: entry.card.imageUrl || "",
        marketPrice: entry.card.marketPrice ?? entry.card.foilMarketPrice ?? null,
      });
    }
  }

  return {
    name: parsedName,
    description: parsedDesc,
    unresolvedCodes,
    oshiCard,
    cards,
  };
}

export async function importDeckFromRawInput(rawText) {
  const parsed = await parseRawDeckInput(rawText);
  if (!parsed) return;
  await openImportedDraft(parsed);
}

async function openImportedDraft(parsed) {
  await openDeckEditor(null);
  state.editingDeck.name = parsed.name;
  state.editingDeck.description = parsed.description;
  document.getElementById("deck-name-input").value = parsed.name;
  document.getElementById("deck-desc-input").value = parsed.description;
  if (parsed.oshiCard) selectOshiForDeck(parsed.oshiCard, { recordHistory: false });
  state.editingDeck.cards = parsed.cards;
  state.editingDeck.unresolvedCodes = parsed.unresolvedCodes;

  resetEditingDeckHistory();
  setDeckDirty(true);
  setDeckRightTab("search");
  setDeckMobilePane("deck");
  setDeckZoneTab("main");
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  document.getElementById("deck-import-modal")?.classList.add("hidden");
  showSnackbar(`Mazo cargado en el editor (${parsed.cards.length} líneas). Pulsa Guardar Mazo para conservarlo.`);
}

export async function cloneDeckPresetToStudio(presetOrId) {
  try {
    const detail =
      typeof presetOrId === "object" && presetOrId && Array.isArray(presetOrId.cards)
        ? presetOrId
        : await apiFetch(`/api/deck-presets/${encodeURIComponent(presetOrId)}`);
    const cloned = buildPresetClonePayload(detail);
    if (!cloned) return;

    runtime.studioRecipe = document.getElementById("deck-preview-view").classList.contains("hidden") ? null : state.previewDeck;
    state.previewDeck = null;
    state.previewDeckMode = runtime.studioRecipe ? "preset" : "user";
    state.editingDeck = cloned;
    resetEditingDeckHistory();
    setDeckDirty(true);

    const nameEl = document.getElementById("deck-name-input");
    const descEl = document.getElementById("deck-desc-input");
    if (nameEl) nameEl.value = cloned.name;
    if (descEl) descEl.value = cloned.description;
    document.getElementById("delete-deck-btn")?.classList.add("hidden");
    document.getElementById("duplicate-deck-btn")?.classList.add("hidden");

    setDeckRightTab("search");
    setDeckSubView("studio");
    setDeckMobilePane("deck");
    resetDeckBrowserFilters({ reload: false });
    setDeckZoneTab("main");
    renderDeckPanel();
    window.scrollTo({ top: 0, behavior: "smooth" });
    showSnackbar(`Base "${detail.name}" cargada en el editor. Personaliza y pulsa Guardar Mazo.`);
  } catch (err) {
    showSnackbar(`Error cargando base recomendada: ${err.message}`);
  }
}

export async function deleteDeckPresetById(presetId) {
  if (!hasPermission("decks:manage_presets")) {
    showSnackbar("Acceso restringido: solo el administrador puede eliminar mazos recomendados.");
    return;
  }
  const ok = window.confirm("¿Eliminar este Mazo Recomendado de forma permanente?");
  if (!ok) return;
  try {
    await apiFetch(`/api/deck-presets/${encodeURIComponent(presetId)}`, { method: "DELETE" });
    if (
      state.previewDeck &&
      state.previewDeckMode === "preset" &&
      String(state.previewDeck.id) === String(presetId)
    ) {
      closeDeckPreview();
    }
    await loadDeckPresets();
    showSnackbar("Mazo recomendado eliminado");
  } catch (err) {
    showSnackbar(`Error eliminando mazo recomendado: ${err.message}`);
  }
}

export async function addMissingCardsToWishlistForDeck(deck, btnId) {
  if (!deck) return;
  const rules = evaluateDeckRules(deck);
  if (!rules.missingCards.length) {
    showSnackbar("¡Ya tienes todas las cartas de este mazo!");
    return;
  }
  const btn = document.getElementById(btnId);
  if (btn) btn.disabled = true;
  try {
    const updatedCount = await addMissingToWishlist(rules.missingCards);
    if (!updatedCount) {
      showSnackbar("Tu colección y tu Wishlist ya cubren las cartas faltantes.");
      return;
    }
    const tasks = [actions.loadKpis?.(), actions.loadEditions?.(), actions.loadCards?.()];
    if (state.activeView === "wishlist") tasks.push(actions.loadWishlist?.());
    await Promise.all(tasks);
    showSnackbar(`♥ ${updatedCount} carta(s) faltantes marcadas en tu Wishlist`);
  } catch (err) {
    showSnackbar(`Error al actualizar Wishlist: ${err.message}`);
  } finally {
    if (btn) btn.disabled = false;
    if (state.editingDeck) renderDeckPanel();
    if (state.previewDeck) renderDeckPreview(state.previewDeck);
  }
}

function clearMineSearch() {
  state.decksMineSearch = "";
  const input = document.getElementById("decks-mine-search");
  input.value = "";
  renderDecksList(state.decks);
  input.focus();
}

export function bindDecksEvents() {
  bindRegistration(syncEditingDeckOwnedCount, async previous => {
    const detail = await apiFetch(`/api/deck-presets/${encodeURIComponent(previous.id)}`);
    if (state.previewDeck !== previous || state.previewDeckMode !== "preset") return;
    state.previewDeck = detail;
    renderDeckPreview(detail);
  });
  bindGalleryCompareEvents();
  document.getElementById("decks-mine-search").addEventListener("input", event => {
    state.decksMineSearch = event.target.value;
    renderDecksList(state.decks);
  });
  document.getElementById("decks-mine-clear").addEventListener("click", clearMineSearch);
  bindDeckStudioEvents();
  bindDeckPreviewEvents();
  bindDeckPdfEvents();
  bindDeckCompareEvents({
    onBackToPreview: (deck, mode) =>
      mode === "preset" ? openDeckPresetPreview(deck.id) : openDeckPreview(deck.id),
  });
  bindDeckPresetsEvents({
    onOpenPreview: openDeckPresetPreview,
    onCompare: (id, trigger) => openGalleryCompare(trigger, "preset", id),
    onClonePreset: cloneDeckPresetToStudio,
    onCreatePreset: () => openDeckPresetEditor(null, { returnTo: "gallery" }),
    onEditPreset: async (presetId) => {
      try {
        const detail = await apiFetch(`/api/deck-presets/${encodeURIComponent(presetId)}`);
        openDeckPresetEditor(detail, { returnTo: "gallery" });
      } catch (err) {
        showSnackbar(`Error cargando mazo recomendado: ${err.message}`);
      }
    },
    onDeletePreset: deleteDeckPresetById,
  });
  bindPresetEditorEvents({
    parseRawDeckInput,
    onPresetSaved: async (saved, returnTo) => {
      await loadDeckPresets();
      if (
        returnTo === "preview" ||
        (state.previewDeck &&
          state.previewDeckMode === "preset" &&
          String(state.previewDeck.id) === String(saved?.id))
      ) {
        await openDeckPresetPreview(saved.id);
      } else {
        setDecksGalleryTab("presets");
        setDeckSubView("gallery");
      }
    },
  });

  document.getElementById("decks-signin-btn")?.addEventListener("click", triggerGoogleSignIn);
  document.getElementById("deck-panel-signin-btn")?.addEventListener("click", triggerGoogleSignIn);

  document.getElementById("new-deck-btn")?.addEventListener("click", () => openDeckEditor(null));
  bindGalleryOrigin();
  const discard = document.getElementById("deck-discard-dialog");
  function leaveEditor(target) {
    const studio = !document.getElementById("deck-builder-studio").classList.contains("hidden");
    const leave = () => {
      if (studio) closeDeckEditor({ discard: true, target });
      else closeDeckPresetEditor({ force: true, target });
      if (target === "preview") {
        document.getElementById("close-deck-preview").focus();
      }
    };
    if (studio ? state.deckBuilder.isDirty : hasPresetDraft()) {
      discard.returnValue = "stay";
      discard.onclose = () => {
        if (discard.returnValue === "discard") leave();
      };
      discard.showModal();
    } else leave();
  }
  document.getElementById("close-deck-preview").addEventListener("click", () => {
    if (!document.getElementById("deck-preview-view").classList.contains("hidden")) closeDeckPreview();
    else if (!document.getElementById("deck-compare-view").classList.contains("hidden")) setDeckSubView("gallery");
    else leaveEditor("gallery");
  });
  document.getElementById("preset-editor-back-btn").addEventListener("click", () => leaveEditor("preview"));
  document.getElementById("studio-recipe-back").addEventListener("click", () => leaveEditor("preview"));
  document.getElementById("sim-gallery-back").addEventListener("click", () => {
    actions.switchView?.("decks", { resumeGallery: true });
    if (!document.getElementById("deck-preview-view").classList.contains("hidden")) closeDeckPreview();
    else if (!document.getElementById("deck-builder-studio").classList.contains("hidden") ||
             !document.getElementById("deck-preset-editor-view").classList.contains("hidden")) leaveEditor("gallery");
    else setDeckSubView("gallery");
  });
  document.getElementById("sim-recipe-back").addEventListener("click", () => {
    actions.switchView?.("decks", { resumeGallery: true });
    setDeckSubView("preview");
  });
  document.getElementById("preview-edit-btn")?.addEventListener("click", () => {
    if (state.previewDeck?.id && state.previewDeckMode === "user") openDeckEditor(state.previewDeck.id);
  });
  document.getElementById("preview-duplicate-btn")?.addEventListener("click", () => {
    if (state.previewDeck?.id && state.previewDeckMode === "user") duplicateDeckById(state.previewDeck.id);
  });
  document.getElementById("preview-use-base-btn")?.addEventListener("click", () => {
    if (state.previewDeck) cloneDeckPresetToStudio(state.previewDeck);
  });
  document.getElementById("preview-edit-preset-btn")?.addEventListener("click", async () => {
    if (state.previewDeck?.id && state.previewDeckMode === "preset") {
      try {
        const detail = await apiFetch(`/api/deck-presets/${encodeURIComponent(state.previewDeck.id)}`);
        openDeckPresetEditor(detail, { returnTo: "preview" });
      } catch (_) {
        openDeckPresetEditor(state.previewDeck, { returnTo: "preview" });
      }
    }
  });
  document.getElementById("preview-delete-preset-btn")?.addEventListener("click", () => {
    if (state.previewDeck?.id && state.previewDeckMode === "preset") {
      deleteDeckPresetById(state.previewDeck.id);
    }
  });
  document.getElementById("preview-copy-btn")?.addEventListener("click", () => {
    if (state.previewDeck) copyDeckTextToClipboard(state.previewDeck);
  });
  document.getElementById("preview-export-btn")?.addEventListener("click", () => {
    if (state.previewDeck) exportDeckAsJson(state.previewDeck);
  });
  document.getElementById("preview-delete-btn")?.addEventListener("click", () => {
    if (state.previewDeck?.id && state.previewDeckMode === "user") deleteDeckById(state.previewDeck.id);
  });
  document.getElementById("preview-ownership-toggle")?.addEventListener("change", (e) => {
    state.deckBuilder.previewShowOwnership = e.target.checked;
    if (state.previewDeck) renderDeckPreview(state.previewDeck);
  });
  document.getElementById("save-deck-btn")?.addEventListener("click", saveCurrentDeck);
  document.getElementById("delete-deck-btn")?.addEventListener("click", () => {
    if (state.editingDeck?.id) deleteDeckById(state.editingDeck.id);
  });
  document.getElementById("duplicate-deck-btn")?.addEventListener("click", () => {
    if (state.editingDeck?.id) duplicateDeckById(state.editingDeck.id);
  });

  document.getElementById("studio-inventory").addEventListener("click", event => {
    if (!event.target.closest("#deck-add-missing-wishlist-btn")) return;
    addMissingCardsToWishlistForDeck(state.editingDeck, "deck-add-missing-wishlist-btn");
  });
  document.getElementById("copy-deck-text-btn")?.addEventListener("click", () => {
    copyDeckTextToClipboard(state.editingDeck);
  });
  document.getElementById("export-deck-json-btn")?.addEventListener("click", () => {
    exportDeckAsJson(state.editingDeck);
  });

  document.getElementById("deck-stats-copy-btn")?.addEventListener("click", () => {
    copyDeckTextToClipboard(state.editingDeck);
  });
  document.getElementById("deck-stats-export-btn")?.addEventListener("click", () => {
    exportDeckAsJson(state.editingDeck);
  });
  document.getElementById("deck-stats-save-btn")?.addEventListener("click", async () => {
    await saveCurrentDeck();
  });

  const importModal = document.getElementById("deck-import-modal");
  const importButton = document.getElementById("open-deck-import-btn");
  // All three tabs and global Escape hide this layer. A draft hides the gallery first.
  if (importModal && importButton) {
    new MutationObserver(records => {
      // Global Escape may add "hidden" to an already hidden dialog.
      const wasVisible = records.some(record => !record.oldValue?.split(/\s+/).includes("hidden"));
      if (wasVisible && importModal.classList.contains("hidden") && importButton.getClientRects().length) {
        importButton.focus({ preventScroll: true });
      }
    }).observe(importModal, { attributeOldValue: true, attributeFilter: ["class"] });
  }
  importButton?.addEventListener("click", () => {
    const ta = document.getElementById("deck-import-text");
    if (ta) ta.value = "";
    resetDeckLogImportModalState();
    resetCaptureImport();
    document.getElementById("deck-import-modal")?.classList.remove("hidden");
    document.querySelector('[data-deck-import-tab="decklog"]')?.focus();
  });
  document.getElementById("deck-import-close")?.addEventListener("click", () => {
    document.getElementById("deck-import-modal")?.classList.add("hidden");
  });
  document.getElementById("deck-import-cancel-btn")?.addEventListener("click", () => {
    document.getElementById("deck-import-modal")?.classList.add("hidden");
  });
  document.getElementById("deck-import-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "deck-import-modal") e.target.classList.add("hidden");
  });
  document.getElementById("deck-import-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    document.getElementById("deck-import-text").value = await file.text();
    e.target.value = "";
  });
  document.getElementById("deck-import-confirm-btn")?.addEventListener("click", async () => {
    const btn = document.getElementById("deck-import-confirm-btn");
    btn.disabled = true;
    btn.textContent = "Importando...";
    try {
      await importDeckFromRawInput(document.getElementById("deck-import-text")?.value || "");
    } catch (err) {
      showSnackbar(`Error al importar mazo: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Abrir en el editor de mazos";
    }
  });

  bindDeckLogImportEvents();
  bindCaptureImportEvents({ openDraft: openImportedDraft, useDeckLogCode: prefillDeckLogEnCode });
}
