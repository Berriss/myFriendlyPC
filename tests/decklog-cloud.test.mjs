import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const script = (name) => readFileSync(new URL("../static/js/" + name + ".js", import.meta.url), "utf8");
const target = "https://decklog-proxy.hololive-ocg-decklog-berris.workers.dev/api/decklog";
const lines = [{ zone: "oshi", cardNumber: "hBP06-003", quantity: 1 }];

// Run the classic adapter with only the three SDK imports substituted.
async function client() {
  const auth = { currentUser: null };
  const calls = [];
  let listener;
  const sdk = {
    app: { initializeApp: () => ({}) },
    auth: { getAuth: () => auth, onAuthStateChanged: (_, cb) => { listener = cb; cb(null); } },
    firestore: {
      getFirestore: () => ({}), doc() {}, collection() {}, onSnapshot: () => () => {},
      getDocs: async () => ({ empty: true, forEach() {} }),
      getDoc: async () => ({ exists: () => false }),
    },
  };
  const page = {
    location: new URL("https://hololive-ocg-tracker-sb.web.app/"), dispatchEvent() {},
    reply: () => Response.json({ code: "3WACT", region: "en", gameTitleId: 8, lines }),
  };
  const context = vm.createContext({
    window: page, sdk, URL, Event, AbortSignal, console,
    localStorage: { getItem: () => null, removeItem() {} },
    setTimeout: (...args) => setTimeout(...args).unref(),
    fetch: async (url, options) => {
      if (url.startsWith("/data/")) return Response.json([]);
      calls.push({ url, options });
      return page.reply();
    },
  });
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
  const query = (forceRefresh = false) => cloud.handleRequest("/api/import/decklog", {
    method: "POST", body: JSON.stringify({ codeOrUrl: "3WACT", region: "en", forceRefresh }),
  });
  return { page, cloud, login, query, calls };
}

test("Deck Log web excludes guest and anonymous users, pins bearer and keeps preset writes private", async () => {
  const { page, cloud, login, query, calls } = await client();
  await assert.rejects(query(), /Inicia sesión/);
  await login("anon", true);
  await assert.rejects(query(), /Inicia sesión/);
  await login("registered");
  page.HOLOLIVE_DECKLOG_PROXY_URL = target + ".invalid";
  await assert.rejects(query(), /no está disponible/);
  assert.equal(calls.length, 0);
  page.HOLOLIVE_DECKLOG_PROXY_URL = target;
  assert.equal((await query()).fromCache, false);
  assert.equal(calls[0].url, target);
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-only");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.credentials, "omit");
  for (const method of ["POST", "PUT", "DELETE"]) {
    await assert.rejects(cloud.handleRequest("/api/deck-presets" + (method === "POST" ? "" : "/1"),
      { method, body: "{}" }), /Acceso denegado/);
  }
});

test("Deck Log cache is session-scoped, forced refresh preserves previous recipe on failure", async () => {
  const { page, login, query, calls } = await client();
  await login("one");
  await query();
  assert.equal((await query()).fromCache, true);
  assert.equal(calls.length, 1);
  page.reply = () => new Response(null, { status: 429, headers: { "Retry-After": "23" } });
  await assert.rejects(query(true), /23 s/);
  assert.equal((await query()).fromCache, true);
  await login(null);
  await assert.rejects(query(), /Inicia sesión/);
  await login("one");
  await assert.rejects(query(), /23 s/);
  const pause = Promise.withResolvers();
  const started = Promise.withResolvers();
  page.reply = () => { started.resolve(); return pause.promise; };
  const pending = query();
  await started.promise;
  await login("two");
  pause.resolve(Response.json({ code: "3WACT", region: "en", gameTitleId: 8, lines }));
  await assert.rejects(pending, /sesión cambió/);
  page.reply = () => new Response(null, { status: 503 });
  await assert.rejects(query(), /obtener la receta/);
});
