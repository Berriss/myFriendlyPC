import { registerActions } from "./core/actions.js";
import {
  apiFetch,
  bindAuthAndShutdownEvents,
  configureRuntimeEnvironmentUI,
  showSnackbar,
  updateFirebaseAuthUI,
} from "./core/api.js";
import { bindCurrencyEvents, updateCurrencyUI } from "./core/currency.js";
import { bindPrivacyEvents, initPrivacy } from "./core/privacy.js";
import { canAccessView } from "./core/roles.js";
import { runtime, state } from "./core/state.js";
import { bindThemeEvents, initTheme } from "./core/theme.js";
import { bindValuationEvents, syncValuationSwitchControls } from "./core/valuation.js";
import { bindCardModalEvents, openCardModal } from "./components/card-modal.js";
import { bindAuditEvents, clearAuditView, loadAudit } from "./views/audit.js";
import {
  bindCatalogEvents,
  loadCards,
  renderCards,
  replaceSingleCardInDom,
  setupInfiniteObserver,
  updateResultsCountLabel,
  updateScrollModeUI,
} from "./views/catalog.js";
import {
  bindCollectionEvents,
  jumpToCatalogForAdding,
  loadCollectionCards,
  loadEditions,
  loadEditionsAndCollection,
  renderCollectionBalance,
  renderCollectionCards,
  renderEditionsGrid,
  replaceSingleCardInCollectionDom,
  updateCollectionSellableUI,
} from "./views/collection.js";
import {
  addMissingCardsToWishlistForDeck,
  bindDecksEvents,
  handleDecksAuthRoleChanged,
  loadDeckPresets,
  refreshLocalPresetCoverage,
  loadDecks,
  renderDeckPresetsView,
  renderDecksList,
  rerenderPresetEditorCurrency,
  syncEditingDeckOwnedCount,
} from "./views/decks/index.js";
import {
  openDeckComparePicker,
  openDeckCompareView,
  renderDeckCompareView,
} from "./views/decks/compare.js";
import { openDeckPdfModal } from "./views/decks/deck-pdf.js";
import { renderDeckPreview } from "./views/decks/preview.js";
import {
  adjustCardInEditingDeck,
  getEditingDeckCardState,
  openDeckEditorWithCompare,
  renderDeckBrowserGrid,
  renderDeckPanel,
  renderDeckStatsModal,
  renderStudioCompare,
  selectOshiForDeck,
  setDeckSubView,
  setStudioCompareRef,
  syncStudioFocusMode,
  updateDeckDirtyBadge,
} from "./views/decks/studio.js";
import { loadKpis, renderKpis } from "./views/kpis.js";
import { bindSimulatorEvents, initSimulatorView, openSimulatorWithDeck } from "./views/simulator/index.js";
import { bindTradingEvents, loadTrades, openTradeEditor, renderTradeEditorLiveVerdict, renderTradeEditorSideItems, renderTradesList, renderTradesSummary } from "./views/trading/index.js";
import { bindWishlistEvents, loadWishlist, renderWishlistView } from "./views/wishlist/index.js";
import { bindWishlistPdfEvents, openWishlistPdfModal } from "./views/wishlist-pdf.js";

function switchView(viewName, { resumeGallery = false } = {}) {
  if (!canAccessView(viewName)) {
    showSnackbar("Acceso restringido: solo el administrador puede acceder a Auditoría.");
    if (state.activeView !== "catalog") {
      switchView("catalog");
    }
    return;
  }
  if (viewName === "simulator") {
    const fromPreview = state.activeView === "decks" && !document.getElementById("deck-preview-view").classList.contains("hidden");
    document.getElementById("sim-recipe-back").classList.toggle("hidden", !fromPreview);
    if (state.activeView !== "decks") runtime.galleryOrigin = null;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  state.activeView = viewName;
  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.toggle("active", sec.id === `view-${viewName}`);
  });
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
  });
  document.body.classList.toggle("is-simulator-focus", viewName === "simulator");
  syncStudioFocusMode();

  if (viewName === "collection") {
    loadEditionsAndCollection();
  } else if (viewName === "wishlist") {
    loadWishlist();
  } else if (viewName === "decks" && !resumeGallery) {
    loadDecks();
    loadDeckPresets();
  } else if (viewName === "simulator") {
    initSimulatorView();
  } else if (viewName === "trading") {
    loadTrades();
  } else if (viewName === "audit") {
    loadAudit();
  }
}

function rerenderCurrencyViews({ skipKpis = false } = {}) {
  syncValuationSwitchControls();
  if (!skipKpis && state.kpis) renderKpis(state.kpis);
  if (state.activeView === "collection") {
    renderCollectionBalance(state.kpis, state.editions);
    renderEditionsGrid(state.editions);
    updateCollectionSellableUI(state.kpis);
    if (state.collectionView.scope === "sellable") {
      loadCollectionCards();
    } else if (state.collectionView.pageData) {
      renderCollectionCards(state.collectionView.pageData);
    }
  }
  if (state.activeView === "decks") {
    renderDecksList(state.decks);
    renderDeckPresetsView();
    if (state.previewDeck && !document.getElementById("deck-preview-view")?.classList.contains("hidden")) {
      renderDeckPreview(state.previewDeck);
    }
    if (!document.getElementById("deck-compare-view")?.classList.contains("hidden")) {
      renderDeckCompareView();
    }
    if (state.editingDeck && !document.getElementById("deck-builder-studio")?.classList.contains("hidden")) {
      renderDeckPanel();
      if (state.deckBuilder.browserPage) renderDeckBrowserGrid(state.deckBuilder.browserPage);
      if (!document.getElementById("deck-stats-modal")?.classList.contains("hidden")) renderDeckStatsModal();
      if (state.deckBuilder.rightTab === "compare") renderStudioCompare();
    }
    rerenderPresetEditorCurrency();
  }
  if (state.activeView === "trading") {
    renderTradesSummary(state.trading.summary);
    renderTradesList();
  }
  if (state.activeView === "wishlist") {
    renderWishlistView();
  }
  if (!document.getElementById("trade-editor-modal")?.classList.contains("hidden")) {
    renderTradeEditorSideItems("out");
    renderTradeEditorSideItems("in");
    renderTradeEditorLiveVerdict();
  }
  if (state.cardsPage) renderCards(state.cardsPage);
}

function rerenderPrivacyViews() {
  if (state.kpis) renderKpis(state.kpis);
  if (state.activeView === "collection") {
    renderCollectionBalance(state.kpis, state.editions);
    renderEditionsGrid(state.editions);
    updateCollectionSellableUI(state.kpis);
  }
}

async function handleValuationUpdated({ reloadData = false } = {}) {
  syncValuationSwitchControls();
  if (!reloadData) {
    if (state.kpis) renderKpis(state.kpis);
    if (state.activeView === "collection") {
      renderCollectionBalance(state.kpis, state.editions);
      renderEditionsGrid(state.editions);
      updateCollectionSellableUI(state.kpis);
    }
    return;
  }
  await Promise.all([loadKpis(), loadEditions()]);
  updateCollectionSellableUI(state.kpis);
  if (state.activeView === "collection") {
    renderCollectionBalance(state.kpis, state.editions);
    renderEditionsGrid(state.editions);
    if (state.collectionView.scope === "sellable") {
      await loadCollectionCards();
    }
  }
}

registerActions({
  updateDeckDirtyBadge,
  onCurrencyUpdated: rerenderCurrencyViews,
  onPrivacyUpdated: rerenderPrivacyViews,
  onValuationUpdated: handleValuationUpdated,
  loadKpis,
  loadCards,
  renderCards,
  replaceSingleCardInDom,
  updateResultsCountLabel,
  updateScrollModeUI,
  loadEditions,
  loadCollectionCards,
  renderCollectionBalance,
  replaceSingleCardInCollectionDom,
  jumpToCatalogForAdding,
  openCardModal,
  openWishlistPdfModal,
  loadWishlist,
  renderWishlistView,
  openTradeEditor,
  syncEditingDeckOwnedCount,
  loadDecks,
  loadDeckPresets,
  refreshLocalPresetCoverage,
  onAuthRoleChanged: handleDecksAuthRoleChanged,
  setDeckSubView,
  syncStudioFocusMode,
  getEditingDeckCardState,
  adjustCardInEditingDeck,
  selectOshiForDeck,
  addMissingCardsToWishlistForDeck,
  openDeckPdfModal,
  openDeckComparePicker,
  openDeckCompareView,
  renderDeckCompareView,
  openDeckEditorWithCompare,
  setStudioCompareRef,
  openSimulatorWithDeck,
  clearAuditView,
  switchView,
});

function bindGlobalEvents() {
  bindThemeEvents();
  bindPrivacyEvents();
  bindCurrencyEvents();
  bindValuationEvents();
  bindAuthAndShutdownEvents();
  bindCardModalEvents();
  bindCatalogEvents();
  bindCollectionEvents();
  bindWishlistEvents();
  bindWishlistPdfEvents();
  bindDecksEvents();
  bindSimulatorEvents();
  bindTradingEvents();
  bindAuditEvents();

  const kpiDisclosure = document.getElementById("global-kpi-disclosure");
  if (kpiDisclosure) {
    kpiDisclosure.open = localStorage.getItem("hocg-kpi-summary-open") === "true";
    kpiDisclosure.addEventListener("toggle", () => {
      localStorage.setItem("hocg-kpi-summary-open", String(kpiDisclosure.open));
    });
  }

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (document.getElementById("card-modal-backdrop")?.open || document.getElementById("wishlist-pdf-modal")?.open || document.getElementById("wishlist-clear-dialog")?.open) return;
    [
      "exchange-rate-modal",
      "sellable-cutoff-modal",
      "shutdown-modal",
      "signout-modal",
      "deck-stats-modal",
      "deck-import-modal",
      "deck-pdf-modal",
      "deck-compare-picker-modal",
      "simulator-deck-picker-modal",
      "preset-mulligan-modal",
      "trade-delete-modal",
      "wishlist-add-modal",
    ].forEach((id) => {
      document.getElementById(id)?.classList.add("hidden");
    });
  });

  const scrollTopBtn = document.getElementById("scroll-top-btn");
  if (scrollTopBtn) {
    const syncScrollTopVisibility = () => {
      if (window.scrollY > 300) {
        scrollTopBtn.classList.remove("hidden");
      } else {
        scrollTopBtn.classList.add("hidden");
      }
    };
    window.addEventListener("scroll", syncScrollTopVisibility, { passive: true });
    scrollTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    syncScrollTopVisibility();
  }
}

let cloudRefreshTimer = null;

async function init() {
  initTheme();
  initPrivacy();
  if (window.HololiveCloudBackend) {
    await window.HololiveCloudBackend.initPromise;
  }
  configureRuntimeEnvironmentUI();
  window.onFirebaseAuthChanged = (user) => {
    updateFirebaseAuthUI(user);
    if (state.activeView === "decks") {
      renderDeckPresetsView();
      if (state.previewDeckMode === "preset" && state.previewDeck && !document.getElementById("deck-preview-view")?.classList.contains("hidden")) {
        renderDeckPreview(state.previewDeck);
      }
    }
  };
  window.onCloudDataChanged = () => {
    if (!window.HololiveCloudBackend?.isCloudMode()) return;
    clearTimeout(cloudRefreshTimer);
    cloudRefreshTimer = setTimeout(() => {
      loadKpis();
      loadEditions();
      if (state.activeView === "catalog" && Date.now() >= runtime.suppressCloudCardsReloadUntil) loadCards();
      if (state.activeView === "collection" && Date.now() >= runtime.suppressCloudCardsReloadUntil) {
        loadCollectionCards();
      }
      if (state.activeView === "wishlist" && Date.now() >= runtime.suppressCloudCardsReloadUntil) {
        loadWishlist();
      }
      if (state.activeView === "decks") {
        loadDecks();
        loadDeckPresets();
        if (state.previewDeck && !document.getElementById("deck-preview-view")?.classList.contains("hidden")) {
          const endpoint =
            state.previewDeckMode === "preset"
              ? `/api/deck-presets/${encodeURIComponent(state.previewDeck.id)}`
              : `/api/decks/${encodeURIComponent(state.previewDeck.id)}`;
          const previous = state.previewDeck;
          apiFetch(endpoint)
            .then((fresh) => {
              if (state.previewDeck !== previous) return;
              state.previewDeck = fresh;
              renderDeckPreview(fresh);
            })
            .catch(() => {
              if (state.previewDeck === previous && state.previewDeckMode === "preset") {
                renderDeckPreview({ ...previous, coverageExact: false });
              }
            });
        }
        if (state.editingDeck && !document.getElementById("deck-builder-studio")?.classList.contains("hidden")) {
          renderDeckPanel();
          if (state.deckBuilder.browserPage) renderDeckBrowserGrid(state.deckBuilder.browserPage);
        }
      }
      if (state.activeView === "trading") {
        loadTrades();
      }
    }, 120);
  };
  updateCurrencyUI();
  syncValuationSwitchControls();
  bindGlobalEvents();
  setupInfiniteObserver();
  updateScrollModeUI();
  await Promise.all([loadKpis(), loadEditions(), loadCards()]);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
