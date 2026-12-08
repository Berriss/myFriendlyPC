let activeDrag = null;
let dndZonesBound = false;

/**
 * Enable HTML5 Drag & Drop only on fine-pointer (desktop) devices so mobile touch scrolling stays smooth.
 */
export function isDesktopDndEnabled() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: fine)").matches
  );
}

/**
 * Resolve the canonical deck drop zone for a card item.
 */
export function resolveDropZoneForCard(card) {
  if (!card) return "main";
  if (card.cardType === "Oshi Holomem" || card.zone === "oshi") return "oshi";
  if (card.cardType === "Cheer" || card.zone === "cheer") return "cheer";
  return "main";
}

function clearDragState() {
  activeDrag = null;
  document.body.classList.remove("is-deck-dragging-add", "is-deck-dragging-remove");
  document.querySelectorAll(".is-dragging, .is-drop-target, .is-drop-hover").forEach((el) => {
    el.classList.remove("is-dragging", "is-drop-target", "is-drop-hover");
  });
}

/**
 * Attach HTML5 drag source behavior to a browser card tile.
 */
export function attachBrowserCardDrag(tileEl, card) {
  if (!tileEl || !card || !isDesktopDndEnabled()) return;
  tileEl.draggable = true;

  tileEl.addEventListener("dragstart", (e) => {
    if (e.target.closest("button, input, select, textarea")) {
      e.preventDefault();
      return;
    }
    const targetZone = resolveDropZoneForCard(card);
    activeDrag = {
      source: "browser",
      productId: Number(card.productId),
      zone: targetZone,
      card,
    };
    try {
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "copy";
        e.dataTransfer.setData(
          "application/x-hocg-card",
          JSON.stringify({ source: "browser", productId: Number(card.productId), zone: targetZone })
        );
        e.dataTransfer.setData("text/plain", card.name || String(card.productId));
      }
    } catch (_) {}

    tileEl.classList.add("is-dragging");
    document.body.classList.add("is-deck-dragging-add");
    document.querySelectorAll(`[data-drop-zone="${targetZone}"]`).forEach((el) => {
      el.classList.add("is-drop-target");
    });
  });

  tileEl.addEventListener("dragend", () => {
    clearDragState();
  });
}

/**
 * Attach HTML5 drag source behavior to a card element inside the deck canvas.
 */
export function attachDeckCardDrag(el, item, { zone = "main", itemKey = "" } = {}) {
  if (!el || !item || !isDesktopDndEnabled()) return;
  el.draggable = true;

  el.addEventListener("dragstart", (e) => {
    if (e.target.closest("button, input, select, textarea")) {
      e.preventDefault();
      return;
    }
    activeDrag = {
      source: "deck",
      productId: Number(item.productId),
      zone,
      itemKey,
      card: item,
    };
    try {
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData(
          "application/x-hocg-card",
          JSON.stringify({ source: "deck", productId: Number(item.productId), zone, itemKey })
        );
        e.dataTransfer.setData("text/plain", item.name || String(item.productId));
      }
    } catch (_) {}

    el.classList.add("is-dragging");
    document.body.classList.add("is-deck-dragging-remove");
    document.getElementById("deck-browser-pane")?.classList.add("is-drop-target");
    document.getElementById("deck-remove-dropzone")?.classList.add("is-drop-target");
  });

  el.addEventListener("dragend", () => {
    clearDragState();
  });
}

/**
 * Bind dropzone listeners for the left deck canvas (add) and right browser pane (remove).
 */
export function bindDeckStudioDropZones({ onDropFromBrowser, onDropFromDeckRemove } = {}) {
  if (dndZonesBound) return;
  dndZonesBound = true;

  const panelPane = document.getElementById("deck-panel-pane");
  const browserPane = document.getElementById("deck-browser-pane");
  const removeZone = document.getElementById("deck-remove-dropzone");

  if (panelPane) {
    panelPane.addEventListener("dragover", (e) => {
      if (!activeDrag || activeDrag.source !== "browser") return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      const targetZone = activeDrag.zone;
      document.querySelectorAll("[data-drop-zone]").forEach((z) => {
        z.classList.toggle("is-drop-hover", z.getAttribute("data-drop-zone") === targetZone);
      });
    });

    panelPane.addEventListener("dragleave", (e) => {
      if (e.relatedTarget && panelPane.contains(e.relatedTarget)) return;
      document.querySelectorAll("[data-drop-zone]").forEach((z) => z.classList.remove("is-drop-hover"));
    });

    panelPane.addEventListener("drop", (e) => {
      if (!activeDrag || activeDrag.source !== "browser") return;
      e.preventDefault();
      const droppedCard = activeDrag.card;
      const bulk = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
      clearDragState();
      onDropFromBrowser?.(droppedCard, { bulk });
    });
  }

  if (browserPane) {
    browserPane.addEventListener("dragover", (e) => {
      if (!activeDrag || activeDrag.source !== "deck") return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      browserPane.classList.add("is-drop-hover");
      removeZone?.classList.add("is-drop-hover");
    });

    browserPane.addEventListener("dragleave", (e) => {
      if (e.relatedTarget && browserPane.contains(e.relatedTarget)) return;
      browserPane.classList.remove("is-drop-hover");
      removeZone?.classList.remove("is-drop-hover");
    });

    browserPane.addEventListener("drop", (e) => {
      if (!activeDrag || activeDrag.source !== "deck") return;
      e.preventDefault();
      const dragPayload = activeDrag;
      const removeAll = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
      clearDragState();
      onDropFromDeckRemove?.(dragPayload, { removeAll });
    });
  }
}
