import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

globalThis.localStorage ??= { getItem: () => null };
const { formatEffectTextHtml } = await import("../static/js/core/formatters.js");
const script = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("formatEffectTextHtml destaca Oshi Stage Skill, Oshi Skill y SP Oshi Skill sin romper tokens", () => {
  const input = [
    "Oshi Stage Skill: Seaside Venus\nPut top card for <Tokino Sora> and [WWN] art.",
    "Oshi Skill: [holo Power: -2] White Baton\n[1/Turn] White cheer.",
    "SP Oshi Skill: [holo Power: -1] Quick Guard\n[1/Game] Prevent.",
  ].join("\n\n");

  const html = formatEffectTextHtml(input);
  assert.match(html, /^<strong>Oshi Stage Skill:<\/strong> Seaside Venus/);
  assert.match(html, /\n<strong>Oshi Skill:<\/strong> \[holo Power: -2\]/);
  assert.match(html, /\n<strong>SP Oshi Skill:<\/strong> \[holo Power: -1\]/);
  assert.match(html, /class="effect-card-ref">&lt;Tokino Sora&gt;<\/span>/);
  assert.match(html, /class="cheer-cost-pill"/);
  assert.match(html, /class="cheer-inline-token"/);
});

test("firebase-cloud reconcilia Oshi Stage Skill y saltos de línea de forma idempotente", async () => {
  const seedCards = [
    {
      productId: 733035,
      groupId: 1,
      itemCategory: "card",
      cardNumber: "hBP07-001",
      cardType: "Oshi Holomem",
      name: "Tsunomaki Watame (OSR)",
      color: "Yellow",
      effectText: "Oshi Skill: [holo Power: -6] Drill\n[1/Turn] Arts+100.",
      oshiSkill: "[holo Power: -6] Drill\n[1/Turn] Arts+100.",
      spOshiSkill: "",
    },
    {
      productId: 718831,
      groupId: 2,
      itemCategory: "card",
      cardNumber: "hEB01-001",
      cardType: "Oshi Holomem",
      name: "Tokino Sora (OSR)",
      color: "White",
      effectText: "Oshi Skill: [holo Power: -4] Sudden Romance\n[1/Turn] Bloom.",
      oshiSkill: "[holo Power: -4] Sudden Romance\n[1/Turn] Bloom.",
      spOshiSkill: "",
    },
    {
      productId: 646617,
      groupId: 3,
      itemCategory: "card",
      cardNumber: "hYS01-001",
      cardType: "Oshi Holomem",
      name: "Nanashi Mumei",
      color: "White",
      effectText: "Oshi Skill: [holo Power: -2] White Baton [1/Turn] Buff.\n\nSP Oshi Skill: [holo Power: -1] Quick Guard [1/Game] Prevent.",
      oshiSkill: "[holo Power: -2] White Baton [1/Turn] Buff.",
      spOshiSkill: "[holo Power: -1] Quick Guard [1/Game] Prevent.",
    },
  ];

  const auth = { currentUser: null };
  const sdk = {
    app: { initializeApp: () => ({}) },
    auth: { getAuth: () => auth, onAuthStateChanged: (_, cb) => cb(null) },
    firestore: {
      getFirestore: () => ({}), doc() {}, collection() {}, onSnapshot: () => () => {},
      getDocs: async () => ({ empty: true, forEach() {} }),
      getDoc: async () => ({ exists: () => false }),
    },
  };
  const page = {
    location: new URL("https://hololive-ocg-tracker-sb.web.app/"),
    dispatchEvent() {},
  };
  const context = vm.createContext({
    window: page, sdk, URL, Event, AbortSignal, console,
    localStorage: { getItem: () => null, removeItem() {} },
    setTimeout: (...args) => setTimeout(...args).unref(),
    fetch: async (url) => {
      if (url.includes("cards_cleaned.json")) return Response.json(seedCards);
      if (url.includes("groups.json")) return Response.json({ results: [] });
      return Response.json([]);
    },
  });
  vm.runInContext(script("static/js/firebase-config.js"), context);
  vm.runInContext(
    script("static/js/firebase-cloud.js").replace(
      /import\("https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(app|auth|firestore)\.js"\)/g,
      "sdk.$1"
    ),
    context
  );
  const cloud = page.HololiveCloudBackend;
  await cloud.initPromise;

  const first = await cloud.handleRequest("/api/cards?page=1&page_size=20");
  const second = await cloud.handleRequest("/api/cards?page=1&page_size=20");
  const byCn = (list) => Object.fromEntries(list.items.map((c) => [c.cardNumber, c]));

  const c1 = byCn(first);
  const c2 = byCn(second);
  assert.match(c1["hBP07-001"].effectText, /^Oshi Stage Skill: Hoof, Hoof, Live\n/);
  assert.match(c1["hEB01-001"].effectText, /^Oshi Stage Skill: Seaside Venus\n/);
  assert.equal(c1["hYS01-001"].oshiSkill, "[holo Power: -2] White Baton\n[1/Turn] Buff.");
  assert.equal(c1["hYS01-001"].spOshiSkill, "[holo Power: -1] Quick Guard\n[1/Game] Prevent.");
  assert.equal(c1["hBP07-001"].effectText, c2["hBP07-001"].effectText);
  assert.equal(c1["hEB01-001"].effectText, c2["hEB01-001"].effectText);
  assert.equal(c1["hYS01-001"].effectText, c2["hYS01-001"].effectText);
});

test("UI pública no expone stack tecnológico (Firebase Hosting, Cloud Firestore, Rust + SQLite, TCGCSV)", () => {
  const html = script("static/index.html");
  assert.doesNotMatch(html, /id="header-subtitle"/);
  assert.doesNotMatch(html, /Rust \+ SQLite/);
  assert.doesNotMatch(html, /Firebase Hosting/);
  // Excluir el panel Admin-only #view-audit y comentarios HTML
  const publicHtml = html
    .replace(/<main id="view-audit"[\s\S]*?<\/main>/, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  assert.doesNotMatch(publicHtml, /Cloud Firestore/);
  assert.doesNotMatch(publicHtml, /TCGCSV/);

  const apiJs = script("static/js/core/api.js");
  assert.doesNotMatch(apiJs, /header-subtitle/);
  assert.doesNotMatch(apiJs, /Firebase Hosting/);
  assert.doesNotMatch(apiJs, /Rust \+ SQLite/);
  assert.doesNotMatch(apiJs, /en Cloud Firestore/);
  assert.doesNotMatch(apiJs, /Firebase Cloud Firestore/);
  assert.doesNotMatch(apiJs, /en Firebase\./);

  const decksIndex = script("static/js/views/decks/index.js");
  assert.doesNotMatch(decksIndex, /Firebase Cloud Firestore/);

  const cardDetail = script("static/js/components/card-detail.js");
  assert.doesNotMatch(cardDetail, /TCGCSV/);
});
