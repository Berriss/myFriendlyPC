// English edition. The effective date identifies the revision of the official list.
export const EN_RESTRICTIONS = {
  effectiveFrom: "2026-11-20",
  source: "https://en.hololive-official-cardgame.com/news_detail/deck-construction-rules/",
  limits: [
    { cardNumber: "hBP01-030", name: "IRyS", max: 1 },
    { cardNumber: "hBP07-101", name: "ASMR Microphone", max: 1 },
  ],
};

const normalize = (number) => String(number || "").trim().toUpperCase();
const restrictedNumbers = new Set(EN_RESTRICTIONS.limits.map((rule) => normalize(rule.cardNumber)));

export function isEnRestricted(cardNumber) {
  return restrictedNumbers.has(normalize(cardNumber));
}

export function evaluateEnRestrictions(deck) {
  const totals = new Map();
  let incomplete = Boolean(deck?.unresolvedCodes?.length);

  function count(number, quantity) {
    const key = normalize(number);
    const copies = Number(quantity);
    if (!key || !Number.isInteger(copies) || copies < 1) {
      incomplete = true;
      return;
    }
    totals.set(key, (totals.get(key) || 0) + copies);
  }

  if (deck?.oshiProductId) count(deck.oshiCard?.cardNumber || deck.oshiCardNumber, 1);
  if (Array.isArray(deck?.cards)) {
    for (const card of deck.cards) count(card?.cardNumber, card?.quantity);
  } else {
    // Gallery summaries contain counts by number instead of full card details.
    for (const [number, quantity] of Object.entries(deck?.cardQuantities || {})) {
      count(number, quantity);
    }
    if (!deck?.cardQuantities && (deck?.mainCount || deck?.cheerCount)) incomplete = true;
  }

  const excesses = [];
  for (const rule of EN_RESTRICTIONS.limits) {
    const quantity = totals.get(normalize(rule.cardNumber)) || 0;
    if (quantity > rule.max) excesses.push({ ...rule, quantity });
  }
  return { excesses, incomplete };
}
