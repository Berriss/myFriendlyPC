export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

export function isJson(headers) {
  return headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}

// Byte limit also applies to chunked or decompressed bodies.
export async function readJson(message, limit, upstream = false) {
  const oversized = new HttpError(upstream ? 502 : 413, upstream ? "source_too_large" : "input_too_large");
  const invalid = new HttpError(upstream ? 502 : 400, upstream ? "invalid_source" : "invalid_input");
  if (!message.body) throw invalid;
  const reader = message.body.getReader();
  let timedOut = false;
  const timer = upstream ? null : setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 3000);
  try {
    if (Number(message.headers.get("content-length")) > limit) throw oversized;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw oversized;
      text += decoder.decode(value, { stream: true });
    }
    if (timedOut) throw new HttpError(408, "input_timeout");
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error instanceof HttpError ? error : invalid;
  } finally {
    if (timer !== null) clearTimeout(timer);
    reader.releaseLock();
  }
}

// Include response consumption in the deadline.
export async function fetchJson(url, init, limit, timeout, transport = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await transport(url, { ...init, redirect: "manual", signal: controller.signal });
    if (res.status !== 200 || !isJson(res.headers)) {
      void res.body?.cancel().catch(() => {});
      throw new HttpError(502, "source_unavailable");
    }
    return { data: await readJson(res, limit, true), headers: res.headers };
  } catch (err) {
    if (controller.signal.aborted) throw new HttpError(504, "source_timeout");
    throw err instanceof HttpError ? err : new HttpError(502, "source_unavailable");
  } finally {
    clearTimeout(timer);
  }
}
