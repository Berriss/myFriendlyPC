/**
 * Pure reversible rarity-simplification engine for EN Deck Log recipes (HOCG-006B / G3).
 *
 * Computes the faithful view (`simplifyRarities = false`) and simplified base-rarity
 * view (`simplifyRarities = true`) from the original immutable recipe without DOM,
 * network, storage, or sibling-view dependencies.
 */

import { resolveDeckLogRecipe, normalizeImageRefStem } from "./decklog-resolver.js";

const baseRarities = new Set(["C", "U", "R", "RR", "OC", "OSR"]);

// A unique printing need not be a unique product. Never infer art from ownership.
function isSharedBase(base, entry, index) {
  if (base.status !== "single_base_unresolved_product" ||
      base.basis !== "sole_en_base_printing_for_card_number" ||
      entry.classification !== "multi_edition" || entry.basePrinting?.status !== "already_base" ||
      !entry.basePrinting.verified || !Array.isArray(entry.possibleEditions) ||
      new Set(entry.possibleEditions).size < 2) return false;

  const products = entry.candidateProducts;
  if (!Array.isArray(products) || !products.length || !Array.isArray(base.candidateProductIds) ||
      products.length !== base.candidateProductIds.length ||
      new Set(products.map(p => p.productId)).size !== products.length ||
      new Set(products.map(p => p.editionCode)).size !== products.length ||
      !products.every(p => p.rarity === entry.rarity && entry.possibleEditions.includes(p.editionCode) &&
        base.candidateProductIds.includes(p.productId))) return false;

  return !Object.values(index.entries).some(other => other !== entry &&
    other.key?.gameTitleId === 8 && other.key.region === "en" &&
    other.key.cardNumber === entry.key.cardNumber && baseRarities.has(other.rarity));
}

function isBaseCandidateAvailableInCatalog(baseEntry, originalLine, index, activeCatalog) {
  if (!baseEntry || !baseEntry.key) return false;
  const probeRecipe = {
    title: "BaseAvailabilityProbe",
    code: "PROBE",
    region: "en",
    gameTitleId: 8,
    lines: [
      {
        zone: originalLine.zone,
        cardNumber: baseEntry.key.cardNumber,
        quantity: 1,
        manage_id: baseEntry.key.manageId,
        rare: baseEntry.rarity,
        img: baseEntry.art?.ref || originalLine.img,
      },
    ],
  };
  const probeRes = resolveDeckLogRecipe(probeRecipe, index, activeCatalog, new Map());
  return Boolean(
    probeRes.complete &&
      probeRes.lineResolutions.length === 1 &&
      probeRes.lineResolutions[0].status === "resolved" &&
      probeRes.lineResolutions[0].allocations.length > 0
  );
}

function summarizeTotalsByZoneAndNumber(lineResolutions) {
  const counts = new Map();
  for (const res of lineResolutions || []) {
    if (!res?.zone || !res?.cardNumber) continue;
    const key = `${res.zone}:${String(res.cardNumber).trim().toUpperCase()}`;
    counts.set(key, (counts.get(key) || 0) + Number(res.quantity || 0));
  }
  return Object.fromEntries(Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b)));
}

function mapsEqual(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => a[k] === b[k]);
}

/**
 * Evaluate both `faithful` and `simplified` views from an immutable Deck Log recipe.
 */
export function evaluateDeckLogViews(recipe, index, activeCatalog, ownedByProductId = new Map()) {
  const faithful = resolveDeckLogRecipe(recipe, index, activeCatalog, ownedByProductId);

  if (!faithful.validRecipe || !faithful.indexStatus?.valid) {
    return {
      faithful,
      simplified: faithful,
      changes: [],
      keptOriginal: [],
      artChangesCount: 0,
      comparison: {
        changedLinesCount: 0,
        changedCopiesCount: 0,
        artChangedLinesCount: 0,
        keptOriginalLinesCount: 0,
        zoneAndNumberPreserved: true,
        faithfulTotals: faithful.zoneTotals.total,
        simplifiedTotals: faithful.zoneTotals.total,
        coveredDelta: 0,
        missingDelta: 0,
        pendingDelta: 0,
      },
    };
  }

  const transformedLines = [];
  const plannedLineActions = [];
  const keptOriginal = [];

  for (let i = 0; i < faithful.sourceLines.length; i += 1) {
    const line = faithful.sourceLines[i];
    const fRes = faithful.lineResolutions[i];

    if (fRes.status === "pending") {
      transformedLines.push({ ...line });
      keptOriginal.push({
        sourceIndex: i,
        zone: line.zone,
        cardNumber: line.cardNumber,
        quantity: line.quantity,
        manage_id: line.manage_id,
        rare: line.rare,
        status: "kept_original",
        reason: "unresolved_in_faithful_mode",
        detailReason: fRes.reason,
      });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    const entry = index.entries[fRes.compositeKey];
    const base = entry?.basePrinting;

    if (!entry || !base) {
      transformedLines.push({ ...line });
      keptOriginal.push({
        sourceIndex: i,
        zone: line.zone,
        cardNumber: line.cardNumber,
        quantity: line.quantity,
        manage_id: line.manage_id,
        rare: line.rare,
        status: "kept_original",
        reason: "missing_base_printing_metadata",
      });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    if (base.status === "already_base") {
      transformedLines.push({ ...line });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    if (
      (base.verified !== true && base.status !== "single_base_unresolved_product") ||
      !Array.isArray(base.candidateManageIds) ||
      base.candidateManageIds.length !== 1
    ) {
      let reason = base.basis || base.status || "unverified_base_printing";
      if (base.status === "none_in_source") {
        reason = line.rare === "P" ? "exclusive_promo_without_base" : "no_base_printing_in_source";
      } else if (
        base.status === "same_sim_base_unverified" ||
        base.status === "ambiguous_multiple_base"
      ) {
        reason = "ambiguous_or_unverified_base_arts";
      }
      transformedLines.push({ ...line });
      keptOriginal.push({
        sourceIndex: i,
        zone: line.zone,
        cardNumber: line.cardNumber,
        quantity: line.quantity,
        manage_id: line.manage_id,
        rare: line.rare,
        status: "kept_original",
        reason,
        baseStatus: base.status,
        candidateManageIds: Array.isArray(base.candidateManageIds) ? [...base.candidateManageIds] : [],
        candidateProductIds: Array.isArray(base.candidateProductIds) ? [...base.candidateProductIds] : [],
      });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    const baseManageId = String(base.candidateManageIds[0]);
    if (baseManageId === line.manage_id) {
      transformedLines.push({ ...line });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    const baseEntry = index.entries[`8:en:${line.cardNumber}:${baseManageId}`];
    if (!baseEntry) {
      transformedLines.push({ ...line });
      keptOriginal.push({
        sourceIndex: i,
        zone: line.zone,
        cardNumber: line.cardNumber,
        quantity: line.quantity,
        manage_id: line.manage_id,
        rare: line.rare,
        status: "kept_original",
        reason: "verified_base_entry_missing_in_index",
        targetManageId: baseManageId,
      });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    const coherent = baseEntry.key?.gameTitleId === 8 && baseEntry.key.region === "en" &&
      baseEntry.key.cardNumber === line.cardNumber && baseEntry.key.manageId === baseManageId &&
      baseRarities.has(baseEntry.rarity) && typeof baseEntry.art?.ref === "string" && baseEntry.art.ref.trim() &&
      (base.status === "single_base_unresolved_product"
        ? isSharedBase(base, baseEntry, index)
        : base.verified === true);
    if (!coherent || !isBaseCandidateAvailableInCatalog(baseEntry, line, index, activeCatalog)) {
      transformedLines.push({ ...line });
      keptOriginal.push({
        sourceIndex: i,
        zone: line.zone,
        cardNumber: line.cardNumber,
        quantity: line.quantity,
        manage_id: line.manage_id,
        rare: line.rare,
        status: "kept_original",
        reason: coherent ? "verified_base_unavailable_in_active_catalog" : "inconsistent_base",
        targetManageId: baseManageId,
      });
      plannedLineActions.push({ simplified: false });
      continue;
    }

    const nextImg = typeof baseEntry.art?.ref === "string" && baseEntry.art.ref.trim()
      ? baseEntry.art.ref.trim()
      : line.img;

    transformedLines.push({
      zone: line.zone,
      cardNumber: line.cardNumber,
      quantity: line.quantity,
      manage_id: baseEntry.key.manageId,
      rare: baseEntry.rarity,
      img: nextImg,
    });
    plannedLineActions.push({
      simplified: true,
      targetCompositeKey: baseEntry.compositeKey,
      baseStatus: base.status,
    });
  }

  const transformedRecipe = {
    title: recipe.title,
    code: recipe.code,
    region: recipe.region,
    gameTitleId: recipe.gameTitleId,
    lines: transformedLines,
  };

  const simplified = resolveDeckLogRecipe(transformedRecipe, index, activeCatalog, ownedByProductId);

  const changes = [];
  for (let i = 0; i < faithful.sourceLines.length; i += 1) {
    const plan = plannedLineActions[i];
    if (!plan?.simplified) continue;

    const origLine = faithful.sourceLines[i];
    const fRes = faithful.lineResolutions[i];
    const sLine = transformedLines[i];
    const sRes = simplified.lineResolutions[i];
    const artChanged = normalizeImageRefStem(origLine.img) !== normalizeImageRefStem(sLine.img);

    changes.push({
      sourceIndex: i,
      zone: origLine.zone,
      cardNumber: origLine.cardNumber,
      quantity: origLine.quantity,
      before: {
        manage_id: origLine.manage_id,
        rare: origLine.rare,
        img: origLine.img,
        productIds: fRes.allocations.map((a) => a.productId),
        coveredQty: fRes.coveredQty,
        missingQty: fRes.missingQty,
      },
      after: {
        manage_id: sLine.manage_id,
        rare: sLine.rare,
        img: sLine.img,
        productIds: sRes.allocations.map((a) => a.productId),
        coveredQty: sRes.coveredQty,
        missingQty: sRes.missingQty,
      },
      artChanged,
      requiresArtReview: artChanged,
      status: "simplified",
      reason: plan.baseStatus || "verified_base_printing_proposed",
    });
  }

  const artChangesCount = changes.filter((c) => c.artChanged).length;
  const changedCopiesCount = changes.reduce((acc, c) => acc + c.quantity, 0);
  const fByZoneNum = summarizeTotalsByZoneAndNumber(faithful.lineResolutions);
  const sByZoneNum = summarizeTotalsByZoneAndNumber(simplified.lineResolutions);

  const comparison = {
    changedLinesCount: changes.length,
    changedCopiesCount,
    artChangedLinesCount: artChangesCount,
    keptOriginalLinesCount: keptOriginal.length,
    zoneAndNumberPreserved: mapsEqual(fByZoneNum, sByZoneNum),
    faithfulTotals: faithful.zoneTotals.total,
    simplifiedTotals: simplified.zoneTotals.total,
    coveredDelta: simplified.zoneTotals.total.coveredQty - faithful.zoneTotals.total.coveredQty,
    missingDelta: simplified.zoneTotals.total.missingQty - faithful.zoneTotals.total.missingQty,
    pendingDelta: simplified.zoneTotals.total.pendingQty - faithful.zoneTotals.total.pendingQty,
  };

  return {
    faithful,
    simplified,
    changes,
    keptOriginal,
    artChangesCount,
    comparison,
  };
}

/**
 * Return the active view (`faithful` when `simplifyRarities = false` by default,
 * `simplified` when `simplifyRarities = true`) computed cleanly from the immutable original recipe.
 */
export function buildSimplifiedDeckLogView(
  recipe,
  index,
  activeCatalog,
  ownedByProductId = new Map(),
  options = {}
) {
  const simplifyRarities = Boolean(options?.simplifyRarities);
  const views = evaluateDeckLogViews(recipe, index, activeCatalog, ownedByProductId);
  const active = simplifyRarities ? views.simplified : views.faithful;

  return {
    ...active,
    sourceLines: views.faithful.sourceLines,
    simplifiedSourceLines: simplifyRarities ? views.simplified.sourceLines : null,
    mode: simplifyRarities ? "simplified" : "faithful",
    simplifyRarities,
    changes: simplifyRarities ? views.changes : [],
    keptOriginal: simplifyRarities ? views.keptOriginal : [],
    artChangesCount: simplifyRarities ? views.artChangesCount : 0,
    comparison: views.comparison,
    faithful: views.faithful,
  };
}
