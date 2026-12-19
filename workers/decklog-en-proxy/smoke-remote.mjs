// Public checks only. No credentials and no requests to Bushiroad.
import assert from "node:assert/strict";
import { origins } from "./fixtures.mjs";

const url = "https://decklog-proxy.hololive-ocg-decklog-berris.workers.dev/api/decklog";
const version = process.argv[2];
assert.match(version || "", /^[a-f\d-]{36}$/i, "Indica el UUID de la versión publicada por Wrangler");

async function probe(origin, method, status, malformed = false) {
  const preflight = method === "OPTIONS";
  const headers = { Origin: origin, "X-HOCG-Smoke": version };
  if (preflight) {
    headers["Access-Control-Request-Method"] = "POST";
    headers["Access-Control-Request-Headers"] = "authorization, content-type";
  } else {
    headers["Content-Type"] = "application/json";
    if (malformed) headers.Authorization = "Bearer invalid";
  }
  const start = performance.now();
  const res = await fetch(url, {
    method, headers, redirect: "error", signal: AbortSignal.timeout(15000),
    body: method === "POST" ? JSON.stringify({ codeOrUrl: "3WACT" }) : undefined,
  });
  await res.arrayBuffer();
  console.log(origin, method, res.status, Math.round(performance.now() - start), "ms");
  assert.equal(res.status, status);
  assert.equal(res.headers.get("x-worker-version"), version);
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.match(res.headers.get("vary"), /\borigin\b/i);
  assert.equal(res.headers.get("access-control-allow-origin"), origins.includes(origin) ? origin : null);
  if (origins.includes(origin)) assert.equal(res.headers.get("access-control-expose-headers"), "Retry-After");
  if (status === 204) {
    assert.equal(res.headers.get("access-control-allow-methods"), "POST");
    assert.equal(res.headers.get("access-control-allow-headers"), "authorization, content-type");
  }
}

for (const origin of origins) {
  await probe(origin, "OPTIONS", 204);
  await probe(origin, "POST", 401);
}
await probe(origins[0] + ".invalid", "OPTIONS", 403);
await probe(origins[0] + ".invalid", "POST", 403);
await probe(origins[0], "POST", 401, true);
await probe(origins[0], "GET", 405);
console.log("OK", version);
