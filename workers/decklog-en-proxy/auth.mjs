import { HttpError, fetchJson } from "./http.mjs";

const project = "hololive-ocg-tracker-sb";
const jwks = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
const invalid = () => new HttpError(401, "invalid_token");
const unavailable = () => new HttpError(503, "keys_unavailable");

function bytes(value) {
  if (!/^[a-zA-Z0-9_-]+$/.test(value)) throw invalid();
  const decoded = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(decoded, (c) => c.charCodeAt(0));
}

function decode(part) {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes(part)));
}

// A single refresh per isolate, including unknown kid and outage paths.
export function createVerifier(transport = fetch, now = Date.now) {
  let keys = new Map();
  let expires = 0;
  let refreshAfter = 0;
  let loading;

  async function refresh() {
    refreshAfter = now() + 30000;
    try {
      const { data, headers } = await fetchJson(jwks, {}, 32768, 4000, transport);
      const maxAge = headers.get("cache-control")?.match(/\bmax-age=(\d+)/i);
      const ttl = Number(maxAge?.[1]) - Number(headers.get("age") || 0);
      if (!(ttl > 0) || !Array.isArray(data.keys) || data.keys.length > 10) throw unavailable();
      const next = new Map();
      for (const key of data.keys) {
        if (key.kty !== "RSA" || key.alg !== "RS256" || key.use !== "sig" || !key.kid) continue;
        next.set(key.kid, await crypto.subtle.importKey("jwk", key, algorithm, false, ["verify"]));
      }
      if (!next.size) throw unavailable();
      keys = next;
      expires = now() + ttl * 1000;
      refreshAfter = Math.min(expires, refreshAfter);
    } catch {
      throw unavailable();
    }
  }

  return async function verify(header) {
    if (!header || header.length > 8192 || !header.startsWith("Bearer ")) throw invalid();
    const parts = header.slice(7).split(".");
    if (parts.length !== 3) throw invalid();
    let kid, claims, signature;
    try {
      const meta = decode(parts[0]);
      if (meta.alg !== "RS256" || typeof meta.kid !== "string" || !meta.kid || meta.crit) throw invalid();
      kid = meta.kid;
      claims = decode(parts[1]);
      signature = bytes(parts[2]);
    } catch {
      throw invalid();
    }
    if (!claims || claims.aud !== project || claims.iss !== "https://securetoken.google.com/" + project ||
        typeof claims.sub !== "string" || !claims.sub.trim() || claims.sub.length > 128) throw invalid();

    if (now() >= expires || !keys.has(kid)) {
      if (!loading && now() >= refreshAfter) loading = refresh().finally(() => { loading = null; });
      await loading;
    }
    if (now() >= expires) throw unavailable();
    const key = keys.get(kid);
    const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
    if (!key || !await crypto.subtle.verify(algorithm.name, key, signature, signed)) throw invalid();

    const seconds = Math.floor(now() / 1000);
    const { exp, iat, nbf, auth_time } = claims;
    const validStart = (n) => Number.isSafeInteger(n) && n > 0 && n <= seconds + 30;
    if (!Number.isSafeInteger(exp) || exp <= seconds || exp <= iat ||
        !validStart(iat) || !validStart(auth_time) || auth_time > iat + 30 ||
        (nbf !== undefined && (!validStart(nbf) || nbf >= exp))) throw invalid();
    if (claims.firebase?.sign_in_provider === "anonymous") throw new HttpError(403, "registered_only");
    return claims.sub;
  };
}
