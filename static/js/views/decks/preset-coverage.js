import { escapeHtml } from "../../core/formatters.js";

// The list already carries exact owned/required totals. Only the open recipe
// needs a per-zone split. Spend each owned copy once within that recipe.
export function presetCoverage(preset, availability = "ready") {
  const required = preset.totalRequiredCopies;
  const owned = preset.ownedCopies;
  if (availability !== "ready" && availability !== "empty") return { status: availability };
  if (preset.coverageExact === false || (preset.oshiCardNumber && !preset.oshiProductId) || !Number.isSafeInteger(required) || required <= 0 ||
      !Number.isSafeInteger(owned) || owned < 0 || owned > required) return { status: "unavailable" };
  if (availability === "empty" && owned > 0) return { status: "unavailable" };
  return { status: availability, required, owned, missing: required - owned, percent: Math.floor(100 * owned / required) };
}

export function presetCoverageZones(deck) {
  const zones = { oshi: [], main: [], cheer: [] };
  if (deck.oshiCard) zones.oshi.push({ ...deck.oshiCard, quantity: 1 });
  for (const item of deck.cards || []) zones[item.zone === "cheer" ? "cheer" : "main"].push(item);
  const spent = new Map();
  const result = [];
  for (const [zone, rows] of Object.entries(zones)) {
    let required = 0, owned = 0;
    const deficits = new Map();
    for (const row of rows) {
      const id = Number(row.productId);
      const qty = Number(row.quantity);
      const have = Number(row.ownedQuantity);
      if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(qty) || qty < 0 ||
          !Number.isSafeInteger(have) || have < 0) return null;
      const used = spent.get(id) || 0;
      const copies = Math.min(qty, Math.max(0, have - used));
      required += qty;
      owned += copies;
      spent.set(id, used + copies);
      if (copies < qty) {
        const previous = deficits.get(id);
        deficits.set(id, { id, name: row.name || "Sin nombre", number: row.cardNumber || "Sin código",
          missing: (previous?.missing || 0) + qty - copies });
      }
    }
    result.push({ zone, required, owned, missing: required - owned, deficits: [...deficits.values()] });
  }
  return result;
}

export function renderPresetCoverage(coverage, zones = null) {
  const { status, required, owned, missing, percent } = coverage;
  if (!required) {
    const message = status === "guest" ? "Sin sesión. Inicia sesión para consultar tu colección."
      : status === "loading" ? "Cargando colección…" : "No se pudo verificar la colección o la impresión exacta.";
    return `<section class="preset-coverage"><strong>Cobertura no disponible</strong><p>${message}</p></section>`;
  }
  const breakdown = zones ? `<dl>${zones.map(row => `<div><dt>${{oshi:"Oshi", main:"Main", cheer:"Cheer"}[row.zone]}</dt><dd>${row.owned} / ${row.required} · faltan ${row.missing}</dd></div>`).join("")}</dl>` : "";
  return `<section class="preset-coverage ${missing === 0 ? "is-ready" : ""}">
    <div><strong>${percent} %</strong><span>${missing ? "Cobertura de colección" : "Listo para armar"}</span></div>
    <progress aria-label="Copias cubiertas" max="${required}" value="${owned}"></progress>
    <p>Tienes <b>${owned} de ${required}</b> · ${missing ? `Faltan ${missing} ${missing === 1 ? "copia" : "copias"}` : "No faltan copias"}</p>
    ${status === "empty" ? "<small>Tu colección está vacía.</small>" : ""}${breakdown}
  </section>`;
}

export function coverageContext(kpis) {
  const cloud = globalThis.HololiveCloudBackend;
  if (cloud?.isCloudMode()) return cloud.getPresetCoverageState?.() || { status: "unavailable" };
  return { status: !Number.isFinite(kpis?.ownedTotalCopies) ? "unavailable" : kpis.ownedTotalCopies === 0 ? "empty" : "ready" };
}

export function coverageForPreset(preset, context) {
  const stale = context.session != null && context.session !== preset.coverageSession;
  return presetCoverage(preset, stale && context.status !== "guest" ? "unavailable" : context.status);
}

// Keep the default tie order and put unknown impressions last in either direction.
export function sortByPresetCoverage(presets, context, direction) {
  presets.sort((a, b) => {
    const first = coverageForPreset(a, context).percent;
    const second = coverageForPreset(b, context).percent;
    if (first == null || second == null) return Number(first == null) - Number(second == null);
    return direction === "coverage_asc" ? first - second : second - first;
  });
}

export function renderPresetZoneCoverage(deck, context) {
  const coverage = coverageForPreset(deck, context);
  if (!coverage.required) return renderPresetCoverage(coverage);
  const zones = presetCoverageZones(deck);
  if (!zones || zones.reduce((sum, row) => sum + row.required, 0) !== coverage.required ||
      zones.reduce((sum, row) => sum + row.owned, 0) !== coverage.owned) {
    return renderPresetCoverage({ status: "unavailable" });
  }
  const labels = { oshi: "Oshi", main: "Main", cheer: "Cheer" };
  const rows = zones.flatMap(zone => zone.deficits.map(card =>
    `<li>${labels[zone.zone]} · ${escapeHtml(card.number)} · ${escapeHtml(card.name)} · #${card.id} <b>×${card.missing}</b></li>`
  ));
  return renderPresetCoverage(coverage, zones) + (rows.length
    ? `<details class="preset-coverage-help"><summary>Ver impresiones faltantes</summary><ul>${rows.join("")}</ul></details>` : "");
}
