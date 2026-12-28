import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= {getItem: () => null};
const { groupStudioMainCards } = await import("../static/js/views/decks/rules.js");

test("Studio groups support and LIMITED without changing counts or source order", () => {
  const cards = [
    {cardType:"Support", effectText:"LIMITED: one", cardNumber:"A", quantity:1},
    {cardType:"Holomem", quantity:2},
    {cardType:"Support", cardNumber:"B", quantity:3},
    {zone:"cheer", quantity:20},
  ];
  const groups = groupStudioMainCards(cards);
  assert.deepEqual(groups.map(g => [g.label, g.count]), [["Holomems",2],["Soporte",4]]);
  assert.deepEqual(groups[1].items, [cards[2], cards[0]]);
  assert.deepEqual(groupStudioMainCards([]), []);
});
