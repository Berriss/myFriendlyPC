import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRecipe } from "../pilots/decklog-worker/normalize.mjs";

const SYNTHETIC_INDEX = {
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
      candidateProducts: [{ productId: 699235, editionCode: "hBP06", catalogEditionAbbr: "HBP06E", rarity: "OSR", proposedBySource: true }],
      resolvedProductId: 699235,
      classification: "unique_edition",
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
    },
    "8:en:hBP05-074:1702": {
      compositeKey: "8:en:hBP05-074:1702",
      key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hBP05-074", manageId: "1702" },
      rarity: "C",
      art: { ref: "hSD12/EN_hBP05-074_C_02.webp" },
      possibleEditions: ["hSD12", "hSD13"],
      candidateProducts: [
        { productId: 707388, editionCode: "hSD12", catalogEditionAbbr: "SD012E", rarity: "C", proposedBySource: true },
        { productId: 707411, editionCode: "hSD13", catalogEditionAbbr: "SD013E", rarity: "C", proposedBySource: false },
      ],
      resolvedProductId: null,
      classification: "multi_edition",
    },
    "8:en:hY02-001:24": {
      compositeKey: "8:en:hY02-001:24",
      key: { game: "hololive_ocg", gameTitleId: 8, region: "en", cardNumber: "hY02-001", manageId: "24" },
      rarity: "C",
      art: { ref: "COMMON/EN_hY02-001_C.webp" },
      possibleEditions: ["hSD01", "hBP01", "hYS01", "hBP02", "hSD06", "hBP03", "hSD15"],
      candidateProducts: [{ productId: 646622, editionCode: "hYS01", catalogEditionAbbr: "S01E", rarity: "C", proposedBySource: true }],
      resolvedProductId: null,
      classification: "multi_edition",
    },
  },
};

test("El contrato de clave compuesta del índice G1 coincide exactamente con normalizeRecipe del Worker", () => {
  const recipe = normalizeRecipe(
    {
      title: "G1 Contract Check",
      game_title_id: 8,
      p_list: [{ card_number: "hBP06-003", manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp", num: 1 }],
      list: [
        { card_number: "hBP05-074", manage_id: "1231", rare: "C", img: "hBP05/EN_hBP05-074_C.webp", num: 2 },
        { card_number: "hBP05-074", manage_id: 1702, rare: "C", img: "hSD12/EN_hBP05-074_C_02.webp", num: 2 },
      ],
      sub_list: [{ card_number: "hY02-001", manage_id: 24, rare: "C", img: "COMMON/EN_hY02-001_C.webp", num: 20 }],
    },
    "SYNTH1"
  );

  for (const line of recipe.lines) {
    const compositeKey = `${recipe.gameTitleId}:${recipe.region}:${line.cardNumber}:${line.manage_id}`;
    const entry = SYNTHETIC_INDEX.entries[compositeKey];
    assert.ok(entry, `Expected index entry for ${compositeKey}`);
    assert.equal(entry.rarity, line.rare);
    assert.equal(entry.art.ref, line.img);
  }
});
