import { CHEER_COLOR_EMOJI, FOIL_RARITIES } from "./constants.js";
import { state } from "./state.js";

const ARTS_CODE_NAME = {
  W: "White",
  G: "Green",
  R: "Red",
  B: "Blue",
  P: "Purple",
  Y: "Yellow",
  N: "Colorless",
};

function normalizeColorKey(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase();
}

function replaceOutsideSpans(htmlStr, transformFn) {
  const parts = String(htmlStr || "").split(/(<span\b[^>]*>[\s\S]*?<\/span>)/g);
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i]) parts[i] = transformFn(parts[i]);
  }
  return parts.join("");
}

/** Format sanitized card effect text with Cheer color emojis and subtle card-reference pills. */
export function formatEffectTextHtml(text) {
  if (!text) return "";
  let html = escapeHtml(text);

  // 1. Arts cost brackets: e.g. [RRRN], [WWN], [N]
  html = html.replace(/\[([WGRBPYN]{1,6})\]/g, (_, codes) => {
    const emojis = [...codes].map((ch) => CHEER_COLOR_EMOJI[ch] || ch).join("");
    const title = `Costo de Arts: ${[...codes].map((ch) => ARTS_CODE_NAME[ch] || ch).join(" + ")}`;
    return `<span class="cheer-cost-pill" title="${escapeHtml(title)}">${emojis}</span>`;
  });

  // 2. Color bonus & Critical brackets: e.g. [R+50], [Red Critical+30]
  html = html.replace(/\[([WGRBPY])\+(\d+)\]/g, (_, col, amt) => {
    const cname = ARTS_CODE_NAME[col] || col;
    const emoji = CHEER_COLOR_EMOJI[col] || "";
    return `<span class="cheer-bonus-pill" title="Bono vs ${cname}">${emoji}+${amt}</span>`;
  });
  html = html.replace(
    /\[(White|Green|Red|Blue|Purple|Yellow)\s+Critical\+(\d+)\]/gi,
    (_, rawCol, amt) => {
      const normCol = normalizeColorKey(rawCol);
      const emoji = CHEER_COLOR_EMOJI[normCol] || "";
      return `<span class="cheer-bonus-pill" title="Critical vs ${normCol}">${emoji} Critical+${amt}</span>`;
    }
  );

  // 3. Cheer / color tokens in brackets: [white] cheer, [red cheer or blue cheer], -1 [Yellow], -1 [Colorless]
  html = html.replace(
    /\[(White|Green|Red|Blue|Purple|Yellow)\]\s+(cheers?)\b/gi,
    (_, rawCol, cheerWord) => {
      const normCol = normalizeColorKey(rawCol);
      const emoji = CHEER_COLOR_EMOJI[normCol] || "";
      return `<span class="cheer-inline-token" title="${normCol} Cheer">${emoji} ${rawCol} ${cheerWord}</span>`;
    }
  );

  html = html.replace(
    /\[((?:(?:White|Green|Red|Blue|Purple|Yellow)\s+cheers?(?:\s+or\s+)?)+)\]/gi,
    (_, inner) =>
      inner.replace(
        /(White|Green|Red|Blue|Purple|Yellow)\s+(cheers?)/gi,
        (__, rawCol, cheerWord) => {
          const normCol = normalizeColorKey(rawCol);
          const emoji = CHEER_COLOR_EMOJI[normCol] || "";
          return `<span class="cheer-inline-token" title="${normCol} Cheer">${emoji} ${rawCol} ${cheerWord}</span>`;
        }
      )
  );

  html = html.replace(
    /\[(White|Green|Red|Blue|Purple|Yellow|Colorless)\]/gi,
    (_, rawCol) => {
      const normCol = normalizeColorKey(rawCol);
      const emoji = CHEER_COLOR_EMOJI[normCol] || "";
      return `<span class="cheer-inline-token" title="${normCol}">${emoji} ${rawCol}</span>`;
    }
  );

  // 4. Card / Holomem references in `<Name>` (applied outside spans before prose Cheer phrases)
  html = replaceOutsideSpans(html, (chunk) =>
    chunk.replace(/&lt;((?:(?!&lt;|&gt;).){1,100}?)&gt;/g, (_, refText) => {
      return `<span class="effect-card-ref">&lt;${refText}&gt;</span>`;
    })
  );

  // 5. Unbracketed cost reductions (`-1 colorless`) and Cheer mentions (`White cheer`, `Red cheers`)
  html = replaceOutsideSpans(html, (chunk) =>
    chunk
      .replace(/(-\d+\s+)(colorless)\b/gi, (_, prefix, word) => {
        return `${prefix}<span class="cheer-inline-token" title="Colorless Cheer">${CHEER_COLOR_EMOJI.Colorless} ${word}</span>`;
      })
      .replace(/\b(White|Green|Red|Blue|Purple|Yellow)\s+(cheers?)\b/gi, (_, rawCol, cheerWord) => {
        const normCol = normalizeColorKey(rawCol);
        const emoji = CHEER_COLOR_EMOJI[normCol] || "";
        return `<span class="cheer-inline-token" title="${normCol} Cheer">${emoji} ${rawCol} ${cheerWord}</span>`;
      })
  );

  // 6. Highlight Oshi skill labels at start of line
  html = replaceOutsideSpans(html, (chunk) =>
    chunk.replace(/(^|\n)((?:Oshi Stage Skill|SP Oshi Skill|Oshi Skill):)/g, "$1<strong>$2</strong>")
  );

  return html;
}

export function isCardFoil(card) {
  if (!card || card.itemCategory === "sealed") return false;
  if (FOIL_RARITIES.has(card.rarity)) return true;
  return card.rarity === "P" && String(card.priceSubtype || "").toLowerCase() === "foil";
}

export function getRarityTierLabel(card) {
  switch (card.rarity) {
    case "SEC":
      return "Secret Rare — Foil con firma estampada";
    case "OUR":
      return "Oshi Ultra Rare — Foil Full-Art";
    case "UR":
      return "Ultra Rare — Foil Full-Art / Alt-Art";
    case "SR":
      return "Super Rare — Foil sin bordes";
    case "S":
      return "Special — Paralela Foil de C/U";
    case "SY":
      return "Special Yell — Cheer Foil Alt-Art";
    case "HR":
      return "Holomem Rare — Foil Especial";
    case "OSR":
      return "Oshi Super Rare — Foil Estándar";
    case "RR":
      return "Double Rare — Foil Estándar";
    case "R":
      return "Rare — Foil Estándar";
    case "P":
      return isCardFoil(card) ? "Promo — Acabado Foil" : "Promo";
    case "C":
    case "U":
    case "OC":
      return "Rareza Base — No-Foil";
    default:
      return card.itemCategory === "sealed" ? "Producto Sellado" : "Estándar";
  }
}

export function wishHeartSvg(filled) {
  if (filled) {
    return `<svg viewBox="0 0 24 24" class="wish-icon" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" class="wish-icon" aria-hidden="true"><path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55l-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/></svg>`;
}

export function cardMatchesOwnershipFilter(card, ownership) {
  if (ownership === "owned") return card.totalOwned > 0;
  if (ownership === "missing") return card.totalOwned <= 0;
  if (ownership === "favorite") return Boolean(card.isFavorite);
  if (ownership === "wishlist") return Boolean(card.isWishlist);
  return true;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fmtUsd(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return "$" + Number(val).toFixed(2);
}

export function fmtClp(usdVal) {
  if (usdVal === null || usdVal === undefined || Number.isNaN(Number(usdVal))) return "—";
  const rate = Number(state.exchangeRate?.rateClpPerUsd || 1);
  const clp = Math.round(Number(usdVal) * rate);
  return "$" + clp.toLocaleString("es-CL") + " CLP";
}

export function fmtMoney(usdVal) {
  return state.currency === "CLP" ? fmtClp(usdVal) : fmtUsd(usdVal);
}

export function getDeckGroupCategory(item) {
  if (item.zone === "cheer") return "cheer";
  if (item.cardType === "Support") return "support";
  if (item.cardType === "Buzz Holomem") return "1st";
  if (item.bloomLevel === "Debut") return "debut";
  if (item.bloomLevel === "1st") return "1st";
  if (item.bloomLevel === "2nd") return "2nd";
  if (item.bloomLevel === "Spot") return "spot";
  return "other";
}

export function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
