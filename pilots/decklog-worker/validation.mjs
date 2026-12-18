export const CONTROL = "3WACT";

export class PilotError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

// Match the entire input before URL normalization (no alternate ports, dot
// segments, credentials, percent escapes, query parameters or fragments).
const view = /^https:\/\/(decklog(?:-en)?\.bushiroad\.com)\/(ja\/)?view\/([a-z0-9]{3,20})\/?$/i;

export function parseControl(input) {
  if (!input || typeof input.codeOrUrl !== "string" ||
      Object.keys(input).some((key) => !["codeOrUrl", "region"].includes(key))) {
    throw new PilotError(400, "invalid_input");
  }
  const raw = input.codeOrUrl.trim();
  const match = view.exec(raw);
  if (!match && !/^[a-z0-9]{3,20}$/i.test(raw)) throw new PilotError(400, "invalid_view");
  if (match?.[2]) throw new PilotError(422, "international_ja_unsupported");
  if (match?.[1].toLowerCase() === "decklog.bushiroad.com" || input.region === "jp") {
    throw new PilotError(422, "jp_unsupported");
  }
  if (input.region !== undefined && input.region !== "en") throw new PilotError(422, "unsupported_region");
  const code = (match?.[3] ?? raw).toUpperCase();
  if (code !== CONTROL) throw new PilotError(403, "outside_control");
  return code;
}

export function isJson(headers) {
  return headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}

// Enforce the byte cap even without Content-Length, or after decompression.
export async function readJson(message, limit, upstream = false) {
  const tooLarge = new PilotError(upstream ? 502 : 413, upstream ? "source_too_large" : "input_too_large");
  const invalid = new PilotError(upstream ? 502 : 400, upstream ? "invalid_source" : "invalid_input");
  if (!message.body) throw invalid;
  const reader = message.body.getReader();
  let timedOut = false;
  const timer = upstream ? null : setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 3000);
  try {
    if (Number(message.headers.get("content-length")) > limit) throw tooLarge;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0;
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw tooLarge;
      text += decoder.decode(value, { stream: true });
    }
    if (timedOut) throw new PilotError(408, "input_timeout");
    return { data: JSON.parse(text + decoder.decode()), bytes };
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error instanceof PilotError ? error : invalid;
  } finally {
    if (timer !== null) clearTimeout(timer);
    reader.releaseLock();
  }
}
