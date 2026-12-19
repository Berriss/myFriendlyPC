import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { DeckLogQuota } from "./quota.mjs";
import { createWorker } from "./worker.mjs";
import { request, origins, recipe } from "./fixtures.mjs";

test("five concurrent admissions per pseudonym, restart, rolling expiry and cleanup", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 100000 });
  const databases = new Map();
  const objects = new Map();
  const alarms = new Map();
  function get(id) {
    assert(!id.includes("test-user"));
    if (!databases.has(id)) databases.set(id, new DatabaseSync(":memory:"));
    const db = databases.get(id);
    if (!objects.has(id)) {
      const storage = {
        transactionSync: (fn) => { db.exec("BEGIN"); const result = fn(); db.exec("COMMIT"); return result; },
        sql: { exec(sql, ...args) {
          const statement = db.prepare(sql);
          if (sql.startsWith("SELECT")) return { one: () => statement.get(...args) };
          statement.run(...args);
        } },
        setAlarm: (when) => alarms.set(id, when),
      };
      objects.set(id, new DeckLogQuota({ storage }));
    }
    return objects.get(id);
  }
  const env = { QUOTAS: { idFromName: (id) => id, get } };
  let calls = 0;
  const worker = createWorker((uid) => uid, () => { calls++; return Response.json(recipe); });
  const send = (i, uid = "test-user") => worker.fetch(request(uid, undefined, origins[i % 2]), env);
  const responses = await Promise.all(Array.from({ length: 6 }, (_, i) => send(i)));
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 429]);
  assert.equal(calls, 5);
  assert.equal(responses.find((r) => r.status === 429).headers.get("retry-after"), "60");
  objects.clear();
  t.mock.timers.tick(59001);
  assert.equal((await send(0)).headers.get("retry-after"), "1");
  assert.equal((await send(0, "test-user-2")).status, 200);
  t.mock.timers.tick(999);
  assert.equal((await send(0)).status, 200);
  t.mock.timers.tick(60000);
  for (const [id, db] of databases) {
    assert(alarms.get(id) <= Date.now());
    await get(id).alarm();
    assert.equal(db.prepare("SELECT count(*) n FROM hits").get().n, 0);
    db.close();
  }
});
