import { showDeckReturn } from "./gallery-return.js";
import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { state, runtime } from "../../core/state.js";
import {
  canQuickFillMax4,
  evaluateDeckRules,
  getDeckCardNumberCount,
  getQuickFillMax4Delta,
  isUnlimitedCopyCard,
} from "./rules.js";
import {
  getDeckQtyForBrowserCard,
  renderDeckBrowserCards,
  syncDeckBrowserCardsInPlaceWithCallbacks,
  syncDeckBrowserFilterUI,
  updateDeckNotesIndicator,
} from "./studio-browser.js";
import {
  renderDeckCanvas,
  renderDeckStatsModalContent,
  updateDeckHistoryButtons,
} from "./studio-canvas.js";
import {
  attachBrowserCardDrag,
  attachDeckCardDrag,
  bindDeckStudioDropZones,
  isDesktopDndEnabled,
} from "./studio-dnd.js";
import {
  pushDeckHistorySnapshot,
  redoDeckSnapshot,
  resetDeckHistory,
  undoDeckSnapshot,
} from "./studio-history.js";
import { normalizeCardCompareKey } from "./compare-rules.js";
import {
  bindStudioCompareEvents,
  renderStudioComparePane,
  updateStudioCompareIndicator,
} from "./studio-compare.js";

let deckBrowserSearchTimer = null;
let deckStudioEventsBound = false;

function closeStudioPopovers() {
  document.getElementById("deck-shortcuts-popover")?.classList.add("hidden");
  document.getElementById("deck-shortcuts-help-btn")?.setAttribute("aria-expanded", "false");
  document.getElementById("deck-mobile-more-menu")?.classList.add("hidden");
  document.getElementById("deck-mobile-more-btn")?.setAttribute("aria-expanded", "false");
}

function jumpAndFocusBrowserZone(zone) {
  setDeckRightTab("search");
  setDeckZoneTab(zone);
  if (window.matchMedia("(max-width: 899px)").matches) {
    setDeckMobilePane("browser");
  }
}

function getBrowserCallbacks() {
  return {
    onSelectOshi: (card) => selectOshiForDeck(card),
    onAdjustCard: (card, delta, opts) => adjustCardInEditingDeck(card, delta, opts),
    onRemoveCard: (card) => removeCardFromEditingDeck(card),
    onPageChange: (nextPage) => {
      state.deckBuilder.filters.page = nextPage;
      loadDeckBrowserCards();
    },
    onAttachBrowserDrag: attachBrowserCardDrag,
    isDesktopPointer: isDesktopDndEnabled,
  };
}

function getCanvasCallbacks() {
  return {
    onAdjustCard: (item, delta, opts) => adjustCardInEditingDeck(item, delta, opts),
    onRemoveCard: (item) => removeCardFromEditingDeck(item),
    onSelectOshiZone: () => jumpAndFocusBrowserZone("oshi"),
    onRemoveOshi: () => removeOshiFromEditingDeck(),
    onJumpZone: (zone) => jumpAndFocusBrowserZone(zone),
    onAttachDeckDrag: attachDeckCardDrag,
    isDesktopPointer: isDesktopDndEnabled,
  };
}

function applyDeckSnapshot(snapshot) {
  if (!state.editingDeck || !snapshot) return;
  state.editingDeck.oshiProductId = snapshot.oshiProductId ? Number(snapshot.oshiProductId) : null;
  state.editingDeck.oshiCard = snapshot.oshiCard ? { ...snapshot.oshiCard } : null;
  state.editingDeck.unresolvedCodes = snapshot.unresolvedCodes;
  state.editingDeck.cards = Array.isArray(snapshot.cards) ? snapshot.cards.map((c) => ({ ...c })) : [];
  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
}

/**
 * Sync body Focus Mode class (hides .kpi-grid everywhere and global .bottom-nav on mobile).
 */
export function syncStudioFocusMode() {
  const studioEl = document.getElementById("deck-builder-studio");
  const isStudioVisible =
    state.activeView === "decks" && Boolean(studioEl && !studioEl.classList.contains("hidden"));
  document.body.classList.toggle("is-deck-studio-focus", isStudioVisible);
  if (!isStudioVisible) {
    closeStudioPopovers();
  }
}

export function setDeckSubView(mode) {
  document.getElementById("decks-gallery-view")?.classList.toggle("hidden", mode !== "gallery");
  document.getElementById("deck-preview-view")?.classList.toggle("hidden", mode !== "preview");
  document.getElementById("deck-compare-view")?.classList.toggle("hidden", mode !== "compare");
  document.getElementById("deck-builder-studio")?.classList.toggle("hidden", mode !== "studio");
  document.getElementById("deck-preset-editor-view")?.classList.toggle("hidden", mode !== "preset-editor");
  syncStudioFocusMode();
  showDeckReturn(mode);
}

export function setDeckDirty(dirty) {
  state.deckBuilder.isDirty = Boolean(dirty);
  updateDeckDirtyBadge();
}

export function updateDeckDirtyBadge() {
  const badge = document.getElementById("deck-dirty-badge");
  if (!badge) return;
  const isCloud = Boolean(window.HololiveCloudBackend?.isCloudMode());
  const user = window.HololiveCloudBackend?.getCurrentUser();
  const deckId = state.editingDeck?.id;

  badge.classList.remove("is-dirty", "is-cloud-saved");
  if (state.deckBuilder.isDirty) {
    badge.textContent = "Sin guardar";
    badge.classList.add("is-dirty");
  } else if (!deckId) {
    badge.textContent = "Nuevo mazo";
  } else if (user && isCloud) {
    badge.textContent = "☁ Guardado";
    badge.classList.add("is-cloud-saved");
  } else {
    badge.textContent = "Guardado";
  }
}

export function setDeckRightTab(tab) {
  const resolved = tab === "notes" || tab === "compare" ? tab : "search";
  state.deckBuilder.rightTab = resolved;
  document.querySelectorAll("#deck-right-tabs [data-right-tab]").forEach((btn) => {
    const active = btn.getAttribute("data-right-tab") === resolved;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.getElementById("deck-right-search-pane")?.classList.toggle("hidden", resolved !== "search");
  document.getElementById("deck-right-notes-pane")?.classList.toggle("hidden", resolved !== "notes");
  document.getElementById("deck-right-compare-pane")?.classList.toggle("hidden", resolved !== "compare");
  if (resolved === "compare") {
    renderStudioComparePane();
  }
}

export function setDeckMobilePane(pane) {
  state.deckBuilder.mobilePane = pane === "deck" ? "deck" : "browser";
  const grid = document.querySelector(".deck-studio-grid");
  if (grid) grid.setAttribute("data-mobile-pane", state.deckBuilder.mobilePane);
  document.querySelectorAll("#deck-mobile-bottom-bar .deck-mobile-tab[data-deck-pane], .deck-mobile-tab[data-deck-pane]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-deck-pane") === state.deckBuilder.mobilePane);
  });
}

export function setDeckZoneTab(zone) {
  const f = state.deckBuilder.filters;
  f.zone = zone;
  f.page = 1;
  if (zone !== "main") {
    f.card_type = "";
    f.bloom_level = "";
    f.limited_only = false;
  }
  if ((zone === "cheer" || zone === "oshi") && f.color === "Colorless") {
    f.color = "";
  }
  document.querySelectorAll("#deck-zone-tabs .zone-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-zone") === zone);
  });
  syncDeckChipStates();
  loadDeckBrowserCards();
}

export function syncDeckChipStates() {
  syncDeckBrowserFilterUI();
}

export function resetDeckBrowserFilters({ reload = true } = {}) {
  const zone = state.deckBuilder.filters.zone || "main";
  state.deckBuilder.filters = {
    zone,
    q: "",
    color: "",
    card_type: "",
    bloom_level: "",
    limited_only: false,
    group_id: "",
    rarity: "",
    parallel: "all",
    owned_only: false,
    sort: "number_asc",
    page: 1,
    per_page: 40,
  };
  const qEl = document.getElementById("deck-card-search");
  if (qEl) qEl.value = "";
  const typeEl = document.getElementById("deck-filter-type");
  if (typeEl) typeEl.value = "";
  const bloomEl = document.getElementById("deck-filter-bloom");
  if (bloomEl) bloomEl.value = "";
  const edEl = document.getElementById("deck-filter-edition");
  if (edEl) edEl.value = "";
  const rarEl = document.getElementById("deck-filter-rarity");
  if (rarEl) rarEl.value = "";
  const parEl = document.getElementById("deck-filter-parallel");
  if (parEl) parEl.value = "all";
  const sortEl = document.getElementById("deck-filter-sort");
  if (sortEl) sortEl.value = "number_asc";
  const ownEl = document.getElementById("deck-filter-owned-only");
  if (ownEl) ownEl.checked = false;
  syncDeckChipStates();
  if (reload) loadDeckBrowserCards();
}

export function resetEditingDeckHistory() {
  resetDeckHistory();
  updateDeckHistoryButtons();
}

export function undoEditingDeck() {
  if (!state.editingDeck) return false;
  const prev = undoDeckSnapshot(state.editingDeck);
  if (!prev) return false;
  applyDeckSnapshot(prev);
  showSnackbar("↶ Cambio deshecho");
  return true;
}

export function redoEditingDeck() {
  if (!state.editingDeck) return false;
  const next = redoDeckSnapshot(state.editingDeck);
  if (!next) return false;
  applyDeckSnapshot(next);
  showSnackbar("↷ Cambio rehecho");
  return true;
}

export async function openDeckEditor(deckId) {
  let detail;
  if (!deckId) {
    detail = {
      id: null,
      name: "",
      oshiProductId: null,
      oshiCard: null,
      description: "",
      cards: [],
    };
  } else {
    detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
  }

  runtime.studioRecipe = document.getElementById("deck-preview-view").classList.contains("hidden") ? null : state.previewDeck;
  state.previewDeck = null;
  state.editingDeck = detail;
  resetEditingDeckHistory();
  setDeckDirty(false);
  document.getElementById("deck-name-input").value = detail.name || "";
  document.getElementById("deck-desc-input").value = detail.description || "";
  updateDeckNotesIndicator();

  state.deckBuilder.mobileFiltersOpen = false;
  document.getElementById("deck-more-filters")?.classList.add("hidden");
  state.deckCompare.studioRefDeck = null;
  state.deckCompare.studioRefMode = "preset";
  updateStudioCompareIndicator();
  setDeckRightTab("search");
  setDeckSubView("studio");

  const hasContent = Boolean(detail.id || detail.oshiProductId || (detail.cards && detail.cards.length));
  setDeckMobilePane(hasContent ? "deck" : "browser");

  resetDeckBrowserFilters({ reload: false });
  const initialZone = detail.oshiProductId ? "main" : "oshi";
  setDeckZoneTab(initialZone);
  renderDeckPanel();

  if (detail.oshiProductId && detail.oshiCard && detail.oshiCard.life == null) {
    const expectedOshiPid = Number(detail.oshiProductId);
    apiFetch(`/api/cards/${expectedOshiPid}`)
      .then((fullOshi) => {
        if (
          state.editingDeck === detail &&
          Number(detail.oshiProductId) === expectedOshiPid &&
          detail.oshiCard &&
          fullOshi?.life != null
        ) {
          detail.oshiCard.life = fullOshi.life;
          renderDeckPanel();
        }
      })
      .catch(() => {});
  }
}

export function closeDeckEditor({ discard = false, target = "gallery" } = {}) {
  if (!discard && state.deckBuilder.isDirty) {
    const ok = window.confirm("Tienes cambios sin guardar en el mazo. ¿Volver a Mis Mazos sin guardar?");
    if (!ok) return;
  }
  state.editingDeck = null;
  state.deckCompare.studioRefDeck = null;
  state.deckCompare.studioRefMode = "preset";
  updateStudioCompareIndicator();
  resetEditingDeckHistory();
  setDeckDirty(false);
  closeStudioPopovers();
  if (target === "preview") state.previewDeck = runtime.studioRecipe;
  setDeckSubView(target);
}

export async function loadDeckBrowserCards() {
  const f = state.deckBuilder.filters;
  const params = new URLSearchParams();
  params.set("item_category", "card");
  params.set("deck_zone", f.zone);
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.color) params.set("color", f.color);
  if (f.card_type && f.zone === "main") params.set("card_type", f.card_type);
  if (f.bloom_level && f.zone === "main") params.set("bloom_level", f.bloom_level);
  if (f.limited_only && f.zone === "main") params.set("limited_only", "true");
  if (f.group_id) params.set("group_id", f.group_id);
  if (f.rarity) params.set("rarity", f.rarity);
  if (f.parallel && f.parallel !== "all") params.set("parallel", f.parallel);
  if (f.owned_only) params.set("ownership", "owned");
  params.set("sort", f.sort);
  params.set("page", String(f.page));
  params.set("per_page", String(f.per_page));

  const metaEl = document.getElementById("deck-browser-meta");
  if (metaEl) metaEl.textContent = "Buscando cartas...";

  try {
    const pageData = await apiFetch(`/api/cards?${params.toString()}`);
    state.deckBuilder.browserPage = pageData;
    renderDeckBrowserGrid(pageData);
  } catch (err) {
    if (metaEl) metaEl.textContent = `Error: ${err.message}`;
  }
}

export function syncDeckBrowserCardsInPlace() {
  syncDeckBrowserCardsInPlaceWithCallbacks(getBrowserCallbacks());
}

export function renderDeckBrowserGrid(pageData) {
  renderDeckBrowserCards(pageData, getBrowserCallbacks());
}

export function renderDeckPanel() {
  renderDeckCanvas(state.editingDeck, getCanvasCallbacks());
  updateDeckNotesIndicator();
  updateStudioCompareIndicator();
  if (state.deckBuilder.rightTab === "compare") {
    renderStudioComparePane();
  }
}

export function removeOshiFromEditingDeck({ recordHistory = true } = {}) {
  const deck = state.editingDeck;
  if (!deck || !deck.oshiProductId) return;
  if (recordHistory) pushDeckHistorySnapshot(deck);
  deck.oshiProductId = null;
  deck.oshiCard = null;
  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
}

export function selectOshiForDeck(card, { recordHistory = true } = {}) {
  if (!state.editingDeck || !card) return;
  const nextPid = Number(card.productId);
  if (recordHistory && Number(state.editingDeck.oshiProductId) !== nextPid) {
    pushDeckHistorySnapshot(state.editingDeck);
  }
  state.editingDeck.oshiProductId = nextPid;
  state.editingDeck.oshiCard = {
    productId: nextPid,
    zone: "oshi",
    quantity: 1,
    ownedQuantity: card.totalOwned ?? card.ownedQuantity ?? 0,
    name: card.name,
    cardNumber: card.cardNumber || "",
    cardType: card.cardType || "Oshi Holomem",
    bloomLevel: card.bloomLevel || "",
    color: card.color || "",
    life: card.life ?? null,
    rarity: card.rarity || "",
    effectText: card.effectText || "",
    imageUrl: card.imageUrl || "",
    marketPrice: card.marketPrice ?? card.foilMarketPrice ?? null,
  };
  setDeckDirty(true);
  renderDeckPanel();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
  if (state.deckBuilder.filters.zone === "oshi") {
    setDeckZoneTab("main");
    showSnackbar(`★ Oshi elegida: ${card.name} — ahora arma tu Main Deck (50)`);
  } else {
    syncDeckBrowserCardsInPlace();
    showSnackbar(`★ Oshi actualizada: ${card.name}`);
  }
}

export function removeCardFromEditingDeck(cardOrItem, { recordHistory = true } = {}) {
  const deck = state.editingDeck;
  if (!deck || !cardOrItem) return;
  if (cardOrItem.cardType === "Oshi Holomem" || cardOrItem.zone === "oshi") {
    removeOshiFromEditingDeck({ recordHistory });
    return;
  }
  const pid = Number(cardOrItem.productId);
  const zone = cardOrItem.cardType === "Cheer" || cardOrItem.zone === "cheer" ? "cheer" : "main";
  const idx = deck.cards.findIndex((c) => Number(c.productId) === pid && (c.zone || "main") === zone);
  if (idx < 0) return;

  if (recordHistory) pushDeckHistorySnapshot(deck);
  deck.cards.splice(idx, 1);
  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
}

export function adjustCardInEditingDeck(
  cardOrItem,
  delta,
  { clampToMax = false, recordHistory = true } = {}
) {
  if (!state.editingDeck || !cardOrItem || !delta) return;
  if (cardOrItem.cardType === "Oshi Holomem" || cardOrItem.zone === "oshi") {
    if (delta > 0) selectOshiForDeck(cardOrItem, { recordHistory });
    else removeOshiFromEditingDeck({ recordHistory });
    return;
  }

  const deck = state.editingDeck;
  const pid = Number(cardOrItem.productId);
  const zone = cardOrItem.cardType === "Cheer" || cardOrItem.zone === "cheer" ? "cheer" : "main";
  const idx = deck.cards.findIndex((c) => Number(c.productId) === pid && (c.zone || "main") === zone);
  const existing = idx >= 0 ? deck.cards[idx] : null;
  const unlimited = isUnlimitedCopyCard(cardOrItem);

  if (!existing && delta < 0) return;

  if (delta > 0) {
    const rules = evaluateDeckRules(deck);
    if (zone === "cheer") {
      if (rules.cheerCount >= 20) {
        showSnackbar("Cheer Deck completo (máximo 20 cartas).");
        return;
      }
      delta = Math.min(delta, 20 - rules.cheerCount);
    } else if (clampToMax) {
      const maxAdd = getQuickFillMax4Delta(deck, cardOrItem);
      if (maxAdd <= 0) {
        if (rules.mainCount >= 50) {
          showSnackbar("Main Deck completo (máximo 50 cartas).");
        } else {
          showSnackbar(`Límite oficial: máximo 4 copias de ${cardOrItem.cardNumber || cardOrItem.name}.`);
        }
        return;
      }
      delta = maxAdd;
    } else {
      if (rules.mainCount + delta > 50) {
        showSnackbar("Main Deck completo (máximo 50 cartas).");
        return;
      }
      if (!unlimited) {
        const sameNum = getDeckCardNumberCount(deck, cardOrItem.cardNumber, pid, "main");
        if (sameNum + delta > 4) {
          showSnackbar(`Límite oficial: máximo 4 copias de ${cardOrItem.cardNumber || cardOrItem.name}.`);
          return;
        }
      }
    }
  }

  if (delta === 0) return;
  if (recordHistory) pushDeckHistorySnapshot(deck);

  if (existing) {
    const nextQty = Number(existing.quantity || 0) + delta;
    if (nextQty <= 0) {
      deck.cards.splice(idx, 1);
    } else {
      existing.quantity = nextQty;
    }
  } else if (delta > 0) {
    deck.cards.push({
      productId: pid,
      zone,
      quantity: delta,
      ownedQuantity: cardOrItem.totalOwned ?? cardOrItem.ownedQuantity ?? 0,
      name: cardOrItem.name,
      cardNumber: cardOrItem.cardNumber || "",
      cardType: cardOrItem.cardType || "",
      bloomLevel: cardOrItem.bloomLevel || "",
      color: cardOrItem.color || "",
      rarity: cardOrItem.rarity || "",
      effectText: cardOrItem.effectText || "",
      imageUrl: cardOrItem.imageUrl || "",
      marketPrice: cardOrItem.marketPrice ?? cardOrItem.foilMarketPrice ?? null,
    });
  }

  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
}

/**
 * Ajusta una entrada del comparador preservando la rareza existente del usuario y unificando el paso de historial.
 */
export function applyCompareTargetQtyInEditingDeck({ item, targetQty }) {
  const deck = state.editingDeck;
  if (!deck || !item) return;

  const zone = item.zone === "cheer" ? "cheer" : "main";
  const compareKey = item.key || normalizeCardCompareKey(item.displayCard, zone);
  const matchingEntries = (deck.cards || []).filter(
    (c) => normalizeCardCompareKey(c, c.zone || "main") === compareKey
  );
  const currentTotal = matchingEntries.reduce((sum, c) => sum + Number(c.quantity || 0), 0);
  const desired = Math.max(0, Number(targetQty || 0));
  let delta = desired - currentTotal;
  if (delta === 0) return;

  const refCard = item.cardA || item.cardB || item.displayCard;
  if (!refCard) return;

  if (delta > 0) {
    const rules = evaluateDeckRules(deck);
    if (zone === "cheer") {
      const freeCheer = Math.max(0, 20 - rules.cheerCount);
      if (freeCheer <= 0) {
        showSnackbar("Cheer Deck completo (máximo 20 cartas).");
        return;
      }
      delta = Math.min(delta, freeCheer);
    } else {
      const freeMain = Math.max(0, 50 - rules.mainCount);
      if (freeMain <= 0) {
        showSnackbar("Main Deck completo (máximo 50 cartas).");
        return;
      }
      const unlimited = isUnlimitedCopyCard(refCard);
      const maxCopyRoom = unlimited ? 50 : Math.max(0, 4 - currentTotal);
      if (maxCopyRoom <= 0) {
        showSnackbar(`Límite oficial: máximo 4 copias de ${refCard.cardNumber || refCard.name}.`);
        return;
      }
      delta = Math.min(delta, freeMain, maxCopyRoom);
    }
    if (delta <= 0) return;

    pushDeckHistorySnapshot(deck);
    if (matchingEntries.length > 0) {
      const primaryEntry = matchingEntries.slice().sort((a, b) => (b.quantity || 0) - (a.quantity || 0))[0];
      primaryEntry.quantity = Number(primaryEntry.quantity || 0) + delta;
    } else {
      const newCard = item.cardB || refCard;
      deck.cards.push({
        productId: Number(newCard.productId),
        zone,
        quantity: delta,
        ownedQuantity: item.ownedQuantity ?? newCard.ownedQuantity ?? 0,
        name: newCard.name,
        cardNumber: newCard.cardNumber || "",
        cardType: newCard.cardType || "",
        bloomLevel: newCard.bloomLevel || "",
        color: newCard.color || "",
        rarity: newCard.rarity || "",
        effectText: newCard.effectText || "",
        imageUrl: newCard.imageUrl || "",
        marketPrice: newCard.marketPrice ?? newCard.foilMarketPrice ?? null,
      });
    }
  } else {
    let toRemove = Math.min(currentTotal, Math.abs(delta));
    if (toRemove <= 0) return;
    pushDeckHistorySnapshot(deck);

    for (let i = deck.cards.length - 1; i >= 0 && toRemove > 0; i--) {
      const entry = deck.cards[i];
      if (normalizeCardCompareKey(entry, entry.zone || "main") !== compareKey) continue;
      const qty = Number(entry.quantity || 0);
      if (qty <= toRemove) {
        toRemove -= qty;
        deck.cards.splice(i, 1);
      } else {
        entry.quantity = qty - toRemove;
        toRemove = 0;
      }
    }
  }

  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
  if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) {
    renderDeckStatsModal();
  }
}

export function renderStudioCompare() {
  renderStudioComparePane();
}

export function setStudioCompareRef(refDeck, refMode = "preset") {
  state.deckCompare.studioRefDeck = refDeck || null;
  state.deckCompare.studioRefMode = refMode === "user" ? "user" : "preset";
  updateStudioCompareIndicator();
  setDeckRightTab("compare");
  if (refDeck && window.matchMedia("(max-width: 899px)").matches) {
    setDeckMobilePane("browser");
  }
}

export async function openDeckEditorWithCompare(deckId, refDeck, refMode = "preset") {
  if (state.deckBuilder.isDirty && !window.confirm("Hay un borrador sin guardar. ¿Descartarlo y abrir el mazo?")) return;
  await openDeckEditor(deckId);
  if (state.editingDeck && refDeck) {
    setStudioCompareRef(refDeck, refMode);
  }
}

/**
 * Expose editing deck context for Card Modal's live deck bar without importing views from components.
 */
export function getEditingDeckCardState(card) {
  const studioEl = document.getElementById("deck-builder-studio");
  const isStudioActive =
    state.activeView === "decks" &&
    Boolean(state.editingDeck) &&
    Boolean(studioEl && !studioEl.classList.contains("hidden"));
  if (!isStudioActive || !card || card.itemCategory === "sealed") {
    return { active: false };
  }

  const deck = state.editingDeck;
  const rules = evaluateDeckRules(deck);
  const isOshi = card.cardType === "Oshi Holomem";
  if (isOshi) {
    const isSelectedOshi = Number(deck.oshiProductId) === Number(card.productId);
    return {
      active: true,
      isOshi: true,
      zone: "oshi",
      isSelectedOshi,
      qty: isSelectedOshi ? 1 : 0,
      zoneCount: rules.hasOshi ? 1 : 0,
      zoneMax: 1,
    };
  }

  const zone = card.cardType === "Cheer" ? "cheer" : "main";
  const qty = getDeckQtyForBrowserCard(card);
  const unlimited = isUnlimitedCopyCard(card);
  const zoneCount = zone === "cheer" ? rules.cheerCount : rules.mainCount;
  const zoneMax = zone === "cheer" ? 20 : 50;
  const sameNum = unlimited ? qty : getDeckCardNumberCount(deck, card.cardNumber, card.productId, zone);
  const canAddOne = zoneCount < zoneMax && (unlimited || sameNum < 4);
  const canQuickMax4 = canQuickFillMax4(card);
  const max4Delta = canQuickMax4 ? getQuickFillMax4Delta(deck, card) : 0;
  const canAddFiveCheer = zone === "cheer" && zoneCount < zoneMax;

  return {
    active: true,
    isOshi: false,
    zone,
    isSelectedOshi: false,
    qty,
    unlimited,
    sameNum,
    zoneCount,
    zoneMax,
    canAddOne,
    canQuickMax4,
    max4Delta,
    canAddFiveCheer,
  };
}

export function renderDeckStatsModal() {
  renderDeckStatsModalContent(state.editingDeck, {
    onAdjustCard: (item, delta) => adjustCardInEditingDeck(item, delta),
  });
}

function handleClearEditingDeck() {
  if (!state.editingDeck) return;
  if (!state.editingDeck.cards.length && !state.editingDeck.oshiProductId) return;
  if (!window.confirm("¿Vaciar todas las cartas de este mazo?")) return;
  pushDeckHistorySnapshot(state.editingDeck);
  state.editingDeck.oshiProductId = null;
  state.editingDeck.oshiCard = null;
  state.editingDeck.cards = [];
  state.editingDeck.unresolvedCodes = [];
  setDeckDirty(true);
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();
}

export function bindDeckStudioEvents() {
  if (deckStudioEventsBound) return;
  deckStudioEventsBound = true;

  bindDeckStudioDropZones({
    onDropFromBrowser: (card, { bulk } = {}) => {
      if (!card) return;
      if (card.cardType === "Oshi Holomem") {
        selectOshiForDeck(card);
      } else if (bulk && canQuickFillMax4(card)) {
        adjustCardInEditingDeck(card, 4, { clampToMax: true });
      } else if (bulk && card.cardType === "Cheer") {
        adjustCardInEditingDeck(card, 5);
      } else {
        adjustCardInEditingDeck(card, 1);
      }
    },
    onDropFromDeckRemove: (dragData, { removeAll } = {}) => {
      if (!dragData?.card) return;
      if (dragData.zone === "oshi" || dragData.card.cardType === "Oshi Holomem") {
        removeOshiFromEditingDeck();
      } else if (removeAll) {
        removeCardFromEditingDeck(dragData.card);
      } else {
        adjustCardInEditingDeck(dragData.card, -1);
      }
    },
  });

  document.getElementById("clear-deck-btn")?.addEventListener("click", handleClearEditingDeck);
  document.getElementById("deck-name-input")?.addEventListener("input", () => setDeckDirty(true));
  document.getElementById("deck-desc-input")?.addEventListener("input", () => {
    setDeckDirty(true);
    updateDeckNotesIndicator();
  });

  document.getElementById("deck-undo-btn")?.addEventListener("click", () => undoEditingDeck());
  document.getElementById("deck-redo-btn")?.addEventListener("click", () => redoEditingDeck());
  document.getElementById("deck-mobile-undo-btn")?.addEventListener("click", () => undoEditingDeck());

  document.querySelectorAll("#deck-right-tabs [data-right-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setDeckRightTab(btn.getAttribute("data-right-tab")));
  });

  document.getElementById("deck-jump-main-browser-btn")?.addEventListener("click", () => jumpAndFocusBrowserZone("main"));
  document.getElementById("deck-jump-cheer-browser-btn")?.addEventListener("click", () => jumpAndFocusBrowserZone("cheer"));

  document.querySelectorAll("#deck-mobile-bottom-bar [data-deck-pane], .deck-mobile-tab[data-deck-pane]").forEach((btn) => {
    btn.addEventListener("click", () => setDeckMobilePane(btn.getAttribute("data-deck-pane")));
  });

  document.getElementById("mobile-tab-stats")?.addEventListener("click", () => {
    renderDeckStatsModal();
    document.getElementById("deck-stats-modal")?.classList.remove("hidden");
  });

  // Shortcuts popover toggle & outside close
  document.getElementById("deck-shortcuts-help-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = document.getElementById("deck-shortcuts-popover");
    if (!pop) return;
    const willOpen = pop.classList.contains("hidden");
    pop.classList.toggle("hidden", !willOpen);
    e.currentTarget.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });

  // Mobile overflow menu
  document.getElementById("deck-mobile-more-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("deck-mobile-more-menu");
    if (!menu) return;
    const willOpen = menu.classList.contains("hidden");
    menu.classList.toggle("hidden", !willOpen);
    e.currentTarget.setAttribute("aria-expanded", willOpen ? "true" : "false");
    if (willOpen) menu.querySelector("button:not(.hidden)")?.focus();
  });

  const openPdfFromEditingDeck = () => {
    if (!state.editingDeck) return;
    const titleVal = document.getElementById("deck-name-input")?.value.trim();
    actions.openDeckPdfModal?.({
      ...state.editingDeck,
      name: titleVal || state.editingDeck.name || "Mi Mazo",
    });
  };

  document.getElementById("studio-export-pdf-btn")?.addEventListener("click", openPdfFromEditingDeck);

  document.getElementById("mobile-menu-notes-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    setDeckRightTab("notes");
    setDeckMobilePane("browser");
    document.getElementById("deck-desc-input")?.focus();
  });
  document.getElementById("mobile-menu-pdf-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    openPdfFromEditingDeck();
  });
  document.getElementById("mobile-menu-copy-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    document.getElementById("copy-deck-text-btn")?.click();
  });
  document.getElementById("mobile-menu-export-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    document.getElementById("export-deck-json-btn")?.click();
  });
  document.getElementById("mobile-menu-duplicate-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    document.getElementById("duplicate-deck-btn")?.click();
  });
  document.getElementById("mobile-menu-clear-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    handleClearEditingDeck();
  });
  document.getElementById("mobile-menu-delete-btn")?.addEventListener("click", () => {
    closeStudioPopovers();
    document.getElementById("delete-deck-btn")?.click();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#deck-shortcuts-wrap")) {
      document.getElementById("deck-shortcuts-popover")?.classList.add("hidden");
      document.getElementById("deck-shortcuts-help-btn")?.setAttribute("aria-expanded", "false");
    }
    if (!e.target.closest("#deck-mobile-more-wrap")) {
      document.getElementById("deck-mobile-more-menu")?.classList.add("hidden");
      document.getElementById("deck-mobile-more-btn")?.setAttribute("aria-expanded", "false");
    }
  });

  // Global keyboard shortcuts (Undo / Redo + Escape popovers) when Studio is visible
  document.addEventListener("keydown", (e) => {
    const studioEl = document.getElementById("deck-builder-studio");
    if (state.activeView !== "decks" || !state.editingDeck || !studioEl || studioEl.classList.contains("hidden")) {
      return;
    }
    if (e.key === "Escape") {
      if (e.target.closest("#deck-mobile-more-wrap")) document.getElementById("deck-mobile-more-btn")?.focus();
      closeStudioPopovers();
      return;
    }

    const activeTag = document.activeElement?.tagName || "";
    if (
      activeTag === "INPUT" ||
      activeTag === "TEXTAREA" ||
      activeTag === "SELECT" ||
      document.activeElement?.isContentEditable
    ) {
      return;
    }

    const blockingModalOpen = [
      "card-modal-backdrop",
      "deck-import-modal",
      "deck-pdf-modal",
      "deck-compare-picker-modal",
      "exchange-rate-modal",
      "shutdown-modal",
      "signout-modal",
    ].some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
    if (blockingModalOpen) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lowerKey = String(e.key || "").toLowerCase();
      if (lowerKey === "z" && !e.shiftKey) {
        e.preventDefault();
        undoEditingDeck();
      } else if ((lowerKey === "y" && !e.shiftKey) || (lowerKey === "z" && e.shiftKey)) {
        e.preventDefault();
        redoEditingDeck();
      }
    }
  });

  document.querySelectorAll("#deck-zone-tabs .zone-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setDeckZoneTab(btn.getAttribute("data-zone")));
  });

  document.getElementById("deck-card-search")?.addEventListener("input", (e) => {
    clearTimeout(deckBrowserSearchTimer);
    deckBrowserSearchTimer = setTimeout(() => {
      state.deckBuilder.filters.q = e.target.value;
      state.deckBuilder.filters.page = 1;
      loadDeckBrowserCards();
    }, 220);
  });

  document.getElementById("deck-more-filters-toggle")?.addEventListener("click", () => {
    if (window.matchMedia("(max-width: 899px)").matches) {
      state.deckBuilder.mobileFiltersOpen = !state.deckBuilder.mobileFiltersOpen;
      if (state.deckBuilder.mobileFiltersOpen) {
        document.getElementById("deck-more-filters")?.classList.remove("hidden");
      }
      syncDeckChipStates();
    } else {
      document.getElementById("deck-more-filters")?.classList.toggle("hidden");
      syncDeckChipStates();
    }
  });
  document.getElementById("deck-clear-filters-btn")?.addEventListener("click", () => resetDeckBrowserFilters());

  document.querySelectorAll("#deck-color-chips [data-deck-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextColor = btn.getAttribute("data-deck-color");
      state.deckBuilder.filters.color =
        nextColor && state.deckBuilder.filters.color === nextColor ? "" : nextColor;
      state.deckBuilder.filters.page = 1;
      syncDeckChipStates();
      loadDeckBrowserCards();
    });
  });

  document.getElementById("deck-filter-type")?.addEventListener("change", (e) => {
    const f = state.deckBuilder.filters;
    const val = e.target.value;
    if (val === "LIMITED") {
      f.limited_only = true;
      f.card_type = "";
      f.color = "";
      f.bloom_level = "";
    } else if (val === "Support") {
      f.limited_only = false;
      f.card_type = "Support";
      f.color = "";
      f.bloom_level = "";
    } else {
      f.limited_only = false;
      f.card_type = val;
    }
    f.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });

  document.getElementById("deck-filter-bloom")?.addEventListener("change", (e) => {
    const f = state.deckBuilder.filters;
    const bloomVal = e.target.value;
    f.bloom_level = bloomVal;
    if (bloomVal) {
      f.limited_only = false;
      if (f.card_type === "Support") f.card_type = "";
    }
    f.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });

  document.getElementById("deck-filter-limited-btn")?.addEventListener("click", () => {
    const f = state.deckBuilder.filters;
    f.limited_only = !f.limited_only;
    f.card_type = "";
    if (f.limited_only) {
      f.color = "";
      f.bloom_level = "";
    }
    f.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });

  document.getElementById("deck-filter-edition")?.addEventListener("change", (e) => {
    state.deckBuilder.filters.group_id = e.target.value;
    state.deckBuilder.filters.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });
  document.getElementById("deck-filter-rarity")?.addEventListener("change", (e) => {
    state.deckBuilder.filters.rarity = e.target.value;
    state.deckBuilder.filters.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });
  document.getElementById("deck-filter-parallel")?.addEventListener("change", (e) => {
    state.deckBuilder.filters.parallel = e.target.value;
    state.deckBuilder.filters.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });
  document.getElementById("deck-filter-sort")?.addEventListener("change", (e) => {
    state.deckBuilder.filters.sort = e.target.value;
    state.deckBuilder.filters.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });
  document.getElementById("deck-filter-owned-only")?.addEventListener("change", (e) => {
    state.deckBuilder.filters.owned_only = e.target.checked;
    state.deckBuilder.filters.page = 1;
    syncDeckChipStates();
    loadDeckBrowserCards();
  });

  document.getElementById("deck-view-list")?.addEventListener("click", () => {
    state.deckBuilder.deckViewMode = "list";
    localStorage.setItem("hocg-deck-view", "list");
    renderDeckPanel();
  });
  document.getElementById("deck-view-visual")?.addEventListener("click", () => {
    state.deckBuilder.deckViewMode = "visual";
    localStorage.setItem("hocg-deck-view", "visual");
    renderDeckPanel();
  });

  document.getElementById("open-deck-stats-btn")?.addEventListener("click", () => {
    renderDeckStatsModal();
    document.getElementById("deck-stats-modal")?.classList.remove("hidden");
  });
  document.getElementById("deck-stats-close")?.addEventListener("click", () => {
    document.getElementById("deck-stats-modal")?.classList.add("hidden");
  });
  document.getElementById("deck-stats-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "deck-stats-modal") e.target.classList.add("hidden");
  });

  bindStudioCompareEvents({
    onUseOshi: (oshiCard) => selectOshiForDeck(oshiCard),
    onApplyTargetQty: ({ item, targetQty }) => applyCompareTargetQtyInEditingDeck({ item, targetQty }),
    onPickRef: () => actions.openDeckComparePicker?.(state.editingDeck, "user", "studio"),
    onClearRef: () => setStudioCompareRef(null),
    onQuickPick: async (mode, id) => {
      try {
        const endpoint = mode === "preset"
          ? `/api/deck-presets/${encodeURIComponent(id)}`
          : `/api/decks/${encodeURIComponent(id)}`;
        const detail = await apiFetch(endpoint);
        setStudioCompareRef(detail, mode);
      } catch (err) {
        showSnackbar(`Error al cargar referencia: ${err.message}`);
      }
    },
  });

  window.addEventListener("resize", () => {
    const studioEl = document.getElementById("deck-builder-studio");
    if (studioEl && !studioEl.classList.contains("hidden")) {
      syncDeckChipStates();
    }
  });
}
