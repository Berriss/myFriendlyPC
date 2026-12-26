import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= { getItem: () => null };
const { sortByPresetCoverage, presetCoverage, presetCoverageZones, coverageForPreset, renderPresetZoneCoverage, renderPresetCoverage } = await import("../static/js/views/decks/preset-coverage.js");

const recipe = { totalRequiredCopies: 71, ownedCopies: 47, oshiProductId: 1, oshiCard: { productId: 1, ownedQuantity: 4 },
  cards: [{ productId: 2, quantity: 50, zone: "main", ownedQuantity: 32 },
    { productId: 3, quantity: 20, zone: "cheer", ownedQuantity: 14 }] };

test("exact coverage is capped per impression, includes Oshi and excludes guide cards", () => {
  const zones = presetCoverageZones({ ...recipe, replacementOptions: [{ productId: 9, quantity: 99, ownedQuantity: 99 }] });
  assert.deepEqual(zones.map(x => [x.zone, x.owned, x.required, x.missing]), [["oshi",1,1,0],["main",32,50,18],["cheer",14,20,6]]);
  assert.equal(presetCoverage(recipe).percent, 66);
  assert.match(renderPresetZoneCoverage(recipe, {status:"ready"}), /47 de 71/);
  assert.equal(presetCoverage({ ownedCopies: 200, totalRequiredCopies: 201 }).percent, 99);
  assert.match(renderPresetCoverage(presetCoverage({ ...recipe, ownedCopies: 71 })), /Listo para armar/);
});

test("no shared copies between repeated productIds or same-code alternate prints", () => {
  const cards = [
    { productId: 10, cardNumber: "X", quantity: 3, ownedQuantity: 2, zone: "main" },
    { productId: 10, cardNumber: "X", quantity: 3, ownedQuantity: 2, zone: "cheer" },
    { productId: 11, cardNumber: "X", quantity: 1, ownedQuantity: 0, zone: "main" },
  ];
  assert.deepEqual(presetCoverageZones({cards}).map(z => z.owned), [0,2,0]);
  assert.deepEqual(presetCoverageZones({cards}).map(z => z.missing), [0,2,3]);
  assert.equal(presetCoverageZones({ cards:[{quantity:2,ownedQuantity:4}] }), null);
  assert.equal(presetCoverage({...recipe,coverageExact:false}).status,"unavailable");
});

test("guest, failed, stale, empty, zero and invalid recipes remain distinct", () => {
  for (const status of ["guest","unavailable","loading"]) assert.doesNotMatch(renderPresetCoverage(presetCoverage(recipe,status)), /%|progress/);
  const zero = {...recipe,ownedCopies:0};
  assert.match(renderPresetCoverage(presetCoverage(zero,"empty")), /colección está vacía/);
  assert.doesNotMatch(renderPresetCoverage(presetCoverage(zero)), /está vacía/);
  assert.equal(coverageForPreset({...recipe,coverageSession:4},{session:5,status:"ready"}).status,"unavailable");
  assert.equal(presetCoverage({totalRequiredCopies:0,ownedCopies:0}).status,"unavailable");
  assert.equal(presetCoverage({...recipe,ownedCopies:72}).status,"unavailable");
});

test("cloud adapter counts exact prints once, isolates session and avoids detail requests", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const cards = [1,2,3,4].map(productId => ({ productId, name:"Fixture " + productId, itemCategory:"card", cardNumber:productId === 4 ? "C2" : "C"+productId, cardType:productId === 1 ? "Oshi Holomem" : "Holomem" }));
  const recipes = [{ id:"one", name:"Fixture", oshiProductId:1, cards:[{productId:2,quantity:4,zone:"main"},{productId:2,quantity:2,zone:"cheer"},{productId:3,quantity:1,zone:"main"}] },
    {id:"two",name:"Unknown",cards:[{cardNumber:"C2",quantity:1,zone:"main"}]}];
  const auth = { currentUser: null };
  const calls = [];
  let listener;
  const snapshots = [];
  const sdk = {
    app: { initializeApp: () => ({}) },
    auth: { getAuth: () => auth, onAuthStateChanged: (_, cb) => { listener = cb; cb(null); } },
    firestore: {
      getFirestore: () => ({}), doc() {}, collection: (_, ...parts) => parts.join("/"), onSnapshot: (ref, cb, fail) => {
        if (ref?.endsWith("/collection")) snapshots.push({ cb, fail });
        return () => {};
      },
      getDocs: async ref => ({ empty: false, forEach(cb) {
        if (ref === "deckPresets") recipes.forEach(recipe => cb({ id: String(recipe.id), data: () => recipe }));
      } }),
      getDoc: async () => ({ exists: () => false }),
    },
  };
  const page = {
    location: new URL("https://hololive-ocg-tracker-sb.web.app/"), dispatchEvent() {},
    reply: () => Response.json({ code: "3WACT", region: "en", gameTitleId: 8, lines }),
  };
  const context = vm.createContext({
    window: page, sdk, URL, Event, AbortSignal, console: { warn() {}, error() {}, log() {} },
    localStorage: { getItem: () => null, removeItem() {} },
    setTimeout: (...args) => setTimeout(...args).unref(),
    fetch: async (url, options) => {
      if (url.startsWith("/data/")) return Response.json(url.includes("cards_cleaned") ? cards : []);
      calls.push({ url, options });
      return page.reply();
    },
  });
  const script = id => readFileSync(new URL("../static/js/" + id + ".js", import.meta.url), "utf8");
  vm.runInContext(script("firebase-config"), context);
  vm.runInContext(script("firebase-cloud").replace(
    /import\("https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(app|auth|firestore)\.js"\)/g,
    "sdk.$1"
  ), context);
  const cloud = page.HololiveCloudBackend;
  await cloud.initPromise;
  const login = async (uid, isAnonymous = false) => {
    auth.currentUser = uid ? { uid, isAnonymous, getIdToken: async () => "test-only" } : null;
    await listener(auth.currentUser);
  };
  const list = () => cloud.handleRequest("/api/deck-presets");
  assert.equal(cloud.getPresetCoverageState().status, "guest");
  await login("fixture-A");
  assert.equal(cloud.getPresetCoverageState().status, "unavailable");
  const emit = (target, entries) => target.cb({ forEach: fn => entries.forEach(([productId, quantity]) => fn({ id:String(productId), data:()=>({productId,quantity}) })) });
  const first = snapshots.at(-1);
  emit(first, []);
  assert.equal(cloud.getPresetCoverageState().status,"empty");
  emit(first, [[1,5],[2,3],[4,20]]);
  const results = await list();
  const one = results.find(p=>p.id==="one");
  assert.equal(one.ownedCopies,4);
  assert.equal(one.totalRequiredCopies,8);
  assert.equal(one.missingCopiesCount,4);
  assert.equal(results.find(p=>p.id==="two").coverageExact,false);
  assert.equal(cloud.getPresetCoverageState().status,"ready");
  await login("fixture-B");
  emit(first, [[1,20]]);
  assert.equal(cloud.getPresetCoverageState().status,"unavailable");
  emit(snapshots.at(-1), [[4,20]]);
  assert.equal((await list()).find(p=>p.id==="one").ownedCopies,0);
  assert.equal(coverageForPreset(one, cloud.getPresetCoverageState()).status,"unavailable");
  await login(null);
  assert.equal(cloud.getPresetCoverageState().status,"guest");
  assert.deepEqual(calls,[]);
});

test("coverage uses visible percentages, stable ties and unknowns last in both directions", () => {
  const rows = [[0, 71], [2, 3], [47, 71], [71, 71], [null, 71], [0, 0]]
    .map(([ownedCopies, totalRequiredCopies], id) => ({ id, ownedCopies, totalRequiredCopies }));
  for (const [direction, expected] of [
    ["coverage_asc", [0, 1, 2, 3, 4, 5]],
    ["coverage_desc", [3, 1, 2, 0, 4, 5]],
  ]) {
    const sorted = rows.slice();
    sortByPresetCoverage(sorted, { status: "ready" }, direction);
    assert.deepEqual(sorted.map(row => row.id), expected);
  }
});
