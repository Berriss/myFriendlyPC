// Isolated local IndexedDB learning + global anonymized feedback helpers.
// Strictly zero images, zero crops, zero PII.

const DB_NAME = "hocg-capture-feedback-db";
const DB_VERSION = 1;
const STORE_NAME = "learnedDescriptors";
export const MAX_LOCAL_LEARNED = 200;
const VALID_ZONES = new Set(["oshi", "main", "cheer"]);
const VALID_REGIONS = new Set(["en", "jp"]);
const VALID_PASSES = new Set(["pass1", "pass2"]);
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatUtcDayKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function encodeDescriptor16x8ToBase64(floats) {
  if (!floats || floats.length !== 16 * 8 * 3) {
    throw Error("Descriptor 16x8 inválido para codificar.");
  }
  const bytes = new Uint8Array(floats.length);
  for (let i = 0; i < floats.length; i++) {
    bytes[i] = Math.max(0, Math.min(255, Math.round(floats[i] * 255)));
  }
  if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function isValidBase64Descriptor16x8(b64) {
  return typeof b64 === "string" && b64.length >= 1 && b64.length <= 1024 && /^[A-Za-z0-9+/=]+$/.test(b64);
}

export function buildCaptureFeedbackPayload(entry, now = new Date()) {
  if (!entry || typeof entry !== "object") return null;
  const descriptor16x8 = String(entry.descriptor16x8 || "").trim();
  const cardNumber = String(entry.cardNumber || "").trim();
  const zone = String(entry.zone || "").trim();
  const region = String(entry.region || "").trim();
  const pass = String(entry.pass || "").trim();
  const dayKey = String(entry.dayKey || formatUtcDayKey(now)).trim();
  if (
    !isValidBase64Descriptor16x8(descriptor16x8) ||
    !cardNumber ||
    cardNumber.length > 32 ||
    !VALID_ZONES.has(zone) ||
    !VALID_REGIONS.has(region) ||
    !VALID_PASSES.has(pass) ||
    !DAY_KEY_RE.test(dayKey)
  ) {
    return null;
  }
  return {
    descriptor16x8,
    cardNumber,
    zone,
    region,
    pass,
    dayKey,
    status: "pending",
    createdAt: now.toISOString(),
  };
}

export function pruneLruEntries(entries, maxEntries = MAX_LOCAL_LEARNED) {
  const sorted = [...(entries || [])].sort(
    (a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)
  );
  return sorted.slice(0, Math.max(0, maxEntries));
}

function openFeedbackDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined" || !indexedDB) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || Error("No se pudo abrir IndexedDB."));
  });
}

export async function loadLearnedDescriptors() {
  try {
    const db = await openFeedbackDb();
    if (!db) return [];
    return await new Promise(resolve => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveLearnedDescriptors(items) {
  if (!Array.isArray(items) || !items.length) return 0;
  try {
    const db = await openFeedbackDb();
    if (!db) return 0;
    const nowMs = Date.now();
    const existing = await loadLearnedDescriptors();
    const byKey = new Map(existing.map(it => [it.key, it]));
    let added = 0;
    for (const item of items) {
      if (!isValidBase64Descriptor16x8(item?.descriptor16x8) || !item?.cardNumber) continue;
      const key = `${item.region || "en"}:${item.zone || "main"}:${item.cardNumber}:${item.descriptor16x8.slice(0, 24)}`;
      byKey.set(key, {
        key,
        cardNumber: String(item.cardNumber).slice(0, 32),
        zone: VALID_ZONES.has(item.zone) ? item.zone : "main",
        region: VALID_REGIONS.has(item.region) ? item.region : "en",
        descriptor16x8: item.descriptor16x8,
        updatedAt: nowMs,
      });
      added++;
    }
    if (!added) return 0;
    const kept = pruneLruEntries([...byKey.values()], MAX_LOCAL_LEARNED);
    await new Promise(resolve => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const entry of kept) store.put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return added;
  } catch {
    return 0;
  }
}

export async function clearLearnedDescriptors() {
  try {
    const db = await openFeedbackDb();
    if (!db) return;
    await new Promise(resolve => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage errors silently.
  }
}

export function submitCaptureFeedbackBatch(rawItems) {
  try {
    const cloud = typeof window !== "undefined" ? window.HololiveCloudBackend : null;
    if (!cloud || typeof cloud.submitCaptureFeedback !== "function") return;
    const user = cloud.getCurrentUser?.();
    if (!user || user.isAnonymous) return;
    const payloads = (rawItems || []).map(item => buildCaptureFeedbackPayload(item)).filter(Boolean);
    if (!payloads.length) return;
    // Fire-and-forget: never block Studio or surface errors to the user.
    Promise.resolve(cloud.submitCaptureFeedback(payloads)).catch(() => {});
  } catch {
    // Ignore silently.
  }
}
