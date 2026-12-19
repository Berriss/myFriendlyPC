const windowMs = 60000;
const maxRequests = 5;

// One globally routed object per pseudonym. Only admission timestamps persist.
export class DeckLogQuota {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS hits (at_ms INTEGER NOT NULL)");
  }

  prune(now) {
    this.sql.exec("DELETE FROM hits WHERE at_ms <= ?", now - windowMs);
    return this.sql.exec("SELECT count(*) AS n, min(at_ms) AS oldest FROM hits").one();
  }

  async fetch() {
    const now = Date.now();
    const { n, oldest } = this.storage.transactionSync(() => {
      const current = this.prune(now);
      if (current.n < maxRequests) this.sql.exec("INSERT INTO hits VALUES (?)", now);
      return current;
    });
    const next = (oldest ?? now) + windowMs;
    await this.storage.setAlarm(next);
    if (n >= maxRequests) {
      return new Response(null, { status: 429, headers: { "Retry-After": String(Math.ceil((next - now) / 1000)) } });
    }
    return new Response(null, { status: 204 });
  }

  async alarm() {
    const { oldest } = this.prune(Date.now());
    if (oldest !== null) await this.storage.setAlarm(oldest + windowMs);
  }
}

export async function reserve(namespace, uid) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("decklog-en:" + uid));
  const id = namespace.idFromName(btoa(String.fromCharCode(...new Uint8Array(digest))));
  const res = await namespace.get(id).fetch("https://quota.internal/check", { method: "POST" });
  if (res.status === 204) return 0;
  const delay = Number(res.headers.get("retry-after"));
  if (res.status === 429 && Number.isInteger(delay) && delay >= 1 && delay <= 60) return delay;
  throw new Error("quota_unavailable");
}
