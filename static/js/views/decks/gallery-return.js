import { state, runtime } from "../../core/state.js";

const gallery = () => document.getElementById("decks-gallery-view");

// Remember the launch control before a picker or an asynchronous load takes focus.
export function bindGalleryOrigin() {
  gallery().addEventListener("click", event => {
    const card = event.target.closest("[data-open-preset], [data-open-deck]");
    const button = event.target.closest("button, summary");
    if (!card && !button?.matches("#new-deck-btn,#open-deck-import-btn,#new-deck-preset-btn,#gallery-compare-btn")) return;
    const trigger = button || card.querySelector('[data-preset-action="preview"], [data-deck-action="preview"]');
    runtime.galleryOrigin = {
      tab: state.deckPresetsView.tab,
      y: window.scrollY,
      trigger,
      cardId: card?.dataset.openPreset || card?.dataset.openDeck,
      action: trigger?.dataset.presetAction || trigger?.dataset.deckAction,
    };
  }, true);
}

function restoreGalleryOrigin() {
  const origin = runtime.galleryOrigin;
  runtime.galleryOrigin = null;
  const tab = origin?.tab || "mine";
  const fallback = document.getElementById("decks-tab-" + tab);
  if (state.deckPresetsView.tab !== tab) fallback?.click();
  let target = origin?.trigger;
  if (!target?.isConnected && origin?.cardId) {
    const attr = tab === "presets" ? "preset" : "deck";
    const card = gallery().querySelector(`[data-open-${attr}="${CSS.escape(origin.cardId)}"]`);
    target = card?.querySelector(`[data-${attr}-action="${CSS.escape(origin.action || "preview")}"]`);
  }
  if (!target?.getClientRects().length) target = target?.closest("details")?.querySelector("summary") || fallback;
  target?.focus({ preventScroll: true });
  window.scrollTo({ top: origin?.y || 0, behavior: "instant" });
  if (!origin) fallback?.scrollIntoView({ block: "nearest", behavior: "instant" });
}

export function showDeckReturn(mode) {
  if (mode !== "studio") runtime.studioRecipe = null;
  const bar = document.getElementById("deck-return-bar");
  bar.classList.toggle("hidden", mode === "gallery");
  if (mode === "gallery") {
    restoreGalleryOrigin();
    return;
  }
  const previous = document.getElementById("studio-recipe-back");
  previous.classList.toggle("hidden", mode !== "studio" || !runtime.studioRecipe);
  previous.textContent = state.previewDeckMode === "preset" ? "Volver a la receta" : "Volver a la vista previa";
  const back = document.getElementById("close-deck-preview");
  bar.querySelector("strong").textContent = {
    studio: "Studio", preview: state.previewDeckMode === "preset" ? "Receta Trial" : "Vista previa",
    compare: "Comparador", "preset-editor": "Editor Trial",
  }[mode];
  for (const id of ["compare-back-btn", "preset-editor-back-btn"]) {
    const button = document.getElementById(id);
    button.classList.toggle("hidden", !button.dataset.previous || button.dataset.previous !== mode);
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  back.focus({ preventScroll: true });
}
