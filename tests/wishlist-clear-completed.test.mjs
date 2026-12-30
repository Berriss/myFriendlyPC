import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const key = "hocg-cloud-guest-collection";
const goal = productId => ({
  productId, quantity: productId <= 3 ? 3 : 1, wishlistTargetQty: 3,
  isWishlist: true, isFavorite: true, notes: "keep", updatedAt: "legacy",
});

async function guest(storage) {
  const window = { location: new URL("https://tracker.example/"), dispatchEvent() {} };
  const context = vm.createContext({
    window, URL, crypto, Event, AbortSignal, console,
    setTimeout: (...args) => setTimeout(...args).unref(),
    navigator: { locks: { request: (_, write) => write() } },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, value) => storage.set(k, value),
    },
    fetch: async path => Response.json(path.includes("cards_cleaned") ? [{ productId: 1 }] : []),
  });
  const script = name => readFileSync(new URL("../static/js/" + name + ".js", import.meta.url), "utf8");
  vm.runInContext(script("firebase-config"), context);
  vm.runInContext(script("firebase-cloud").replace(
    /import\("https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(app|auth|firestore)\.js"\)/g,
    "Promise.reject(new Error('offline fixture'))"
  ), context);
  const cloud = window.HololiveCloudBackend;
  await cloud.initPromise;
  const post = (path, body) => cloud.handleRequest(path, { method: "POST", body: JSON.stringify(body) });
  return {
    snapshot: () => cloud.handleRequest("/api/wishlist/clear"),
    clear: (goals, fulfilledOnly = true) => post("/api/wishlist/clear", { goals, owner: null, fulfilledOnly }),
    save: patch => post("/api/collection/1", patch),
  };
}

test("completed clear rechecks each guest goal and preserves newly added goals and pending stock", async () => {
  const rows = Array.from({ length: 7 }, (_, i) => goal(i + 1));
  const storage = new Map([[key, JSON.stringify(rows)]]);
  const tab = await guest(storage);
  const snapshot = await tab.snapshot();
  rows[0].quantity = 1;
  rows[1].wishlistTargetQty = 4;
  rows.push({ ...goal(8), quantity: 3 });
  storage.set(key, JSON.stringify(rows));
  const result = await tab.clear(snapshot);
  assert.deepEqual([...result.cleared], [3]);
  assert.deepEqual([...result.skipped], [1, 2, 4, 5, 6, 7]);
  const saved = JSON.parse(storage.get(key));
  assert.equal(saved.length, 8);
  assert.ok(saved.every(row => row.isFavorite && row.notes === "keep"));
  assert.equal((await tab.clear(snapshot)).cleared.length, 0);
  assert.equal((await tab.clear(await tab.snapshot(), false)).cleared.length, 7);
});

test("a guest goal reopened in another tab cannot match an old confirmation", async () => {
  const storage = new Map([[key, JSON.stringify([goal(1)])]]);
  const first = await guest(storage);
  const second = await guest(storage);
  const snapshot = await first.snapshot();
  await second.save({ isWishlist: false });
  await second.save({ isWishlist: true });
  const restored = JSON.parse(storage.get(key));
  restored[0].updatedAt = snapshot[0].updatedAt;
  storage.set(key, JSON.stringify(restored));
  assert.equal((await first.clear(snapshot)).cleared.length, 0);
  assert.equal((await first.snapshot()).length, 1);
});
