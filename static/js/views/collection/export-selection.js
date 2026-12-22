// PDF selection is independent of inventory and keyed by exact productId.
export function selectedQuantity(selection, productId) {
  return selection.get(Number(productId)) ?? 0;
}

export function adjustSelectedQuantity(selection, card, delta) {
  const id = Number(card.productId);
  const previous = selectedQuantity(selection, id);
  // A stale selection may exceed stock. Allow explicit reductions, never increase it.
  if (delta > 0 && previous >= card.copies) return previous;
  const next = Math.max(0, Math.min(previous + delta, Math.max(previous, card.copies)));
  if (next) selection.set(id, next);
  else selection.delete(id);
  return next;
}

export function addUnselectedVisibleCopies(selection, cards) {
  for (const card of cards) {
    const id = Number(card.productId);
    if (card.copies > 0 && !selection.has(id)) selection.set(id, card.copies);
  }
}

export function selectedCollectionItems(items, selection) {
  return items.flatMap(card => {
    const copies = selectedQuantity(selection, card.productId);
    return copies > 0 ? [{ ...card, copies }] : [];
  });
}

export function selectionConflicts(items, selection) {
  const stock = new Map(items.map(card => [Number(card.productId), card.copies]));
  return [...selection].filter(([id, copies]) => copies > (stock.get(id) ?? 0))
    .map(([id, copies]) => ({ id, copies, available: stock.get(id) ?? 0 }));
}

// Keep the old metadata for selected impressions that disappeared from the fresh
// collection. Their requested quantity remains visible until the user changes it.
export function retainMissingSelectedItems(fresh, previous, selection) {
  const found = new Set(fresh.map(card => Number(card.productId)));
  return fresh.concat(previous.filter(card => selection.has(Number(card.productId)) && !found.has(Number(card.productId)))
    .map(card => ({ ...card, copies: 0 })));
}

export function selectedStockDecreased(previous, fresh, selection) {
  const before = new Map(previous.map(card => [Number(card.productId), card.copies]));
  const after = new Map(fresh.map(card => [Number(card.productId), card.copies]));
  return [...selection.keys()].some(id => (after.get(id) ?? 0) < (before.get(id) ?? 0));
}
