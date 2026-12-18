import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "./worker.mjs";
import { queryControl } from "./source.mjs";
import { normalizeRecipe } from "./normalize.mjs";

const origin = "http://127.0.0.1:8787";
const env = { PILOT_TOKEN: "a".repeat(64) };
const headers = { origin, authorization: "Bearer " + env.PILOT_TOKEN, "content-type": "application/json" };
const endpoint = "https://decklog-en.bushiroad.com";
const card = { card_number: "hBP01-123", manage_id: "1", num: 1, rare: "S", img: "test/S.png" };
const payload = {
  game_title_id: "8", title: "Synthetic",
  p_list: [{ ...card, card_number: "hBP01-001", rare: "OSR", img: "test/O.png" }],
  list: [card, { ...card, manage_id: 2, img: "test/S2.png", num: 2 },
    { ...card, manage_id: "3", rare: "P", img: "test/P.png", num: undefined, _num: "3" }],
  sub_list: [{ ...card, manage_id: "4", num: 20, img: "test/C.png" }],
  ignored: "private",
};
const control = { codeOrUrl: "3WACT" };

function request(input = control, options = {}) {
  const method = options.method || "POST";
  return new Request((options.origin || origin) + (options.path || "/check"), {
    method,
    headers: { ...headers, ...options.headers },
    body: method === "POST" ? options.raw ?? JSON.stringify(input) : undefined,
  });
}

test("code and EN view use the same fixed empty POST without caller headers", async () => {
  for (const codeOrUrl of ["3wact", endpoint + "/view/3WACT"]) {
    let calls = 0;
    const response = await handle(request({ codeOrUrl }, { headers: { Cookie: "private" } }), env, (url, init) => {
      calls++;
      assert.equal(url, endpoint + "/system/app/api/view/3WACT");
      assert.equal(init.redirect, "manual");
      assert.equal(init.method, "POST");
      assert.equal(init.body, "");
      assert.equal(init.headers.Referer, endpoint + "/view/3WACT");
      assert(!new Headers(init.headers).has("authorization"));
      assert(!new Headers(init.headers).has("cookie"));
      return Response.json(payload);
    });
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.equal(response.headers.get("x-pilot-requests"), "1");
    assert.equal(response.headers.get("cache-control"), "no-store");
    const recipe = await response.json();
    assert.equal(recipe.region, "en");
    assert.equal(recipe.gameTitleId, 8);
    assert.equal(recipe.code, "3WACT");
    assert.equal(recipe.title, "Synthetic");
    assert(!JSON.stringify(recipe).includes("private"));
  }
});

test("preserve order, same-number art, rare and zone without merging", () => {
  const { lines } = normalizeRecipe(payload, "3WACT");
  assert.deepEqual(lines.map((l) => [l.zone, l.cardNumber, l.quantity, l.manage_id, l.rare, l.img]), [
    ["oshi", "hBP01-001", 1, "1", "OSR", "test/O.png"],
    ["main", "hBP01-123", 1, "1", "S", "test/S.png"],
    ["main", "hBP01-123", 2, "2", "S", "test/S2.png"],
    ["main", "hBP01-123", 3, "3", "P", "test/P.png"],
    ["cheer", "hBP01-123", 20, "4", "S", "test/C.png"],
  ]);
});

test("unsupported regions, malformed views and other codes never reach the source", async () => {
  let calls = 0;
  for (const codeOrUrl of [
    "6ADJR", "3WACT/other", "", "https://decklog.bushiroad.com/view/6ADJR",
    "https://decklog.bushiroad.com/view/3WACT", endpoint + "/ja/view/3WACT", endpoint + "/edit/3WACT",
    endpoint + ".example.org/view/3WACT", "http://decklog-en.bushiroad.com/view/3WACT",
    endpoint + "/x/../view/3WACT", endpoint + "/view/3WACT?test", "https://example.org/view/3WACT",
  ]) {
    const response = await handle(request({ codeOrUrl, region: "en" }), env, () => calls++);
    assert([400, 403, 422].includes(response.status), codeOrUrl);
  }
  for (const input of [{ ...control, region: "jp" }, { ...control, url: endpoint }, {}]) {
    assert((await handle(request(input), env, () => calls++)).status >= 400);
  }
  assert.equal(calls, 0);
});

test("only allowlisted preflight, method, path, origin and temporary access", async () => {
  let calls = 0;
  const preflight = {
    "access-control-request-method": "POST", "access-control-request-headers": "Authorization, Content-Type",
  };
  for (const [options, status, bindings = env] of [
    [{ method: "GET" }, 405], [{ method: "PUT" }, 405], [{ path: "/check?code=3WACT" }, 404],
    [{ method: "OPTIONS", headers: preflight }, 204],
    [{ method: "OPTIONS", headers: { ...preflight, "access-control-request-method": "GET" } }, 403],
    [{ method: "OPTIONS", headers: { ...preflight, "access-control-request-headers": "cookie" } }, 403],
    [{ headers: { origin: "null" } }, 403], [{ headers: { authorization: "" } }, 403],
    [{ headers: { authorization: "Bearer undefined" } }, 403, {}],
    [{ origin: "https://example.org" }, 403, { ...env, PILOT_UNTIL: "1" }],
    [{ headers: { "content-type": "text/plain" } }, 415],
    [{ raw: "{" }, 400], [{ raw: "x".repeat(513) }, 413],
  ]) {
    const res = await handle(request(control, options), bindings, () => calls++);
    assert.equal(res.status, status);
    if (status === 204) assert.equal(res.headers.get("access-control-allow-methods"), "POST");
    if (options.headers?.origin === "null") assert(!res.headers.has("access-control-allow-origin"));
  }
  assert.equal(calls, 0);
});

test("invalid game, missing zones, print data and invalid quantities fail closed", () => {
  for (const value of [null, {}, { game_title_id: 9 }, { ...payload, title: "" },
    { ...payload, p_list: [] }, { ...payload, list: [] }, { ...payload, sub_list: null }]) {
    assert.throws(() => normalizeRecipe(value, "3WACT"));
  }
  for (const change of [
    { card_number: "" }, { rare: null }, { img: "../test.png" }, { manage_id: undefined },
    ...[undefined, null, 0, -1, 2.5, true, "2x", "1e2", Number.MAX_SAFE_INTEGER + 1].map((num) => ({ num })),
  ]) {
    for (const zone of ["p_list", "list", "sub_list"]) {
      assert.throws(() => normalizeRecipe({ ...payload, [zone]: [{ ...card, ...change }] }, "3WACT"));
    }
  }
});

test("source failures never leak bodies, follow redirects or retry", async () => {
  for (const [source, error] of [
    [() => Response.redirect("https://example.invalid"), "source_redirect"],
    [() => new Response("private", { status: 403 }), "source_unavailable"],
    [() => { throw Error("private"); }, "source_unavailable"],
    [() => Response.json({ ...payload, game_title_id: 7 }), "invalid_game"],
    [() => new Response(""), "invalid_source"],
    [() => new Response("private", { headers }), "invalid_source"],
    [() => new Response("x".repeat(262145), { headers }), "source_too_large"],
    [() => new Response("{}", { headers: { ...headers, "content-length": "262145" } }), "source_too_large"],
  ]) {
    let calls = 0;
    const response = await handle(request(), env, () => { calls++; return source(); });
    assert.equal(response.status, 502);
    assert.equal(calls, 1);
    assert.deepEqual(await response.json(), { error });
  }
});

test("timeout aborts both a stalled fetch and a stalled body", async () => {
  for (const source of [() => new Promise(() => {}), () => new Response(new ReadableStream(), { headers })]) {
    let signal;
    const metrics = { requests: 0 };
    await assert.rejects(queryControl(metrics, (_, init) => {
      signal = init.signal;
      return source();
    }, 10), { status: 504, message: "source_timeout" });
    assert(signal.aborted);
    assert.equal(metrics.requests, 1);
  }
});

test("remote control requires a future deadline and identifies the deployed version", async () => {
  const remote = request(control, { origin: "https://example.org" });
  const version = { id: "version-test" };
  const bindings = { ...env, VERSION: version, PILOT_UNTIL: String(Date.now() + 60000) };
  const response = await handle(remote, bindings, () => Response.json(payload));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-pilot-version"), version.id);
  assert.equal(response.headers.get("x-pilot-status"), "200");
  assert(Number(response.headers.get("x-pilot-bytes")) > 0);
});
