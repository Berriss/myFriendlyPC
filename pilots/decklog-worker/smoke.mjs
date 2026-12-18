// Run from the temporary directory with node --env-file=.dev.vars smoke.mjs
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:8787";
const target = process.env.PILOT_TARGET || origin;
if (target !== origin) {
  assert(/^https:\/\/hocg-006b-decklog-check\.[a-z0-9-]+\.workers\.dev$/.test(target));
  assert(process.env.PILOT_VERSION);
}
const token = process.env.PILOT_TOKEN;
assert(/^[a-f0-9]{64}$/.test(token || ""), "Falta la clave efímera");
const headers = { Origin: origin, "Content-Type": "application/json", Authorization: "Bearer " + token };
const send = (method, headers, input) => fetch(target + "/check", {
  method, headers, redirect: "error", signal: AbortSignal.timeout(15000),
  body: input && JSON.stringify({ codeOrUrl: input }),
});

const preflight = await send("OPTIONS", {
  Origin: origin, "Access-Control-Request-Method": "POST",
  "Access-Control-Request-Headers": "content-type, authorization",
});
assert.equal(preflight.status, 204);
if (target !== origin) assert.equal(preflight.headers.get("x-pilot-version"), process.env.PILOT_VERSION);
assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
for (const [extra, value, expected] of [
  [{ Authorization: "" }, "3WACT", 403],
  [{ Origin: "https://example.invalid" }, "3WACT", 403],
  [{}, "https://decklog.bushiroad.com/view/6ADJR", 422],
  [{}, "https://decklog-en.bushiroad.com/ja/view/3WACT", 422],
  [{}, "6ADJR", 403],
  [{}, "https://example.invalid/view/3WACT", 400],
]) {
  const response = await send("POST", { ...headers, ...extra }, value);
  assert.equal(response.status, expected);
  assert.equal(response.headers.get("x-pilot-requests"), "0");
  await response.body.cancel();
}
console.log("Preflight y seis rechazos correctos. Cero consultas al origen.");

const start = performance.now();
const response = await send("POST", headers, "https://decklog-en.bushiroad.com/view/3WACT");
const bytes = await response.arrayBuffer();
const ms = Math.round(performance.now() - start);
const metric = (key) => response.headers.get("x-pilot-" + key);
console.log({
  status: response.status, ms, bytes: bytes.byteLength, requests: metric("requests"),
  sourceStatus: metric("status"), sourceMs: metric("ms"), sourceBytes: metric("bytes"),
});
if (target !== origin) assert.equal(metric("version"), process.env.PILOT_VERSION);
const recipe = JSON.parse(new TextDecoder().decode(bytes));
assert.equal(response.status, 200, recipe.error);
assert.equal(metric("requests"), "1");
assert.equal(metric("status"), "200");
assert.equal(recipe.code, "3WACT");
assert.equal(recipe.region, "en");
assert.equal(recipe.gameTitleId, 8);
assert(recipe.title);
const { lines } = recipe;
const sum = (zone, rare) => lines.filter((l) => l.zone === zone && (!rare || l.rare === rare))
  .reduce((n, l) => n + l.quantity, 0);
console.log({
  lines: lines.length, oshi: lines[0].cardNumber, main: sum("main"), cheer: sum("cheer"),
  S: sum("main", "S"), P: sum("main", "P"),
});
await writeFile("3WACT.normalized.json", JSON.stringify(recipe, null, 2), { mode: 0o600, flag: "wx" });
assert.equal(lines.length, 21);
assert.equal(lines[0].cardNumber, "hBP06-003");
assert.deepEqual([sum("oshi"), sum("main"), sum("cheer"), sum("main", "S"), sum("main", "P")], [1, 50, 20, 5, 5]);
assert(lines.every((l) => l.manage_id && l.rare && l.img && Number.isSafeInteger(l.quantity) && l.quantity > 0));
assert(lines.some((l) => l.zone === "main" && l.manage_id === "570" && l.rare === "P" &&
  l.cardNumber === "hSD01-018" && l.quantity === 3));
