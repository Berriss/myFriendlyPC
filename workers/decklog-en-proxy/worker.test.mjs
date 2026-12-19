import test from "node:test";
import assert from "node:assert/strict";
import { createVerifier } from "./auth.mjs";
import { createWorker } from "./worker.mjs";
import { fetchJson } from "./http.mjs";
import { endpoint, origins, identity, request, recipe } from "./fixtures.mjs";

const { sign, jwks } = await identity();
const signed = await sign();
const google = () => Response.json(jwks, { headers: { "cache-control": "public, max-age=3600" } });

function setup(transport = () => Response.json(recipe)) {
  const calls = { source: 0, quota: 0, keys: 0 };
  const verify = createVerifier(() => { calls.keys++; return google(); });
  const worker = createWorker(verify, (...args) => { calls.source++; return transport(...args); });
  const env = { QUOTAS: {
    idFromName: (id) => id,
    get: () => ({ fetch: async () => { calls.quota++; return new Response(null, { status: 204 }); } }),
  } };
  return { calls, env, send: (req) => worker.fetch(req, env) };
}

test("two exact CORS origins and minimal preflight, no auth, quota or lookup for OPTIONS", async () => {
  const { calls, send } = setup();
  function options(Origin, names = "Content-Type, Authorization", method = "POST") {
    return send(new Request(endpoint, { method: "OPTIONS", headers: {
      Origin, "Access-Control-Request-Headers": names, "Access-Control-Request-Method": method,
    } }));
  }
  for (const origin of origins) {
    const response = await options(origin);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.equal(response.headers.get("vary"), "Origin");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  for (const origin of ["null", "https://evil.test", origins[0] + ".example.com", origins[1] + "/"]) {
    assert.equal((await options(origin)).status, 403);
    const r = await send(request(signed, undefined, origin));
    assert.equal(r.status, 403);
    assert(!r.headers.has("access-control-allow-origin"));
  }
  assert.equal((await options(origins[0], "cookie")).status, 403);
  assert.equal((await options(origins[0], "Authorization", "GET")).status, 403);
  assert.deepEqual(calls, { source: 0, quota: 0, keys: 0 });
});

test("missing, malformed, anonymous, invalid claims, algorithm, kid or signature never spend quota", async () => {
  const { calls, send } = setup();
  const now = Math.floor(Date.now() / 1000);
  for (const claims of [{ aud: "other" }, { iss: "other" }, { exp: now }, { iat: now + 60 },
    { auth_time: undefined }, { auth_time: now + 60 }, { nbf: now + 60 }, { sub: " " }]) {
    assert.equal((await send(request(await sign(claims)))).status, 401);
  }
  const anonymous = await sign({ firebase: { sign_in_provider: "anonymous" } });
  assert.equal((await send(request(anonymous))).status, 403);
  for (const token of [undefined, "Bearer abc", await sign({}, { alg: "none" }),
    await sign({}, { kid: "" }), await sign({}, { kid: "unknown" }), await (await identity()).sign()]) {
    assert.equal((await send(request(token))).status, 401);
  }
  assert.deepEqual(calls, { source: 0, quota: 0, keys: 1 });
});

test("key cache deduplicates concurrent refresh, bounds unknown keys, expires and fails closed", async () => {
  let now = Date.now(), calls = 0;
  const verify = createVerifier(() => {
    calls++;
    if (calls > 1) throw Error("private");
    return google();
  }, () => now);
  await Promise.all(Array.from({ length: 6 }, () => verify(signed)));
  await assert.rejects(verify(await sign({}, { kid: "other" })), { status: 401 });
  assert.equal(calls, 1);
  now += 3600001;
  for (let i = 0; i < 2; i++) await assert.rejects(verify(signed), { status: 503 });
  assert.equal(calls, 2);
});

test("reject foreign hosts, JP, wrong game and oversized input before quota", async () => {
  const { send, calls } = setup();
  for (const codeOrUrl of ["AB", "a".repeat(21), "a/b", "https://decklog.bushiroad.com/view/6ADJR",
    "https://decklog-en.bushiroad.com/ja/view/3WACT", "https://decklog-en.bushiroad.com/jp/view/3WACT",
    "https://example.test/view/3WACT", "https://decklog-en.bushiroad.com/a/../view/3WACT"]) {
    assert([400, 422].includes((await send(request(signed, { codeOrUrl }))).status));
  }
  for (const other of [{ gameTitleId: 9 }, { game_title_id: "7" }, { region: "jp" }]) {
    assert.equal((await send(request(signed, { codeOrUrl: "3WACT", ...other }))).status, 422);
  }
  assert.equal((await send(request(signed, { codeOrUrl: "x".repeat(600) }))).status, 413);
  assert.equal(calls.quota + calls.source, 0);
});

test("fixed POST and faithful 3WACT contract with separate prints and merged legacy cards", async () => {
  const { send, calls } = setup((url, init) => {
    assert.equal(url, "https://decklog-en.bushiroad.com/system/app/api/view/3WACT");
    assert.equal(init.redirect, "manual");
    assert.equal(init.method, "POST");
    assert.equal(init.body, "");
    assert(!new Headers(init.headers).has("authorization"));
    return Response.json(recipe);
  });
  for (const codeOrUrl of ["3WACT", "https://decklog-en.bushiroad.com/view/3WACT"]) {
    const response = await send(request(signed, { codeOrUrl }));
    const body = await response.json();
    assert.equal(body.oshiCardNumber, "hBP06-003");
    assert.deepEqual(body.lines.map((l) => l.manage_id), ["1386", "570", "1", "24"]);
    assert.deepEqual(body.cards.map((c) => c.quantity), [4, 20]);
    assert.equal(body.lines[1].rare, "P");
  }
  assert.deepEqual(calls, { source: 2, quota: 2, keys: 1 });
});

test("quota failure blocks source, sixth refusal exposes Retry-After", async () => {
  const { send, calls, env } = setup();
  env.QUOTAS.get = () => { throw Error("private"); };
  assert.equal((await send(request(signed))).status, 503);
  env.QUOTAS.get = () => ({ fetch: () => new Response(null, { status: 429, headers: { "Retry-After": "45" } }) });
  const r = await send(request(signed));
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "45");
  assert.equal(r.headers.get("access-control-expose-headers"), "Retry-After");
  assert.equal(calls.source, 0);
});

test("wrong game, invalid data, unavailable, redirect, byte cap and timeout fail without retry", async () => {
  for (const [source, status] of [
    [() => Response.json({ ...recipe, game_title_id: 9 }), 422],
    [() => Response.json({ ...recipe, list: [] }), 502],
    [() => Response.json({ ...recipe, title: "private".repeat(40000) }), 502],
    [() => Response.redirect("https://example.test"), 502],
    [() => { throw Error("private"); }, 502],
  ]) {
    const { calls, send } = setup(source);
    const r = await send(request(signed));
    assert.equal(r.status, status);
    assert(!/private|lines/.test(await r.text()));
    assert.equal(calls.source, 1);
  }
  await assert.rejects(fetchJson(endpoint, {}, 100, 10, (_, { signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", reject))), { status: 504 });
});
