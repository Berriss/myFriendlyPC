import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

if (!Object.getOwnPropertyDescriptor(globalThis, "localStorage")?.value) {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
}

const { normalizeRecipe } = await import("../pilots/decklog-worker/normalize.mjs");
const { resolveDeckLogRecipe } = await import("../static/js/views/decks/decklog-resolver.js");
const { evaluateDeckRules } = await import("../static/js/views/decks/rules.js");
const { evaluateEnRestrictions } = await import("../static/js/views/decks/en-restrictions.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function buildSyntheticCatalog({ include707411 = true } = {}) {
  const rows = [
    {
      productId: 635585,
      editionAbbr: "BP01E",
      itemCategory: "sealed",
      cardNumber: "",
      rarity: "",
      name: "Sealed Booster",
    },
    {
      productId: 699270,
      editionAbbr: "HBP06E",
      itemCategory: "card",
      cardNumber: "hBP06-003",
      rarity: "OSR",
      cardType: "Oshi Holomem",
      name: "Kazama Iroha (OSR)",
    },
    {
      productId: 690108,
      editionAbbr: "HBP05E",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "C",
      cardType: "Support",
      name: "Friendly PC (C)",
    },
    {
      productId: 690109,
      editionAbbr: "HBP05E",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "S",
      cardType: "Support",
      name: "Friendly PC (S)",
    },
    {
      productId: 707388,
      editionAbbr: "SD012E",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "C",
      cardType: "Support",
      name: "Friendly PC (C) (Alternate Art)",
    },
    {
      productId: 718828,
      editionAbbr: "HEB01",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "C",
      cardType: "Support",
      name: "Friendly PC (C) (Summer)",
    },
    {
      productId: 732826,
      editionAbbr: "hOCGP",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "P",
      cardType: "Support",
      name: "Friendly PC (P) Alt",
    },
    {
      productId: 732829,
      editionAbbr: "hOCGP",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "P",
      cardType: "Support",
      name: "Friendly PC (P) Cup",
    },
    {
      productId: 646622,
      editionAbbr: "S01E",
      itemCategory: "card",
      cardNumber: "hY02-001",
      rarity: "C",
      cardType: "Cheer",
      color: "Green",
      name: "Green Cheer",
    },
    {
      productId: 733239,
      editionAbbr: "hBP07e",
      itemCategory: "card",
      cardNumber: "hBP07-101",
      rarity: "U",
      cardType: "Support",
      name: "ASMR Microphone (U)",
    },
    {
      productId: 733240,
      editionAbbr: "hBP07e",
      itemCategory: "card",
      cardNumber: "hBP07-101",
      rarity: "S",
      cardType: "Support",
      name: "ASMR Microphone (S)",
    },
    {
      productId: 671616,
      editionAbbr: "HBP03E",
      itemCategory: "card",
      cardNumber: "hBP03-030",
      rarity: "P",
      cardType: "Holomem",
      name: "Sakura Miko (P)",
    },
  ];
  if (include707411) {
    rows.push({
      productId: 707411,
      editionAbbr: "SD013E",
      itemCategory: "card",
      cardNumber: "hBP05-074",
      rarity: "C",
      cardType: "Support",
      name: "Friendly PC (C) (Alternate Art)",
    });
  }
  return rows;
}

function buildSyntheticIndex({ include707411 = true } = {}) {
  const cands1702 = [
    { productId: 707388, editionCode: "hSD12", catalogEditionAbbr: "SD012E", rarity: "C", proposedBySource: true },
  ];
  if (include707411) {
    cands1702.push({
      productId: 707411,
      editionCode: "hSD13",
      catalogEditionAbbr: "SD013E",
      rarity: "C",
      proposedBySource: false,
    });
  }

  return {
    schema: "hocg-decklog-en-index",
    schemaVersion: "1.0.0",
    gameTitleId: 8,
    region: "en",
    entries: {
      "8:en:hBP06-003:1449": {
        compositeKey: "8:en:hBP06-003:1449",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-003", manageId: "1449" },
        rarity: "OSR",
        art: { ref: "hBP06/EN_hBP06-003_OSR.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [
          { productId: 699270, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "OSR", proposedBySource: true },
        ],
        resolvedProductId: 699270,
        classification: "unique_edition",
        classificationReason: "verified_unique_edition_match",
      },
      "8:en:hBP05-074:1231": {
        compositeKey: "8:en:hBP05-074:1231",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1231" },
        rarity: "C",
        art: { ref: "hBP05/EN_hBP05-074_C.webp" },
        possibleEditions: ["hBP05"],
        candidateProducts: [
          { productId: 690108, editionCode: "hBP05", catalogEditionAbbr: "HBP05E", rarity: "C", proposedBySource: true },
        ],
        resolvedProductId: 690108,
        classification: "unique_edition",
        classificationReason: "verified_unique_edition_match",
      },
      "8:en:hBP05-074:1354": {
        compositeKey: "8:en:hBP05-074:1354",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1354" },
        rarity: "S",
        art: { ref: "hBP05/EN_hBP05-074_S.webp" },
        possibleEditions: ["hBP05"],
        candidateProducts: [
          { productId: 690109, editionCode: "hBP05", catalogEditionAbbr: "HBP05E", rarity: "S", proposedBySource: true },
        ],
        resolvedProductId: 690109,
        classification: "unique_edition",
        classificationReason: "verified_unique_edition_match",
      },
      "8:en:hBP05-074:1702": {
        compositeKey: "8:en:hBP05-074:1702",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1702" },
        rarity: "C",
        art: { ref: "hSD12/EN_hBP05-074_C_02.webp" },
        possibleEditions: ["hSD12", "hSD13"],
        candidateProducts: cands1702,
        resolvedProductId: null,
        classification: "multi_edition",
        classificationReason: "same_printing_spans_multiple_en_editions",
      },
      "8:en:hBP05-074:1950": {
        compositeKey: "8:en:hBP05-074:1950",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1950" },
        rarity: "P",
        art: { ref: "hPR/EN_hBP05-074_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [
          { productId: 732826, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: false },
          { productId: 732829, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: true },
        ],
        resolvedProductId: null,
        classification: "multi_product_same_edition",
        classificationReason: "multiple_catalog_products_for_same_number_rarity_edition",
      },
      "8:en:hY02-001:24": {
        compositeKey: "8:en:hY02-001:24",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hY02-001", manageId: "24" },
        rarity: "C",
        art: { ref: "COMMON/EN_hY02-001_C.webp" },
        possibleEditions: ["hSD01", "hBP01", "hYS01", "hBP02", "hSD06", "hBP03", "hSD15"],
        candidateProducts: [
          { productId: 646622, editionCode: "hYS01", catalogEditionAbbr: "S01E", rarity: "C", proposedBySource: true },
        ],
        resolvedProductId: null,
        classification: "multi_edition",
        classificationReason: "same_printing_spans_multiple_en_editions",
      },
      "8:en:hBP07-101:2301": {
        compositeKey: "8:en:hBP07-101:2301",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP07-101", manageId: "2301" },
        rarity: "U",
        art: { ref: "hBP07/EN_hBP07-101_U.webp" },
        possibleEditions: ["hBP07"],
        candidateProducts: [
          { productId: 733239, editionCode: "hBP07", catalogEditionAbbr: "hBP07e", rarity: "U", proposedBySource: true },
        ],
        resolvedProductId: 733239,
        classification: "unique_edition",
        classificationReason: "verified_unique_edition_match",
      },
      "8:en:hBP07-101:2302": {
        compositeKey: "8:en:hBP07-101:2302",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP07-101", manageId: "2302" },
        rarity: "S",
        art: { ref: "hBP07/EN_hBP07-101_S.webp" },
        possibleEditions: ["hBP07"],
        candidateProducts: [
          { productId: 733240, editionCode: "hBP07", catalogEditionAbbr: "hBP07e", rarity: "S", proposedBySource: true },
        ],
        resolvedProductId: 733240,
        classification: "unique_edition",
        classificationReason: "verified_unique_edition_match",
      },
      "8:en:hBP03-030:1121": {
        compositeKey: "8:en:hBP03-030:1121",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP03-030", manageId: "1121" },
        rarity: "P",
        art: { ref: "hPR/EN_hBP03-030_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [],
        resolvedProductId: null,
        classification: "discrepancy",
        classificationReason: "catalog_rarity_or_edition_mismatch",
        discrepancyDetails: ["product 671616 edition 'hBP03' not in ['hPR']"],
      },
    },
  };
}

function makeRecipe(listLines, code = "TEST1") {
  return normalizeRecipe(
    {
      title: `Deck ${code}`,
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: listLines,
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    code
  );
}

test("G2-1: cuatro Friendly PC 1702 C con 2x 707388 y 2x 707411 reparten 2+2 sin reservar entre mazos", () => {
  const recipe1 = makeRecipe(
    [{ card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 4 }],
    "M1"
  );
  const recipe2 = makeRecipe(
    [{ card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 4 }],
    "M2"
  );
  const index = buildSyntheticIndex({ include707411: true });
  const catalog = buildSyntheticCatalog({ include707411: true });
  const owned = new Map([
    [699270, 1],
    [646622, 20],
    [707388, 2],
    [707411, 2],
  ]);

  const res1 = resolveDeckLogRecipe(recipe1, index, catalog, owned);
  const res2 = resolveDeckLogRecipe(recipe2, index, catalog, owned);

  assert.equal(res1.complete, true);
  assert.equal(res1.zoneTotals.main.assignedQty, 4);
  assert.equal(res1.zoneTotals.main.coveredQty, 4);
  assert.equal(res1.zoneTotals.main.missingQty, 0);

  const mainLine = res1.lineResolutions[1];
  assert.deepEqual(
    mainLine.allocations.map((a) => ({ productId: a.productId, quantity: a.quantity, coveredQty: a.coveredQty, missingQty: a.missingQty })),
    [
      { productId: 707388, quantity: 2, coveredQty: 2, missingQty: 0 },
      { productId: 707411, quantity: 2, coveredQty: 2, missingQty: 0 },
    ]
  );

  // Independent second deck can still use the exact same 4 copies
  assert.equal(res2.complete, true);
  assert.equal(res2.zoneTotals.main.coveredQty, 4);
  assert.equal(res2.zoneTotals.main.missingQty, 0);
  assert.equal(owned.get(707388), 2);
  assert.equal(owned.get(707411), 2);
});

test("G2-2: quitar 707411 del catálogo activo manteniendo su inventario jamás usa 707411 y deja 2 faltantes", () => {
  const recipe = makeRecipe(
    [{ card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 4 }],
    "WEB1"
  );
  // Index still carries both candidateProducts (707388 & 707411), but activeCatalog lacks 707411 (like Cloud catalog)
  const index = buildSyntheticIndex({ include707411: true });
  const webCatalog = buildSyntheticCatalog({ include707411: false });
  const owned = {
    699270: 1,
    646622: 20,
    707388: 2,
    707411: 2, // present in owned map, absent from activeCatalog
  };

  const res = resolveDeckLogRecipe(recipe, index, webCatalog, owned);
  assert.equal(res.complete, true);
  assert.equal(res.lineResolutions[1].allocations.length, 1);
  assert.equal(res.lineResolutions[1].allocations[0].productId, 707388);
  assert.equal(res.lineResolutions[1].coveredQty, 2);
  assert.equal(res.lineResolutions[1].missingQty, 2);
  assert.equal(res.assignments.some((a) => a.productId === 707411), false);
});

test("G2-3: dos líneas de 3 y 1 copia del mismo producto con solo 2 propias asignan 4, cubren 2 y dejan 2 faltantes sin mutar", () => {
  const recipe = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 3 },
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 1 },
    ],
    "DUP1"
  );
  const index = buildSyntheticIndex();
  const catalog = buildSyntheticCatalog();
  const owned = new Map([[690108, 2]]);

  const snapRecipe = structuredClone(recipe);
  const snapIndex = structuredClone(index);
  const snapCatalog = structuredClone(catalog);

  const res1 = resolveDeckLogRecipe(recipe, index, catalog, owned);
  const res2 = resolveDeckLogRecipe(recipe, index, catalog, owned);

  assert.deepEqual(res1, res2);
  assert.deepEqual(recipe, snapRecipe);
  assert.deepEqual(index, snapIndex);
  assert.deepEqual(catalog, snapCatalog);
  assert.equal(owned.get(690108), 2);

  assert.equal(res1.lineResolutions[1].coveredQty, 2);
  assert.equal(res1.lineResolutions[1].missingQty, 1);
  assert.equal(res1.lineResolutions[2].coveredQty, 0);
  assert.equal(res1.lineResolutions[2].missingQty, 1);

  const grouped = res1.groupedByZoneAndProduct.find((g) => g.zone === "main" && g.productId === 690108);
  assert.equal(grouped.quantity, 4);
  assert.equal(grouped.coveredQty, 2);
  assert.equal(grouped.missingQty, 2);
  assert.deepEqual(grouped.sourceLineIndices, [1, 2]);
});

test("G2-4: mismo número con distinta rareza o arte y promo en conflicto quedan separados y la promo dudosa queda pendiente", () => {
  const recipe = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 2 },
      { card_number: "hBP05-074", manage_id: 1354, rare: "S", img: "hBP05/EN_hBP05-074_S.webp", num: 1 },
      { card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 1 },
      { card_number: "hBP05-074", manage_id: 1950, rare: "P", img: "hPR/EN_hBP05-074_P.webp", num: 1 },
    ],
    "VAR1"
  );
  const res = resolveDeckLogRecipe(recipe, buildSyntheticIndex(), buildSyntheticCatalog(), new Map([[732829, 4]]));

  assert.equal(res.complete, false);
  assert.equal(res.lineResolutions[1].allocations[0].productId, 690108);
  assert.equal(res.lineResolutions[2].allocations[0].productId, 690109);
  assert.equal(res.lineResolutions[3].allocations[0].productId, 707388);
  // Promo 1950 P has 2 candidate products in hPR -> stays pending cleanly
  assert.equal(res.pending.length, 1);
  assert.equal(res.pending[0].sourceIndex, 4);
  assert.equal(res.pending[0].classification, "multi_product_same_edition");
  assert.deepEqual(res.pending[0].candidates.map((c) => c.productId), [732829, 732826]);

  // Every line obeys strict quantity invariants
  for (const lr of res.lineResolutions) {
    assert.equal(lr.quantity, lr.assignedQty + lr.pendingQty);
    assert.equal(lr.assignedQty, lr.coveredQty + lr.missingQty);
  }
});

test("G2-5: índice ausente, imagen contradictoria o producto desaparecido conservan filas y totales con complete=false", () => {
  const recipe = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 2 },
      { card_number: "hBP05-074", manage_id: 1354, rare: "S", img: "hBP05/WRONG_ART.webp", num: 2 },
    ],
    "ERR1"
  );

  // 1) Missing index
  const missingIdxRes = resolveDeckLogRecipe(recipe, null, buildSyntheticCatalog(), {});
  assert.equal(missingIdxRes.complete, false);
  assert.equal(missingIdxRes.indexStatus.reason, "index_missing");
  assert.equal(missingIdxRes.sourceLines.length, 4);
  assert.equal(missingIdxRes.zoneTotals.oshi.sourceQty, 1);
  assert.equal(missingIdxRes.zoneTotals.main.sourceQty, 4);
  assert.equal(missingIdxRes.zoneTotals.cheer.sourceQty, 20);
  assert.equal(missingIdxRes.zoneTotals.total.pendingQty, 25);
  assert.equal(missingIdxRes.perCardCalls, 0);

  // 2) Contradictory image ref + missing product (remove 690108 from active catalog)
  const shrunkCatalog = buildSyntheticCatalog().filter((c) => c.productId !== 690108);
  const partialRes = resolveDeckLogRecipe(recipe, buildSyntheticIndex(), shrunkCatalog, {});
  assert.equal(partialRes.complete, false);
  assert.equal(partialRes.pending.length, 2);
  assert.equal(partialRes.pending[0].reason, "product_missing_from_active_catalog");
  assert.equal(partialRes.pending[1].reason, "contradictory_image_ref");
  assert.equal(partialRes.zoneTotals.main.pendingQty, 4);
  assert.equal(partialRes.zoneTotals.oshi.assignedQty, 1);
  assert.equal(partialRes.zoneTotals.cheer.assignedQty, 20);
});

test("G2-6: dos productos restringidos EN del mismo número mantienen el aviso en evaluateDeckRules sin bloquear guardado", () => {
  const recipe = makeRecipe(
    [
      { card_number: "hBP07-101", manage_id: 2301, rare: "U", img: "hBP07/EN_hBP07-101_U.webp", num: 1 },
      { card_number: "hBP07-101", manage_id: 2302, rare: "S", img: "hBP07/EN_hBP07-101_S.webp", num: 1 },
    ],
    "REST1"
  );
  const res = resolveDeckLogRecipe(recipe, buildSyntheticIndex(), buildSyntheticCatalog(), {});
  assert.equal(res.complete, true);

  const deck = {
    oshiProductId: res.groupedByZoneAndProduct.find((g) => g.zone === "oshi")?.productId,
    oshiCard: res.groupedByZoneAndProduct.find((g) => g.zone === "oshi")?.card,
    cards: res.groupedByZoneAndProduct
      .filter((g) => g.zone !== "oshi")
      .map((g) => ({
        ...g.card,
        zone: g.zone,
        productId: g.productId,
        cardNumber: g.cardNumber,
        quantity: g.quantity,
        ownedQuantity: g.coveredQty,
      })),
  };

  const rules = evaluateDeckRules(deck);
  assert.equal(rules.violations.length, 0);
  assert.deepEqual(rules.enRestrictions.excesses, [
    { cardNumber: "hBP07-101", name: "ASMR Microphone", max: 1, quantity: 2 },
  ]);
  assert.deepEqual(evaluateEnRestrictions(deck).excesses, rules.enRestrictions.excesses);
});

test("Paridad con catálogo real local vs proyección sin producto 707411", () => {
  const catalogPath = path.join(repoRoot, "resources", "cards_cleaned.json");
  const realCatalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
  const cloudCatalog = realCatalog.filter((c) => c.productId !== 707411);

  const recipe = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 2 },
      { card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 4 },
    ],
    "REALPROJ1"
  );
  const owned = new Map([[690108, 2], [707388, 2], [707411, 2]]);
  const index = buildSyntheticIndex({ include707411: true });

  const localRes = resolveDeckLogRecipe(recipe, index, realCatalog, owned);
  const cloudRes = resolveDeckLogRecipe(recipe, index, cloudCatalog, owned);

  assert.equal(localRes.complete, true);
  assert.equal(cloudRes.complete, true);
  assert.equal(localRes.zoneTotals.main.coveredQty, 6);
  assert.equal(localRes.zoneTotals.main.missingQty, 0);
  assert.equal(cloudRes.zoneTotals.main.coveredQty, 4);
  assert.equal(cloudRes.zoneTotals.main.missingQty, 2);
});

test("G4-regression: acepta diferencia de extensión (.png vivo vs .webp índice) y rechaza stem distinto", () => {
  const recipeOk = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.png", num: 2 },
    ],
    "EXTOK"
  );
  const resOk = resolveDeckLogRecipe(recipeOk, buildSyntheticIndex(), buildSyntheticCatalog(), {});
  assert.equal(resOk.complete, true);
  assert.equal(resOk.pending.length, 0);

  const recipeMismatch = makeRecipe(
    [
      { card_number: "hBP05-074", manage_id: 1354, rare: "S", img: "hBP05/WRONG_ART.png", num: 2 },
    ],
    "EXTBAD"
  );
  const resMismatch = resolveDeckLogRecipe(recipeMismatch, buildSyntheticIndex(), buildSyntheticCatalog(), {});
  assert.equal(resMismatch.complete, false);
  assert.equal(resMismatch.pending.length, 1);
  assert.equal(resMismatch.pending[0].reason, "contradictory_image_ref");
});

test("G6: Friendly PC comparte inventario entre ediciones activas dentro de cada mazo", async () => {
  const { evaluateDeckLogViews } = await import("../static/js/views/decks/decklog-simplify.js");
  const data = name => JSON.parse(fs.readFileSync(path.join(repoRoot, "static/data", name + ".json")));
  const index = data("decklog_en_index");
  const catalog = data("cards_cleaned");
  const e = index.entries[index.byManageId["1702"][0]];
  const recipe = { title: "Friendly", code: "TEST", gameTitleId: 8, region: "en",
    lines: [{ zone: "main", cardNumber: e.key.cardNumber, quantity: 4, rare: "C", manage_id: "1702", img: e.art.ref }] };
  const owned = new Map([[707388,2],[707411,2]]);
  for (const missing of [0,2,0]) {
    const cards = missing ? catalog.filter(c => c.productId !== 707411) : catalog;
    const { faithful, simplified } = evaluateDeckLogViews(recipe, index, cards, owned);
    for (const view of [faithful, simplified]) {
      const line = view.lineResolutions[0];
      assert.equal(line.missingQty, missing);
      assert.deepEqual(line.allocations.map(a => [a.productId,a.quantity]), missing ? [[707388,4]] : [...owned]);
    }
  }
});
