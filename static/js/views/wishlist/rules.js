import { MAIN_GROUP_ORDER_RANK, WPDF_SECTIONS } from "../../core/constants.js";
import { getDeckGroupCategory } from "../../core/formatters.js";

export function classifyWishlistCategory(card) {
  if (!card) return "main";
  if (card.itemCategory === "sealed") return "sealed";
  if (card.cardType === "Oshi Holomem") return "oshi";
  if (card.cardType === "Cheer") return "cheer";
  return "main";
}

export function getCardUnitMarketUsd(card) {
  const raw = card?.marketPrice ?? card?.foilMarketPrice ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function getWishlistProgress(card) {
  const owned = Math.max(0, Number(card?.totalOwned || 0));
  const target = Math.max(1, Number(card?.wishlistTargetQty || 1));
  const covered = Math.min(owned, target);
  const pending = Math.max(0, target - owned);
  const isFulfilled = pending === 0;
  const pct = Math.min(100, Math.round((covered / target) * 100));
  const unitUsd = getCardUnitMarketUsd(card);
  const remainingCostUsd = pending * unitUsd;
  const targetCostUsd = target * unitUsd;

  return {
    owned,
    target,
    covered,
    pending,
    isFulfilled,
    pct,
    unitUsd,
    remainingCostUsd,
    targetCostUsd,
  };
}

export function computeWishlistSummary(items) {
  const list = Array.isArray(items) ? items : [];
  let pendingCards = 0;
  let fulfilledCards = 0;
  let totalTargetCopies = 0;
  let totalCoveredCopies = 0;
  let totalPendingCopies = 0;
  let remainingBudgetUsd = 0;
  let fullTargetBudgetUsd = 0;
  let topPendingCard = null;
  let topPendingCost = -1;

  const categoryCounts = {
    all: list.length,
    oshi: 0,
    main: 0,
    cheer: 0,
    sealed: 0,
  };

  for (const card of list) {
    const cat = classifyWishlistCategory(card);
    if (cat in categoryCounts) categoryCounts[cat] += 1;

    const prog = getWishlistProgress(card);
    totalTargetCopies += prog.target;
    totalCoveredCopies += prog.covered;
    totalPendingCopies += prog.pending;
    remainingBudgetUsd += prog.remainingCostUsd;
    fullTargetBudgetUsd += prog.targetCostUsd;

    if (prog.isFulfilled) {
      fulfilledCards += 1;
    } else {
      pendingCards += 1;
      const compareVal = prog.remainingCostUsd > 0 ? prog.remainingCostUsd : prog.unitUsd;
      if (!topPendingCard || compareVal > topPendingCost) {
        topPendingCard = card;
        topPendingCost = compareVal;
      }
    }
  }

  const completionPct =
    totalTargetCopies > 0 ? Math.min(100, Math.round((totalCoveredCopies / totalTargetCopies) * 100)) : 0;

  return {
    totalCards: list.length,
    pendingCards,
    fulfilledCards,
    totalTargetCopies,
    totalCoveredCopies,
    totalPendingCopies,
    completionPct,
    remainingBudgetUsd,
    fullTargetBudgetUsd,
    categoryCounts,
    topPendingCard,
  };
}

export function filterAndSortWishlistItems(items, filters = {}) {
  const list = Array.isArray(items) ? items : [];
  const status = filters.status || "all";
  const category = filters.category || "all";
  const groupId = String(filters.group_id || "").trim();
  const rarity = String(filters.rarity || "").trim().toUpperCase();
  const q = String(filters.q || "").trim().toLowerCase();
  const sort = filters.sort || "priority";

  const filtered = list.filter((card) => {
    const prog = getWishlistProgress(card);
    if (status === "pending" && prog.isFulfilled) return false;
    if (status === "fulfilled" && !prog.isFulfilled) return false;
    if (category !== "all" && classifyWishlistCategory(card) !== category) return false;
    if (groupId && String(card.groupId) !== groupId) return false;
    if (rarity && String(card.rarity || "").toUpperCase() !== rarity) return false;

    if (q) {
      const hay = [
        card.name,
        card.cardNumber,
        card.editionName,
        card.editionAbbr,
        card.cardType,
        card.subtype,
        card.color,
        card.tags,
        card.notes,
        card.rarity,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.slice().sort((a, b) => {
    const pa = getWishlistProgress(a);
    const pb = getWishlistProgress(b);

    switch (sort) {
      case "remaining_cost_desc":
        return (
          pb.remainingCostUsd - pa.remainingCostUsd ||
          pb.unitUsd - pa.unitUsd ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
      case "price_desc":
        return (
          pb.unitUsd - pa.unitUsd ||
          pb.remainingCostUsd - pa.remainingCostUsd ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
      case "price_asc":
        return (
          pa.unitUsd - pb.unitUsd ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
      case "number_asc":
        return (
          String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
      case "edition_asc":
        return (
          String(a.editionName || "").localeCompare(String(b.editionName || "")) ||
          String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
      case "name_asc":
        return (
          String(a.name || "").localeCompare(String(b.name || "")) ||
          String(a.cardNumber || "").localeCompare(String(b.cardNumber || ""))
        );
      case "priority":
      default:
        return (
          Number(pa.isFulfilled) - Number(pb.isFulfilled) ||
          pb.remainingCostUsd - pa.remainingCostUsd ||
          pb.unitUsd - pa.unitUsd ||
          String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
          String(a.name || "").localeCompare(String(b.name || ""))
        );
    }
  });
}

function sortShareSectionItems(sectionId, items) {
  return (items || []).slice().sort((a, b) => {
    if (sectionId === "main") {
      const ra = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(a)] || 9;
      const rb = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(b)] || 9;
      if (ra !== rb) return ra - rb;
    }
    return (
      String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  });
}

export function buildWishlistShareText(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return "";

  const buckets = new Map(WPDF_SECTIONS.map((s) => [s.id, []]));
  for (const card of list) {
    buckets.get(classifyWishlistCategory(card)).push(card);
  }

  let totalNeeded = 0;
  const lines = ["Busco / Wishlist — Hololive OCG"];
  const sectionBlocks = [];

  for (const sec of WPDF_SECTIONS) {
    const secItems = sortShareSectionItems(sec.id, buckets.get(sec.id));
    if (!secItems.length) continue;

    const secLines = [`[${sec.label}]`];
    for (const card of secItems) {
      const prog = getWishlistProgress(card);
      const qty = prog.pending > 0 ? prog.pending : prog.target;
      totalNeeded += qty;
      const codePart = card.cardNumber ? `[${card.cardNumber}] ` : "";
      const rarityPart = card.rarity ? ` (${card.rarity})` : "";
      const setPart = card.editionAbbr || card.editionName ? ` · ${card.editionAbbr || card.editionName}` : "";
      const statusSuffix = prog.isFulfilled ? " ✓ Completa" : "";
      secLines.push(`• ${qty}x ${codePart}${card.name}${rarityPart}${setPart}${statusSuffix}`);
    }
    sectionBlocks.push(secLines.join("\n"));
  }

  lines.push(`${list.length} carta(s) · ${totalNeeded} copia(s)`);
  lines.push("");
  lines.push(sectionBlocks.join("\n\n"));
  return lines.join("\n");
}

export function buildWishlistExportPayload(items) {
  const list = Array.isArray(items) ? items : [];
  const summary = computeWishlistSummary(list);
  return {
    exportedAt: new Date().toISOString(),
    version: "1.0",
    totalCards: summary.totalCards,
    pendingCards: summary.pendingCards,
    fulfilledCards: summary.fulfilledCards,
    totalPendingCopies: summary.totalPendingCopies,
    remainingBudgetUsd: Number(summary.remainingBudgetUsd.toFixed(2)),
    fullTargetBudgetUsd: Number(summary.fullTargetBudgetUsd.toFixed(2)),
    entries: list.map((card) => {
      const prog = getWishlistProgress(card);
      return {
        productId: Number(card.productId),
        name: card.name,
        cardNumber: card.cardNumber || "",
        editionName: card.editionName || "",
        editionAbbr: card.editionAbbr || "",
        rarity: card.rarity || "",
        cardType: card.cardType || "",
        itemCategory: card.itemCategory || "card",
        totalOwned: prog.owned,
        wishlistTargetQty: prog.target,
        pendingQty: prog.pending,
        isFulfilled: prog.isFulfilled,
        marketPriceUsd: Number(prog.unitUsd.toFixed(2)),
        remainingCostUsd: Number(prog.remainingCostUsd.toFixed(2)),
        notes: card.notes || "",
      };
    }),
  };
}
