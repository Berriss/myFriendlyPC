import { EN_RESTRICTIONS, evaluateEnRestrictions } from "./en-restrictions.js";

const effectiveDate = new Intl.DateTimeFormat("es", {
  dateStyle: "long", timeZone: "UTC",
}).format(new Date(EN_RESTRICTIONS.effectiveFrom));

function heading({ excesses, incomplete }) {
  return [
    excesses.length ? "Excede el límite EN" : "",
    incomplete ? "Revisión EN incompleta" : "",
  ].filter(Boolean).join(" · ");
}

export function renderEnBadge(summary) {
  const label = heading(evaluateEnRestrictions(summary));
  return label ? `<span class="deck-en-badge">${label}</span>` : "";
}

export function renderEnWarnings(review) {
  const title = heading(review);
  if (!title) return "";
  const lines = review.excesses.map(({ name, cardNumber, quantity, max }) =>
    `<div>${name} · ${cardNumber} · ${quantity} copias · Máximo EN ${max}</div>`
  );
  if (review.incomplete) lines.push("<div>Hay cartas sin identificar.</div>");
  return `
    <aside class="deck-en-warning">
      <strong>${title}</strong>
      ${lines.join("")}
      <a href="${EN_RESTRICTIONS.source}" target="_blank" rel="noopener noreferrer">Reglas oficiales EN ↗</a>
      · Desde el ${effectiveDate}
    </aside>`;
}
