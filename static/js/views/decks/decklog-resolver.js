/**
 * Pure EN Deck Log impression resolver (HOCG-006B / G2).
 *
 * Resolves normalized Deck Log EN recipes against the G1 auxiliary index,
 * active catalog projection, and user-owned product quantities without
 * mutating inputs or performing DOM, network, or storage operations.
 */

export const EXPECTED_INDEX_SCHEMA = "hocg-decklog-en-index";
export const EXPECTED_INDEX_MAJOR_VERSION = 1;
export const EXPECTED_GAME_TITLE_ID = 8;
export const EXPECTED_REGION = "en";

export const CATALOG_EDITION_TO_EXPANSION = Object.freeze({
  BP01E: "hBP01",
  BP02E: "hBP02",
  HBP03E: "hBP03",
  HBP04E: "hBP04",
  HBP05E: "hBP05",
  HBP06E: "hBP06",
  hBP07e: "hBP07",
  hBP08e: "hBP08",
  HEB01: "hEB01",
  S01E: "hYS01",
  SD01E: "hSD01",
  SD02E: "hSD02",
  SD03E: "hSD03",
  SD04E: "hSD04",
  SD05E: "hSD05",
  SD06E: "hSD06",
  SD07E: "hSD07",
  SD012E: "hSD12",
  SD013E: "hSD13",
  SD14E: "hSD14",
  SD15E: "hSD15",
  SD16E: "hSD16",
  SD17E: "hSD17",
  SD18E: "hSD18",
  SD19E: "hSD19",
  hOCGP: "hPR",
});

const VALID_ZONES = new Set(["oshi", "main", "cheer"]);
const RESOLVABLE_CLASSIFICATIONS = new Set([
  "unique_edition",
  "unique_promo_group",
  "multi_edition",
]);
const CARD_NUMBER_RE = /^[A-Za-z0-9-]{1,32}$/;
const MANAGE_ID_RE = /^[1-9]\d*$/;
const IMG_REF_RE = /^[\w/-]+\.[a-z0-9]+$/i;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeImageRefStem(ref) {
  return String(ref || "").trim().replace(/\.(png|webp|jpe?g)$/i, "");
}

function emptyZoneStat() {
  return { sourceQty: 0, assignedQty: 0, coveredQty: 0, missingQty: 0, pendingQty: 0 };
}

function cloneSourceLine(line, sourceIndex) {
  if (!isPlainObject(line)) {
    return { sourceIndex, raw: line };
  }
  return {
    sourceIndex,
    zone: line.zone,
    cardNumber: line.cardNumber,
    quantity: line.quantity,
    manage_id: line.manage_id,
    rare: line.rare,
    img: line.img,
  };
}

function normalizeEditionAbbr(editionAbbr, index) {
  const raw = String(editionAbbr || "").trim();
  if (!raw) return null;
  const fromIndex = index?.setCodeNormalization;
  if (isPlainObject(fromIndex) && typeof fromIndex[raw] === "string" && fromIndex[raw]) {
    return fromIndex[raw];
  }
  if (Object.prototype.hasOwnProperty.call(CATALOG_EDITION_TO_EXPANSION, raw)) {
    return CATALOG_EDITION_TO_EXPANSION[raw];
  }
  return raw;
}

function buildActiveCatalogMap(activeCatalog) {
  const map = new Map();
  let rows = [];
  if (Array.isArray(activeCatalog)) {
    rows = activeCatalog;
  } else if (activeCatalog instanceof Map) {
    rows = Array.from(activeCatalog.values());
  } else if (isPlainObject(activeCatalog)) {
    if (Array.isArray(activeCatalog.items)) rows = activeCatalog.items;
    else if (Array.isArray(activeCatalog.cards)) rows = activeCatalog.cards;
    else rows = Object.values(activeCatalog);
  }

  for (const item of rows) {
    if (!isPlainObject(item)) continue;
    if (item.itemCategory && item.itemCategory !== "card") continue;
    const pid = item.productId;
    if (!Number.isSafeInteger(pid) || pid <= 0) continue;
    if (!map.has(pid)) map.set(pid, item);
  }
  return map;
}

function readOwnedQuantity(ownedByProductId, productId) {
  if (!ownedByProductId) return 0;
  let raw = 0;
  if (ownedByProductId instanceof Map) {
    raw = ownedByProductId.get(productId) ?? ownedByProductId.get(String(productId)) ?? 0;
  } else if (isPlainObject(ownedByProductId)) {
    raw = ownedByProductId[productId] ?? ownedByProductId[String(productId)] ?? 0;
  }
  if (isPlainObject(raw)) {
    const total = raw.totalOwned ?? ((Number(raw.quantityNormal || 0)) + (Number(raw.quantityFoil || 0)));
    return Number.isFinite(Number(total)) ? Math.max(0, Math.floor(Number(total))) : 0;
  }
  const num = Number(raw);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
}

function validateIndex(index) {
  if (index === null || index === undefined) {
    return { valid: false, reason: "index_missing", schema: null, schemaVersion: null };
  }
  if (!isPlainObject(index)) {
    return { valid: false, reason: "index_invalid_format", schema: null, schemaVersion: null };
  }
  const schema = typeof index.schema === "string" ? index.schema : null;
  const schemaVersion = typeof index.schemaVersion === "string" ? index.schemaVersion : null;
  if (schema !== EXPECTED_INDEX_SCHEMA) {
    return { valid: false, reason: "index_schema_mismatch", schema, schemaVersion };
  }
  const major = schemaVersion ? Number(schemaVersion.split(".")[0]) : NaN;
  if (!Number.isSafeInteger(major) || major !== EXPECTED_INDEX_MAJOR_VERSION) {
    return { valid: false, reason: "index_outdated_version", schema, schemaVersion };
  }
  if (index.gameTitleId !== EXPECTED_GAME_TITLE_ID) {
    return { valid: false, reason: "index_game_mismatch", schema, schemaVersion };
  }
  if (String(index.region || "").toLowerCase() !== EXPECTED_REGION) {
    return { valid: false, reason: "index_region_mismatch", schema, schemaVersion };
  }
  if (!isPlainObject(index.entries) || Object.keys(index.entries).length === 0) {
    return { valid: false, reason: "index_empty", schema, schemaVersion };
  }
  return { valid: true, reason: "ok", schema, schemaVersion };
}

function validateLine(line) {
  if (!isPlainObject(line)) return "invalid_line_object";
  if (!VALID_ZONES.has(line.zone)) return "invalid_zone";
  if (typeof line.cardNumber !== "string" || !CARD_NUMBER_RE.test(line.cardNumber)) {
    return "invalid_card_number";
  }
  if (typeof line.manage_id !== "string" || !MANAGE_ID_RE.test(line.manage_id)) {
    return "invalid_manage_id";
  }
  if (typeof line.rare !== "string" || !line.rare.trim() || line.rare.length > 32) {
    return "invalid_rarity";
  }
  if (
    typeof line.img !== "string" ||
    line.img.length > 200 ||
    line.img.startsWith("/") ||
    !IMG_REF_RE.test(line.img)
  ) {
    return "invalid_img_ref";
  }
  if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
    return "invalid_quantity";
  }
  if (line.zone === "oshi" && line.quantity !== 1) {
    return "invalid_oshi_quantity";
  }
  return null;
}

function compareCandidates(a, b) {
  const propA = a.proposedBySource ? 0 : 1;
  const propB = b.proposedBySource ? 0 : 1;
  if (propA !== propB) return propA - propB;
  const edCmp = String(a.editionCode || "").localeCompare(String(b.editionCode || ""), "en");
  if (edCmp !== 0) return edCmp;
  return a.productId - b.productId;
}

function buildPendingResolution({
  line,
  sourceIndex,
  compositeKey,
  classification,
  reason,
  candidates = [],
  details = null,
}) {
  const qty = Number.isSafeInteger(line?.quantity) && line.quantity > 0 ? line.quantity : 0;
  return {
    sourceIndex,
    zone: VALID_ZONES.has(line?.zone) ? line.zone : null,
    cardNumber: line?.cardNumber ?? null,
    manage_id: line?.manage_id ?? null,
    rare: line?.rare ?? null,
    img: line?.img ?? null,
    quantity: qty,
    compositeKey,
    status: "pending",
    classification,
    reason,
    assignedQty: 0,
    coveredQty: 0,
    missingQty: 0,
    pendingQty: qty,
    allocations: [],
    candidates,
    details,
  };
}

function summarizeZoneTotals(lineResolutions) {
  const zoneTotals = {
    oshi: emptyZoneStat(),
    main: emptyZoneStat(),
    cheer: emptyZoneStat(),
    total: emptyZoneStat(),
  };

  for (const res of lineResolutions) {
    const bucket = res.zone && zoneTotals[res.zone] ? zoneTotals[res.zone] : null;
    if (bucket) {
      bucket.sourceQty += res.quantity;
      bucket.assignedQty += res.assignedQty;
      bucket.coveredQty += res.coveredQty;
      bucket.missingQty += res.missingQty;
      bucket.pendingQty += res.pendingQty;
    }
    zoneTotals.total.sourceQty += res.quantity;
    zoneTotals.total.assignedQty += res.assignedQty;
    zoneTotals.total.coveredQty += res.coveredQty;
    zoneTotals.total.missingQty += res.missingQty;
    zoneTotals.total.pendingQty += res.pendingQty;
  }
  return zoneTotals;
}

function evaluateCandidateEligibility(entry, line, index, activeByPid) {
  const entryKey = entry.key || {};
  if (
    entryKey.cardNumber !== line.cardNumber ||
    entryKey.manageId !== line.manage_id
  ) {
    return { ok: false, reason: "index_key_field_mismatch", candidates: [] };
  }
  if (entry.rarity !== line.rare) {
    return { ok: false, reason: "index_rarity_mismatch", candidates: [] };
  }

  const byManageList = index.byManageId?.[line.manage_id];
  if (Array.isArray(byManageList) && byManageList.length > 1) {
    return { ok: false, reason: "duplicate_manage_id_collision", candidates: [] };
  }

  const indexCandidates = Array.isArray(entry.candidateProducts) ? entry.candidateProducts : [];
  const possibleEditions = Array.isArray(entry.possibleEditions) ? entry.possibleEditions : [];
  const possibleSet = new Set(possibleEditions);

  const activeCandidates = [];
  for (const cand of indexCandidates) {
    if (!isPlainObject(cand)) continue;
    const pid = cand.productId;
    if (!Number.isSafeInteger(pid) || pid <= 0) continue;
    const activeCard = activeByPid.get(pid);
    if (!activeCard) continue;
    if (entry.classification === "multi_edition" && (
      activeCard.cardNumber !== line.cardNumber || activeCard.rarity !== line.rare ||
      (cand.rarity && cand.rarity !== line.rare) ||
      (cand.catalogEditionAbbr && activeCard.editionAbbr && cand.catalogEditionAbbr !== activeCard.editionAbbr) ||
      (activeCard.editionAbbr && cand.editionCode && normalizeEditionAbbr(activeCard.editionAbbr, index) !== cand.editionCode)
    )) return { ok: false, reason: "catalog_rarity_or_edition_mismatch", candidates: [] };
    if (activeCard.cardNumber !== line.cardNumber) continue;
    if (activeCard.rarity !== line.rare) continue;
    const edCode = cand.editionCode || normalizeEditionAbbr(activeCard.editionAbbr, index);
    if (!edCode || !possibleSet.has(edCode)) continue;

    activeCandidates.push({
      productId: pid,
      editionCode: edCode,
      catalogEditionAbbr: cand.catalogEditionAbbr || String(activeCard.editionAbbr || ""),
      rarity: activeCard.rarity,
      proposedBySource: Boolean(cand.proposedBySource),
      card: activeCard,
    });
  }
  activeCandidates.sort(compareCandidates);

  const artRef = typeof entry.art?.ref === "string" ? entry.art.ref.trim() : "";
  if (artRef && normalizeImageRefStem(artRef) !== normalizeImageRefStem(line.img)) {
    return {
      ok: false,
      reason: "contradictory_image_ref",
      candidates: activeCandidates,
      details: { recipeImg: line.img, indexArtRef: artRef },
    };
  }

  if (!RESOLVABLE_CLASSIFICATIONS.has(entry.classification)) {
    return {
      ok: false,
      reason: entry.classificationReason || entry.classification || "unresolvable_classification",
      candidates: activeCandidates,
      details: Array.isArray(entry.discrepancyDetails) && entry.discrepancyDetails.length
        ? { discrepancyDetails: [...entry.discrepancyDetails] }
        : null,
    };
  }

  if (entry.classification === "unique_edition" || entry.classification === "unique_promo_group") {
    const resolvedPid = entry.resolvedProductId;
    if (!Number.isSafeInteger(resolvedPid)) {
      return { ok: false, reason: "missing_resolved_product_id", candidates: activeCandidates };
    }
    const exactMatch = activeCandidates.find((c) => c.productId === resolvedPid);
    if (!exactMatch) {
      return {
        ok: false,
        reason: "product_missing_from_active_catalog",
        candidates: [],
        details: { expectedProductId: resolvedPid },
      };
    }
    return { ok: true, candidates: [exactMatch], specific: true };
  }

  // multi_edition: verified same printing across possibleEditions (at most 1 product per edition).
  if (possibleEditions.length < 1) {
    return { ok: false, reason: "missing_possible_editions", candidates: [] };
  }

  const perEditionCount = new Map();
  for (const cand of activeCandidates) {
    perEditionCount.set(cand.editionCode, (perEditionCount.get(cand.editionCode) || 0) + 1);
  }
  for (const [edCode, count] of perEditionCount.entries()) {
    if (count > 1) {
      return {
        ok: false,
        reason: "intra_edition_product_conflict",
        candidates: activeCandidates,
        details: { editionCode: edCode, count },
      };
    }
  }

  if (activeCandidates.length === 0) {
    return { ok: false, reason: "no_candidate_available_in_active_catalog", candidates: [] };
  }

  return {
    ok: true,
    candidates: activeCandidates,
    specific: activeCandidates.length === 1,
  };
}

/**
 * Resolve a normalized EN Deck Log recipe cleanly in memory.
 *
 * @param {object} recipe Normalized recipe (`{ title, code, region, gameTitleId, lines }`)
 * @param {object} index Auxiliary index generated by `build_decklog_en_index.py`
 * @param {Array|Map|object} activeCatalog Active catalog cards (non-cards ignored)
 * @param {Map|object} [ownedByProductId] Owned quantities keyed by productId
 * @returns {object} Resolution result preserving source lines, allocations, pending & zone totals
 */
export function resolveDeckLogRecipe(recipe, index, activeCatalog, ownedByProductId = new Map()) {
  const indexStatus = validateIndex(index);

  if (!isPlainObject(recipe) || !Array.isArray(recipe.lines) || recipe.lines.length === 0) {
    return {
      validRecipe: false,
      complete: false,
      isComplete: false,
      errors: ["invalid_recipe"],
      indexStatus,
      recipe: isPlainObject(recipe)
        ? {
            title: recipe.title ?? null,
            code: recipe.code ?? null,
            region: recipe.region ?? null,
            gameTitleId: recipe.gameTitleId ?? null,
          }
        : null,
      sourceLines: [],
      lineResolutions: [],
      assignments: [],
      pending: [],
      groupedByZoneAndProduct: [],
      zoneTotals: summarizeZoneTotals([]),
      totals: { ...emptyZoneStat(), pendingLinesCount: 0 },
      perCardCalls: 0,
    };
  }

  const sourceLines = recipe.lines.map((line, i) => cloneSourceLine(line, i));
  const errors = [];

  if (recipe.gameTitleId !== EXPECTED_GAME_TITLE_ID) {
    errors.push("invalid_game");
  }
  if (String(recipe.region || "").toLowerCase() !== EXPECTED_REGION) {
    errors.push("unsupported_region");
  }
  if (typeof recipe.title !== "string" || !recipe.title.trim() || recipe.title.length > 256) {
    errors.push("invalid_title");
  }
  if (typeof recipe.code !== "string" || !recipe.code.trim() || recipe.code.length > 64) {
    errors.push("invalid_code");
  }

  const lineValidationErrors = recipe.lines.map((line) => validateLine(line));
  lineValidationErrors.forEach((err, i) => {
    if (err) errors.push(`line_${i}:${err}`);
  });

  const validRecipe = errors.length === 0;
  const recipeHeader = {
    title: typeof recipe.title === "string" ? recipe.title : "",
    code: typeof recipe.code === "string" ? recipe.code : "",
    region: recipe.region ?? null,
    gameTitleId: recipe.gameTitleId ?? null,
  };

  if (!validRecipe || !indexStatus.valid) {
    const fallbackReason = !validRecipe ? errors[0] : indexStatus.reason;
    const lineResolutions = recipe.lines.map((line, i) => {
      const compositeKey =
        line && line.cardNumber && line.manage_id
          ? `${recipe.gameTitleId}:${recipe.region}:${line.cardNumber}:${line.manage_id}`
          : null;
      const lineErr = lineValidationErrors[i];
      return buildPendingResolution({
        line,
        sourceIndex: i,
        compositeKey,
        classification: !validRecipe ? "invalid_recipe" : indexStatus.reason,
        reason: lineErr || fallbackReason,
        candidates: [],
      });
    });

    const pending = lineResolutions.map((res) => ({
      sourceIndex: res.sourceIndex,
      zone: res.zone,
      cardNumber: res.cardNumber,
      quantity: res.quantity,
      manage_id: res.manage_id,
      rare: res.rare,
      img: res.img,
      compositeKey: res.compositeKey,
      pendingQty: res.pendingQty,
      classification: res.classification,
      reason: res.reason,
      candidates: [],
      details: null,
    }));

    const zoneTotals = summarizeZoneTotals(lineResolutions);
    return {
      validRecipe,
      complete: false,
      isComplete: false,
      errors,
      indexStatus,
      recipe: recipeHeader,
      sourceLines,
      lineResolutions,
      assignments: [],
      pending,
      groupedByZoneAndProduct: [],
      zoneTotals,
      totals: { ...zoneTotals.total, pendingLinesCount: pending.length },
      perCardCalls: 0,
    };
  }

  const activeByPid = buildActiveCatalogMap(activeCatalog);

  // Build temporary execution stock ONLY for products active in activeCatalog.
  const remainingStock = new Map();
  for (const pid of activeByPid.keys()) {
    remainingStock.set(pid, readOwnedQuantity(ownedByProductId, pid));
  }

  const candidateAssessments = recipe.lines.map((line, sourceIndex) => {
    const compositeKey = `${recipe.gameTitleId}:${recipe.region}:${line.cardNumber}:${line.manage_id}`;
    const entry = index.entries[compositeKey];
    if (!entry) {
      return {
        sourceIndex,
        line,
        compositeKey,
        classification: "missing_from_index",
        ok: false,
        reason: "missing_from_index",
        candidates: [],
        details: null,
        specific: false,
      };
    }
    const evaluated = evaluateCandidateEligibility(entry, line, index, activeByPid);
    return {
      sourceIndex,
      line,
      compositeKey,
      classification: entry.classification || "unknown",
      entryReason: entry.classificationReason || null,
      ...evaluated,
    };
  });

  const lineResolutions = new Array(recipe.lines.length);
  const pass1Queue = [];
  const pass2Queue = [];

  for (const item of candidateAssessments) {
    if (!item.ok) {
      const candidateSummaries = item.candidates.map((c) => ({
        productId: c.productId,
        editionCode: c.editionCode,
        catalogEditionAbbr: c.catalogEditionAbbr,
        rarity: c.rarity,
        proposedBySource: c.proposedBySource,
        ownedAvailable: remainingStock.get(c.productId) || 0,
      }));
      lineResolutions[item.sourceIndex] = buildPendingResolution({
        line: item.line,
        sourceIndex: item.sourceIndex,
        compositeKey: item.compositeKey,
        classification: item.classification,
        reason: item.reason,
        candidates: candidateSummaries,
        details: item.details || null,
      });
    } else if (item.specific) {
      pass1Queue.push(item);
    } else {
      pass2Queue.push(item);
    }
  }

  function allocateLineSpecific(item) {
    const cand = item.candidates[0];
    const avail = remainingStock.get(cand.productId) || 0;
    const coveredQty = Math.min(item.line.quantity, avail);
    const missingQty = item.line.quantity - coveredQty;
    remainingStock.set(cand.productId, avail - coveredQty);

    const alloc = {
      productId: cand.productId,
      editionCode: cand.editionCode,
      catalogEditionAbbr: cand.catalogEditionAbbr,
      rarity: cand.rarity,
      quantity: item.line.quantity,
      coveredQty,
      missingQty,
      matchType: item.classification === "multi_edition"
        ? "single_active_equivalent"
        : "exact_single_product",
      reason: item.entryReason || item.classification,
    };

    lineResolutions[item.sourceIndex] = {
      sourceIndex: item.sourceIndex,
      zone: item.line.zone,
      cardNumber: item.line.cardNumber,
      manage_id: item.line.manage_id,
      rare: item.line.rare,
      img: item.line.img,
      quantity: item.line.quantity,
      compositeKey: item.compositeKey,
      status: "resolved",
      classification: item.classification,
      reason: alloc.reason,
      assignedQty: item.line.quantity,
      coveredQty,
      missingQty,
      pendingQty: 0,
      allocations: [alloc],
      candidates: item.candidates.map((c) => ({
        productId: c.productId,
        editionCode: c.editionCode,
        catalogEditionAbbr: c.catalogEditionAbbr,
        rarity: c.rarity,
        proposedBySource: c.proposedBySource,
      })),
      details: null,
    };
  }

  function allocateLineMultiEdition(item) {
    let remainingNeeded = item.line.quantity;
    const allocMap = new Map();

    for (const cand of item.candidates) {
      if (remainingNeeded <= 0) break;
      const avail = remainingStock.get(cand.productId) || 0;
      if (avail <= 0) continue;
      const take = Math.min(remainingNeeded, avail);
      remainingStock.set(cand.productId, avail - take);
      remainingNeeded -= take;
      allocMap.set(cand.productId, {
        productId: cand.productId,
        editionCode: cand.editionCode,
        catalogEditionAbbr: cand.catalogEditionAbbr,
        rarity: cand.rarity,
        quantity: take,
        coveredQty: take,
        missingQty: 0,
        matchType: "equivalent_edition",
        reason: "covered_by_owned_equivalent",
      });
    }

    if (remainingNeeded > 0) {
      const primary = item.candidates[0];
      const existing = allocMap.get(primary.productId);
      if (existing) {
        existing.quantity += remainingNeeded;
        existing.missingQty += remainingNeeded;
        existing.reason = "partial_owned_plus_missing_primary_equivalent";
      } else {
        allocMap.set(primary.productId, {
          productId: primary.productId,
          editionCode: primary.editionCode,
          catalogEditionAbbr: primary.catalogEditionAbbr,
          rarity: primary.rarity,
          quantity: remainingNeeded,
          coveredQty: 0,
          missingQty: remainingNeeded,
          matchType: "equivalent_edition",
          reason: "assigned_missing_to_primary_equivalent",
        });
      }
    }

    const allocations = Array.from(allocMap.values());
    const coveredQty = allocations.reduce((acc, a) => acc + a.coveredQty, 0);
    const missingQty = allocations.reduce((acc, a) => acc + a.missingQty, 0);

    lineResolutions[item.sourceIndex] = {
      sourceIndex: item.sourceIndex,
      zone: item.line.zone,
      cardNumber: item.line.cardNumber,
      manage_id: item.line.manage_id,
      rare: item.line.rare,
      img: item.line.img,
      quantity: item.line.quantity,
      compositeKey: item.compositeKey,
      status: "resolved",
      classification: item.classification,
      reason: item.entryReason || "multi_edition_equivalents_resolved",
      assignedQty: item.line.quantity,
      coveredQty,
      missingQty,
      pendingQty: 0,
      allocations,
      candidates: item.candidates.map((c) => ({
        productId: c.productId,
        editionCode: c.editionCode,
        catalogEditionAbbr: c.catalogEditionAbbr,
        rarity: c.rarity,
        proposedBySource: c.proposedBySource,
      })),
      details: null,
    };
  }

  // Reserve specific matches before splitting multi-edition equivalents.
  for (const item of pass1Queue) allocateLineSpecific(item);
  for (const item of pass2Queue) allocateLineMultiEdition(item);

  const assignments = [];
  const pending = [];
  const groupedMap = new Map();

  for (const res of lineResolutions) {
    if (res.status === "pending") {
      pending.push({
        sourceIndex: res.sourceIndex,
        zone: res.zone,
        cardNumber: res.cardNumber,
        quantity: res.quantity,
        manage_id: res.manage_id,
        rare: res.rare,
        img: res.img,
        compositeKey: res.compositeKey,
        pendingQty: res.pendingQty,
        classification: res.classification,
        reason: res.reason,
        candidates: res.candidates,
        details: res.details,
      });
      continue;
    }

    for (const alloc of res.allocations) {
      assignments.push({
        sourceIndex: res.sourceIndex,
        zone: res.zone,
        cardNumber: res.cardNumber,
        manage_id: res.manage_id,
        productId: alloc.productId,
        editionCode: alloc.editionCode,
        rarity: alloc.rarity,
        quantity: alloc.quantity,
        coveredQty: alloc.coveredQty,
        missingQty: alloc.missingQty,
        matchType: alloc.matchType,
        reason: alloc.reason,
      });

      const groupKey = `${res.zone}:${alloc.productId}`;
      if (!groupedMap.has(groupKey)) {
        groupedMap.set(groupKey, {
          zone: res.zone,
          productId: alloc.productId,
          cardNumber: res.cardNumber,
          rarity: alloc.rarity,
          editionCode: alloc.editionCode,
          quantity: 0,
          coveredQty: 0,
          missingQty: 0,
          sourceLineIndices: [],
          card: activeByPid.get(alloc.productId) || null,
        });
      }
      const g = groupedMap.get(groupKey);
      g.quantity += alloc.quantity;
      g.coveredQty += alloc.coveredQty;
      g.missingQty += alloc.missingQty;
      if (!g.sourceLineIndices.includes(res.sourceIndex)) {
        g.sourceLineIndices.push(res.sourceIndex);
      }
    }
  }

  const zoneOrder = { oshi: 0, main: 1, cheer: 2 };
  const groupedByZoneAndProduct = Array.from(groupedMap.values()).sort((a, b) => {
    const zd = (zoneOrder[a.zone] ?? 9) - (zoneOrder[b.zone] ?? 9);
    if (zd !== 0) return zd;
    const numCmp = String(a.cardNumber).localeCompare(String(b.cardNumber), "en");
    if (numCmp !== 0) return numCmp;
    return a.productId - b.productId;
  });

  const zoneTotals = summarizeZoneTotals(lineResolutions);
  const complete = validRecipe && indexStatus.valid && pending.length === 0 && errors.length === 0;

  return {
    validRecipe,
    complete,
    isComplete: complete,
    errors,
    indexStatus,
    recipe: recipeHeader,
    sourceLines,
    lineResolutions,
    assignments,
    pending,
    groupedByZoneAndProduct,
    zoneTotals,
    totals: { ...zoneTotals.total, pendingLinesCount: pending.length },
    perCardCalls: 0,
  };
}
