import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= {getItem:()=>null};
const { completedWishlistTransitions, filterAndSortWishlistItems, computeWishlistFilterCounts, buildWishlistShareText } = await import("../static/js/views/wishlist/rules.js");
const card = (productId, totalOwned, isWishlist = true) => ({ productId, name: "Card " + productId, totalOwned, wishlistTargetQty:4, isWishlist, cardType:"Holomem" });
test("pending view excludes fulfilled and overflow, transitions once and reopens", () => {
  const previous=[card(1,3),card(2,4),card(3,5)];
  const next=[card(1,4),card(2,4),card(3,5)];
  assert.deepEqual(filterAndSortWishlistItems(previous,{status:"pending"}).map(c=>c.productId),[1]);
  assert.deepEqual(completedWishlistTransitions(previous,next).map(c=>c.productId),[1]);
  assert.deepEqual(completedWishlistTransitions(next,next),[]);
  assert.deepEqual(filterAndSortWishlistItems(next,{status:"pending"}),[]);
  assert.deepEqual(filterAndSortWishlistItems(previous,{status:"fulfilled"}).map(c=>c.productId),[2,3]);
  assert.equal(computeWishlistFilterCounts(previous,{status:"pending"}).categoryCounts.all,1);
  assert.match(buildWishlistShareText(previous),/1x Card 1/);
  assert.doesNotMatch(buildWishlistShareText(previous),/Card 2|Card 3/);
});
