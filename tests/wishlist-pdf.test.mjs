import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= { getItem: () => null };
const { pendingWishlistCards, reconcileWishlistSelection, buildWishlistPdfSheetHtml, applyLocalWishlistSnapshot, addAllPendingToSelection } = await import("../static/js/views/wishlist-pdf.js");
const card = (id, owned, target = 4, type = "Holomem") => ({
  productId: id, name: `Card ${id}`, cardNumber: `T-${id}`, editionAbbr: "SET",
  rarity: "RR", cardType: type, isWishlist: true, totalOwned: owned, wishlistTargetQty: target,
  effectText: "Sample effect", marketPrice: 123
});
test("pending only: 3/4, 4/4 and 5/4", () => {
  const rows = [card(1,3), card(2,4), card(3,5)];
  assert.deepEqual(pendingWishlistCards(rows).map(c => c.productId), [1]);
  const result = reconcileWishlistSelection(rows, rows, new Map([[1,99],[2,1],[3,1]]), new Set());
  assert.deepEqual([...result.selected], [[1,1]]);
  const html = buildWishlistPdfSheetHtml(rows.map(card => ({card, qty:1})), "Test", "Note");
  assert.match(html, /T-1/);
  assert.doesNotMatch(html, /T-2|T-3|Sample effect|123/);
});
test("revalidation updates default quantities, excludes completed/removed and preserves manual adjustments for pending", () => {
  const old = [card(1,1),card(2,1),card(3,1),card(4,1),card(5,1)];
  const fresh = [card(1,3),card(2,4),card(3,1),card(4,2), {...card(5,1),isWishlist:false},card(6,0)];
  const result = reconcileWishlistSelection(old,fresh,new Map([[1,3],[2,3],[3,5],[4,5],[5,3]]),new Set([3,4,5]));
  assert.deepEqual([...result.selected],[[1,1],[3,5],[4,2]]);
  assert.deepEqual([...result.manual],[3,4]);
  assert.deepEqual(result.items.map(c=>c.productId),[1,3,4,6]);
  assert.match(buildWishlistPdfSheetHtml([{card:card(1,4),qty:1}], "Empty",""),/Todavía no seleccionaste/);
});
test("large mixed sheets are paginated without prices or effect text", () => {
  const entries=Array.from({length:35},(_,i)=>({card:card(i+1,0,4,i%7===0?"Cheer":"Holomem"),qty:4}));
  const html=buildWishlistPdfSheetHtml(entries,"<Test>","Contact");
  assert.match(html,/&lt;Test&gt;/);
  assert.match(html,/data-wpdf-page="2"/);
  assert.equal((html.match(/wpdf-card-item/g)||[]).length,35);
  assert.doesNotMatch(html,/Sample effect/);
});

test("SQLite snapshot is authoritative after paginated cards and rejects new unknown goals", () => {
  const data = [card(1,0),card(2,0),card(3,0)];
  const entries = [
    {productId:1,quantityNormal:2,quantityFoil:1,wishlistTargetQty:4,isWishlist:true},
    {productId:2,quantityNormal:4,quantityFoil:0,wishlistTargetQty:4,isWishlist:true},
    {productId:3,quantityNormal:0,quantityFoil:0,wishlistTargetQty:4,isWishlist:false},
  ];
  const fresh = pendingWishlistCards(applyLocalWishlistSnapshot(data,entries));
  assert.deepEqual(fresh.map(c=>[c.productId,c.totalOwned]),[[1,3]]);
  assert.throws(()=>applyLocalWishlistSnapshot(data,[...entries,{...entries[0],productId:99}]));
});

test("global selection includes all twelve pending, excludes completed and preserves manual quantities", () => {
  const cards=Array.from({length:12},(_,i)=>card(i+1,3));
  cards.push(card(13,4),card(14,5));
  const selected=new Map([[1,7],[8,3]]);
  addAllPendingToSelection(cards,selected);
  assert.equal(selected.size,12);
  assert.equal(selected.get(1),7);
  assert.equal(selected.get(8),3);
  assert.equal(selected.get(12),1);
  assert.equal(selected.has(13),false);
  assert.equal(selected.has(14),false);
  addAllPendingToSelection(cards,selected);
  assert.equal(selected.size,12);
  const empty=new Map();
  addAllPendingToSelection(cards.slice(-2),empty);
  assert.equal(empty.size,0);
});
