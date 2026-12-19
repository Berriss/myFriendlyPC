import { createVerifier } from "./auth.mjs";
import { parseInput, loadRecipe } from "./decklog.mjs";
import { HttpError, isJson, readJson } from "./http.mjs";
import { reserve } from "./quota.mjs";
export { DeckLogQuota } from "./quota.mjs";

const origins = new Set([
  "https://hololive-ocg-tracker-sb.web.app",
  "https://hololive-ocg-tracker-sb.firebaseapp.com",
]);
const allowed = ["authorization", "content-type"];

export function createWorker(verify = createVerifier(), transport = fetch) {
  return {
    async fetch(request, env) {
      const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
      if (env.VERSION?.id) headers.set("X-Worker-Version", env.VERSION.id);
      const fail = (status, error) => Response.json({ error }, { status, headers });
      const url = new URL(request.url);
      if (url.pathname !== "/api/decklog" || url.search) return fail(404, "not_found");
      const origin = request.headers.get("origin");
      if (!origins.has(origin)) return fail(403, "origin_denied");
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Expose-Headers", "Retry-After");
      if (request.method === "OPTIONS") {
        const names = request.headers.get("access-control-request-headers");
        if (request.headers.get("access-control-request-method") !== "POST" ||
            (names && names.split(",").some((name) => !allowed.includes(name.trim().toLowerCase())))) {
          return fail(403, "preflight_denied");
        }
        headers.set("Access-Control-Allow-Methods", "POST");
        headers.set("Access-Control-Allow-Headers", allowed.join(", "));
        return new Response(null, { status: 204, headers });
      }
      if (request.method !== "POST") return fail(405, "method_denied");
      try {
        const uid = await verify(request.headers.get("authorization"));
        if (!isJson(request.headers)) return fail(415, "json_required");
        const code = parseInput(await readJson(request, 512));
        let delay;
        try {
          delay = await reserve(env.QUOTAS, uid);
        } catch {
          return fail(503, "quota_unavailable");
        }
        if (delay) {
          headers.set("Retry-After", String(delay));
          return fail(429, "rate_limited");
        }
        return Response.json(await loadRecipe(code, transport), { headers });
      } catch (error) {
        return error instanceof HttpError ? fail(error.status, error.message) : fail(503, "unavailable");
      }
    },
  };
}

export default createWorker();
