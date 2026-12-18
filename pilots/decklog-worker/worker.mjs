import { isJson, parseControl, PilotError, readJson } from "./validation.mjs";
import { queryControl } from "./source.mjs";

const origin = "http://127.0.0.1:8787";
const allowed = ["authorization", "content-type"];

export async function handle(request, env, fetchSource = fetch) {
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  if (env.VERSION?.id) headers.set("X-Pilot-Version", env.VERSION.id);
  const metrics = { requests: 0 };
  function reply(status, data) {
    headers.set("X-Pilot-Requests", String(metrics.requests));
    if (metrics.status !== undefined) headers.set("X-Pilot-Status", String(metrics.status));
    if (metrics.bytes !== undefined) headers.set("X-Pilot-Bytes", String(metrics.bytes));
    if (metrics.elapsedMs !== undefined) headers.set("X-Pilot-Ms", String(metrics.elapsedMs));
    return Response.json(data, { status, headers });
  }
  const fail = (status, error) => reply(status, { error });
  const url = new URL(request.url);
  if (url.pathname !== "/check" || url.search) return fail(404, "not_found");
  if (request.headers.get("origin") !== origin) return fail(403, "origin_denied");
  headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    const names = request.headers.get("access-control-request-headers") || "";
    if (request.headers.get("access-control-request-method") !== "POST" ||
        names.split(",").some((name) => !allowed.includes(name.trim().toLowerCase()))) {
      return fail(403, "preflight_denied");
    }
    headers.set("Access-Control-Allow-Methods", "POST");
    headers.set("Access-Control-Allow-Headers", allowed.join(", "));
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") return fail(405, "method_denied");
  // Only the loopback run can omit the short-lived preview deadline.
  if (url.origin !== origin && !(Date.now() < Number(env.PILOT_UNTIL))) {
    return fail(403, "preview_closed");
  }
  if (!/^[0-9a-f]{64}$/.test(env.PILOT_TOKEN || "") ||
      request.headers.get("authorization") !== "Bearer " + env.PILOT_TOKEN) {
    return fail(403, "access_denied");
  }
  if (!isJson(request.headers)) return fail(415, "json_required");
  try {
    const { data } = await readJson(request, 512);
    parseControl(data);
    const recipe = await queryControl(metrics, fetchSource);
    return reply(200, recipe);
  } catch (error) {
    if (error instanceof PilotError) return fail(error.status, error.message);
    return fail(500, "pilot_error");
  }
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
