import { apiFetch, showSnackbar } from "../../core/api.js";
import { actions } from "../../core/actions.js";
import { escapeHtml, fmtMoney, wishHeartSvg } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import { getPresetTypeLabel } from "./presets-rules.js";
import { addMissingToWishlist } from "./wishlist.js";
import {
  buildCompareCandidates,
  computeDeckDiff,
  extractDeckPrimaryColors,
} from "./compare-rules.js";

let compareEventsBound = false;
let backToPreviewHandler = null;
let lastCompareDiff = null;
let galleryReturn = null;

function getDeckModeLabel(deck, mode) {
  if (mode === "preset") {
    const tier = String(deck?.tier || "A");
    return `${tier} · ${getPresetTypeLabel(deck?.presetType)}`;
  }
  return "Mi Mazo";
}

function formatDeckCountsSummary(rules) {
  return `Oshi ${rules.hasOshi ? 1 : 0} · Main ${rules.mainCount} · Cheer ${rules.cheerCount}`;
}

function formatSignedMoneyDelta(deltaUsd) {
  const absFormatted = fmtMoney(Math.abs(deltaUsd));
  if (Math.abs(deltaUsd) < 0.005) return "Sin diferencia";
  return deltaUsd > 0 ? `+${absFormatted}` : `−${absFormatted}`;
}

function getCompareZoneLabel(zone) {
  return zone === "cheer" ? "Cheer" : "Main";
}

function renderCompareDeckHeaderCard(deck, mode, roleLabel, rules) {
  const oshi = deck?.oshiCard || null;
  const oshiPid = Number(oshi?.productId || deck?.oshiProductId || 0);
  const imgUrl = oshi?.imageUrl || deck?.oshiImageUrl || "";
  const badgeClass = mode === "preset" ? "is-preset" : "is-user";

  return `
    <article class="dcmp-deck-card ${badgeClass}">
      <div class="dcmp-deck-card-thumb" ${oshiPid > 0 ? `data-compare-zoom="${oshiPid}"` : ""} title="${escapeHtml(oshi?.name || deck?.oshiName || "Oshi")}">
        ${
          imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(oshi?.name || deck?.name || "")}" />`
            : `<div class="dcmp-thumb-fallback">★</div>`
        }
      </div>
      <div class="dcmp-deck-card-info">
        <div class="dcmp-deck-card-meta-row">
          <span class="dcmp-role-pill">${escapeHtml(roleLabel)}</span>
          <span class="dcmp-origin-pill ${badgeClass}">${escapeHtml(getDeckModeLabel(deck, mode))}</span>
        </div>
        <h3 title="${escapeHtml(deck?.name || "")}">${escapeHtml(deck?.name || "Sin nombre")}</h3>
        <div class="dcmp-deck-card-stats">
          <span>${escapeHtml(formatDeckCountsSummary(rules))}</span>
          <strong>${escapeHtml(fmtMoney(rules.totalCostUsd))}</strong>
        </div>
      </div>
    </article>`;
}

function renderCompareTile(item, kind, showOwnership) {
  const card =
    kind === "removed" || kind === "same"
      ? item.cardA || item.cardB || item.displayCard || {}
      : item.cardB || item.cardA || item.displayCard || {};
  const pid = Number(card.productId || 0);
  const name = card.name || item.cardNumber || "Carta";
  const cn = item.cardNumber || card.cardNumber || "";
  const zoneLabel = getCompareZoneLabel(item.zone);
  const deltaText =
    kind === "removed"
      ? `${item.qtyA} → ${item.qtyB} (${item.delta})`
      : kind === "added"
        ? `${item.qtyA} → ${item.qtyB} (+${item.delta})`
        : `×${item.qtyA}`;

  let ownershipHtml = "";
  if (showOwnership) {
    const owned = Number(item.ownedQuantity || 0);
    if (kind === "added") {
      const missing = Math.max(0, Number(item.qtyB || 0) - owned);
      ownershipHtml =
        missing === 0
          ? `<span class="dcmp-owned-pill is-ok">✓ Tienes ${owned}/${item.qtyB}</span>`
          : `<span class="dcmp-owned-pill is-missing">Faltan ${missing} (${owned}/${item.qtyB})</span>`;
    } else {
      ownershipHtml = `<span class="dcmp-owned-pill ${owned >= item.qtyA ? "is-ok" : ""}">Tienes ${owned}</span>`;
    }
  }

  return `
    <article class="dcmp-tile is-${kind}">
      <div class="dcmp-tile-art" ${pid > 0 ? `data-compare-zoom="${pid}"` : ""} title="Ver detalle de ${escapeHtml(name)}">
        ${
          card.imageUrl
            ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(name)}" loading="lazy" />`
            : `<div class="dcmp-thumb-fallback">${escapeHtml(cn || "?")}</div>`
        }
        <span class="dcmp-diff-badge is-${kind}">${escapeHtml(deltaText)}</span>
      </div>
      <div class="dcmp-tile-meta">
        <strong class="dcmp-tile-name" ${pid > 0 ? `data-compare-zoom="${pid}"` : ""} title="${escapeHtml(name)}">${escapeHtml(name)}</strong>
        <div class="dcmp-tile-sub">
          <span>${escapeHtml(cn || zoneLabel)}</span>
          <span>${escapeHtml(zoneLabel)}</span>
        </div>
        ${ownershipHtml}
      </div>
    </article>`;
}

function renderOshiComparisonSection(oshiDiff, showUnchanged) {
  const samePrinting = Number(oshiDiff.oshiA?.productId || 0) === Number(oshiDiff.oshiB?.productId || 0);
  if (oshiDiff.same && samePrinting && !showUnchanged) return "";
  const renderSingleOshi = (card, sideLabel) => {
    if (!card) {
      return `
        <div class="dcmp-oshi-slot is-empty">
          <span class="dcmp-oshi-side-label">${escapeHtml(sideLabel)}</span>
          <span class="muted-text">Sin Oshi</span>
        </div>`;
    }
    const pid = Number(card.productId || 0);
    return `
      <div class="dcmp-oshi-slot" ${pid > 0 ? `data-compare-zoom="${pid}"` : ""}>
        <span class="dcmp-oshi-side-label">${escapeHtml(sideLabel)}</span>
        ${
          card.imageUrl
            ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name || "Oshi")}" />`
            : `<div class="dcmp-thumb-fallback">★</div>`
        }
        <div class="dcmp-oshi-slot-text">
          <strong>${escapeHtml(card.name || "Oshi")}</strong>
          <span>${escapeHtml(card.cardNumber || "")}${card.color ? ` · ${escapeHtml(card.color)}` : ""}${pid > 0 ? ` · #${pid}` : ""}</span>
        </div>
      </div>`;
  };

  return `
    <section class="dcmp-section">
      <div class="dcmp-section-head">
        <h4>Oshi Holomem</h4>
        <span class="dcmp-section-pill ${oshiDiff.same ? "is-same" : "is-diff"}">
          ${oshiDiff.same ? (samePrinting ? "= Misma Oshi" : "⇄ Impresión de Oshi diferente") : "⇄ Oshi diferente"}
        </span>
      </div>
      <div class="dcmp-oshi-pair ${oshiDiff.same ? "is-same" : ""}">
        ${renderSingleOshi(oshiDiff.oshiA, "Mazo A")}
        <div class="dcmp-oshi-arrow" aria-hidden="true">${oshiDiff.same ? "=" : "→"}</div>
        ${renderSingleOshi(oshiDiff.oshiB, "Mazo B")}
      </div>
    </section>`;
}

function printingCounts(entries) {
  const quantities = new Map();
  for (const entry of entries) {
    const id = Number(entry.productId);
    if (id > 0) quantities.set(id, (quantities.get(id) || 0) + Number(entry.quantity));
  }
  return quantities;
}

function getPrintingChanges(item) {
  const a = printingCounts(item.entriesA);
  const b = printingCounts(item.entriesB);
  if (!a.size || !b.size) return [];
  return [...new Set([...a.keys(), ...b.keys()])].flatMap(id => {
    const from = a.get(id) || 0;
    const to = b.get(id) || 0;
    return from === to ? [] : [{ id, from, to }];
  });
}

function renderPrintingChanges(items) {
  const changes = items.flatMap(item => {
    const differences = getPrintingChanges(item);
    if (!differences.length) return [];
    return [`<li><strong>${escapeHtml(item.displayCard?.name || item.cardNumber)}</strong> · ${getCompareZoneLabel(item.zone)} · ${item.qtyA} → ${item.qtyB}<ul>${differences.map(({ id, from, to }) => {
      const card = [...item.entriesA, ...item.entriesB].find(entry => Number(entry.productId) === id);
      return `<li>${escapeHtml(card?.rarity || "Impresión")} #${id}: ${from} → ${to}</li>`;
    }).join("")}</ul></li>`];
  });
  return changes.length ? `<section class="dcmp-section"><h4>Impresiones y cantidades</h4><ul>${changes.join("")}</ul></section>` : "";
}

/**
 * Renderiza la sub-vista visual #deck-compare-view con diferencias A vs B.
 */
export function renderDeckCompareView() {
  const bodyEl = document.getElementById("deck-compare-body");
  if (!bodyEl) return;

  const { deckA, modeA, deckB, modeB, showUnchanged, showOwnership } = state.deckCompare;
  const editBtn = document.getElementById("compare-edit-deck-btn");
  if (editBtn) editBtn.classList.toggle("hidden", modeA !== "user" || !deckA || !deckB);

  if (!deckA || !deckB) {
    lastCompareDiff = null;
    bodyEl.innerHTML = `
      <div class="dcmp-empty-state">
        <p>Elige dos mazos para comparar sus listas, curvas y cartas distintas.</p>
      </div>`;
    return;
  }

  const diff = computeDeckDiff(deckA, deckB);
  lastCompareDiff = diff;
  const { metrics, oshiDiff, removedOrDecreased, addedOrIncreased, unchanged, rulesA, rulesB } = diff;
  const missingNew = metrics.missingNewCards || [];

  const curveHtml = metrics.curveRows
    .map((row) => {
      const deltaClass = row.delta > 0 ? "is-pos" : row.delta < 0 ? "is-neg" : "is-zero";
      const deltaLabel = row.delta > 0 ? `+${row.delta}` : row.delta < 0 ? `${row.delta}` : "=";
      return `
        <div class="dcmp-curve-cell">
          <span class="dcmp-curve-label">${escapeHtml(row.label)}</span>
          <strong class="dcmp-curve-vals">${row.countA} → ${row.countB}</strong>
          <span class="dcmp-curve-delta ${deltaClass}">${deltaLabel}</span>
        </div>`;
    })
    .join("");

  const removedHtml = removedOrDecreased.length
    ? `<div class="dcmp-cards-grid">${removedOrDecreased.map((item) => renderCompareTile(item, "removed", showOwnership)).join("")}</div>`
    : `<p class="dcmp-block-empty">No hay cartas que salgan o bajen de copias respecto a Mazo B.</p>`;

  const addedHtml = addedOrIncreased.length
    ? `<div class="dcmp-cards-grid">${addedOrIncreased.map((item) => renderCompareTile(item, "added", showOwnership)).join("")}</div>`
    : `<p class="dcmp-block-empty">No hay cartas nuevas o con más copias en Mazo B.</p>`;

  const identical = unchanged.filter(item => !getPrintingChanges(item).length);
  const unchangedGridHtml = identical.length
    ? `<div class="dcmp-cards-grid">${identical.map((item) => renderCompareTile(item, "same", showOwnership)).join("")}</div>`
    : `<p class="dcmp-block-empty">Estos mazos no comparten cartas con la misma cantidad.</p>`;
  const unchangedCopies = identical.reduce((sum, item) => sum + Number(item.qtyA || 0), 0);

  const deltaClass = metrics.costDeltaUsd > 0.005 ? "is-pos" : metrics.costDeltaUsd < -0.005 ? "is-neg" : "";

  bodyEl.innerHTML = `
    <div class="dcmp-decks-pair">
      ${renderCompareDeckHeaderCard(deckA, modeA, "Mazo A (Base)", rulesA)}
      ${renderCompareDeckHeaderCard(deckB, modeB, "Mazo B (Comparado)", rulesB)}
    </div>

    <section class="dcmp-summary-band">
      <div class="dcmp-summary-pills">
        <div class="dcmp-metric-pill is-similarity">
          <strong>${metrics.similarityPct}%</strong>
          <span>en común (${metrics.sharedCopies}/${Math.max(metrics.totalCopiesA, metrics.totalCopiesB)} copias)</span>
        </div>
        <div class="dcmp-metric-pill is-added">
          <strong>+${metrics.addedCopiesCount}</strong>
          <span>entran / suben</span>
        </div>
        <div class="dcmp-metric-pill is-removed">
          <strong>−${metrics.removedCopiesCount}</strong>
          <span>salen / bajan</span>
        </div>
        <div class="dcmp-metric-pill ${deltaClass}">
          <strong>Δ ${escapeHtml(formatSignedMoneyDelta(metrics.costDeltaUsd))}</strong>
          <span>diferencia de valor</span>
        </div>
      </div>
      <div class="dcmp-curve-grid">${curveHtml}</div>
    </section>

    <div class="dcmp-controls-bar">
      <div class="segmented-view mode-switch dcmp-mode-toggle" role="group" aria-label="Modo de visualización de diferencias">
        <button class="seg-btn ${!showUnchanged ? "active" : ""}" data-compare-show-unchanged="0" aria-pressed="${!showUnchanged}" type="button">Solo diferencias</button>
        <button class="seg-btn ${showUnchanged ? "active" : ""}" data-compare-show-unchanged="1" aria-pressed="${showUnchanged}" type="button">Mazo completo</button>
      </div>
      <label class="dcmp-ownership-toggle">
        <input type="checkbox" id="compare-show-ownership" ${showOwnership ? "checked" : ""} />
        <span>Mostrar estado en mi colección</span>
      </label>
    </div>

    ${renderOshiComparisonSection(oshiDiff, showUnchanged)}

    <section class="dcmp-section is-removed-section">
      <div class="dcmp-section-head">
        <div class="dcmp-section-title-group">
          <h4>− En Mazo A (salen o bajar copias)</h4>
          <span class="chip-count">${removedOrDecreased.length} entradas · ${metrics.removedCopiesCount} copias</span>
        </div>
      </div>
      ${removedHtml}
    </section>

    <section class="dcmp-section is-added-section">
      <div class="dcmp-section-head">
        <div class="dcmp-section-title-group">
          <h4>+ En Mazo B (entran o subir copias)</h4>
          <span class="chip-count">${addedOrIncreased.length} entradas · ${metrics.addedCopiesCount} copias</span>
        </div>
        ${
          missingNew.length
            ? `<button id="compare-add-missing-wishlist-btn" class="tonal-btn compact-action-btn" type="button">
                ${wishHeartSvg("heart-svg-xs")} Agregar ${missingNew.length} faltantes nuevas a Wishlist
              </button>`
            : ""
        }
      </div>
      ${addedHtml}
    </section>

    ${renderPrintingChanges([...unchanged, ...removedOrDecreased, ...addedOrIncreased])}
    <details class="dcmp-unchanged-details${showUnchanged ? "" : " hidden"}" ${showUnchanged ? "open" : ""}>
      <summary>
        <span>= En común sin cambios (${identical.length} cartas)</span>
        <span class="muted-text">${unchangedCopies} copias idénticas</span>
      </summary>
      <div class="dcmp-unchanged-body">
        ${unchangedGridHtml}
      </div>
    </details>`;
}

/**
 * Abre la sub-vista visual de comparación entre dos mazos detallados.
 */
export function openDeckCompareView(deckA, modeA, deckB, modeB, galleryTrigger = null) {
  if (deckA?.id != null && String(deckA.id) === String(deckB?.id) && modeA === modeB) return;
  if (galleryTrigger || document.getElementById("deck-compare-view").classList.contains("hidden")) {
    galleryReturn = galleryTrigger;
    state.deckCompare.showUnchanged = false;
  }
  const back = document.getElementById("compare-back-btn");
  back.dataset.previous = galleryReturn ? "" : "compare";
  back.textContent = modeA === "preset" ? "Volver a la receta" : "Volver a la vista previa";

  state.deckCompare.deckA = deckA;
  state.deckCompare.modeA = modeA === "preset" ? "preset" : "user";
  state.deckCompare.deckB = deckB;
  state.deckCompare.modeB = modeB === "preset" ? "preset" : "user";
  actions.setDeckSubView?.("compare");
  renderDeckCompareView();
  if (!galleryReturn) back.focus();
}

function getComparePickerBaseDeck() {
  return state.deckCompare.picker.context === "studio"
    ? state.editingDeck
    : state.deckCompare.deckA;
}

function closeDeckComparePicker() {
  document.getElementById("deck-compare-picker-modal")?.classList.add("hidden");
}

function renderCandidateGroup(title, items) {
  if (!items.length) return "";
  return `
    <div class="dcmp-picker-group">
      <div class="dcmp-picker-group-title">${escapeHtml(title)}</div>
      <div class="dcmp-picker-group-list">
        ${items
          .map((item) => {
            const originBadge =
              item.mode === "preset"
                ? `${item.tier || "A"} · ${getPresetTypeLabel(item.presetType)}`
                : "Mi Mazo";
            return `
              <button
                class="dcmp-picker-row"
                type="button"
                data-compare-pick-mode="${escapeHtml(item.mode)}"
                data-compare-pick-id="${escapeHtml(item.id)}"
              >
                <div class="dcmp-picker-thumb">
                  ${
                    item.oshiImageUrl
                      ? `<img src="${escapeHtml(item.oshiImageUrl)}" alt="${escapeHtml(item.oshiName || item.name)}" loading="lazy" />`
                      : `<span class="dcmp-thumb-fallback">★</span>`
                  }
                </div>
                <div class="dcmp-picker-main">
                  <div class="dcmp-picker-top">
                    <strong>${escapeHtml(item.name)}</strong>
                    <span class="dcmp-origin-pill is-${item.mode}">${escapeHtml(originBadge)}</span>
                  </div>
                  <div class="dcmp-picker-sub">
                    <span>${escapeHtml(item.oshiName || "Sin Oshi")}${item.oshiColor ? ` · ${escapeHtml(item.oshiColor)}` : ""}</span>
                    <span>${item.hasOshi ? 1 : 0} · ${item.mainCount} · ${item.cheerCount} · ${escapeHtml(fmtMoney(item.estimatedCostUsd))}</span>
                  </div>
                </div>
              </button>`;
          })
          .join("")}
      </div>
    </div>`;
}

/**
 * Renderiza la lista filtrada y priorizada del selector #deck-compare-picker-modal.
 */
export function renderComparePickerList() {
  const listEl = document.getElementById("compare-picker-list");
  if (!listEl) return;

  const picker = state.deckCompare.picker;
  const baseDeck = getComparePickerBaseDeck();
  const excludeMode =
    picker.context === "studio" ? "user" : state.deckCompare.modeA || "user";
  const excludeId = String(baseDeck?.id ?? "");

  const candidates = buildCompareCandidates({
    decks: state.decks || [],
    presets: state.deckPresets || [],
    excludeMode,
    excludeId,
    baseOshiCardNumber: baseDeck?.oshiCard?.cardNumber || baseDeck?.oshiCardNumber || "",
    baseOshiName: baseDeck?.oshiCard?.name || baseDeck?.oshiName || "",
    baseColors: extractDeckPrimaryColors(baseDeck),
    sourceFilter: picker.sourceFilter,
    query: picker.q,
  });

  if (!candidates.length) {
    listEl.innerHTML = `<div class="dcmp-picker-empty">No se encontraron otros mazos con ese filtro.</div>`;
    return;
  }

  const sameOshi = candidates.filter((c) => c.relevanceGroup === "same_oshi");
  const sameColor = candidates.filter((c) => c.relevanceGroup === "same_color");
  const other = candidates.filter((c) => c.relevanceGroup === "other");

  listEl.innerHTML =
    renderCandidateGroup("★ Misma Oshi (sugeridos)", sameOshi) +
    renderCandidateGroup("Mismo color", sameColor) +
    renderCandidateGroup("Otros mazos", other);
}

/**
 * Abre el selector liviano #deck-compare-picker-modal para elegir mazo B / referencia.
 */
export async function openDeckComparePicker(baseDeck, baseMode = "user", context = "compare-view") {
  const modal = document.getElementById("deck-compare-picker-modal");
  if (!modal) return;

  state.deckCompare.picker.context = context === "studio" ? "studio" : "compare-view";
  state.deckCompare.picker.sourceFilter = "all";
  state.deckCompare.picker.q = "";

  if (state.deckCompare.picker.context === "compare-view" && baseDeck) {
    state.deckCompare.deckA = baseDeck;
    state.deckCompare.modeA = baseMode === "preset" ? "preset" : "user";
  }

  const activeBase = getComparePickerBaseDeck();
  const subEl = document.getElementById("compare-picker-subtitle");
  if (subEl) {
    subEl.textContent = activeBase?.name
      ? `Comparando contra: ${activeBase.name}`
      : "Selecciona un mazo recomendado o propio";
  }

  const searchEl = document.getElementById("compare-picker-search");
  if (searchEl) searchEl.value = "";

  document.querySelectorAll("#compare-picker-source-tabs [data-compare-source]").forEach((btn) => {
    const active = btn.getAttribute("data-compare-source") === "all";
    btn.classList.toggle("active", active);
  });

  modal.classList.remove("hidden");

  const listEl = document.getElementById("compare-picker-list");
  const needDecks = !Array.isArray(state.decks) || state.decks.length === 0;
  const needPresets = !Array.isArray(state.deckPresets) || state.deckPresets.length === 0;
  if ((needDecks || needPresets) && listEl) {
    listEl.innerHTML = `<div class="dcmp-picker-empty">Cargando mazos disponibles...</div>`;
    try {
      await Promise.all([
        needDecks ? actions.loadDecks?.() : Promise.resolve(),
        needPresets ? actions.loadDeckPresets?.() : Promise.resolve(),
      ]);
    } catch (err) {
      showSnackbar(`Error al cargar lista de mazos: ${err.message}`);
    }
  }

  renderComparePickerList();
  searchEl?.focus();
}

async function addMissingCompareCardsToWishlist() {
  const btn = document.getElementById("compare-add-missing-wishlist-btn");
  const missing = lastCompareDiff?.metrics?.missingNewCards || [];
  if (!missing.length) {
    showSnackbar("No hay cartas faltantes nuevas para agregar a Wishlist.");
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = `Agregando ${missing.length}...`;
  }

  try {
    const updatedCount = await addMissingToWishlist(missing);
    if (!updatedCount) {
      showSnackbar("Tu colección y tu Wishlist ya cubren las cartas faltantes.");
      return;
    }
    showSnackbar(`${updatedCount} carta(s) agregadas a tu Wishlist.`);
    await Promise.all([
      actions.loadKpis?.(),
      actions.loadEditions?.(),
      actions.loadCards?.(),
      actions.loadWishlist?.(),
    ]);
  } catch (err) {
    showSnackbar(`Error al agregar a Wishlist: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      renderDeckCompareView();
    }
  }
}

export function bindDeckCompareEvents({ onBackToPreview } = {}) {
  if (typeof onBackToPreview === "function") {
    backToPreviewHandler = onBackToPreview;
  }
  if (compareEventsBound) return;
  compareEventsBound = true;

  document.getElementById("compare-back-btn")?.addEventListener("click", () => {
    if (galleryReturn) {
      const trigger = galleryReturn;
      galleryReturn = null;
      actions.setDeckSubView?.("gallery");
      (trigger.isConnected ? trigger : document.getElementById("gallery-compare-btn"))?.focus();
      return;
    }
    // Swapping A/B must not change the recipe that opened the comparison.
    if (state.previewDeck && backToPreviewHandler) {
      backToPreviewHandler(state.previewDeck, state.previewDeckMode);
    } else {
      actions.setDeckSubView?.("preview");
    }
  });

  document.getElementById("compare-change-b-btn")?.addEventListener("click", () => {
    openDeckComparePicker(state.deckCompare.deckA, state.deckCompare.modeA, "compare-view");
  });

  document.getElementById("compare-swap-btn")?.addEventListener("click", () => {
    const { deckA, modeA, deckB, modeB } = state.deckCompare;
    if (!deckA || !deckB) return;
    state.deckCompare.deckA = deckB;
    state.deckCompare.modeA = modeB;
    state.deckCompare.deckB = deckA;
    state.deckCompare.modeB = modeA;
    renderDeckCompareView();
  });

  document.getElementById("compare-edit-deck-btn")?.addEventListener("click", () => {
    const { deckA, modeA, deckB, modeB } = state.deckCompare;
    if (modeA !== "user" || !deckA?.id) return;
    actions.openDeckEditorWithCompare?.(deckA.id, deckB, modeB);
  });

  document.getElementById("deck-compare-body")?.addEventListener("click", (e) => {
    const modeBtn = e.target.closest("[data-compare-show-unchanged]");
    if (modeBtn) {
      const mode = modeBtn.dataset.compareShowUnchanged;
      state.deckCompare.showUnchanged = mode === "1";
      renderDeckCompareView();
      document.querySelector(`[data-compare-show-unchanged="${mode}"]`)?.focus();
      return;
    }

    if (e.target.closest("#compare-add-missing-wishlist-btn")) {
      addMissingCompareCardsToWishlist();
      return;
    }

    const zoomEl = e.target.closest("[data-compare-zoom]");
    if (zoomEl) {
      const pid = Number(zoomEl.getAttribute("data-compare-zoom"));
      if (pid > 0) actions.openCardModal?.(pid);
    }
  });

  document.getElementById("deck-compare-body")?.addEventListener("change", (e) => {
    if (e.target.id === "compare-show-ownership") {
      state.deckCompare.showOwnership = Boolean(e.target.checked);
      renderDeckCompareView();
    }
  });

  // Picker modal events
  document.getElementById("compare-picker-close")?.addEventListener("click", closeDeckComparePicker);
  document.getElementById("compare-picker-cancel")?.addEventListener("click", closeDeckComparePicker);
  document.getElementById("deck-compare-picker-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "deck-compare-picker-modal") closeDeckComparePicker();
  });

  document.getElementById("compare-picker-search")?.addEventListener("input", (e) => {
    state.deckCompare.picker.q = e.target.value;
    renderComparePickerList();
  });

  document.getElementById("compare-picker-source-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-compare-source]");
    if (!btn) return;
    const src = btn.getAttribute("data-compare-source") || "all";
    state.deckCompare.picker.sourceFilter = src;
    document.querySelectorAll("#compare-picker-source-tabs [data-compare-source]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-compare-source") === src);
    });
    renderComparePickerList();
  });

  document.getElementById("compare-picker-list")?.addEventListener("click", async (e) => {
    const row = e.target.closest("[data-compare-pick-id]");
    if (!row) return;
    const mode = row.getAttribute("data-compare-pick-mode") === "preset" ? "preset" : "user";
    const id = row.getAttribute("data-compare-pick-id") || "";
    if (!id) return;

    row.classList.add("is-loading");
    try {
      const endpoint = mode === "preset"
        ? `/api/deck-presets/${encodeURIComponent(id)}`
        : `/api/decks/${encodeURIComponent(id)}`;
      const detail = await apiFetch(endpoint);
      closeDeckComparePicker();
      if (state.deckCompare.picker.context === "studio") {
        actions.setStudioCompareRef?.(detail, mode);
      } else {
        openDeckCompareView(state.deckCompare.deckA, state.deckCompare.modeA, detail, mode);
      }
    } catch (err) {
      row.classList.remove("is-loading");
      showSnackbar(`Error al cargar el mazo seleccionado: ${err.message}`);
    }
  });
}
