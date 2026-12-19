import { escapeHtml } from "../../core/formatters.js";

const rarity = new Map(Object.entries({
  C: "Común", U: "Poco común", R: "Rara", RR: "Doble rara", P: "Promo", S: "Especial",
  SR: "Superrara", UR: "Ultrarrara", SEC: "Secreta", OC: "Oshi común", OSR: "Oshi superrara",
  OUR: "Oshi ultrarrara", HR: "Holomem rara", SY: "Cheer especial",
}));

function count(n, unit) {
  return n + " " + unit + (n === 1 ? "" : "s");
}

function coverage(view) {
  const original = view.faithful.zoneTotals.total;
  const result = view.zoneTotals.total;
  const delta = result.missingQty - original.missingQty;
  const pending = result.pendingQty || original.pendingQty ? " · Pendientes " + result.pendingQty : "";
  if (!view.simplifyRarities) {
    return `Original · ${original.coveredQty} propias · ${original.missingQty} faltantes${pending}`;
  }
  const change = delta === 0 ? "Mismos faltantes" :
    `${count(Math.abs(delta), "copia")} ${delta < 0 ? "menos" : "más"} por conseguir`;
  return `${change} · Propias ${original.coveredQty} → ${result.coveredQty} · Faltantes ${original.missingQty} → ${result.missingQty}${pending}`;
}

export function renderDeckLogSummary(view, reasonLabel) {
  const copies = view.comparison.changedCopiesCount;
  const forecast = copies ? `Se pueden simplificar ${count(copies, "copia")}.` :
    "No hay versiones base disponibles con equivalencia confirmada.";
  const balance = coverage(view);
  if (!view.simplifyRarities) return { forecast, balance, html: "" };

  const products = new Map();
  for (const group of view.faithful.groupedByZoneAndProduct) {
    for (const index of group.sourceLineIndices) products.set(index, group.card);
  }
  function row(item) {
    const card = products.get(item.sourceIndex);
    const name = card?.name?.replace(/(?:\s*\([^()]+\))+$/, "") || item.cardNumber;
    const from = item.before?.rare ?? item.rare;
    const to = item.after?.rare;
    const label = code => escapeHtml(rarity.get(code) || code);
    const badge = code => `<b class="decklog-qty-pill">${escapeHtml(code)}</b>`;
    const note = to ? (item.artChanged ? "Cambia la ilustración" : "Misma ilustración") : reasonLabel(item.reason);
    return `<li class="decklog-transition">
      <strong>×${item.quantity}</strong>
      <div><strong>${escapeHtml(name)}</strong>
        <small>${escapeHtml(item.cardNumber)} · ${label(from)}${to ? " → " + label(to) : ""}</small>
        <small class="${item.artChanged ? "decklog-art-note" : ""}">${escapeHtml(note)}</small>
      </div>
      <span>${badge(from)}${to ? " → " + badge(to) : ""}</span>
    </li>`;
  }
  const distinct = new Set(view.changes.map(c => c.cardNumber.toUpperCase())).size;
  const section = (title, items) => items.length ?
    `<h4>${title}</h4><ul class="decklog-diff-list">${items.map(row).join("")}</ul>` : "";
  const kept = view.keptOriginal.filter(item => item.reason !== "unresolved_in_faithful_mode");
  const content = section(`${count(distinct, "carta")} · ${count(copies, "copia")} con cambio de rareza`, view.changes)
    + section("Se conservan", kept);
  return { forecast, balance, html: content ? `<div class="decklog-diff-box">${content}</div>` : "" };
}
