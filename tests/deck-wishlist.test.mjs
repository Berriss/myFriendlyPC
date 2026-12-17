import assert from "node:assert/strict";
import test from "node:test";

Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null } });
const { addMissingToWishlist } = await import("../static/js/views/decks/wishlist.js");
const { evaluateDeckRules } = await import("../static/js/views/decks/rules.js");
const { computeDeckDiff } = await import("../static/js/views/decks/compare-rules.js");

const productId = 690108;
const deck = {
  cards: [{ productId, cardNumber: "hBP05-074", zone: "main", quantity: 4, ownedQuantity: 1 }],
};

function collection(card) {
  const reads = [];
  const writes = [];
  async function request(url, options) {
    if (!options) {
      reads.push(url);
      assert.equal(url, `/api/cards/${card.productId}`);
      return { ...card };
    }
    assert.equal(url, `/api/collection/${card.productId}`);
    assert.equal(options.method, "POST");
    const patch = JSON.parse(options.body);
    writes.push(patch);
    Object.assign(card, patch);
  }
  return { request, reads, writes };
}

for (const [source, missing] of [
  ["Mazos", evaluateDeckRules(deck).missingCards],
  ["Comparador", computeDeckDiff({ cards: [] }, deck).metrics.missingNewCards],
]) {
  test(`Usar el total requerido y proteger la meta activa por producto en ${source}`, async () => {
    for (const [isWishlist, wishlistTargetQty, expected] of [
      [true, 8, 8],
      [true, 2, 4],
      [true, 4, 4],
      [false, 9, 4],
    ]) {
      const card = { productId, totalOwned: 1, isWishlist, wishlistTargetQty };
      const { request, writes } = collection(card);
      await addMissingToWishlist(missing, request);
      assert.equal(card.isWishlist, true);
      assert.equal(card.wishlistTargetQty, expected);
      assert.equal(await addMissingToWishlist(missing, request), 0);
      const patch = { isWishlist: true, wishlistTargetQty: 4 };
      assert.deepEqual(writes, expected === wishlistTargetQty ? [] : [patch]);
    }
  });
}

test("lee una vez por impresión y vuelve a comprobar las copias y la meta en cada acción", async () => {
  const missing = evaluateDeckRules(deck).missingCards;
  const card = { productId, totalOwned: 4, isWishlist: false, wishlistTargetQty: 9 };
  const { request, reads, writes } = collection(card);
  await addMissingToWishlist([...missing, ...missing], request);
  assert.equal(reads.length, 1);
  assert.equal(writes.length, 0);
  card.totalOwned = 1;
  assert.equal(await addMissingToWishlist(missing, request), 1);
  card.wishlistTargetQty = 8;
  assert.equal(await addMissingToWishlist(missing, request), 0);
  assert.equal(card.wishlistTargetQty, 8);
});

test("la Oshi requiere una copia y conserva una meta superior", async () => {
  const oshi = { oshiProductId: 645575, cards: [] };
  for (const missing of [
    evaluateDeckRules(oshi).missingCards,
    computeDeckDiff({ cards: [] }, oshi).metrics.missingNewCards,
  ]) {
    const card = { productId: 645575, totalOwned: 0, isWishlist: true, wishlistTargetQty: 5 };
    const { request } = collection(card);
    assert.equal(await addMissingToWishlist(missing, request), 0);
    assert.equal(card.wishlistTargetQty, 5);
    card.isWishlist = false;
    assert.equal(await addMissingToWishlist(missing, request), 1);
    assert.equal(card.wishlistTargetQty, 1);
  }
});

test("una lectura fallida impide escribir incluso las metas ya consultadas", async () => {
  const missing = evaluateDeckRules({ ...deck, oshiProductId: 645575 }).missingCards;
  const { request, writes } = collection({ productId: 645575, totalOwned: 0, isWishlist: false });
  await assert.rejects(addMissingToWishlist(missing, async (url, options) => {
    if (url === `/api/cards/${productId}`) throw new Error("sin conexión");
    return request(url, options);
  }), /sin conexión/);
  assert.deepEqual(writes, []);
});
