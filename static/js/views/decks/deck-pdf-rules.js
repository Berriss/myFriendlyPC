import { CHEER_COLORS, MAIN_GROUP_ORDER_RANK } from "../../core/constants.js";
import { getDeckGroupCategory } from "../../core/formatters.js";
import { isLimitedSupportCard } from "./rules.js";

const PAPER_SPECS = {
  letter: {
    id: "letter",
    label: "Carta (Letter)",
    cssSize: "letter portrait",
    widthMm: 215.9,
    heightMm: 279.4,
  },
  a4: {
    id: "a4",
    label: "A4",
    cssSize: "A4 portrait",
    widthMm: 210,
    heightMm: 297,
  },
};

const PROXY_CARD_SIZES = {
  standard: {
    id: "standard",
    label: "63 × 88 mm (Estándar)",
    widthMm: 63,
    heightMm: 88,
  },
  sleeve: {
    id: "sleeve",
    label: "62 × 87 mm (Holgado para sleeve)",
    widthMm: 62,
    heightMm: 87,
  },
};

const OSHI_PASTEL_THEMES = {
  classic: {
    id: "classic",
    label: "Pastel Hololive",
    bg: "linear-gradient(135deg, #d7f0ff 0%, #e8ecff 50%, #fce0f3 100%)",
    border: "#bfdcf5",
    accent: "#1d4ed8",
    text: "#162447",
    mutedText: "#3b4c73",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(148, 163, 184, 0.45)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  White: {
    id: "White",
    label: "White (Hielo / Perla)",
    bg: "linear-gradient(135deg, #e6f4ff 0%, #f2f4ff 52%, #f8e8f8 100%)",
    border: "#cbdcf2",
    accent: "#1d4ed8",
    text: "#162447",
    mutedText: "#3b4c73",
    cardBg: "rgba(255, 255, 255, 0.84)",
    cardBorder: "rgba(148, 163, 184, 0.45)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  Blue: {
    id: "Blue",
    label: "Blue (Celeste Cielo)",
    bg: "linear-gradient(135deg, #cdeeff 0%, #dff1ff 50%, #e6e4ff 100%)",
    border: "#b3dbf7",
    accent: "#1d4ed8",
    text: "#162447",
    mutedText: "#354b75",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(125, 169, 219, 0.45)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  Green: {
    id: "Green",
    label: "Green (Menta Suave)",
    bg: "linear-gradient(135deg, #d5f5e8 0%, #e3f7f4 50%, #eceeff 100%)",
    border: "#b8e6d4",
    accent: "#0f6e50",
    text: "#162447",
    mutedText: "#365066",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(116, 179, 155, 0.42)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  Purple: {
    id: "Purple",
    label: "Purple (Lila / Lavanda)",
    bg: "linear-gradient(135deg, #e8ddff 0%, #f0e4ff 50%, #fde4f3 100%)",
    border: "#d4c3f5",
    accent: "#6d28d9",
    text: "#162447",
    mutedText: "#453a6b",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(167, 139, 250, 0.42)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  Red: {
    id: "Red",
    label: "Red (Coral / Rosa Suave)",
    bg: "linear-gradient(135deg, #ffe0e6 0%, #ffeadf 50%, #f7e4f8 100%)",
    border: "#f5c2cf",
    accent: "#be123c",
    text: "#162447",
    mutedText: "#5c394b",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(225, 138, 160, 0.42)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  Yellow: {
    id: "Yellow",
    label: "Yellow (Crema / Dorado)",
    bg: "linear-gradient(135deg, #fff3cc 0%, #fff0df 50%, #e9f2ff 100%)",
    border: "#f2dc9b",
    accent: "#b45309",
    text: "#162447",
    mutedText: "#4f4739",
    cardBg: "rgba(255, 255, 255, 0.82)",
    cardBorder: "rgba(217, 179, 98, 0.42)",
    badgeBg: "#1d4ed8",
    badgeFg: "#ffffff",
    sparkles: true,
  },
  ink_saver: {
    id: "ink_saver",
    label: "Blanco (Ahorro de tinta)",
    bg: "#ffffff",
    border: "#e2e8f0",
    accent: "#1e3a8a",
    text: "#0f172a",
    mutedText: "#475569",
    cardBg: "#ffffff",
    cardBorder: "#cbd5e1",
    badgeBg: "#1e3a8a",
    badgeFg: "#ffffff",
    sparkles: false,
  },
};

export function getPaperSpec(paperSize) {
  return PAPER_SPECS[paperSize] || PAPER_SPECS.letter;
}

export function getProxyCardSizeSpec(sizeKey) {
  return PROXY_CARD_SIZES[sizeKey] || PROXY_CARD_SIZES.standard;
}

/**
 * Resolve pastel Deck Sheet theme colors adapted to the Oshi card color or explicit theme override.
 */
export function getOshiPastelTheme(oshiColor, themeMode = "oshi") {
  if (themeMode === "ink_saver") return { ...OSHI_PASTEL_THEMES.ink_saver };
  if (themeMode === "classic") return { ...OSHI_PASTEL_THEMES.classic };

  const raw = String(oshiColor || "").trim();
  if (!raw || raw.includes("/") || raw.toLowerCase() === "colorless" || raw.toLowerCase() === "multi-color") {
    return { ...OSHI_PASTEL_THEMES.classic };
  }
  const normalized = raw.slice(0, 1).toUpperCase() + raw.slice(1).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(OSHI_PASTEL_THEMES, normalized)) {
    return { ...OSHI_PASTEL_THEMES[normalized] };
  }
  return { ...OSHI_PASTEL_THEMES.classic };
}

/**
 * Return ordered high-resolution image fallback URLs for sharp print & preview rendering.
 */
export function getHighResCardImageUrls(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return [];
  const match = url.match(/_\d+w\.(jpg|jpeg|png|webp)$/i);
  if (!match) return [url];
  const ext = match[1];
  return [
    url.replace(/_\d+w\.(jpg|jpeg|png|webp)$/i, `_in_1000x1000.${ext}`),
    url.replace(/_\d+w\.(jpg|jpeg|png|webp)$/i, `_400w.${ext}`),
    url,
  ];
}

/**
 * Keep the 1-page Deck Sheet fitted regardless of unique Main stack count (4, 5, 6, or 7 columns).
 */
export function getDeckSheetMainGridLayout(uniqueMainCount) {
  const n = Math.max(0, Number(uniqueMainCount || 0));
  if (n <= 16) return { cols: 4, density: "normal", cheerHeightMm: 33 };
  if (n <= 20) return { cols: 4, density: "four-tall", cheerHeightMm: 28 };
  if (n <= 25) return { cols: 5, density: "compact", cheerHeightMm: 29 };
  if (n <= 36) return { cols: 6, density: "dense", cheerHeightMm: 27 };
  return { cols: 7, density: "ultra", cheerHeightMm: 24 };
}

function getMainSheetSortRank(card) {
  const cat = getDeckGroupCategory(card);
  const baseRank = MAIN_GROUP_ORDER_RANK[cat] || 9;
  if (cat === "1st" && card?.cardType === "Buzz Holomem") return baseRank + 0.3;
  if (cat === "support" && isLimitedSupportCard(card)) return baseRank + 0.5;
  return baseRank;
}

export function sortDeckSheetMainCards(cards) {
  return (cards || [])
    .filter((c) => (c?.zone || "main") !== "cheer" && Number(c?.quantity || 0) > 0)
    .slice()
    .sort((a, b) => {
      const rankDiff = getMainSheetSortRank(a) - getMainSheetSortRank(b);
      if (rankDiff !== 0) return rankDiff;
      return (
        String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    });
}

function getCheerColorOrder(color) {
  const idx = CHEER_COLORS.indexOf(String(color || "").trim());
  return idx >= 0 ? idx : 99;
}

/**
 * Expand Cheer cards sorted by color into a single continuous horizontal cascade sequence.
 */
export function buildCheerCascadeItems(cheerCards) {
  const sorted = (cheerCards || [])
    .filter((c) => Number(c?.quantity || 0) > 0)
    .slice()
    .sort((a, b) => {
      const cDiff = getCheerColorOrder(a.color) - getCheerColorOrder(b.color);
      if (cDiff !== 0) return cDiff;
      return (
        String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    });

  const colorTotals = new Map();
  let totalCopies = 0;
  for (const card of sorted) {
    const qty = Math.max(0, Number(card.quantity || 0));
    if (!qty) continue;
    totalCopies += qty;
    const cName = String(card.color || "Cheer").trim() || "Cheer";
    colorTotals.set(cName, (colorTotals.get(cName) || 0) + qty);
  }

  const items = [];
  let idx = 0;
  for (const card of sorted) {
    const qty = Math.max(0, Number(card.quantity || 0));
    for (let i = 0; i < qty; i += 1) {
      items.push({
        card,
        color: String(card.color || "Cheer").trim() || "Cheer",
        index: idx,
        total: totalCopies,
        isLast: idx === totalCopies - 1,
      });
      idx += 1;
    }
  }

  const breakdown = Array.from(colorTotals.entries()).map(([color, qty]) => ({ color, qty }));
  return { items, totalCopies, breakdown };
}

export function getDeckPdfEntryKey(productId, zone) {
  return `${Number(productId)}:${zone || "main"}`;
}

/**
 * Compute initial or preset card-copy selection Map for printable proxies.
 * When presetKey === "missing" yields 0 copies (user owns 100%), falls back to "no_cheers".
 */
export function computeProxySelectionPreset(deck, presetKey = "missing") {
  const buildForMode = (mode) => {
    const selected = new Map();
    if (!deck) return selected;

    if (deck.oshiProductId && deck.oshiCard) {
      const owned = Math.max(0, Number(deck.oshiCard.ownedQuantity || 0));
      const desired = mode === "missing" ? Math.max(0, 1 - owned) : 1;
      if (desired > 0) {
        selected.set(getDeckPdfEntryKey(deck.oshiProductId, "oshi"), desired);
      }
    }

    for (const item of deck.cards || []) {
      const zone = item.zone === "cheer" ? "cheer" : "main";
      if (mode === "no_cheers" && zone === "cheer") continue;
      const req = Math.max(0, Number(item.quantity || 0));
      if (!req) continue;
      const owned = Math.max(0, Number(item.ownedQuantity || 0));
      const desired = mode === "missing" ? Math.max(0, req - owned) : req;
      if (desired > 0) {
        const key = getDeckPdfEntryKey(item.productId, zone);
        selected.set(key, (selected.get(key) || 0) + desired);
      }
    }
    return selected;
  };

  if (presetKey === "missing") {
    const missingMap = buildForMode("missing");
    if (missingMap.size === 0) {
      return {
        selected: buildForMode("no_cheers"),
        appliedPreset: "no_cheers",
        fellBackFromMissing: true,
      };
    }
    return {
      selected: missingMap,
      appliedPreset: "missing",
      fellBackFromMissing: false,
    };
  }

  const normalizedPreset = presetKey === "full" ? "full" : "no_cheers";
  return {
    selected: buildForMode(normalizedPreset),
    appliedPreset: normalizedPreset,
    fellBackFromMissing: false,
  };
}

/**
 * Expand selected { card, qty } entries into individual printable proxies paginated per sheet (default 3x3 = 9).
 */
export function paginateProxyCards(entries, perPage = 9) {
  const flat = [];
  for (const entry of entries || []) {
    const qty = Math.max(0, Math.trunc(Number(entry?.qty || 0)));
    if (!qty || !entry?.card) continue;
    for (let i = 0; i < qty; i += 1) {
      flat.push({
        card: entry.card,
        zone: entry.zone || entry.card.zone || "main",
        copyIndex: i + 1,
        entryQty: qty,
      });
    }
  }
  const size = Math.max(1, Math.trunc(Number(perPage || 9)));
  const pages = [];
  for (let i = 0; i < flat.length; i += size) {
    pages.push(flat.slice(i, i + size));
  }
  return pages;
}
