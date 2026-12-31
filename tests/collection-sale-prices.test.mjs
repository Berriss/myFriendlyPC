import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage ??= { getItem: () => null };
const { createSaleDraft, marketReference, orderByMarket, priceFor, rememberMarket, saleSummary, suggestedPrice } =
  await import("../static/js/views/collection/export-prices.js");
const { tcgProductUrl } = await import("../static/js/views/collection/export-rules.js");
const { renderCollectionPdf } = await import("../static/js/views/collection/export-pdf.js");

const cards = [0.577, 0.167, null, 0, 0.375, 1.005].map((marketPrice, index) => ({
  productId: index + 1, marketPrice, copies: index ? 2 : 120,
  name: "Fixture", cardNumber: "SAME-001", rarity: "C", editionName: "Test",
  notes: "private", purchasePrice: 12, imageUrl: "https://test.invalid/art.jpg",
}));

test("fixed quotes use the exact productId, the original conversion and upward ties", () => {
  const draft = createSaleDraft(950);
  rememberMarket(draft, cards);
  rememberMarket(draft, [{ productId: 1, marketPrice: 50 }]);
  assert.equal(suggestedPrice(draft, 1), 548);
  assert.equal(suggestedPrice(draft, 2), 159);
  for (const step of [250, 500, 1000]) {
    draft.step = step;
    assert.equal(suggestedPrice(draft, 2), step);
    assert.equal(suggestedPrice(draft, 1), step === 250 ? 500 : step);
  }
  const ties = createSaleDraft(1000);
  rememberMarket(ties, [...cards, { productId: 7, marketPrice: .3749 }]);
  assert.equal(suggestedPrice(ties, 5, 250), 500);
  assert.equal(suggestedPrice(ties, 7, 250), 250);
  assert.equal(suggestedPrice(ties, 5, 0), 375);
  draft.currency = "USD";
  assert.equal(suggestedPrice(draft, 6), 1.01);
  assert.equal(suggestedPrice(draft, 1), 0.58);
});

test("missing quote and explicit zero are distinct and edits survive currency and scope changes", () => {
  const draft = createSaleDraft(null);
  rememberMarket(draft, [...cards, { productId: 7, foilMarketPrice: 1.22 }]);
  assert.equal(saleSummary(draft, cards), null);
  draft.enabled = true;
  assert.equal(saleSummary(draft, cards).missing, 6);
  draft.edits.CLP.set(1, "350");
  draft.edits.CLP.set(3, "0");
  draft.step = 1000;
  assert.equal(priceFor(draft, 3).label, "$0");
  assert.equal(saleSummary(draft, cards.slice(1)).missing, 4);
  draft.currency = "USD";
  assert.equal(saleSummary(draft, cards).missing, 2);
  assert.equal(priceFor(draft, 7).label, "$1.22");
  draft.edits.USD.set(1, "1,50");
  assert.equal(priceFor(draft, 1).label, "$1.50");
  draft.currency = "CLP";
  assert.equal(priceFor(draft, 1).label, "$350");
  draft.edits.CLP.delete(1);
  assert.equal(priceFor(draft, 1).label, "Sin precio");
  assert.equal(draft.edits.USD.get(1), "1,50");
});

test("reject negative, out-of-range, malformed and overprecise edits only in the printed subset", () => {
  const draft = createSaleDraft(950);
  draft.enabled = true;
  for (const currency of ["CLP", "USD"]) {
    draft.currency = currency;
    for (const invalid of ["-1", " ", "1e2", "Infinity", "NaN", "1,003", "100000000", currency === "USD" ? "100000" : "0.1"]) {
      draft.edits[currency].set(1, invalid);
      assert.equal(saleSummary(draft, cards).invalid, 1, invalid);
      assert.equal(saleSummary(draft, cards.slice(1)).invalid, 0);
    }
    draft.edits[currency].set(1, currency === "USD" ? "99999.99" : "99999999");
    assert.equal(priceFor(draft, 1).valid, true);
  }
});

test("the original PDF is the default; priced pages contain only per-copy labels and quantities", () => {
  const draft = createSaleDraft(950);
  const many = Array.from({ length: 65 }, (_, i) => ({ ...cards[i % 6], productId: i + 1 }));
  rememberMarket(draft, many);
  const original = renderCollectionPdf(many, "edition");
  assert.equal(renderCollectionPdf(many, "edition", { prices: saleSummary(draft, many) }), original);
  draft.enabled = true;
  draft.edits.CLP.set(1, "350");
  draft.edits.CLP.set(4, "0");
  const printed = renderCollectionPdf(many, "edition", { prices: saleSummary(draft, many) });
  const pages = printed.split("<article").slice(1);
  assert.ok(pages.length > 1);
  for (const page of pages) assert.match(page, /CLP por copia/);
  assert.match(printed, /×120<\/strong><b[^>]*>\$350</);
  assert.match(printed, />Sin precio</);
  assert.match(printed, />\$0</);
  assert.doesNotMatch(printed, /TCGplayer|private|purchasePrice|Personalizado|Sugerido/);
  assert.equal((printed.match(/<figure>/g) || []).length, many.length);
});

test("market is unitary and independent of stock, rounding and sale edits; sort is stable with unpriced products last", () => {
  const draft = createSaleDraft(950);
  const visible = [
    cards[2], cards[0], cards[1], cards[3],
    { ...cards[0], productId: 9, copies: 1 }, { ...cards[1], productId: 10, marketPrice: null, foilMarketPrice: 5 },
  ];
  rememberMarket(draft, visible);
  draft.step = 500;
  draft.edits.CLP.set(1, "0");
  draft.edits.CLP.set(3, "800000");
  rememberMarket(draft, [{ productId: 20, marketPrice: 110000 }]);
  assert.equal(marketReference(draft, 20), 104500000);
  assert.equal(suggestedPrice(draft, 20), null);
  assert.equal(marketReference(draft, 1), 548);
  assert.equal(marketReference(draft, 2), 159);
  assert.equal(marketReference(draft, 3), null);
  assert.equal(marketReference(draft, 4), null);
  const ids = rows => rows.map(card => card.productId);
  assert.deepEqual(ids(orderByMarket(visible, draft, "desc")), [10, 1, 9, 2, 3, 4]);
  assert.deepEqual(ids(orderByMarket(visible, draft, "asc")), [2, 1, 9, 10, 3, 4]);
  assert.deepEqual(ids(orderByMarket(visible, draft, "default")), [3, 1, 2, 4, 9, 10]);
  draft.currency = "USD";
  assert.equal(marketReference(draft, 1), 0.58);
  assert.deepEqual(ids(orderByMarket(visible.slice(2), draft, "desc")), [10, 9, 2, 4]);
});

test("TCGplayer links must point to the exact print, regardless of price, finish or matching code", () => {
  const regular = { ...cards[0], url: "https://www.tcgplayer.com/product/1/winter-moon" };
  const foil = { ...cards[1], marketPrice: null, foilMarketPrice: 19, url: "https://www.tcgplayer.com/product/2/winter-moon-foil" };
  assert.equal(regular.cardNumber, foil.cardNumber);
  for (const card of [regular, foil, { ...cards[2], url: "https://tcgplayer.com/product/3" }]) {
    assert.equal(tcgProductUrl(card), card.url);
  }
  for (const url of [null, "", foil.url, "http://www.tcgplayer.com/product/1",
    "https://www.tcgplayer.com/product/11", "https://www.tcgplayer.com.evil.invalid/product/1",
    "https://tcgplayer.com@evil.invalid/product/1", "https://www.tcgplayer.com/search?q=1",
    "https://www.tcgplayer.com/product/1/../2", "javascript:alert(1)"]) {
    assert.equal(tcgProductUrl({ ...regular, url }), null);
  }
  assert.doesNotMatch(renderCollectionPdf([regular, foil], "edition"), /tcgplayer|market-link/i);
});
