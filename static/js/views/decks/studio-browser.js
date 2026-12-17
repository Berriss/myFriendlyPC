import { renderPagination } from "../../components/card-ui.js";
import { actions } from "../../core/actions.js";
import { escapeHtml, fmtMoney } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import {
  canQuickFillMax4,
  evaluateDeckRules,
  getDeckCardNumberCount,
  getQuickFillMax4Delta,
  isLimitedSupportCard,
  isUnlimitedCopyCard,
} from "./rules.js";

function countActiveAdvancedDeckFilters(f) {
  let count = 0;
  if (f.group_id) count += 1;
  if (f.rarity) count += 1;
  if (f.parallel && f.parallel !== "all") count += 1;
  if (f.owned_only) count += 1;
  if (f.sort && f.sort !== "number_asc") count += 1;
  return count;
}

/**
 * Count all active browser filters (chips + selects) for the mobile filter drawer badge.
 */
export function countActiveMobileDeckFilters(f) {
  let count = countActiveAdvancedDeckFilters(f);
  if (f.color) count += 1;
  if (f.limited_only) count += 1;
  else if (f.card_type) count += 1;
  if (f.bloom_level) count += 1;
  return count;
}

/**
 * Synchronize filter visibility, chip active classes, and the Filtros (N) badge.
 */
export function syncDeckBrowserFilterUI() {
  const f = state.deckBuilder.filters;
  const isMain = f.zone === "main";
  const isSupportFilter = isMain && (f.card_type === "Support" || f.limited_only);
  const hideColorless = f.zone === "cheer" || f.zone === "oshi";

  if (hideColorless && f.color === "Colorless") {
    f.color = "";
  }
  if (isSupportFilter) {
    f.color = "";
    f.bloom_level = "";
  }

  const colorlessChip = document.querySelector('#deck-color-chips [data-deck-color="Colorless"]');
  colorlessChip?.classList.toggle("hidden", hideColorless);
  document.getElementById("deck-color-chips")?.classList.toggle("hidden", isSupportFilter);
  document.getElementById("deck-main-subfilters")?.classList.toggle("hidden", !isMain);
  document.getElementById("deck-support-filter-note")?.classList.toggle("hidden", !isSupportFilter);

  const isMobile =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 899px)").matches;

  const moreBtn = document.getElementById("deck-more-filters-toggle");
  const filtersBox = document.getElementById("deck-browser-filters");
  const advPanel = document.getElementById("deck-more-filters");

  if (moreBtn) {
    const activeCount = isMobile ? countActiveMobileDeckFilters(f) : countActiveAdvancedDeckFilters(f);
    moreBtn.textContent = activeCount > 0 ? `Filtros (${activeCount})` : "Filtros";
    moreBtn.classList.toggle("has-active-filters", activeCount > 0);
    const expanded = isMobile
      ? Boolean(state.deckBuilder.mobileFiltersOpen)
      : Boolean(advPanel && !advPanel.classList.contains("hidden"));
    moreBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
  }
  if (filtersBox) {
    filtersBox.classList.toggle("is-filters-open", Boolean(state.deckBuilder.mobileFiltersOpen));
  }

  document.querySelectorAll("#deck-color-chips [data-deck-color]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-deck-color") === f.color);
  });

  const typeSelect = document.getElementById("deck-filter-type");
  if (typeSelect) {
    typeSelect.value = f.limited_only ? "LIMITED" : (f.card_type || "");
  }
  const bloomSelect = document.getElementById("deck-filter-bloom");
  if (bloomSelect) {
    bloomSelect.value = f.bloom_level || "";
    bloomSelect.disabled = isSupportFilter;
    bloomSelect.classList.toggle("hidden", !isMain || isSupportFilter);
  }
  const limBtn = document.getElementById("deck-filter-limited-btn");
  if (limBtn) {
    limBtn.classList.toggle("active", Boolean(f.limited_only));
    limBtn.setAttribute("aria-pressed", f.limited_only ? "true" : "false");
  }
}

/**
 * Update the Notas character counter and tab dot indicator.
 */
export function updateDeckNotesIndicator() {
  const input = document.getElementById("deck-desc-input");
  const val = input ? String(input.value || "") : "";
  const counter = document.getElementById("deck-desc-counter");
  const dot = document.getElementById("deck-notes-indicator");
  if (counter) counter.textContent = `${val.length} / 1000`;
  if (dot) dot.classList.toggle("hidden", val.trim().length === 0);
}

export function getDeckQtyForBrowserCard(card) {
  const deck = state.editingDeck;
  if (!deck) return 0;
  if (card.cardType === "Oshi Holomem") {
    return Number(deck.oshiProductId) === Number(card.productId) ? 1 : 0;
  }
  const zone = card.cardType === "Cheer" ? "cheer" : "main";
  const found = (deck.cards || []).find(
    (c) => Number(c.productId) === Number(card.productId) && (c.zone || "main") === zone
  );
  return found ? Number(found.quantity || 0) : 0;
}

function renderDeckPickerActionHtml(card) {
  if (card.cardType === "Oshi Holomem") {
    const selected = Number(state.editingDeck?.oshiProductId) === Number(card.productId);
    return `<button class="deck-add-btn ${selected ? "is-oshi-selected" : ""}" data-pick-oshi="${card.productId}" type="button">${selected ? "✓ Oshi elegida" : "★ Elegir Oshi"}</button>`;
  }

  const qty = getDeckQtyForBrowserCard(card);
  const zone = card.cardType === "Cheer" ? "cheer" : "main";
  const rules = evaluateDeckRules(state.editingDeck);
  const zoneFull = zone === "cheer" ? rules.cheerCount >= 20 : rules.mainCount >= 50;
  const showMax4 = canQuickFillMax4(card);
  const max4Delta = showMax4 ? getQuickFillMax4Delta(state.editingDeck, card) : 0;

  if (qty <= 0) {
    if (zone === "cheer") {
      return `
        <div class="deck-cheer-add-row">
          <button class="deck-add-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" ${zoneFull ? "disabled" : ""}>+ Añadir</button>
          <button class="deck-quick-cheer-btn" data-pick-delta="5" data-pick-pid="${card.productId}" type="button" title="Añadir hasta 5 copias de este Cheer" ${zoneFull ? "disabled" : ""}>+5</button>
        </div>`;
    }
    if (showMax4) {
      return `
        <div class="deck-cheer-add-row">
          <button class="deck-add-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" ${zoneFull ? "disabled" : ""}>+ Añadir</button>
          <button class="deck-quick-max4-btn" data-pick-max4="${card.productId}" type="button" title="Agregar máximo posible (hasta 4 copias)" ${max4Delta <= 0 ? "disabled" : ""}>×4</button>
        </div>`;
    }
    return `<button class="deck-add-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" ${zoneFull ? "disabled" : ""}>+ Añadir</button>`;
  }

  const unlimited = isUnlimitedCopyCard(card);
  const numTotal = unlimited ? qty : getDeckCardNumberCount(state.editingDeck, card.cardNumber, card.productId, zone);
  const atCap = (!unlimited && numTotal >= 4) || zoneFull;
  const capTitle = zoneFull
    ? "Límite de zona alcanzado"
    : !unlimited && numTotal >= 4
      ? `Máximo 4 copias de ${card.cardNumber || card.name}`
      : "Sumar copia";

  if (zone === "cheer") {
    return `
      <div class="deck-inline-stepper is-cheer-stepper">
        <button class="deck-inline-btn" data-pick-delta="-1" data-pick-pid="${card.productId}" type="button" aria-label="Quitar copia">−</button>
        <span class="deck-inline-count">${qty}</span>
        <button class="deck-inline-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" aria-label="Sumar copia" title="${escapeHtml(capTitle)}" ${atCap ? "disabled" : ""}>+</button>
        <button class="deck-quick-cheer-btn is-inline" data-pick-delta="5" data-pick-pid="${card.productId}" type="button" aria-label="Sumar 5 copias" title="Añadir hasta 5 Cheers" ${zoneFull ? "disabled" : ""}>+5</button>
      </div>`;
  }

  if (showMax4) {
    return `
      <div class="deck-inline-stepper is-max4-stepper">
        <button class="deck-inline-btn" data-pick-delta="-1" data-pick-pid="${card.productId}" type="button" aria-label="Quitar copia">−</button>
        <span class="deck-inline-count">${qty}/4</span>
        <button class="deck-inline-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" aria-label="Sumar copia" title="${escapeHtml(capTitle)}" ${atCap ? "disabled" : ""}>+</button>
        <button class="deck-quick-max4-btn is-inline" data-pick-max4="${card.productId}" type="button" aria-label="Completar hasta 4 copias" title="Completar hasta 4 copias" ${max4Delta <= 0 ? "disabled" : ""}>×4</button>
      </div>`;
  }

  return `
    <div class="deck-inline-stepper">
      <button class="deck-inline-btn" data-pick-delta="-1" data-pick-pid="${card.productId}" type="button" aria-label="Quitar copia">−</button>
      <span class="deck-inline-count">${unlimited ? qty : `${qty}/4`}</span>
      <button class="deck-inline-btn" data-pick-delta="1" data-pick-pid="${card.productId}" type="button" aria-label="Sumar copia" title="${escapeHtml(capTitle)}" ${atCap ? "disabled" : ""}>+</button>
    </div>`;
}

function bindDeckPickerActionEvents(container, card, { onSelectOshi, onAdjustCard }) {
  container.querySelectorAll("[data-pick-oshi]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onSelectOshi?.(card);
    });
  });
  container.querySelectorAll("[data-pick-delta]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const delta = Number(btn.getAttribute("data-pick-delta"));
      onAdjustCard?.(card, delta);
    });
  });
  container.querySelectorAll("[data-pick-max4]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onAdjustCard?.(card, 4, { clampToMax: true });
    });
  });
}

function renderInDeckOverlayBadgeHtml(card, qty) {
  if (qty <= 0) return "";
  const label = card.cardType === "Oshi Holomem" ? "★ Oshi" : `En mazo: ${qty}`;
  return `<span class="deck-in-deck-pill">${escapeHtml(label)}</span>`;
}

/**
 * Update `.in-deck` badges and action steppers across visible browser cards without refetching.
 */
export function syncDeckBrowserCardsInPlaceWithCallbacks(callbacks = {}) {
  const grid = document.getElementById("deck-browser-grid");
  const items = state.deckBuilder.browserPage?.items || [];
  if (!grid || !items.length) return;

  const byPid = new Map(items.map((c) => [Number(c.productId), c]));
  grid.querySelectorAll("[data-browser-pid]").forEach((tile) => {
    const pid = Number(tile.getAttribute("data-browser-pid"));
    const card = byPid.get(pid);
    if (!card) return;
    const qty = getDeckQtyForBrowserCard(card);
    const inDeck = qty > 0;
    tile.classList.toggle("in-deck", inDeck);

    const artEl = tile.querySelector(".deck-pick-art");
    if (artEl) {
      let inDeckPill = artEl.querySelector(".deck-in-deck-pill");
      if (inDeck) {
        const label = card.cardType === "Oshi Holomem" ? "★ Oshi" : `En mazo: ${qty}`;
        if (!inDeckPill) {
          inDeckPill = document.createElement("span");
          inDeckPill.className = "deck-in-deck-pill";
          artEl.appendChild(inDeckPill);
        }
        inDeckPill.textContent = label;
      } else if (inDeckPill) {
        inDeckPill.remove();
      }
    }

    const actionBox = tile.querySelector(".deck-pick-actions");
    if (actionBox) {
      actionBox.innerHTML = renderDeckPickerActionHtml(card);
      bindDeckPickerActionEvents(actionBox, card, callbacks);
    }
  });
}

/**
 * Render the dense card browser grid and pagination inside the right pane.
 */
export function renderDeckBrowserCards(pageData, callbacks = {}) {
  const grid = document.getElementById("deck-browser-grid");
  const meta = document.getElementById("deck-browser-meta");
  const pagHost = document.getElementById("deck-browser-pagination");
  if (!grid || !meta || !pagHost) return;

  const {
    onSelectOshi,
    onAdjustCard,
    onRemoveCard,
    onPageChange,
    onAttachBrowserDrag,
    isDesktopPointer,
  } = callbacks;

  const items = pageData.items || [];
  meta.textContent = `Mostrando ${items.length} de ${Number(pageData.total || 0).toLocaleString()} cartas (Pág. ${pageData.page}/${pageData.totalPages})`;

  if (!items.length) {
    grid.innerHTML = `<div class="panel-card" style="grid-column:1/-1;"><p class="muted-text" style="margin:0;">Sin cartas para estos filtros. Prueba limpiar filtros o cambiar de zona.</p></div>`;
    pagHost.innerHTML = "";
    return;
  }

  grid.innerHTML = items
    .map((card) => {
      const price = card.marketPrice ?? card.foilMarketPrice;
      const inDeckQty = getDeckQtyForBrowserCard(card);
      const inDeck = inDeckQty > 0;
      const owned = Number(card.totalOwned || 0);
      const isLimited = isLimitedSupportCard(card);
      const bulkHint = card.cardType === "Cheer" ? " (Shift: +5)" : canQuickFillMax4(card) ? " (Shift: ×4)" : "";
      const artTitle =
        card.cardType === "Oshi Holomem"
          ? "Clic izquierdo: elegir Oshi · Clic derecho: quitar si está seleccionada"
          : `Clic izquierdo: +1${bulkHint} · Clic derecho: −1 (Shift: quitar todas)`;
      return `
        <article class="deck-pick-card ${inDeck ? "in-deck" : ""}" data-browser-pid="${card.productId}">
          <div class="deck-pick-art" data-zoom-pid="${card.productId}" title="${artTitle}">
            ${
              card.imageUrl
                ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" loading="lazy" />`
                : `<div class="art-fallback">${escapeHtml(card.name)}</div>`
            }
            <span class="deck-owned-pill ${owned > 0 ? "has-owned" : ""}">Tienes: ${owned}</span>
            ${renderInDeckOverlayBadgeHtml(card, inDeckQty)}
            ${isLimited ? `<span class="deck-limited-badge" title="Regla LIMITED: máximo 1 por turno">LIMITED</span>` : ""}
            <button class="deck-zoom-btn" data-zoom-pid="${card.productId}" type="button" title="Ver detalle y colección">🔍</button>
          </div>
          <div class="deck-pick-meta">
            <div class="deck-pick-title" title="${escapeHtml(card.name)}">${escapeHtml(card.name)}</div>
            <div class="deck-pick-sub">
              <span>${escapeHtml(card.cardNumber || "S/N")} · ${escapeHtml(card.rarity || "—")}</span>
              <strong>${fmtMoney(price)}</strong>
            </div>
            <div class="deck-pick-sub">
              <span>${escapeHtml(card.bloomLevel || card.cardType || "")}</span>
              <span>${escapeHtml(card.color || "")}</span>
            </div>
          </div>
          <div class="deck-pick-actions">${renderDeckPickerActionHtml(card)}</div>
        </article>`;
    })
    .join("");

  const byPid = new Map(items.map((c) => [Number(c.productId), c]));
  grid.querySelectorAll("[data-browser-pid]").forEach((tile) => {
    const pid = Number(tile.getAttribute("data-browser-pid"));
    const card = byPid.get(pid);
    if (!card) return;

    onAttachBrowserDrag?.(tile, card);

    tile.querySelector(".deck-pick-art")?.addEventListener("click", (e) => {
      if (e.target.closest(".deck-zoom-btn")) return;
      if (card.cardType === "Oshi Holomem") {
        onSelectOshi?.(card);
        return;
      }
      const bulk = isDesktopPointer?.() && Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
      if (bulk && canQuickFillMax4(card)) {
        onAdjustCard?.(card, 4, { clampToMax: true });
      } else if (bulk && card.cardType === "Cheer") {
        onAdjustCard?.(card, 5);
      } else {
        onAdjustCard?.(card, 1);
      }
    });
    tile.querySelector(".deck-zoom-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      actions.openCardModal?.(card.productId);
    });

    if (isDesktopPointer?.()) {
      tile.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (card.cardType === "Oshi Holomem") {
          if (getDeckQtyForBrowserCard(card) > 0) {
            onRemoveCard?.(card);
          }
          return;
        }
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          onRemoveCard?.(card);
        } else {
          onAdjustCard?.(card, -1);
        }
      });
    }

    const actionsEl = tile.querySelector(".deck-pick-actions");
    if (actionsEl) bindDeckPickerActionEvents(actionsEl, card, callbacks);
  });

  renderPagination("deck-browser-pagination", pageData.page, pageData.totalPages, (nextPage) => {
    onPageChange?.(nextPage);
    const scrollBody = document.getElementById("deck-right-scroll-body");
    if (scrollBody && scrollBody.scrollHeight > scrollBody.clientHeight + 20) {
      scrollBody.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      document.getElementById("deck-browser-pane")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}
