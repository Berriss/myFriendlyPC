export function classifyWishlistCategory(card) {
  if (!card) return "main";
  if (card.itemCategory === "sealed") return "sealed";
  if (card.cardType === "Oshi Holomem") return "oshi";
  if (card.cardType === "Cheer") return "cheer";
  return "main";
}

export function getCardUnitMarketUsd(card) {
  const raw = card?.marketPrice ?? card?.foilMarketPrice ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function getWishlistProgress(card) {
  const owned = Math.max(0, Number(card?.totalOwned || 0));
  const target = Math.max(1, Number(card?.wishlistTargetQty || 1));
  const covered = Math.min(owned, target);
  const pending = Math.max(0, target - owned);
  const isFulfilled = pending === 0;
  const pct = Math.min(100, Math.round((covered / target) * 100));
  const unitUsd = getCardUnitMarketUsd(card);

  return {
    owned,
    target,
    covered,
    pending,
    isFulfilled,
    pct,
    unitUsd,
  };
}

