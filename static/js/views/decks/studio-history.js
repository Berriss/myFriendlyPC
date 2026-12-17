const MAX_HISTORY_STEPS = 40;

let undoStack = [];
let redoStack = [];

function cloneDeckSnapshot(deck) {
  if (!deck) return null;
  return {
    oshiProductId: deck.oshiProductId ? Number(deck.oshiProductId) : null,
    oshiCard: deck.oshiCard ? { ...deck.oshiCard } : null,
    unresolvedCodes: [...(deck.unresolvedCodes || [])],
    cards: Array.isArray(deck.cards) ? deck.cards.map((c) => ({ ...c })) : [],
  };
}

/**
 * Reset both undo and redo stacks when opening, closing, or saving a deck.
 */
export function resetDeckHistory() {
  undoStack = [];
  redoStack = [];
}

/**
 * Push a deep snapshot of the deck before mutating it; clears the redo branch.
 */
export function pushDeckHistorySnapshot(deck) {
  const snap = cloneDeckSnapshot(deck);
  if (!snap) return;
  undoStack.push(snap);
  if (undoStack.length > MAX_HISTORY_STEPS) {
    undoStack.shift();
  }
  redoStack = [];
}

export function canUndoDeck() {
  return undoStack.length > 0;
}

export function canRedoDeck() {
  return redoStack.length > 0;
}

export function getDeckHistoryCounts() {
  return { undoCount: undoStack.length, redoCount: redoStack.length };
}

/**
 * Save current deck state to redoStack and return the previous snapshot, or null.
 */
export function undoDeckSnapshot(currentDeck) {
  if (!undoStack.length) return null;
  const currentSnap = cloneDeckSnapshot(currentDeck);
  if (currentSnap) {
    redoStack.push(currentSnap);
    if (redoStack.length > MAX_HISTORY_STEPS) {
      redoStack.shift();
    }
  }
  return undoStack.pop() || null;
}

/**
 * Save current deck state to undoStack and return the next redo snapshot, or null.
 */
export function redoDeckSnapshot(currentDeck) {
  if (!redoStack.length) return null;
  const currentSnap = cloneDeckSnapshot(currentDeck);
  if (currentSnap) {
    undoStack.push(currentSnap);
    if (undoStack.length > MAX_HISTORY_STEPS) {
      undoStack.shift();
    }
  }
  return redoStack.pop() || null;
}
