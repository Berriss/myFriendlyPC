import { escapeHtml as esc, fmtClp, fmtMoney, fmtUsd, getRarityTierLabel } from "../core/formatters.js";

const colors = {
  white: ["blanco", "#fff"], blue: ["azul", "#2981eb"], green: ["verde", "#18ab76"],
  red: ["rojo", "#ee4756"], purple: ["morado", "#995be4"], yellow: ["amarillo", "#ffce32"],
  colorless: ["incoloro", "#adb5c4"],
};
const codes = { W: "white", B: "blue", G: "green", R: "red", P: "purple", Y: "yellow", N: "colorless" };
const dot = key => `<i aria-hidden="true" style="--ink:${colors[key][1]}"></i>`;
const paragraph = text => text ? `<p lang="en">${esc(text)}</p>` : "";

export function displayName(c) {
  let title = c.name || "";
  for (const value of [c.cardNumber, c.rarity, c.cardNumber]) {
    if (value && title.endsWith(` (${value})`)) title = title.slice(0, -value.length - 3);
  }
  return title;
}

function renderArt(text, bonus) {
  const match = /^(\[[WGRBPYN]+\]|[WGRBPYN]+) (.+?) *\((\d{1,3}\+?)\)(?: \[([WGRBPY])\+(\d+)\])?(?:[ \n]([\s\S]*))?$/.exec(text);
  if (!match) return paragraph(text);
  const [, printedCost, name, damage, code, amount, effect] = match;
  const cost = printedCost.replace(/[\[\]]/g, "");
  const color = bonus?.color ?? codes[code];
  const extra = bonus?.amount ?? Number(amount);
  if ((code && (color !== codes[code] || extra !== Number(amount))) ||
      (bonus && (!Object.hasOwn(colors, color) || !Number.isSafeInteger(extra) || extra <= 0))) {
    return paragraph(text);
  }
  const labels = [...cost].map(k => k === "N" ? "cualquier color" : colors[codes[k]][0]);
  const target = colors[color]?.[0];
  const critical = target && extra ? `
    <strong class="detail-bonus">${dot(color)} Crítico +${extra} contra ${target}</strong>
    <div>${parseInt(damage, 10) + extra} contra ${target} antes de otros efectos.</div>` : "";
  return `<article>
    <div class="detail-line"><b>Arte</b><span>Coste</span>
      <span class="detail-cost" role="img" aria-label="${labels.join(", ")}">${[...cost].map(k => dot(codes[k])).join("")}</span>
    </div>
    <div class="detail-line"><h3 lang="en">${esc(name)}</h3><strong class="detail-power">${damage}</strong></div>
    ${critical}${paragraph(effect)}
  </article>`;
}

export function renderEffects(c) {
  const text = c.effectText || c.descriptionText || c.rawDescription || "";
  return text.split(/\n\n(?=(?:Arts [12]|Keyword|Special Rules|(?:SP )?Oshi Skill|Oshi Stage Skill): )/).map(block => {
    const art = /^Arts ([12]): ([\s\S]*)$/.exec(block);
    if (art) return renderArt(art[2], c.artsCritical?.[art[1]]);
    const skill = /^(Keyword: [«"]([^»"]+)[»"]|((?:SP )?Oshi Skill|Oshi Stage Skill):) (.+)\n([\s\S]+)$/.exec(block);
    if (skill) return `<section><b>${esc(skill[2] || skill[3])}</b><h3 lang="en">${esc(skill[4])}</h3>${paragraph(skill[5])}</section>`;
    if (block.startsWith("Special Rules: ")) return `<section><b>Reglas especiales</b>${paragraph(block.slice(15))}</section>`;
    return paragraph(block);
  }).join("");
}

export function renderOverview(c) {
  const key = c.color?.toLowerCase();
  const color = Object.hasOwn(colors, key) ? `${dot(key)} ${colors[key][0]}` : esc(c.color);
  const tags = (c.tags || "").split(/;|,(?=\s*#)/).map(t => t.trim()).filter(Boolean);
  return `<div class="detail-layout">
    <aside>${c.imageUrl ? `<button type="button" class="detail-zoom" aria-label="Ampliar ilustración">
      <img src="${esc(c.imageUrl)}" alt="${esc(c.name)}"><span>Ampliar</span></button>` : "Sin imagen"}</aside>
    <div class="detail-stats">
      ${color ? `<span>${color}</span>` : ""}
      ${esc([c.cardType, c.subtype, c.bloomLevel].filter(Boolean).join(" · "))}
      ${c.batonPass || c.batonPass === 0 ? `<span>Baton Pass · ${esc(c.batonPass)}</span>` : ""}
      <div>${tags.map(t => `<small>${esc(t)}</small>`).join("")}</div>
    </div>
    <div class="detail-effects">${renderEffects(c)}</div>
  </div>`;
}

export function renderSecondary(c, hidden) {
  const price = c.marketPrice ?? c.foilMarketPrice;
  const link = /^https:\/\//i.test(c.url) ? `<a class="outlined-btn" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Ver en TCGplayer ↗</a>` : "";
  return `<details><summary>Mercado · ${hidden ? "••••" : fmtMoney(price)}</summary>
    ${hidden ? "" : `<p>${fmtUsd(price)} USD / ${fmtClp(price)}</p>
    <p>Low / Mid / High · ${[c.lowPrice, c.midPrice, c.highPrice].map(p => fmtMoney(p)).join(" / ")}</p>`}
    <p>${esc(getRarityTierLabel(c))}</p>${link}</details>
    <details><summary>Información técnica</summary>
      ID · ${esc(c.productId)} ${c.sanitizedFlag ? "· Texto saneado" : ""}
      ${c.rawDescription && c.rawDescription !== c.effectText ? paragraph(c.rawDescription) : ""}
    </details>`;
}
