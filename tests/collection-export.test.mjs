import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage ??= { getItem: () => null };
const { filterImpressions, groupCollectionImpressions, matchOwnedImpressions, ownedCopies, paginateCollectionGroups, validateCollectionPayload } =
  await import("../static/js/views/collection/export-rules.js");
const { renderCollectionPdf } = await import("../static/js/views/collection/export-pdf.js");

const entries = [
  { productId: 1, quantityNormal: 2, quantityFoil: 1, notes: "secret@example.test" },
  { productId: 2, quantity: 4, quantityNormal: 4, quantityFoil: 0, purchasePrice: 12345 },
  { productId: 3, quantityNormal: 0, quantityFoil: 0, isWishlist: true },
  { productId: 4, quantityNormal: 1, quantityFoil: 0 },
  { productId: 5, quantityNormal: 2, quantityFoil: 0 },
];
const payload = { version: "1.0", exportedAt: "", entries };
const card = (productId, fields = {}) => ({ productId, name: "Ouro Kronii (U)", cardNumber: "hBP01-094", cardType: "Holomem", rarity: "U", groupId: 1,
  editionName: "Blooming Radiance", itemCategory: "card", imageUrl: `https://example.test/${productId}.jpg`, ...fields });
const catalog = [
  card(1), card(2, { name: "Ouro Kronii (SR)", rarity: "SR", groupId: 2, editionName: "Summer" }),
  card(3), card(4, { itemCategory: "sealed" }),
  card(5, { name: "Retro PC", cardType: "Support", cardNumber: "hBP03-001", rarity: "" }),
];
test("exact owned impressions and quantities preserve full backup entries", () => {
  assert.equal(validateCollectionPayload(payload), payload);
  const items = matchOwnedImpressions(payload, catalog);
  assert.deepEqual(items.map(c => [c.productId, c.copies]), [[1, 3], [2, 4], [5, 2]]);
  assert.equal(entries.length, 5);
  assert.equal(ownedCopies(entries[0]), 3);
  assert.deepEqual(filterImpressions(items, "Kronii", "2").map(c => c.productId), [2]);
  assert.throws(() => matchOwnedImpressions(payload, catalog.slice(0, 2)), /identificar/);
  assert.throws(() => validateCollectionPayload({ ...payload, entries: [entries[0], entries[0]] }), /inválidas/);
});
test("four group orders, stable variant identities, and explicit unknown buckets", () => {
  const items = matchOwnedImpressions(payload, catalog);
  for (const [order, labels] of [
    ["edition", ["Blooming Radiance", "Summer"]],
    ["holomem", ["Ouro Kronii", "Soporte"]],
    ["rarity", ["Sin rareza", "SR", "U"]],
    ["holomem-rarity", ["Ouro Kronii · SR", "Ouro Kronii · U", "Soporte · Soporte sin clasificación · Sin rareza"]],
  ]) {
    const result = groupCollectionImpressions(items, order);
    assert.deepEqual(result.map(g => order === "holomem-rarity" ? [g.title, g.subtitle].filter(Boolean).join(" · ") : g.title), labels);
    assert.deepEqual(result.flatMap(g => g.cards.map(c => c.productId)).sort(), [1, 2, 5]);
  }
});

test("Holomem groups follow official types, include Oshi and separate Support, Cheer and missing metadata", () => {
  const items = [
    card(10, { name: "Ouro Kronii (OSR)", cardType: "Oshi Holomem", rarity: "OSR" }),
    card(11, { cardType: "Buzz Holomem" }),
    card(12, { name: "Retro PC", cardType: "Support", rarity: "U", effectText: "Draw a card." }),
    card(13, { name: "Gaming PC", cardType: "Support", rarity: "U", effectText: "LIMITED: Draw a card." }),
    card(14, { name: "Blue Cheer", cardType: "Cheer", rarity: "" }),
    card(15, { name: "Retro PC", cardType: "", rarity: "U", effectText: "LIMITED: Draw a card." }),
    card(16, { name: "", cardType: "Holomem", rarity: "U" }),
    card(17, { name: "Blue Cheer", cardType: "unknown", rarity: "U" }),
  ].map((item, index) => ({ ...item, copies: index + 1 }));
  const before = structuredClone(items);
  const groups = groupCollectionImpressions(items, "holomem");
  assert.deepEqual(groups.map(({ title, subtitle, cards }) => [title, subtitle, cards.map(item => item.productId)]), [
    ["Ouro Kronii", "", [10, 11]], ["Soporte", "Soporte limitado", [13]], ["Soporte", "Soporte normal", [12]], ["Cheer", "", [14]],
    ["Sin holomem identificado", "Holomem sin nombre", [16]], ["Sin holomem identificado", "Sin tipo identificado", [15, 17]],
  ]);
  const nested = groupCollectionImpressions(items, "holomem-rarity");
  assert.deepEqual(nested.map(({ title, subtitle }) => [title, subtitle].join(" · ")), [
    "Ouro Kronii · OSR", "Ouro Kronii · U", "Soporte · Soporte limitado · U", "Soporte · Soporte normal · U", "Cheer · Sin rareza",
    "Sin holomem identificado · Holomem sin nombre · U", "Sin holomem identificado · Sin tipo identificado · U",
  ]);
  for (const order of ["edition", "rarity", "holomem", "holomem-rarity"]) {
    const cards = groupCollectionImpressions(items, order).flatMap(group => group.cards);
    assert.deepEqual(cards.map(item => [item.productId, item.copies]).sort((a, b) => a[0] - b[0]),
      before.map(item => [item.productId, item.copies]));
  }
  assert.deepEqual(items, before);
  const pdf = renderCollectionPdf(items, "holomem-rarity");
  for (const { title, subtitle } of nested) { assert(pdf.includes(title)); assert(pdf.includes(subtitle)); }
  assert.deepEqual(filterImpressions(items, "", "", "support-limited").map(card => card.productId), [13]);
  assert.deepEqual(filterImpressions(items, "", "", "support-normal").map(card => card.productId), [12]);
  assert.deepEqual(filterImpressions(items, "", "", "cheer").map(card => card.productId), [14]);
  assert.deepEqual(filterImpressions(items, "", "", "unknown").map(card => card.productId), [15,16,17]);
});

test("pagination and print markup omit personal fields and prices", () => {
  const items = Array.from({ length: 43 }, (_, i) => ({ ...card(i + 1), copies: i + 1, notes: "secret@example.test", purchasePrice: 98765 }));
  const pages = paginateCollectionGroups(groupCollectionImpressions(items, "edition"));
  assert.deepEqual(pages.map(p => p.flatMap(s => s.cards).length), [30, 13]);
  const markup = renderCollectionPdf(items, "edition");
  assert.equal((markup.match(/<figure>/g) || []).length, 43);
  assert.equal((markup.match(/<article/g) || []).length, 2);
  assert.match(markup, /Blooming Radiance · continúa/);
  assert.doesNotMatch(markup, /secret@example|98765|purchasePrice|notes/);
  assert.match(markup, /×43/);
  assert.match(markup, /collection-pdf-rarity">\(U\)/);
});

test("canonical identities use complete Oshi catalog, exact alias metadata and real rarity", async () => {
  const { readFileSync } = await import("node:fs");
  const all = JSON.parse(readFileSync(new URL("../static/data/cards_cleaned.json", import.meta.url), "utf8"));
  const ids = [699440, 699441, 679262, 682245, 679370, 679272, 669012, 669013, 657668, 733024, 645755];
  const selected = matchOwnedImpressions({
    version: "1.0", entries: ids.map(productId => ({ productId, quantityNormal: 1, quantityFoil: 0 })),
  }, all);
  const byId = new Map(selected.map(c => [c.productId, c]));
  assert.equal(byId.get(699440).collectionHolomemName, "Hakui Koyori");
  assert.equal(byId.get(699441).collectionHolomemName, "Hakui Koyori");
  assert.equal(byId.get(679262).collectionHolomemName, "Hakui Koyori");
  assert.equal(byId.get(682245).collectionHolomemName, "La+ Darkness");
  assert.equal(byId.get(679370).collectionHolomemName, "La+ Darkness");
  assert.equal(byId.get(679272).collectionHolomemName, "La+ Darkness");
  assert.equal(byId.get(682245).rarity, "C");
  assert.match(byId.get(682245).name, /\(P\)/);
  assert.equal(byId.get(669012).collectionHolomemName, "FUWAMOCO");
  assert.equal(byId.get(657668).collectionHolomemName, "Magical Girl Miko");
  assert.equal(byId.get(733024).collectionHolomemName, "Ouro Kronii");
  const groups = groupCollectionImpressions(selected, "holomem");
  assert.deepEqual(groups.find(g => g.title === "Hakui Koyori").cards.map(c => c.productId).sort(), [679262, 699440, 699441]);
  const markup = renderCollectionPdf([byId.get(682245)], "holomem");
  assert.match(markup, /1 impresión · 1 copia/);
  assert.match(markup, /hBP04-054<\/span><span class="collection-pdf-rarity">\(C\)/);
  assert.doesNotMatch(markup, /\(P\)/);
  const noMatch = [
    card(101, { name: "AI Koyori", cardNumber: "hBP00-999", bloomLevel: "Spot", rarity: "" }),
    card(102, { name: "AI Koyori", cardType: "Support", cardNumber: "hBP06-084", bloomLevel: "Spot" }),
    card(103, { name: "FUWAMOCO", cardType: "Cheer" }),
    card(104, { name: "Koyori Team", cardType: "" }),
  ].map(c => ({ ...c, copies: 1 }));
  const negative = groupCollectionImpressions(noMatch, "holomem");
  assert.deepEqual(negative.map(g => g.title), ["AI Koyori", "Soporte", "Cheer", "Sin holomem identificado"]);
  assert.match(renderCollectionPdf([noMatch[0]], "edition"), /\(Sin rareza\)/);
});

test("compact pagination packs short groups, repeats context and keeps headings with rows", () => {
  const groups = [
    { title: "Short", subtitle: "", cards: Array.from({ length: 2 }, (_, i) => card(i + 1)) },
    { title: "Long", subtitle: "U", cards: Array.from({ length: 51 }, (_, i) => card(i + 3)) },
    { title: "Long", subtitle: "SR", cards: [card(54)] },
    { title: "Last", subtitle: "", cards: [card(55)] },
  ];
  const pages = paginateCollectionGroups(groups);
  assert.equal(pages[0][0].title, "Short");
  assert.equal(pages[0][1].title, "Long");
  assert(pages.slice(1).some(page => page[0].continued));
  for (const page of pages) {
    let used = 0;
    page.forEach((section, i) => {
      assert(section.cards.length > 0);
      used += (i === 0 || page[i - 1].title !== section.title ? 6 : 0) + (section.subtitle ? 5 : 0) + Math.ceil(section.cards.length / 6) * 45;
    });
    assert(used <= 260);
  }
  assert.equal(pages.flatMap(page => page.flatMap(section => section.cards)).length, 55);
});

test("cloud export reads server or current guest storage and rejects unavailable/pending snapshots", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const storage = new Map();
  const auth = { currentUser: null };
  const guestKey = "hocg-cloud-guest-collection";
  let listener;
  let serverEntries = [];
  let pending = false;
  let fail = false;
  let reads = 0;
  let writes = 0;
  const sdk = {
    app: { initializeApp: () => ({}) },
    auth: { getAuth: () => auth, onAuthStateChanged: (_, cb) => { listener = cb; cb(null); } },
    firestore: {
      getFirestore: () => ({}), doc() {}, collection() {}, onSnapshot: () => () => {},
      getDocs: async () => ({ empty: true, forEach() {} }),
      getDoc: async () => ({ exists: () => false }),
      getDocsFromServer: async () => {
        reads++;
        if (fail) throw new Error("offline");
        return { metadata: { hasPendingWrites: pending }, forEach: cb => serverEntries.forEach(entry => cb({ id: String(entry.productId), data: () => entry })) };
      },
      setDoc: async () => { writes++; },
    },
  };
  const window = { location: new URL("https://tracker.example/"), dispatchEvent() {} };
  const context = vm.createContext({
    window, sdk, URL, Event, AbortSignal, console, setTimeout: (...args) => setTimeout(...args).unref(),
    localStorage: { getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k), setItem: (k, v) => storage.set(k, v) },
    fetch: async path => Response.json(path.includes("cards_cleaned") ? catalog : []),
  });
  const script = name => readFileSync(new URL("../static/js/" + name + ".js", import.meta.url), "utf8");
  vm.runInContext(script("firebase-config"), context);
  vm.runInContext(script("firebase-cloud").replace(/import\("https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(app|auth|firestore)\.js"\)/g, "sdk.$1"), context);
  const cloud = window.HololiveCloudBackend;
  await cloud.initPromise;
  const exportFresh = () => cloud.handleRequest("/api/collection/export", { freshCollection: true });
  storage.set(guestKey, JSON.stringify(entries.slice(0, 2)));
  assert.equal((await exportFresh()).entries.length, 2);
  assert.equal((await exportFresh()).entries[0].quantityFoil, 1);
  storage.delete(guestKey); // no guest migration on the simulated sign-in
  auth.currentUser = { uid: "fixture" };
  await listener(auth.currentUser);
  serverEntries = entries.slice(0, 3);
  const fresh = await exportFresh();
  assert.equal(fresh.entries.length, 3);
  assert.equal(fresh.entries[2].isWishlist, true);
  assert.equal(fresh.entries[1].quantityNormal, 4);
  pending = true;
  await assert.rejects(exportFresh(), /pendientes/);
  pending = false;
  fail = true;
  await assert.rejects(exportFresh(), /offline/);
  assert.equal(reads, 3);
  assert.equal(writes, 0);
});

test("partial PDF quantities remain exact by productId and bulk addition preserves manual counts", async () => {
  const { addUnselectedVisibleCopies, adjustSelectedQuantity, selectedCollectionItems, selectedQuantity } =
    await import("../static/js/views/collection/export-selection.js");
  const stock = [card(1, { copies: 4 }), card(2, { copies: 3, groupId: 2 }), card(5, { copies: 1 })];
  const before = structuredClone(stock);
  const selection = new Map();
  assert.equal(adjustSelectedQuantity(selection, stock[0], -1), 0);
  for (const expected of [1, 2, 3, 4, 4]) {
    assert.equal(adjustSelectedQuantity(selection, stock[0], 1), expected);
  }
  assert.equal(adjustSelectedQuantity(selection, stock[0], -1), 3);
  const filtered = filterImpressions(stock, "", "2");
  addUnselectedVisibleCopies(selection, filtered);
  assert.equal(selectedQuantity(selection, 1), 3);
  assert.equal(selectedQuantity(selection, 2), 3);
  addUnselectedVisibleCopies(selection, stock);
  assert.deepEqual([...selection], [[1, 3], [2, 3], [5, 1]]);
  assert.deepEqual(selectedCollectionItems(stock, selection).map(c => [c.productId, c.copies]), [[1, 3], [2, 3], [5, 1]]);
  assert.match(renderCollectionPdf(selectedCollectionItems(stock, selection), "edition"), /3 impresiones · 7 copias/);
  for (const expected of [2, 1, 0, 0]) assert.equal(adjustSelectedQuantity(selection, stock[0], -1), expected);
  assert.equal(selection.has(1), false);
  assert.deepEqual(stock, before);
});

test("fresh stock shortages and disappeared prints remain selected until explicit review", async () => {
  const { adjustSelectedQuantity, retainMissingSelectedItems, selectedCollectionItems, selectionConflicts, selectedStockDecreased } =
    await import("../static/js/views/collection/export-selection.js");
  const previous = [card(1, { copies: 4 }), card(2, { copies: 3 })];
  const selection = new Map([[1, 4], [2, 3]]);
  const fresh = retainMissingSelectedItems([card(1, { copies: 1 })], previous, selection);
  assert.deepEqual(fresh.map(c => [c.productId, c.copies]), [[1, 1], [2, 0]]);
  assert.equal(selectedStockDecreased(previous, fresh, selection), true);
  assert.equal(selectedStockDecreased(fresh, previous, selection), false);
  assert.equal(selectedStockDecreased(previous, [card(1, { copies: 3 }), previous[1]], new Map([[1, 1]])), true);
  assert.deepEqual([...selection], [[1, 4], [2, 3]]);
  assert.deepEqual(selectedCollectionItems(fresh, selection).map(c => c.copies), [4, 3]);
  assert.deepEqual(selectionConflicts(fresh, selection), [
    { id: 1, copies: 4, available: 1 }, { id: 2, copies: 3, available: 0 },
  ]);
  assert.equal(adjustSelectedQuantity(selection, fresh[0], 1), 4);
  assert.equal(adjustSelectedQuantity(selection, fresh[0], -1), 3);
  assert.equal(adjustSelectedQuantity(selection, fresh[0], -1), 2);
  assert.equal(adjustSelectedQuantity(selection, fresh[0], -1), 1);
  for (const expected of [2, 1, 0]) assert.equal(adjustSelectedQuantity(selection, fresh[1], -1), expected);
  assert.deepEqual(selectionConflicts(fresh, selection), []);
  assert.deepEqual([...selection], [[1, 1]]);
});
