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
const {
  buildSimplifiedDeckLogView,
  evaluateDeckLogViews,
} = await import("../static/js/views/decks/decklog-simplify.js");
const { evaluateEnRestrictions } = await import("../static/js/views/decks/en-restrictions.js");
const { evaluateDeckRules } = await import("../static/js/views/decks/rules.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function buildFixtureCatalog({ includeBase699249 = true, include646608 = true } = {}) {
  const rows = [
    // Oshi
    {
      productId: 699270,
      editionAbbr: "HBP06E",
      itemCategory: "card",
      cardNumber: "hBP06-003",
      rarity: "OSR",
      cardType: "Oshi Holomem",
      name: "Kazama Iroha (OSR)",
    },
    // Kazama Iroha hBP01-048: Debut C (645668), HR alt art (699247), Promo P (647308)
    {
      productId: 645668,
      editionAbbr: "BP01E",
      itemCategory: "card",
      cardNumber: "hBP01-048",
      rarity: "C",
      cardType: "Holomem",
      bloomLevel: "Debut",
      name: "Kazama Iroha (C)",
    },
    {
      productId: 699247,
      editionAbbr: "HBP06E",
      itemCategory: "card",
      cardNumber: "hBP01-048",
      rarity: "HR",
      cardType: "Holomem",
      bloomLevel: "Debut",
      name: "Kazama Iroha (HR)",
    },
    {
      productId: 647308,
      editionAbbr: "hOCGP",
      itemCategory: "card",
      cardNumber: "hBP01-048",
      rarity: "P",
      cardType: "Holomem",
      bloomLevel: "Debut",
      name: "Kazama Iroha (P)",
    },
    // Verified S -> C with alt art (hBP06-025)
    {
      productId: 699250,
      editionAbbr: "HBP06E",
      itemCategory: "card",
      cardNumber: "hBP06-025",
      rarity: "S",
      cardType: "Holomem",
      bloomLevel: "1st",
      name: "Kazama Iroha (S)",
    },
    // Friendly PC hBP05-074 (ambiguous multiple C arts: 690108, 707388)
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
    // Promo pending conflict (hBP05-074 P has two hPR products)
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
    // Exclusive promo without base (hPR-002 P)
    {
      productId: 665001,
      editionAbbr: "hOCGP",
      itemCategory: "card",
      cardNumber: "hPR-002",
      rarity: "P",
      cardType: "Support",
      name: "ReGLOSS (P)",
    },
    // Sub PC hSD01-018: unique P (664998) + verified multi-edition C (646608 / 718896)
    {
      productId: 664998,
      editionAbbr: "hOCGP",
      itemCategory: "card",
      cardNumber: "hSD01-018",
      rarity: "P",
      cardType: "Support",
      name: "Sub PC (P)",
    },
    {
      productId: 718896,
      editionAbbr: "HEB01",
      itemCategory: "card",
      cardNumber: "hSD01-018",
      rarity: "C",
      cardType: "Support",
      name: "Sub PC (C)",
    },
    // Card pools for 3WACT synthetic control (17 C, 13 U, 6 RR, 4 R, 5 S, 5 P)
    { productId: 699246, editionAbbr: "HBP06E", itemCategory: "card", cardNumber: "hBP01-048", rarity: "C", cardType: "Holomem", bloomLevel: "Debut", name: "Kazama Iroha (C) (hBP06)" },
    { productId: 699245, editionAbbr: "HBP06E", itemCategory: "card", cardNumber: "hBP06-024", rarity: "C", cardType: "Holomem", bloomLevel: "Debut", name: "Debut (C)" },
    { productId: 699251, editionAbbr: "HBP06E", itemCategory: "card", cardNumber: "hBP06-026", rarity: "U", cardType: "Holomem", bloomLevel: "1st", name: "Holomem 1st (U)" },
    { productId: 699252, editionAbbr: "HBP06E", itemCategory: "card", cardNumber: "hBP06-027", rarity: "RR", cardType: "Holomem", bloomLevel: "2nd", name: "Holomem 2nd (RR)" },
    { productId: 699253, editionAbbr: "HBP06E", itemCategory: "card", cardNumber: "hBP06-028", rarity: "R", cardType: "Holomem", bloomLevel: "1st", name: "Holomem 1st (R)" },
    // Restricted EN card (hBP07-101) with two variants (U + S)
    { productId: 733239, editionAbbr: "hBP07e", itemCategory: "card", cardNumber: "hBP07-101", rarity: "U", cardType: "Support", name: "ASMR Microphone (U)" },
    { productId: 733240, editionAbbr: "hBP07e", itemCategory: "card", cardNumber: "hBP07-101", rarity: "S", cardType: "Support", name: "ASMR Microphone (S)" },
    // Green Cheer
    { productId: 646622, editionAbbr: "S01E", itemCategory: "card", cardNumber: "hY02-001", rarity: "C", cardType: "Cheer", color: "Green", name: "Green Cheer" },
  ];
  if (includeBase699249) {
    rows.push({
      productId: 699249,
      editionAbbr: "HBP06E",
      itemCategory: "card",
      cardNumber: "hBP06-025",
      rarity: "C",
      cardType: "Holomem",
      bloomLevel: "1st",
      name: "Kazama Iroha (C)",
    });
  }
  if (include646608) {
    rows.push({
      productId: 646608,
      editionAbbr: "SD01E",
      itemCategory: "card",
      cardNumber: "hSD01-018",
      rarity: "C",
      cardType: "Support",
      name: "Sub PC (C)",
    });
  }
  return rows;
}

function buildFixtureIndex() {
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
        candidateProducts: [{ productId: 699270, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "OSR", proposedBySource: true }],
        resolvedProductId: 699270,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP06-025:1500": {
        compositeKey: "8:en:hBP06-025:1500",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-025", manageId: "1500" },
        rarity: "C",
        art: { ref: "hBP06/EN_hBP06-025_C.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699249, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "C", proposedBySource: true }],
        resolvedProductId: 699249,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP06-025:1501": {
        compositeKey: "8:en:hBP06-025:1501",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-025", manageId: "1501" },
        rarity: "S",
        art: { ref: "hBP06/EN_hBP06-025_S_ALT.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699250, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "S", proposedBySource: true }],
        resolvedProductId: 699250,
        classification: "unique_edition",
        basePrinting: {
          status: "unique_base_for_card_number",
          verified: true,
          basis: "sole_en_base_printing_for_card_number",
          candidateManageIds: ["1500"],
          candidateProductIds: [699249],
        },
      },
      "8:en:hBP05-074:1231": {
        compositeKey: "8:en:hBP05-074:1231",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1231" },
        rarity: "C",
        art: { ref: "hBP05/EN_hBP05-074_C.webp" },
        possibleEditions: ["hBP05"],
        candidateProducts: [{ productId: 690108, editionCode: "hBP05", catalogEditionAbbr: "HBP05E", rarity: "C", proposedBySource: true }],
        resolvedProductId: 690108,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP05-074:1354": {
        compositeKey: "8:en:hBP05-074:1354",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1354" },
        rarity: "S",
        art: { ref: "hBP05/EN_hBP05-074_S.webp" },
        possibleEditions: ["hBP05"],
        candidateProducts: [{ productId: 690109, editionCode: "hBP05", catalogEditionAbbr: "HBP05E", rarity: "S", proposedBySource: true }],
        resolvedProductId: 690109,
        classification: "unique_edition",
        basePrinting: {
          status: "same_sim_base_unverified",
          verified: false,
          basis: "qrimpuff_similarity_index_requires_visual_verification",
          candidateManageIds: ["1231"],
          candidateProductIds: [690108],
        },
      },
      "8:en:hBP05-074:1950": {
        compositeKey: "8:en:hBP05-074:1950",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1950" },
        rarity: "P",
        art: { ref: "hPR/EN_hBP05-074_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [
          { productId: 732829, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: true },
          { productId: 732826, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: false },
        ],
        resolvedProductId: null,
        classification: "multi_product_same_edition",
        classificationReason: "multiple_catalog_products_for_same_number_rarity_edition",
        basePrinting: { status: "ambiguous_multiple_base", verified: false, candidateManageIds: ["1231", "1702"], candidateProductIds: [690108, 707388] },
      },
      "8:en:hPR-002:900": {
        compositeKey: "8:en:hPR-002:900",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hPR-002", manageId: "900" },
        rarity: "P",
        art: { ref: "hPR/EN_hPR-002_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [{ productId: 665001, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: true }],
        resolvedProductId: 665001,
        classification: "unique_promo_group",
        basePrinting: { status: "none_in_source", verified: false, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hSD01-018:19": {
        compositeKey: "8:en:hSD01-018:19",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hSD01-018", manageId: "19" },
        rarity: "C",
        art: { ref: "hSD01/EN_hSD01-018_C.webp" },
        possibleEditions: ["hSD01", "hEB01"],
        candidateProducts: [
          { productId: 646608, editionCode: "hSD01", catalogEditionAbbr: "SD01E", rarity: "C", proposedBySource: true },
          { productId: 718896, editionCode: "hEB01", catalogEditionAbbr: "HEB01", rarity: "C", proposedBySource: false },
        ],
        resolvedProductId: null,
        classification: "multi_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hSD01-018:570": {
        compositeKey: "8:en:hSD01-018:570",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hSD01-018", manageId: "570" },
        rarity: "P",
        art: { ref: "hPR/EN_hSD01-018_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [{ productId: 664998, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: true }],
        resolvedProductId: 664998,
        classification: "unique_promo_group",
        basePrinting: {
          status: "verified_multi_edition_base",
          verified: true,
          basis: "sole_en_base_printing_for_card_number",
          candidateManageIds: ["19"],
          candidateProductIds: [646608, 718896],
        },
      },
      // Synthetic 3WACT entries
      "8:en:hBP01-048:1489": {
        compositeKey: "8:en:hBP01-048:1489",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP01-048", manageId: "1489" },
        rarity: "C",
        art: { ref: "hBP06/EN_hBP01-048_C03.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699246, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "C", proposedBySource: true }],
        resolvedProductId: 699246,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP01-048:280": {
        compositeKey: "8:en:hBP01-048:280",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP01-048", manageId: "280" },
        rarity: "P",
        art: { ref: "hPR/EN_hBP01-048_P.webp" },
        possibleEditions: ["hPR"],
        candidateProducts: [{ productId: 647308, editionCode: "hPR", catalogEditionAbbr: "hOCGP", rarity: "P", proposedBySource: true }],
        resolvedProductId: 647308,
        classification: "unique_promo_group",
        basePrinting: { status: "ambiguous_multiple_base", verified: false, candidateManageIds: ["76", "1489"], candidateProductIds: [645668, 699246] },
      },
      "8:en:hBP06-024:1490": {
        compositeKey: "8:en:hBP06-024:1490",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-024", manageId: "1490" },
        rarity: "C",
        art: { ref: "hBP06/EN_hBP06-024_C.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699245, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "C", proposedBySource: true }],
        resolvedProductId: 699245,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP06-026:1491": {
        compositeKey: "8:en:hBP06-026:1491",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-026", manageId: "1491" },
        rarity: "U",
        art: { ref: "hBP06/EN_hBP06-026_U.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699251, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "U", proposedBySource: true }],
        resolvedProductId: 699251,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP06-027:1492": {
        compositeKey: "8:en:hBP06-027:1492",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-027", manageId: "1492" },
        rarity: "RR",
        art: { ref: "hBP06/EN_hBP06-027_RR.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699252, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "RR", proposedBySource: true }],
        resolvedProductId: 699252,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP06-028:1493": {
        compositeKey: "8:en:hBP06-028:1493",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP06-028", manageId: "1493" },
        rarity: "R",
        art: { ref: "hBP06/EN_hBP06-028_R.webp" },
        possibleEditions: ["hBP06"],
        candidateProducts: [{ productId: 699253, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "R", proposedBySource: true }],
        resolvedProductId: 699253,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP07-101:2301": {
        compositeKey: "8:en:hBP07-101:2301",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP07-101", manageId: "2301" },
        rarity: "U",
        art: { ref: "hBP07/EN_hBP07-101_U.webp" },
        possibleEditions: ["hBP07"],
        candidateProducts: [{ productId: 733239, editionCode: "hBP07", catalogEditionAbbr: "hBP07e", rarity: "U", proposedBySource: true }],
        resolvedProductId: 733239,
        classification: "unique_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
      "8:en:hBP07-101:2302": {
        compositeKey: "8:en:hBP07-101:2302",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP07-101", manageId: "2302" },
        rarity: "S",
        art: { ref: "hBP07/EN_hBP07-101_S.webp" },
        possibleEditions: ["hBP07"],
        candidateProducts: [{ productId: 733240, editionCode: "hBP07", catalogEditionAbbr: "hBP07e", rarity: "S", proposedBySource: true }],
        resolvedProductId: 733240,
        classification: "unique_edition",
        basePrinting: {
          status: "unique_base_for_card_number",
          verified: true,
          basis: "sole_en_base_printing_for_card_number",
          candidateManageIds: ["2301"],
          candidateProductIds: [733239],
        },
      },
      "8:en:hY02-001:24": {
        compositeKey: "8:en:hY02-001:24",
        key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hY02-001", manageId: "24" },
        rarity: "C",
        art: { ref: "COMMON/EN_hY02-001_C.webp" },
        possibleEditions: ["hYS01"],
        candidateProducts: [{ productId: 646622, editionCode: "hYS01", catalogEditionAbbr: "S01E", rarity: "C", proposedBySource: true }],
        resolvedProductId: null,
        classification: "multi_edition",
        basePrinting: { status: "already_base", verified: true, candidateManageIds: [], candidateProductIds: [] },
      },
    },
  };
}

function make3WactSyntheticControl() {
  // Matches docs/revisiones/HOCG-006B-worker-revision-01.md: 1 Oshi, 50 Main (17 C, 13 U, 6 RR, 4 R, 5 S, 5 P), 20 Green Cheer.
  return normalizeRecipe(
    {
      title: "Synthetic Control 3WACT",
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: [
        { card_number: "hBP01-048", manage_id: 1489, rare: "C", img: "hBP06/EN_hBP01-048_C03.webp", num: 7 },
        { card_number: "hBP05-074", manage_id: 1231, rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 3 },
        { card_number: "hBP06-024", manage_id: 1490, rare: "C", img: "hBP06/EN_hBP06-024_C.webp", num: 7 },
        { card_number: "hBP06-026", manage_id: 1491, rare: "U", img: "hBP06/EN_hBP06-026_U.webp", num: 13 },
        { card_number: "hBP06-027", manage_id: 1492, rare: "RR", img: "hBP06/EN_hBP06-027_RR.webp", num: 6 },
        { card_number: "hBP06-028", manage_id: 1493, rare: "R", img: "hBP06/EN_hBP06-028_R.webp", num: 4 },
        { card_number: "hBP06-025", manage_id: 1501, rare: "S", img: "hBP06/EN_hBP06-025_S_ALT.webp", num: 4 },
        { card_number: "hBP05-074", manage_id: 1354, rare: "S", img: "hBP05/EN_hBP05-074_S.webp", num: 1 },
        { card_number: "hSD01-018", manage_id: 570, rare: "P", img: "hPR/EN_hSD01-018_P.webp", num: 3 },
        { card_number: "hBP01-048", manage_id: 280, rare: "P", img: "hPR/EN_hBP01-048_P.webp", num: 2 },
      ],
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    "3WACT"
  );
}

test("G3-1: abrir la receta sin opciones devuelve la misma asignación fiel de G2 y el control 3WACT conserva 1/50/20 con 5 S y 5 P", () => {
  const recipe = make3WactSyntheticControl();
  const index = buildFixtureIndex();
  const catalog = buildFixtureCatalog();
  const owned = new Map([[699246, 7], [690108, 3], [664998, 3], [699250, 1]]);

  const g2 = resolveDeckLogRecipe(recipe, index, catalog, owned);
  const viewDefault = buildSimplifiedDeckLogView(recipe, index, catalog, owned);

  assert.equal(viewDefault.simplifyRarities, false);
  assert.equal(viewDefault.mode, "faithful");
  assert.deepEqual(viewDefault.assignments, g2.assignments);
  assert.deepEqual(viewDefault.groupedByZoneAndProduct, g2.groupedByZoneAndProduct);
  assert.equal(viewDefault.zoneTotals.oshi.sourceQty, 1);
  assert.equal(viewDefault.zoneTotals.main.sourceQty, 50);
  assert.equal(viewDefault.zoneTotals.cheer.sourceQty, 20);

  const sCopies = viewDefault.assignments.filter((a) => a.zone === "main" && a.rarity === "S").reduce((s, a) => s + a.quantity, 0);
  const pCopies = viewDefault.assignments.filter((a) => a.zone === "main" && a.rarity === "P").reduce((s, a) => s + a.quantity, 0);
  assert.equal(sCopies, 5);
  assert.equal(pCopies, 5);
  assert.deepEqual(viewDefault.changes, []);
});

test("G3-2: carta S con base C confirmada y cambio de ilustración propone C solo al activar y marca revisión de arte", () => {
  const recipe = make3WactSyntheticControl();
  const index = buildFixtureIndex();
  const catalog = buildFixtureCatalog();
  const owned = new Map([[699249, 4], [646608, 2], [718896, 1]]);

  const faithful = buildSimplifiedDeckLogView(recipe, index, catalog, owned, { simplifyRarities: false });
  assert.equal(faithful.changes.length, 0);

  const simplified = buildSimplifiedDeckLogView(recipe, index, catalog, owned, { simplifyRarities: true });
  // hBP06-025 S (1501 -> 699250) becomes 1500 C -> 699249 (alt art review),
  // hSD01-018 P (570 -> 664998) becomes multi-edition base 19 C (646608 + 718896, 2+1 covered).
  assert.equal(simplified.changes.length, 2);

  const irohaChange = simplified.changes.find((c) => c.cardNumber === "hBP06-025");
  assert.ok(irohaChange);
  assert.equal(irohaChange.before.rare, "S");
  assert.deepEqual(irohaChange.before.productIds, [699250]);
  assert.equal(irohaChange.after.rare, "C");
  assert.deepEqual(irohaChange.after.productIds, [699249]);
  assert.equal(irohaChange.artChanged, true);
  assert.equal(irohaChange.requiresArtReview, true);

  // Sub PC 570 P -> multi-edition verified base 19 C distributed via G2 (2 from 646608 + 1 from 718896)
  const subPcChange = simplified.changes.find((c) => c.cardNumber === "hSD01-018");
  assert.ok(subPcChange);
  assert.equal(subPcChange.after.rare, "C");
  assert.deepEqual(subPcChange.after.productIds, [646608, 718896]);
  assert.equal(subPcChange.after.coveredQty, 3);
  assert.equal(subPcChange.after.missingQty, 0);
  assert.equal(subPcChange.artChanged, true);
});

test("G3-3: promo exclusiva, dos artes base sin verificación (hBP05-074) y línea pendiente conservan su original con motivo", () => {
  const recipe = normalizeRecipe(
    {
      title: "Ambiguous & Pending",
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: [
        { card_number: "hPR-002", manage_id: 900, rare: "P", img: "hPR/EN_hPR-002_P.webp", num: 2 },
        { card_number: "hBP05-074", manage_id: 1354, rare: "S", img: "hBP05/EN_hBP05-074_S.webp", num: 2 },
        { card_number: "hBP05-074", manage_id: 1950, rare: "P", img: "hPR/EN_hBP05-074_P.webp", num: 1 },
      ],
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    "G3THREE"
  );

  const view = buildSimplifiedDeckLogView(recipe, buildFixtureIndex(), buildFixtureCatalog(), new Map([[690108, 4]]), {
    simplifyRarities: true,
  });

  assert.equal(view.changes.length, 0);
  assert.equal(view.keptOriginal.length, 3);
  assert.equal(view.keptOriginal[0].reason, "exclusive_promo_without_base");
  assert.equal(view.keptOriginal[1].reason, "ambiguous_or_unverified_base_arts");
  assert.equal(view.keptOriginal[2].reason, "unresolved_in_faithful_mode");

  // Pending promo line stays pending and S line stays on 690109 without silent replacement by 690108
  assert.equal(view.lineResolutions[1].allocations[0].productId, 665001);
  assert.equal(view.lineResolutions[2].allocations[0].productId, 690109);
  assert.equal(view.lineResolutions[3].status, "pending");
});

test("G3-4: dos variantes convergen en 4 copias de una base con 2 propias y conservan totales por número y avisos HOCG-009", () => {
  const recipe = normalizeRecipe(
    {
      title: "Convergence & HOCG-009",
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: [
        // 2x hBP06-025 C + 2x hBP06-025 S -> converge onto 4x 699249 (2 owned -> 2 covered, 2 missing)
        { card_number: "hBP06-025", manage_id: 1500, rare: "C", img: "hBP06/EN_hBP06-025_C.webp", num: 2 },
        { card_number: "hBP06-025", manage_id: 1501, rare: "S", img: "hBP06/EN_hBP06-025_S_ALT.webp", num: 2 },
        // 1x ASMR Microphone U + 1x ASMR Microphone S -> both become U (699249 doesn't touch it), total hBP07-101 remains 2
        { card_number: "hBP07-101", manage_id: 2301, rare: "U", img: "hBP07/EN_hBP07-101_U.webp", num: 1 },
        { card_number: "hBP07-101", manage_id: 2302, rare: "S", img: "hBP07/EN_hBP07-101_S.webp", num: 1 },
      ],
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    "CONV1"
  );

  const owned = new Map([[699249, 2]]);
  const views = evaluateDeckLogViews(recipe, buildFixtureIndex(), buildFixtureCatalog(), owned);

  assert.equal(views.comparison.zoneAndNumberPreserved, true);
  assert.equal(views.simplified.lineResolutions[1].coveredQty, 2);
  assert.equal(views.simplified.lineResolutions[1].missingQty, 0);
  assert.equal(views.simplified.lineResolutions[2].coveredQty, 0);
  assert.equal(views.simplified.lineResolutions[2].missingQty, 2);

  const groupedBase = views.simplified.groupedByZoneAndProduct.find((g) => g.productId === 699249);
  assert.equal(groupedBase.quantity, 4);
  assert.equal(groupedBase.coveredQty, 2);
  assert.equal(groupedBase.missingQty, 2);
  assert.deepEqual(groupedBase.sourceLineIndices, [1, 2]);

  // HOCG-009 excess remains identical before and after simplification
  const asDeck = (view) => ({
    oshiProductId: view.groupedByZoneAndProduct.find((g) => g.zone === "oshi")?.productId,
    oshiCard: view.groupedByZoneAndProduct.find((g) => g.zone === "oshi")?.card,
    cards: view.groupedByZoneAndProduct
      .filter((g) => g.zone !== "oshi")
      .map((g) => ({ ...g.card, zone: g.zone, productId: g.productId, cardNumber: g.cardNumber, quantity: g.quantity })),
  });
  const restBefore = evaluateEnRestrictions(asDeck(views.faithful));
  const restAfter = evaluateDeckRules(asDeck(views.simplified)).enRestrictions;
  assert.deepEqual(restAfter, restBefore);
  assert.deepEqual(restAfter.excesses, [
    { cardNumber: "hBP07-101", name: "ASMR Microphone", max: 1, quantity: 2 },
  ]);
});

test("G3-5: activar, desactivar y repetir tres veces restaura exactamente el resultado fiel sin mutar argumentos", () => {
  const recipe = make3WactSyntheticControl();
  const index = buildFixtureIndex();
  const catalog = buildFixtureCatalog();
  const owned = new Map([[699249, 2], [699250, 2], [646608, 3], [664998, 2]]);

  const snapRecipe = structuredClone(recipe);
  const snapIndex = structuredClone(index);
  const snapCatalog = structuredClone(catalog);

  const baseline = buildSimplifiedDeckLogView(recipe, index, catalog, owned, { simplifyRarities: false });
  for (let round = 0; round < 3; round += 1) {
    const on = buildSimplifiedDeckLogView(recipe, index, catalog, owned, { simplifyRarities: true });
    const off = buildSimplifiedDeckLogView(recipe, index, catalog, owned, { simplifyRarities: false });
    assert.notEqual(on.mode, off.mode);
    assert.deepEqual(off, baseline);
  }

  assert.deepEqual(recipe, snapRecipe);
  assert.deepEqual(index, snapIndex);
  assert.deepEqual(catalog, snapCatalog);
});

test("G3-6: paridad entre catálogos local y cloud simulados con misma entrada y cuando falta la base", () => {
  const recipe = make3WactSyntheticControl();
  const index = buildFixtureIndex();
  const owned = new Map([[699249, 4], [718896, 3]]);

  // Same active items in two independent arrays -> 100% identical outputs
  const localCat = buildFixtureCatalog({ includeBase699249: true, include646608: true });
  const cloudCatEqual = structuredClone(localCat);
  const resA = evaluateDeckLogViews(recipe, index, localCat, owned);
  const resB = evaluateDeckLogViews(recipe, index, cloudCatEqual, owned);
  assert.deepEqual(resA, resB);

  // Cloud catalog missing base 699249 (hBP06-025 C): keeps 699250 S untouched and explains why
  const cloudMissingBase = buildFixtureCatalog({ includeBase699249: false, include646608: false });
  const resMissing = evaluateDeckLogViews(recipe, index, cloudMissingBase, owned);

  const keptIroha = resMissing.keptOriginal.find((k) => k.cardNumber === "hBP06-025");
  assert.ok(keptIroha);
  assert.equal(keptIroha.reason, "verified_base_unavailable_in_active_catalog");

  // Meanwhile Sub PC 570 P still simplifies via multi-edition base fallback 718896 (HEB01) even when 646608 (SD01E) is absent!
  const subChange = resMissing.changes.find((c) => c.cardNumber === "hSD01-018");
  assert.ok(subChange);
  assert.deepEqual(subChange.after.productIds, [718896]);
  assert.equal(subChange.after.coveredQty, 3);

  // Also sanity-check against real local cards_cleaned.json slice without network/Firebase
  const realCatalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "resources", "cards_cleaned.json"), "utf-8"));
  const smallRecipe = normalizeRecipe(
    {
      title: "Real Slice",
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: [{ card_number: "hSD01-018", manage_id: 570, rare: "P", img: "hPR/EN_hSD01-018_P.webp", num: 2 }],
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    "REAL3"
  );
  const realView = buildSimplifiedDeckLogView(smallRecipe, index, realCatalog, { 646608: 2 }, { simplifyRarities: true });
  assert.equal(realView.changes.length, 1);
  assert.deepEqual(realView.changes[0].after.productIds, [646608]);
});

test("G6: 3WACT, equivalencias documentadas, inventario y arte ambiguo", () => {
  const data = name => JSON.parse(fs.readFileSync(path.join(repoRoot, "static/data", name + ".json")));
  const index = data("decklog_en_index");
  const catalog = data("cards_cleaned");
  // Control reducido a identificadores y cantidades públicas.
  const lines = [[1386,1],[79,2],[1411,3],[840,1],[1489,7],[78,3],[1408,4],[1410,1],
    [1412,4],[838,4],[255,1],[490,1],[786,1],[1504,1],[1507,4],[958,3],[251,2],
    [1231,3],[570,3],[1682,2],[24,20]].map(([id, quantity]) => {
    const e = index.entries[index.byManageId[id][0]];
    return { zone: id === 1386 ? "oshi" : id === 24 ? "cheer" : "main", quantity,
      manage_id: String(id), cardNumber: e.key.cardNumber, rare: e.rarity, img: e.art.ref.replace(".webp", ".png") };
  });
  const recipe = { title: "Control", code: "3WACT", gameTitleId: 8, region: "en", lines };
  const run = (stock = [], cards = catalog) => evaluateDeckLogViews(recipe, index, cards, new Map(stock));
  const { faithful, simplified, changes, keptOriginal, comparison } = run();
  assert.deepEqual(changes.map(c => c.after.manage_id), ["135","377","667","19","845"]);
  assert.equal(comparison.changedCopiesCount, 8);
  assert.equal(comparison.zoneAndNumberPreserved, true);
  assert.equal(keptOriginal[0].manage_id, "251");
  for (const [view, expected] of [[faithful,[5,5]], [simplified,[2,0]]]) {
    const sum = (zone, rare) => view.sourceLines.filter(l => l.zone === zone && (!rare || l.rare === rare))
      .reduce((n,l) => n + l.quantity, 0);
    assert.deepEqual(["oshi","main","cheer"].map(z => sum(z)), [1,50,20]);
    assert.deepEqual(["S","P"].map(r => sum("main",r)), expected);
  }
  for (const stock of [[[718896,3]], [[646608,1],[718896,2]]]) {
    for (const cards of [catalog, [...catalog].reverse()]) {
      const sub = run(stock, cards).simplified.lineResolutions[18];
      assert.equal(sub.missingQty, 0);
      assert.deepEqual(sub.allocations.map(a => [a.productId,a.quantity]), stock);
    }
  }
  const base = index.entries[index.byManageId[19][0]];
  base.key.region = "jp";
  assert.equal(run().simplified.sourceLines[18].manage_id, "570");
  base.key.region = "en";
  base.candidateProducts[0].editionCode = "hSD01";
  assert.equal(run().simplified.sourceLines[18].manage_id, "570");
});
