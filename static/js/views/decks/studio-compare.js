import { actions } from "../../core/actions.js";
import { escapeHtml } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import { isUnlimitedCopyCard } from "./rules.js";
import { getPresetTypeLabel } from "./presets-rules.js";
import {
  buildCompareCandidates,
  computeDeckDiff,
  extractDeckPrimaryColors,
} from "./compare-rules.js";

let studioCompareBound = false;
let studioCompareCallbacks = {};
let lastStudioDiff = null;
let presetsRequestedForEmpty = false;

export function updateStudioCompareIndicator() {
  const dot = document.getElementById("deck-compare-indicator");
  if (!dot) return;
  dot.classList.toggle("hidden", !state.deckCompare.studioRefDeck);
}

function renderEmptyStudioComparePane() {
  const deck = state.editingDeck;
  const presets = Array.isArray(state.deckPresets) ? state.deckPresets : [];

  if (!presets.length && !presetsRequestedForEmpty) {
    presetsRequestedForEmpty = true;
    actions.loadDeckPresets?.()
      ?.then(() => {
        if (state.deckBuilder.rightTab === "compare" && !state.deckCompare.studioRefDeck) {
          renderStudioComparePane();
        }
      })
      .catch(() => {
        presetsRequestedForEmpty = false;
      });
  }

  const baseCn = deck?.oshiCard?.cardNumber || "";
  const baseName = deck?.oshiCard?.name || "";
  const baseColors = extractDeckPrimaryColors(deck);

  const candidates = buildCompareCandidates({
    decks: [],
    presets,
    excludeMode: "user",
    excludeId: String(deck?.id ?? ""),
    baseOshiCardNumber: baseCn,
    baseOshiName: baseName,
    baseColors,
    sourceFilter: "preset",
  });

  const oshiMatches = candidates.filter((c) => c.relevanceGroup === "same_oshi");
  const suggestions = (oshiMatches.length ? oshiMatches : candidates).slice(0, 3);
  const suggestionsHeading = oshiMatches.length
    ? "Sugeridos de la misma Oshi"
    : "Mazos recomendados sugeridos";

  const suggestionsHtml = suggestions.length
    ? `
      <div class="dcmp-studio-suggestions">
        <span class="dcmp-studio-sugg-title">${escapeHtml(suggestionsHeading)}</span>
        ${suggestions
          .map(
            (item) => `
            <button
              class="dcmp-studio-sugg-btn"
              type="button"
              data-studio-cmp-action="quick-pick"
              data-quick-mode="${escapeHtml(item.mode)}"
              data-quick-id="${escapeHtml(item.id)}"
            >
              ${
                item.oshiImageUrl
                  ? `<img src="${escapeHtml(item.oshiImageUrl)}" alt="${escapeHtml(item.oshiName || item.name)}" />`
                  : `<span class="dcmp-thumb-fallback">★</span>`
              }
              <span class="dcmp-studio-sugg-info">
                <strong>${escapeHtml(item.name)}</strong>
                <span>${escapeHtml(item.tier || "A")} · ${escapeHtml(getPresetTypeLabel(item.presetType))}</span>
              </span>
            </button>`
          )
          .join("")}
      </div>`
    : `<p class="muted-text" style="font-size:0.8rem;">Explora tus mazos o recomendados desde el selector completo.</p>`;

  return `
    <div class="dcmp-studio-empty">
      <h4>Comparar mientras editas</h4>
      <p>Elige un mazo recomendado o propio para ver qué cartas entran, salen o cambian y ajustar tu lista en 1 clic.</p>
      <button class="filled-btn" type="button" data-studio-cmp-action="pick">
        ⇄ Elegir mazo de referencia
      </button>
      ${suggestionsHtml}
    </div>`;
}

function renderRemovedRow(item) {
  const card = item.cardA || item.displayCard || {};
  const pid = Number(card.productId || item.cardB?.productId || 0);
  const cn = item.cardNumber || card.cardNumber || "";
  const matchLabel = item.qtyB === 0 ? "Quitar" : "Igualar";

  return `
    <div class="dcmp-studio-row is-removed">
      <div class="dcmp-studio-thumb" ${pid > 0 ? `data-studio-cmp-zoom="${pid}"` : ""} title="Ver detalle">
        ${
          card.imageUrl
            ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name || cn)}" loading="lazy" />`
            : `<span class="dcmp-thumb-fallback">?</span>`
        }
      </div>
      <div class="dcmp-studio-row-info">
        <strong title="${escapeHtml(card.name || cn)}">${escapeHtml(card.name || cn)}</strong>
        <span class="dcmp-studio-row-sub">
          ${escapeHtml(cn)}${item.zone === "cheer" ? " · Cheer" : ""} · <b>${item.qtyA} → ${item.qtyB}</b> (${item.delta})
        </span>
      </div>
      <div class="dcmp-studio-row-actions">
        <button
          class="outlined-btn compact-action-btn"
          type="button"
          data-studio-cmp-action="step"
          data-cmp-key="${escapeHtml(item.key)}"
          data-cmp-target="${Math.max(item.qtyB, item.qtyA - 1)}"
          title="Restar 1 copia"
        >−1</button>
        <button
          class="tonal-btn compact-action-btn"
          type="button"
          data-studio-cmp-action="match"
          data-cmp-key="${escapeHtml(item.key)}"
          data-cmp-target="${item.qtyB}"
          title="Ajustar directamente a ${item.qtyB}"
        >${matchLabel}</button>
      </div>
    </div>`;
}

function renderAddedRow(item, freeMain, freeCheer) {
  const card = item.cardB || item.displayCard || {};
  const pid = Number(card.productId || item.cardA?.productId || 0);
  const cn = item.cardNumber || card.cardNumber || "";
  const isCheer = item.zone === "cheer";
  const freeZone = isCheer ? freeCheer : freeMain;
  const maxByRule = isCheer ? 20 : isUnlimitedCopyCard(card) ? 50 : 4;
  const roomByRule = Math.max(0, maxByRule - item.qtyA);
  const canStepUp = freeZone > 0 && roomByRule > 0;
  const maxReachable = Math.min(item.qtyB, item.qtyA + Math.min(freeZone, roomByRule));
  const canMatch = maxReachable > item.qtyA;
  const matchBtnLabel = canMatch && maxReachable < item.qtyB ? `+${maxReachable - item.qtyA}` : "Igualar";

  const fullZoneTitle = isCheer
    ? "Cheer Deck lleno (20/20). Quita Cheers primero."
    : "Main Deck lleno (50/50). Quita o baja copias primero.";
  const disabledReason =
    freeZone <= 0
      ? fullZoneTitle
      : roomByRule <= 0
        ? `Tope de ${maxByRule} copias alcanzado.`
        : "";

  return `
    <div class="dcmp-studio-row is-added">
      <div class="dcmp-studio-thumb" ${pid > 0 ? `data-studio-cmp-zoom="${pid}"` : ""} title="Ver detalle">
        ${
          card.imageUrl
            ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name || cn)}" loading="lazy" />`
            : `<span class="dcmp-thumb-fallback">?</span>`
        }
      </div>
      <div class="dcmp-studio-row-info">
        <strong title="${escapeHtml(card.name || cn)}">${escapeHtml(card.name || cn)}</strong>
        <span class="dcmp-studio-row-sub">
          ${escapeHtml(cn)}${isCheer ? " · Cheer" : ""} · <b>${item.qtyA} → ${item.qtyB}</b> (+${item.delta})
        </span>
        <span class="dcmp-studio-owned-tag ${item.ownedQuantity >= item.qtyB ? "is-ok" : ""}">
          Tienes: ${item.ownedQuantity}
        </span>
      </div>
      <div class="dcmp-studio-row-actions">
        <button
          class="outlined-btn compact-action-btn"
          type="button"
          data-studio-cmp-action="step"
          data-cmp-key="${escapeHtml(item.key)}"
          data-cmp-target="${item.qtyA + 1}"
          ${canStepUp ? "" : "disabled"}
          title="${escapeHtml(disabledReason || "Sumar 1 copia")}"
        >+1</button>
        <button
          class="filled-btn compact-action-btn"
          type="button"
          data-studio-cmp-action="match"
          data-cmp-key="${escapeHtml(item.key)}"
          data-cmp-target="${maxReachable}"
          ${canMatch ? "" : "disabled"}
          title="${escapeHtml(disabledReason || `Igualar a ${maxReachable} copia(s)`)}"
        >${matchBtnLabel}</button>
      </div>
    </div>`;
}

/**
 * Renderiza el comparador en vivo dentro de #deck-right-compare-pane del Studio.
 */
export function renderStudioComparePane() {
  updateStudioCompareIndicator();
  const pane = document.getElementById("deck-right-compare-pane");
  if (!pane) return;

  const refDeck = state.deckCompare.studioRefDeck;
  if (!refDeck || !state.editingDeck) {
    lastStudioDiff = null;
    pane.innerHTML = renderEmptyStudioComparePane();
    return;
  }

  const diff = computeDeckDiff(state.editingDeck, refDeck);
  lastStudioDiff = diff;
  const { metrics, oshiDiff, removedOrDecreased, addedOrIncreased, unchanged, rulesA } = diff;
  const freeMain = Math.max(0, 50 - rulesA.mainCount);
  const freeCheer = Math.max(0, 20 - rulesA.cheerCount);
  const refBadge =
    state.deckCompare.studioRefMode === "preset"
      ? `${refDeck.tier || "A"} · ${getPresetTypeLabel(refDeck.presetType)}`
      : "Mi Mazo";

  const needsMainRoom = freeMain === 0 && addedOrIncreased.some((x) => x.zone === "main");
  const needsCheerRoom = freeCheer === 0 && addedOrIncreased.some((x) => x.zone === "cheer");

  const oshiRowHtml = !oshiDiff.same
    ? `
      <div class="dcmp-studio-oshi-box">
        <div class="dcmp-studio-section-title">★ Oshi diferente</div>
        ${
          oshiDiff.oshiB
            ? `<div class="dcmp-studio-row is-oshi">
                <div class="dcmp-studio-thumb" data-studio-cmp-zoom="${Number(oshiDiff.oshiB.productId || 0)}">
                  ${
                    oshiDiff.oshiB.imageUrl
                      ? `<img src="${escapeHtml(oshiDiff.oshiB.imageUrl)}" alt="${escapeHtml(oshiDiff.oshiB.name || "Oshi")}" />`
                      : `<span class="dcmp-thumb-fallback">★</span>`
                  }
                </div>
                <div class="dcmp-studio-row-info">
                  <strong>${escapeHtml(oshiDiff.oshiB.name || "Oshi")}</strong>
                  <span class="dcmp-studio-row-sub">${escapeHtml(oshiDiff.oshiB.cardNumber || "")}</span>
                </div>
                <div class="dcmp-studio-row-actions">
                  <button class="filled-btn compact-action-btn" type="button" data-studio-cmp-action="use-oshi">
                    ★ Usar Oshi
                  </button>
                </div>
              </div>`
            : `<p class="muted-text" style="font-size:0.78rem;">La referencia no tiene Oshi asignada.</p>`
        }
      </div>`
    : "";

  const unchangedCopies = unchanged.reduce((sum, item) => sum + Number(item.qtyA || 0), 0);
  const sameRowsHtml = unchanged.length
    ? unchanged
        .map((item) => {
          const card = item.displayCard || {};
          const pid = Number(card.productId || 0);
          return `
            <div class="dcmp-studio-same-item" ${pid > 0 ? `data-studio-cmp-zoom="${pid}"` : ""}>
              <span>${escapeHtml(card.name || item.cardNumber)}</span>
              <b>×${item.qtyA}</b>
            </div>`;
        })
        .join("")
    : `<p class="muted-text" style="font-size:0.78rem;">Sin coincidencias exactas aún.</p>`;

  pane.innerHTML = `
    <div class="dcmp-studio-header">
      <div class="dcmp-studio-ref-meta">
        <span class="dcmp-origin-pill is-${state.deckCompare.studioRefMode === "preset" ? "preset" : "user"}">${escapeHtml(refBadge)}</span>
        <strong title="${escapeHtml(refDeck.name || "")}">${escapeHtml(refDeck.name || "Referencia")}</strong>
      </div>
      <div class="dcmp-studio-ref-btns">
        <button class="outlined-btn compact-action-btn" type="button" data-studio-cmp-action="pick">Cambiar</button>
        <button class="text-btn compact-action-btn" type="button" data-studio-cmp-action="clear" title="Quitar referencia">✕</button>
      </div>
    </div>

    <div class="dcmp-studio-summary">
      <span>Similitud <b>${metrics.similarityPct}%</b></span>
      <span><b class="is-pos">+${metrics.addedCopiesCount}</b> / <b class="is-neg">−${metrics.removedCopiesCount}</b></span>
      <span>Main libres: <b>${freeMain}</b></span>
    </div>

    ${
      needsMainRoom || needsCheerRoom
        ? `<div class="dcmp-studio-hint">
            ${needsMainRoom ? "Main lleno en 50/50: quita o baja copias abajo primero para liberar cupo." : ""}
            ${needsMainRoom && needsCheerRoom ? "<br/>" : ""}
            ${needsCheerRoom ? "Cheer lleno en 20/20: baja Cheers primero para sumar los nuevos." : ""}
          </div>`
        : ""
    }

    ${oshiRowHtml}

    <div class="dcmp-studio-section">
      <div class="dcmp-studio-section-title is-neg">− Sobran / Bajar copias (${removedOrDecreased.length})</div>
      <div class="dcmp-studio-list">
        ${
          removedOrDecreased.length
            ? removedOrDecreased.map(renderRemovedRow).join("")
            : `<p class="dcmp-studio-empty-sec">No hay copias sobrantes frente a la referencia.</p>`
        }
      </div>
    </div>

    <div class="dcmp-studio-section">
      <div class="dcmp-studio-section-title is-pos">+ Faltan / Subir copias (${addedOrIncreased.length})</div>
      <div class="dcmp-studio-list">
        ${
          addedOrIncreased.length
            ? addedOrIncreased.map((item) => renderAddedRow(item, freeMain, freeCheer)).join("")
            : `<p class="dcmp-studio-empty-sec">Ya tienes todas las cartas de la referencia.</p>`
        }
      </div>
    </div>

    <details class="dcmp-studio-same-details">
      <summary>= Iguales (${unchanged.length} cartas · ${unchangedCopies} copias)</summary>
      <div class="dcmp-studio-same-list">${sameRowsHtml}</div>
    </details>`;
}

/**
 * Vincula los eventos delegados de #deck-right-compare-pane una sola vez.
 */
export function bindStudioCompareEvents(callbacks = {}) {
  studioCompareCallbacks = callbacks;
  if (studioCompareBound) return;
  studioCompareBound = true;

  const pane = document.getElementById("deck-right-compare-pane");
  if (!pane) return;

  pane.addEventListener("click", (e) => {
    const actionBtn = e.target.closest("[data-studio-cmp-action]");
    if (actionBtn) {
      const action = actionBtn.getAttribute("data-studio-cmp-action");
      if (action === "pick") {
        studioCompareCallbacks.onPickRef?.();
      } else if (action === "clear") {
        studioCompareCallbacks.onClearRef?.();
      } else if (action === "use-oshi") {
        const oshiB = lastStudioDiff?.oshiDiff?.oshiB;
        if (oshiB) studioCompareCallbacks.onUseOshi?.(oshiB);
      } else if (action === "quick-pick") {
        const mode = actionBtn.getAttribute("data-quick-mode") === "user" ? "user" : "preset";
        const id = actionBtn.getAttribute("data-quick-id") || "";
        if (id) studioCompareCallbacks.onQuickPick?.(mode, id);
      } else if (action === "step" || action === "match") {
        if (actionBtn.disabled) return;
        const key = actionBtn.getAttribute("data-cmp-key") || "";
        const targetQty = Number(actionBtn.getAttribute("data-cmp-target"));
        const allItems = [
          ...(lastStudioDiff?.removedOrDecreased || []),
          ...(lastStudioDiff?.addedOrIncreased || []),
        ];
        const item = allItems.find((entry) => entry.key === key);
        if (item && Number.isFinite(targetQty)) {
          studioCompareCallbacks.onApplyTargetQty?.({ item, targetQty });
        }
      }
      return;
    }

    const zoomEl = e.target.closest("[data-studio-cmp-zoom]");
    if (zoomEl) {
      const pid = Number(zoomEl.getAttribute("data-studio-cmp-zoom"));
      if (pid > 0) actions.openCardModal?.(pid);
    }
  });
}
