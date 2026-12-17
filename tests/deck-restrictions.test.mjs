import assert from "node:assert/strict";
import test from "node:test";
import { EN_RESTRICTIONS, evaluateEnRestrictions } from "../static/js/views/decks/en-restrictions.js";
import { renderEnBadge, renderEnWarnings } from "../static/js/views/decks/en-restrictions-ui.js";

if (!Object.getOwnPropertyDescriptor(globalThis, "localStorage")?.value) {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
}
const { canQuickFillMax4, evaluateDeckRules, getQuickFillMax4Delta } =
  await import("../static/js/views/decks/rules.js");

const irys = { cardNumber: "hBP01-030", productId: 1, quantity: 1 };
const mic = { cardNumber: "hBP07-101", productId: 2, quantity: 1, cardType: "Support" };
const debut = {
  cardNumber: "hBP01-009", cardType: "Holomem", bloomLevel: "Debut",
  effectText: "You may include any number", quantity: 48,
};
const cheer = { cardNumber: "hY01-001", zone: "cheer", quantity: 20 };
const double = [irys, { ...irys, productId: 3 }, mic, { ...mic, productId: 4 }];

test("limits are independent per number and deck, regardless of name, LIMITED or region", () => {
  for (const decklogRegion of ["jp", "en"]) {
    const other = { ...mic, cardNumber: "hBP05-074", name: "IRyS", effectText: "LIMITED:", quantity: 4 };
    const { enRestrictions } = evaluateDeckRules({ cards: [irys, mic, other], decklogRegion });
    assert.deepEqual(enRestrictions, { incomplete: false, excesses: [] });
    assert.equal(renderEnWarnings(enRestrictions), "");
  }
});

test("both prints are counted once per number in detail and gallery", () => {
  const review = evaluateEnRestrictions({ cards: double });
  const summary = { cardQuantities: { " hbp01-030 ": 2, "hBP07-101": 2 } };
  assert.deepEqual(evaluateEnRestrictions(summary), review);
  assert.deepEqual(review.excesses, [
    { name: "IRyS", cardNumber: "hBP01-030", quantity: 2, max: 1 },
    { name: "ASMR Microphone", cardNumber: "hBP07-101", quantity: 2, max: 1 },
  ]);
  assert.match(renderEnBadge(summary), /Excede el límite EN/);
  const html = renderEnWarnings(review);
  assert.equal(EN_RESTRICTIONS.effectiveFrom, "2026-11-20");
  assert.match(html, /20 de noviembre de 2026/);
  assert.match(html, /https:\/\/en\.hololive-official-cardgame\.com\/news_detail\/deck-construction-rules\//);
  assert.equal(html.match(/2 copias · Máximo EN 1/g).length, 2);
});

test("structure and cards are preserved for complete and incomplete decks", () => {
  const cards = [{ ...mic, quantity: 2 }, debut, cheer];
  const deck = { cards, oshiProductId: 7, oshiCard: { cardNumber: "hBP01-001" } };
  const before = structuredClone(deck);
  const full = evaluateDeckRules(deck);
  const draft = evaluateDeckRules({ cards: cards.slice(0, 1) });
  assert.equal(full.isLegal, true);
  assert.equal(draft.isLegal, false);
  assert.deepEqual(full.violations, []);
  assert.deepEqual(full.hints, []);
  assert.equal(full.enRestrictions.excesses.length, 1);
  assert.deepEqual(full.enRestrictions, draft.enRestrictions);
  assert.deepEqual(deck, before);
});

test("unknown items do not hide known excesses", () => {
  for (const source of [
    { cards: [...double, { productId: 99, quantity: 1 }] },
    { cards: double, unresolvedCodes: ["unknown"] },
    { cardQuantities: { "": 1, "hBP01-030": 2, "hBP07-101": 2 } },
  ]) {
    const review = evaluateEnRestrictions(source);
    assert.equal(review.excesses.length, 2);
    assert.match(renderEnWarnings(review), /Revisión EN incompleta/);
  }
  assert.equal(renderEnBadge({ cardQuantities: {} }), "");
});

test("quick fill is hidden without changing standard or unlimited copy rules", () => {
  for (const card of [irys, mic, debut, cheer]) {
    assert.equal(canQuickFillMax4(card), false);
    assert.equal(getQuickFillMax4Delta({ cards: [] }, card), 0);
  }
  const pc = { ...mic, cardNumber: "hBP05-074" };
  assert.equal(getQuickFillMax4Delta({ cards: [] }, pc), 4);
  assert.equal(evaluateDeckRules({ cards: [{ ...mic, quantity: 4 }] }).violations.length, 0);
  assert.equal(evaluateDeckRules({ cards: [{ ...mic, quantity: 5 }] }).violations.length, 1);
});

test("replacing a microphone with Sub PC clears only the affected warning", () => {
  for (const previous of [0, 1]) {
    const recipe = (quantity) => ({ cards: [
      { ...mic, quantity },
      { cardNumber: "hSD01-018", quantity: previous + 2 - quantity },
    ].filter((card) => card.quantity) });
    assert.equal(evaluateEnRestrictions(recipe(2)).excesses.length, 1);
    assert.equal(evaluateEnRestrictions(recipe(1)).excesses.length, 0);
  }
});
