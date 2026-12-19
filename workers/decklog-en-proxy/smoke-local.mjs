// Run with Wrangler's Miniflare in NODE_PATH. All outbound requests are mocked.
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { origins, identity, endpoint, recipe } from "./fixtures.mjs";

const { Miniflare, Response, convertV4MiniflareOptions } = createRequire(import.meta.url)("miniflare");
const { jwks, sign } = await identity();
const dir = await mkdtemp(join(tmpdir(), "decklog-quota-"));
let calls = 0;
function start() {
  return new Miniflare({ ...convertV4MiniflareOptions({
    modules: ["worker", "auth", "decklog", "http", "quota"].map(name => ({ type: "ESModule", path: name + ".mjs" })),
    compatibilityDate: "2026-12-01",
    durableObjects: { QUOTAS: { className: "DeckLogQuota", useSQLite: true } },
    cf: false,
    outboundService(req) {
      if (req.url.startsWith("https://www.googleapis.com/")) {
        return Response.json(jwks, { headers: { "Cache-Control": "public, max-age=300" } });
      }
      assert.equal(req.url, "https://decklog-en.bushiroad.com/system/app/api/view/3WACT");
      assert(!req.headers.has("Authorization"));
      calls++;
      return Response.json(recipe);
    },
  }), resourcePersistencePath: dir });
}
let mf = start();
try {
  const token = await sign();
  const send = async (authorization, i) => {
    const res = await mf.dispatchFetch(endpoint, {
      method: "POST", headers: { authorization, origin: origins[i % 2], "content-type": "application/json" },
      body: JSON.stringify({ codeOrUrl: "3WACT" }),
    });
    await res.text();
    return res.status;
  };
  const statuses = await Promise.all(Array.from({ length: 6 }, (_, i) => send(token, i)));
  assert.deepEqual(statuses.sort(), [200, 200, 200, 200, 200, 429]);
  assert.equal(calls, 5);
  await mf.dispose();
  mf = start();
  assert.equal(await send(token, 0), 429);
  assert.equal(await send(await sign({ sub: "second-user" }), 1), 200);
  assert.equal(calls, 6);
  console.log("workerd + SQLite OK", statuses, "restart 429, other UID 200");
} finally {
  await mf.dispose();
  await rm(dir, { recursive: true, force: true });
}
