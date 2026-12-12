import { HOLOLIVE_COLORS, MAIN_GROUP_ORDER_RANK } from "../../core/constants.js";
import { getDeckGroupCategory } from "../../core/formatters.js";
import { isLimitedSupportCard, evaluateDeckRules } from "./rules.js";
import { PRESET_TIER_RANK } from "./presets-rules.js";

const COLOR_CANON_MAP = new Map(
  HOLOLIVE_COLORS.map((color) => [color.toLowerCase(), color])
);

/**
 * Normaliza la clave de comparación por zona y número de carta,
 * unificando distintas rarezas o impresiones de la misma carta.
 */
export function normalizeCardCompareKey(card, zone = "main") {
  const resolvedZone = String(zone || card?.zone || "main").trim().toLowerCase() || "main";
  const cn = String(card?.cardNumber || card?.card_number || "").trim().toUpperCase();
  if (cn) return `${resolvedZone}:${cn}`;
  const pid = Number(card?.productId || card?.product_id || 0);
  if (pid > 0) return `${resolvedZone}:pid:${pid}`;
  return `${resolvedZone}:name:${String(card?.name || "").trim().toLowerCase()}`;
}

/**
 * Normaliza el nombre base del talento Oshi eliminando sufijos de rareza o variantes.
 */
export function normalizeOshiTalentBaseName(name) {
  let clean = String(name || "").trim();
  if (!clean) return "";
  clean = clean.replace(/(?:\s*[\(\[][^\)\]]*[\)\]])+\s*$/g, "").trim();
  return clean.replace(/\s+/g, " ").toLowerCase();
}

function parseColorsFromString(raw) {
  const result = [];
  const text = String(raw || "").trim();
  if (!text) return result;
  for (const part of text.split(/[/,+|]+|\s+/)) {
    const token = part.trim().toLowerCase();
    if (!token) continue;
    const canon = COLOR_CANON_MAP.get(token);
    if (canon && !result.includes(canon)) result.push(canon);
  }
  return result;
}

/**
 * Extrae los colores principales de un mazo o resumen para priorizar candidatos similares.
 */
export function extractDeckPrimaryColors(deck) {
  if (!deck) return [];
  const colors = parseColorsFromString(deck.oshiCard?.color || deck.oshiColor || "");
  if (colors.length) return colors;

  const tally = new Map();
  for (const item of deck.cards || []) {
    for (const c of parseColorsFromString(item.color)) {
      if (c === "Colorless") continue;
      tally.set(c, (tally.get(c) || 0) + Math.max(1, Number(item.quantity || 1)));
    }
  }
  return [...tally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([color]) => color);
}

function resolveOshiCard(deck) {
  if (!deck) return null;
  if (deck.oshiCard) return deck.oshiCard;
  if (deck.oshiProductId || deck.oshiName || deck.oshiCardNumber) {
    return {
      productId: Number(deck.oshiProductId || 0),
      name: deck.oshiName || "Oshi",
      cardNumber: deck.oshiCardNumber || "",
      color: deck.oshiColor || "",
      imageUrl: deck.oshiImageUrl || "",
      ownedQuantity: Number(deck.oshiOwnedQuantity || 0),
    };
  }
  return null;
}

function isSameOshi(oshiA, oshiB) {
  if (!oshiA && !oshiB) return true;
  if (!oshiA || !oshiB) return false;
  const cnA = String(oshiA.cardNumber || "").trim().toUpperCase();
  const cnB = String(oshiB.cardNumber || "").trim().toUpperCase();
  if (cnA && cnB) return cnA === cnB;
  const pidA = Number(oshiA.productId || 0);
  const pidB = Number(oshiB.productId || 0);
  if (pidA > 0 && pidB > 0) return pidA === pidB;
  const nameA = normalizeOshiTalentBaseName(oshiA.name);
  const nameB = normalizeOshiTalentBaseName(oshiB.name);
  return Boolean(nameA && nameB && nameA === nameB);
}

function getBucketSortScore(card, zone) {
  const z = zone === "cheer" ? 1 : 0;
  if (z === 1) {
    return `1:${String(card?.color || "zzz").padEnd(10)}:${String(card?.cardNumber || "").padEnd(14)}:${String(card?.name || "")}`;
  }
  const cat = getDeckGroupCategory(card);
  const rank = MAIN_GROUP_ORDER_RANK[cat] ?? 5;
  const limitedRank = cat === "support" && isLimitedSupportCard(card) ? "1" : "0";
  return `0:${rank}:${limitedRank}:${String(card?.cardNumber || "").padEnd(14)}:${String(card?.name || "")}`;
}

function computeZoneOwnedQty(entriesA, entriesB) {
  const ownedByPid = new Map();
  let fallbackOwned = 0;
  for (const item of [...entriesA, ...entriesB]) {
    const pid = Number(item?.productId || 0);
    const owned = Number(item?.ownedQuantity || 0);
    if (pid > 0) {
      ownedByPid.set(pid, Math.max(ownedByPid.get(pid) || 0, owned));
    } else {
      fallbackOwned = Math.max(fallbackOwned, owned);
    }
  }
  if (ownedByPid.size === 0) return fallbackOwned;
  let total = 0;
  for (const qty of ownedByPid.values()) total += qty;
  return total;
}

function computeCurveCounts(cards) {
  const counts = {
    debut: 0,
    firstBuzz: 0,
    second: 0,
    spot: 0,
    support: 0,
    limited: 0,
    cheer: 0,
  };
  for (const item of cards || []) {
    const qty = Number(item?.quantity || 0);
    if (qty <= 0) continue;
    const zone = String(item?.zone || "main").toLowerCase();
    if (zone === "cheer") {
      counts.cheer += qty;
      continue;
    }
    const cat = getDeckGroupCategory(item);
    if (cat === "debut") counts.debut += qty;
    else if (cat === "1st") counts.firstBuzz += qty;
    else if (cat === "2nd") counts.second += qty;
    else if (cat === "spot") counts.spot += qty;
    else if (cat === "support") counts.support += qty;
    if (isLimitedSupportCard(item)) counts.limited += qty;
  }
  return counts;
}

/**
 * Calcula diferencias estructuradas entre Mazo A (base) y Mazo B (comparado/objetivo).
 */
export function computeDeckDiff(deckA, deckB) {
  const safeA = deckA || { cards: [] };
  const safeB = deckB || { cards: [] };
  const rulesA = evaluateDeckRules(safeA);
  const rulesB = evaluateDeckRules(safeB);

  const oshiA = resolveOshiCard(safeA);
  const oshiB = resolveOshiCard(safeB);
  const oshiDiff = {
    same: isSameOshi(oshiA, oshiB),
    oshiA,
    oshiB,
  };

  const buckets = new Map();
  const ingest = (items, side) => {
    for (const item of items || []) {
      const qty = Number(item?.quantity || 0);
      if (qty <= 0) continue;
      const zone = String(item?.zone || "main").toLowerCase() === "cheer" ? "cheer" : "main";
      const key = normalizeCardCompareKey(item, zone);
      if (!buckets.has(key)) {
        buckets.set(key, {
          key,
          zone,
          cardNumber: String(item?.cardNumber || "").trim(),
          entriesA: [],
          entriesB: [],
          qtyA: 0,
          qtyB: 0,
        });
      }
      const b = buckets.get(key);
      if (!b.cardNumber && item?.cardNumber) b.cardNumber = String(item.cardNumber).trim();
      if (side === "A") {
        b.entriesA.push(item);
        b.qtyA += qty;
      } else {
        b.entriesB.push(item);
        b.qtyB += qty;
      }
    }
  };

  ingest(safeA.cards, "A");
  ingest(safeB.cards, "B");

  const removedOrDecreased = [];
  const addedOrIncreased = [];
  const unchanged = [];

  let sharedMainCheer = 0;
  let totalMainCheerA = 0;
  let totalMainCheerB = 0;
  let addedCopiesMainCheer = 0;
  let removedCopiesMainCheer = 0;

  for (const b of buckets.values()) {
    totalMainCheerA += b.qtyA;
    totalMainCheerB += b.qtyB;
    sharedMainCheer += Math.min(b.qtyA, b.qtyB);

    const cardA = b.entriesA.slice().sort((x, y) => (y.quantity || 0) - (x.quantity || 0))[0] || null;
    const cardB = b.entriesB.slice().sort((x, y) => (y.quantity || 0) - (x.quantity || 0))[0] || null;
    const displayCard = cardB || cardA;
    const ownedQuantity = computeZoneOwnedQty(b.entriesA, b.entriesB);
    const sortKey = getBucketSortScore(displayCard, b.zone);

    const baseItem = {
      key: b.key,
      zone: b.zone,
      cardNumber: b.cardNumber,
      cardA,
      cardB,
      displayCard,
      entriesA: b.entriesA,
      entriesB: b.entriesB,
      qtyA: b.qtyA,
      qtyB: b.qtyB,
      delta: b.qtyB - b.qtyA,
      ownedQuantity,
      missingForTarget: Math.max(0, b.qtyB - ownedQuantity),
      wishlistTargetQty: b.qtyB,
      sortKey,
    };

    if (b.qtyA > b.qtyB) {
      removedCopiesMainCheer += b.qtyA - b.qtyB;
      removedOrDecreased.push(baseItem);
    } else if (b.qtyB > b.qtyA) {
      addedCopiesMainCheer += b.qtyB - b.qtyA;
      addedOrIncreased.push(baseItem);
    } else {
      unchanged.push(baseItem);
    }
  }

  const bySortKey = (a, b) => a.sortKey.localeCompare(b.sortKey);
  removedOrDecreased.sort(bySortKey);
  addedOrIncreased.sort(bySortKey);
  unchanged.sort(bySortKey);

  const oshiShared = oshiDiff.same && oshiA ? 1 : 0;
  const oshiTotalA = oshiA ? 1 : 0;
  const oshiTotalB = oshiB ? 1 : 0;
  const oshiAdded = !oshiDiff.same && oshiB ? 1 : 0;
  const oshiRemoved = !oshiDiff.same && oshiA ? 1 : 0;

  const sharedCopies = sharedMainCheer + oshiShared;
  const totalCopiesA = totalMainCheerA + oshiTotalA;
  const totalCopiesB = totalMainCheerB + oshiTotalB;
  const denom = Math.max(totalCopiesA, totalCopiesB, 1);
  const similarityPct = totalCopiesA === 0 && totalCopiesB === 0
    ? 100
    : Math.round((sharedCopies / denom) * 100);

  const curveA = computeCurveCounts(safeA.cards);
  const curveB = computeCurveCounts(safeB.cards);
  const curveRows = [
    { key: "debut", label: "Debut", countA: curveA.debut, countB: curveB.debut, delta: curveB.debut - curveA.debut },
    { key: "firstBuzz", label: "1st / Buzz", countA: curveA.firstBuzz, countB: curveB.firstBuzz, delta: curveB.firstBuzz - curveA.firstBuzz },
    { key: "second", label: "2nd", countA: curveA.second, countB: curveB.second, delta: curveB.second - curveA.second },
    { key: "spot", label: "Spot", countA: curveA.spot, countB: curveB.spot, delta: curveB.spot - curveA.spot },
    { key: "support", label: "Support", countA: curveA.support, countB: curveB.support, delta: curveB.support - curveA.support },
    { key: "limited", label: "LIMITED", countA: curveA.limited, countB: curveB.limited, delta: curveB.limited - curveA.limited },
    { key: "cheer", label: "Cheer", countA: curveA.cheer, countB: curveB.cheer, delta: curveB.cheer - curveA.cheer },
  ];

  const missingMap = new Map();
  if (!oshiDiff.same && oshiB && Number(oshiB.productId) > 0 && Number(oshiB.ownedQuantity || 0) < 1) {
    missingMap.set(Number(oshiB.productId), {
      productId: Number(oshiB.productId),
      name: oshiB.name || "Oshi",
      cardNumber: oshiB.cardNumber || "",
      imageUrl: oshiB.imageUrl || "",
      zone: "oshi",
      requiredQty: 1,
      ownedQuantity: Number(oshiB.ownedQuantity || 0),
      missingQty: 1,
    });
  }
  for (const item of addedOrIncreased) {
    if (item.missingForTarget <= 0) continue;
    const targetCard = item.cardB || item.cardA;
    const pid = Number(targetCard?.productId || 0);
    if (pid <= 0) continue;
    const prev = missingMap.get(pid);
    if (!prev || item.qtyB > prev.requiredQty) {
      missingMap.set(pid, {
        productId: pid,
        name: targetCard?.name || "Carta",
        cardNumber: item.cardNumber || targetCard?.cardNumber || "",
        imageUrl: targetCard?.imageUrl || "",
        zone: item.zone,
        requiredQty: item.qtyB,
        ownedQuantity: item.ownedQuantity,
        missingQty: item.missingForTarget,
      });
    }
  }

  const costAUsd = Number(rulesA.totalCostUsd || 0);
  const costBUsd = Number(rulesB.totalCostUsd || 0);

  return {
    rulesA,
    rulesB,
    oshiDiff,
    removedOrDecreased,
    addedOrIncreased,
    unchanged,
    metrics: {
      sharedCopies,
      totalCopiesA,
      totalCopiesB,
      similarityPct,
      addedCopiesCount: addedCopiesMainCheer + oshiAdded,
      removedCopiesCount: removedCopiesMainCheer + oshiRemoved,
      costAUsd,
      costBUsd,
      costDeltaUsd: costBUsd - costAUsd,
      curveRows,
      missingNewCards: [...missingMap.values()],
    },
  };
}

/**
 * Construye y ordena candidatos para comparar: misma Oshi -> mismo color -> otros.
 */
export function buildCompareCandidates({
  decks = [],
  presets = [],
  excludeMode = "",
  excludeId = "",
  baseOshiCardNumber = "",
  baseOshiName = "",
  baseColors = [],
  sourceFilter = "all",
  query = "",
} = {}) {
  const excludedKey = excludeMode && excludeId !== "" && excludeId !== null && excludeId !== undefined
    ? `${excludeMode}:${String(excludeId)}`
    : "";

  const baseCn = String(baseOshiCardNumber || "").trim().toUpperCase();
  const baseTalent = normalizeOshiTalentBaseName(baseOshiName);
  const baseColorSet = new Set(
    (baseColors || [])
      .flatMap((c) => parseColorsFromString(c))
      .map((c) => c.toLowerCase())
  );
  const q = String(query || "").trim().toLowerCase();

  const normalizeEntry = (raw, mode) => ({
    mode,
    id: String(raw?.id ?? ""),
    name: String(raw?.name || (mode === "preset" ? "Recomendado" : "Mi Mazo")),
    oshiCardNumber: String(raw?.oshiCardNumber || raw?.oshiCard?.cardNumber || ""),
    oshiName: String(raw?.oshiName || raw?.oshiCard?.name || ""),
    oshiColor: String(raw?.oshiColor || raw?.oshiCard?.color || ""),
    oshiImageUrl: String(raw?.oshiImageUrl || raw?.oshiCard?.imageUrl || ""),
    mainCount: Number(raw?.mainCount || 0),
    cheerCount: Number(raw?.cheerCount || 0),
    hasOshi: Boolean(raw?.oshiProductId || raw?.oshiName || raw?.oshiCard),
    estimatedCostUsd: Number(raw?.estimatedCostUsd || 0),
    tier: mode === "preset" ? String(raw?.tier || "A") : "",
    presetType: mode === "preset" ? String(raw?.presetType || "recommended") : "",
  });

  const combined = [
    ...(sourceFilter === "preset" ? [] : (decks || []).map((d) => normalizeEntry(d, "user"))),
    ...(sourceFilter === "user" ? [] : (presets || []).map((p) => normalizeEntry(p, "preset"))),
  ];

  const filtered = [];
  for (const item of combined) {
    if (!item.id) continue;
    if (excludedKey && `${item.mode}:${item.id}` === excludedKey) continue;

    if (q) {
      const hay = `${item.name} ${item.oshiName} ${item.oshiCardNumber} ${item.oshiColor} ${item.tier}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const itemCn = item.oshiCardNumber.trim().toUpperCase();
    const itemTalent = normalizeOshiTalentBaseName(item.oshiName);
    const itemColors = parseColorsFromString(item.oshiColor);

    let group = "other";
    if ((baseCn && itemCn && itemCn === baseCn) || (baseTalent && itemTalent && itemTalent === baseTalent)) {
      group = "same_oshi";
    } else if (baseColorSet.size > 0 && itemColors.some((c) => baseColorSet.has(c.toLowerCase()))) {
      group = "same_color";
    }

    filtered.push({ ...item, relevanceGroup: group });
  }

  const groupRank = { same_oshi: 0, same_color: 1, other: 2 };
  filtered.sort((a, b) => {
    const gr = groupRank[a.relevanceGroup] - groupRank[b.relevanceGroup];
    if (gr !== 0) return gr;
    if (a.mode !== b.mode) {
      // Dentro de sugerencias de la misma Oshi/color, priorizar presets primero si viene de user o viceversa; presets ordenados por Tier
      if (a.mode === "preset" && b.mode === "user") return -1;
      if (a.mode === "user" && b.mode === "preset") return 1;
    }
    if (a.mode === "preset" && b.mode === "preset") {
      const ta = PRESET_TIER_RANK[a.tier] ?? 99;
      const tb = PRESET_TIER_RANK[b.tier] ?? 99;
      if (ta !== tb) return ta - tb;
    }
    return a.name.localeCompare(b.name, "es");
  });

  return filtered;
}
