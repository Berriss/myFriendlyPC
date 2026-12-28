import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= { getItem: () => null };
const { deckCopies } = await import("../static/js/views/decks/register-collection.js");

test("registration includes draft Oshi and exact printings, excludes replacements", () => {
  const draft = { oshiProductId: 10, cards: [
    {productId: 7, quantity: 2, zone: "main"},
    {productId: 7, quantity: 1, zone: "main"},
    {productId: 8, quantity: 20, zone: "cheer"},
  ], replacementOptions: [{productId: 42, quantity: 1}] };
  assert.deepEqual(deckCopies(draft), [[7,3],[8,20],[10,1]]);
  assert.throws(() => deckCopies({cards: []}));
  assert.throws(() => deckCopies({cards: [{quantity: 1}]}));
  assert.throws(() => deckCopies({oshiProductId: 1,cards: [{productId:2,quantity:71}]}));
});
