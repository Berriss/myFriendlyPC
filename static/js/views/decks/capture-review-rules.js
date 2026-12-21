import { captureZone, isValidCaptureQuantity } from "./capture-rules.js";
import { evaluateDeckLogViews } from "./decklog-simplify.js";

export function captureReviewReason(row, rows, requireConfirmation = true) {
  if (row.excluded) return "";
  if (!["oshi", "main", "cheer"].includes(row.zone)) return "Revisa la sección.";
  if (!isValidCaptureQuantity(row.quantity)) return "Falta una cantidad válida.";
  if (row.zone === "oshi" && row.quantity !== 1) return "Oshi requiere una copia.";
  if (row.zone === "oshi" && rows.filter(r => !r.excluded && r.zone === "oshi").length > 1) return "Solo puede haber una Oshi incluida.";
  if (!row.card) return "Elige una impresión.";
  if (captureZone(row.card) !== row.zone || row.card.itemCategory === "sealed") return "La impresión no corresponde a la sección.";
  if (!row.card.cardNumber || (row.code && row.code.toUpperCase() !== row.card.cardNumber.toUpperCase())) return "La impresión contradice la identidad.";
  if (row.region === "jp" && !row.equivalenceConfirmed) return "Falta confirmar equivalencia EN.";
  if (requireConfirmation && !row.confirmed) return "Confirma la fila revisada.";
  return "";
}

export function captureReviewGroups(rows) {
  const pending = [], ready = [], excluded = [];
  for (const row of rows) {
    if (row.excluded) excluded.push(row);
    else if (captureReviewReason(row, rows)) pending.push(row);
    else ready.push(row);
  }
  return { pending, ready, excluded };
}

export function nextPendingCaptureRow(rows, activeId) {
  const index = rows.findIndex(row => row.id === activeId);
  const ordered = [...rows.slice(index + 1), ...rows.slice(0, index + 1)];
  return ordered.find(row => !row.excluded && captureReviewReason(row, rows)) || null;
}

export function captureAutomaticIdentity(row) {
  if (row.excluded || row.manualIdentity || row.card || row.region !== "en") return null;
  const top = row.artMatch?.candidates?.[0];
  if (row.artMatch?.confidence !== "high" || !top?.cardNumber ||
      (top.suggestedZone && top.suggestedZone !== row.zone) ||
      (row.code && row.code.toUpperCase() !== top.cardNumber.toUpperCase())) return null;
  return top.cardNumber;
}

export function capturePrintingChoices(code, catalog) {
  return catalog.filter(card => card.cardNumber?.toUpperCase() === code.toUpperCase() && card.itemCategory !== "sealed");
}

// The screenshot identifies a number, not a Deck Log manageId. Every possible
// source printing must converge through the existing Deck Log rule to the
// same active product. Otherwise the original impression remains unknown.
export function captureDeckLogPrinting(code, zone, index, catalog, simplify) {
  const choices = capturePrintingChoices(code, catalog).filter(card => captureZone(card) === zone);
  const entries = Object.values(index?.entries || {}).filter(entry =>
    entry.key?.gameTitleId === 8 && entry.key.region === "en" && entry.key.cardNumber.toUpperCase() === code.toUpperCase());
  if (!entries.length || !choices.length) return { reason: "Sin equivalencia verificable en el índice EN." };
  if (!simplify && (entries.length !== 1 || choices.length !== 1)) return { reason: "Hay varias impresiones posibles." };
  const products = new Set();
  for (const entry of entries) {
    const recipe = { title: "Capture review", code: "CAPTURE", region: "en", gameTitleId: 8,
      lines: [{ zone, cardNumber: entry.key.cardNumber, quantity: 1, manage_id: entry.key.manageId,
        rare: entry.rarity, img: entry.art?.ref }] };
    const result = evaluateDeckLogViews(recipe, index, choices);
    if (simplify && entry.basePrinting?.status !== "already_base" &&
        !result.changes.some(change => change.sourceIndex === 0)) {
      return { reason: "La regla Deck Log no verifica una base para todas las variantes." };
    }
    const view = simplify ? result.simplified : result.faithful;
    const resolution = view.lineResolutions[0];
    if (!view.complete || resolution?.allocations.length !== 1 || resolution.candidates.length !== 1) {
      return { reason: "Impresión base ambigua o ausente del catálogo." };
    }
    products.add(Number(resolution.allocations[0].productId));
  }
  const card = products.size === 1 && choices.find(c => Number(c.productId) === [...products][0]);
  return card ? { card, choices } : { reason: "Variantes con bases distintas." };
}

export function applyCapturePrinting(row, card, choices, rows) {
  row.card = card;
  row.choices = choices;
  row.equivalenceConfirmed = false;
  if (card) row.code = card.cardNumber;
  row.confirmed = Boolean(card && !row.excluded && !captureReviewReason(row, rows, false));
}

export function applyCaptureBatch(plans, rows) {
  return plans.map(({ row, card, choices }) => {
    const before = { card: row.card, choices: row.choices, code: row.code,
      confirmed: row.confirmed, equivalenceConfirmed: row.equivalenceConfirmed };
    applyCapturePrinting(row, card, choices, rows);
    row.editVersion = (row.editVersion || 0) + 1;
    return { row, before, version: row.editVersion };
  });
}

export function undoCaptureBatch(batch, rows) {
  let restored = 0;
  for (const entry of batch) {
    if (!rows.includes(entry.row) || entry.row.editVersion !== entry.version) continue;
    Object.assign(entry.row, entry.before);
    entry.row.editVersion++;
    restored++;
  }
  return restored;
}
