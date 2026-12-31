import { getCardUnitMarketUsd } from "../../core/wishlist.js";

const formats = {
  CLP: new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }),
  USD: new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

export function createSaleDraft(rate) {
  return {
    enabled: false, currency: "CLP", step: 0,
    rate: Number.isFinite(rate) && rate > 0 ? rate : null,
    market: new Map(),
    edits: { CLP: new Map(), USD: new Map() },
  };
}

export function rememberMarket(draft, cards) {
  for (const card of cards) {
    const id = Number(card.productId);
    if (!draft.market.has(id)) draft.market.set(id, getCardUnitMarketUsd(card));
  }
}

function convertedReference(draft, id, step) {
  const usd = draft.market.get(id);
  if (!usd || (draft.currency === "CLP" && !draft.rate)) return null;
  const multiple = draft.currency === "USD" ? 0.01 : step || 1;
  const amount = draft.currency === "USD" ? usd : usd * draft.rate;
  // Convert once, then correct fractional ties such as 1.005 USD before rounding.
  const units = amount / multiple;
  const rounded = Math.max(1, Math.round(units + Number.EPSILON * units));
  if (!Number.isSafeInteger(rounded)) return null;
  return draft.currency === "USD" ? rounded / 100 : rounded * multiple;
}

export function suggestedPrice(draft, id, step = draft.step) {
  const result = convertedReference(draft, id, step);
  return result != null && result <= priceLimit(draft.currency) ? result : null;
}

// Unit reference before sale rounding, overrides or quantity. Keep the catalog order on ties.
export function marketReference(draft, id) {
  return convertedReference(draft, id, 0);
}

export function orderByMarket(items, draft, order) {
  if (order !== "desc" && order !== "asc") return items;
  const direction = order === "desc" ? -1 : 1;
  return items.map(card => ({ card, price: marketReference(draft, Number(card.productId)) }))
    .sort((a, b) => {
      if (a.price == null || b.price == null) return Number(a.price == null) - Number(b.price == null);
      return direction * (a.price - b.price);
    })
    .map(entry => entry.card);
}

function priceLimit(currency) {
  return currency === "CLP" ? 99999999 : 99999.99;
}

export function priceWidth(label, copies) {
  const length = label.length + String(copies).length;
  return length > 12 ? "is-long" : length > 10 ? "is-wide" : "";
}

export function formatSalePrice(value, currency) {
  return value == null ? "Sin precio" : "$" + formats[currency].format(value);
}

export function priceFor(draft, id) {
  const { currency, edits } = draft;
  const manual = edits[currency].has(id);
  const suggestion = suggestedPrice(draft, id);
  const raw = manual ? edits[currency].get(id) : null;
  const valid = !manual || ((currency === "CLP" ? /^\d+$/ : /^\d+(?:[.,]\d{1,2})?$/).test(raw) &&
    Number(raw.replace(",", ".")) <= priceLimit(currency));
  const value = manual ? Number(raw.replace(",", ".")) : suggestion;
  const field = raw ?? (suggestion == null ? "" : suggestion.toFixed(currency === "CLP" ? 0 : 2));
  return { manual, valid, field, suggestion, label: valid ? formatSalePrice(value, currency) : "Revisar" };
}

// Resolve only the chosen IDs. Never pass seller notes, drafts or market values to the PDF.
export function saleSummary(draft, chosen) {
  if (!draft.enabled) return null;
  const labels = new Map();
  let missing = 0;
  let overrides = 0;
  let invalid = 0;
  for (const card of chosen) {
    const id = Number(card.productId);
    const price = priceFor(draft, id);
    if (!price.valid) invalid++;
    else if (price.manual) overrides++;
    else if (price.suggestion == null) missing++;
    labels.set(id, price.label);
  }
  return { currency: draft.currency, labels, missing, overrides, invalid };
}
