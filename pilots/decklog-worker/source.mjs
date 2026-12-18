import { CONTROL, isJson, PilotError, readJson } from "./validation.mjs";
import { normalizeRecipe } from "./normalize.mjs";

const base = "https://decklog-en.bushiroad.com";
const endpoint = base + "/system/app/api/view/" + CONTROL;

export async function queryControl(metrics, fetchSource = fetch, timeoutMs = 10000) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new PilotError(504, "source_timeout"));
      controller.abort();
    }, timeoutMs);
  });

  async function load() {
    metrics.requests++;
    const response = await fetchSource(endpoint, {
      method: "POST",
      body: "",
      redirect: "manual",
      signal: controller.signal,
      // Match the empty form POST of the local importer and identify this client.
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "HololiveOCGTracker/1.0 (Deck Log pilot)",
        Origin: base,
        Referer: base + "/view/" + CONTROL,
      },
    });
    metrics.status = response.status;
    if (response.status !== 200 || !isJson(response.headers)) {
      void response.body?.cancel().catch(() => {});
      if (response.status >= 300 && response.status < 400) throw new PilotError(502, "source_redirect");
      throw new PilotError(502, response.status === 200 ? "invalid_source" : "source_unavailable");
    }
    const { data, bytes } = await readJson(response, 256 * 1024, true);
    metrics.bytes = bytes;
    return normalizeRecipe(data, CONTROL);
  }

  const start = Date.now();
  try {
    return await Promise.race([load(), timeout]);
  } catch (error) {
    throw error instanceof PilotError ? error : new PilotError(502, "source_unavailable");
  } finally {
    clearTimeout(timer);
    metrics.elapsedMs = Date.now() - start;
  }
}
