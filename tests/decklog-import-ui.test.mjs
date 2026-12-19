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

const {
  parseDeckLogEnInput,
  normalizeBackendPayloadToRecipe,
  parsePastedNormalizedRecipeJson,
  buildStudioDraftFromResolvedView,
  formatDeckLogReasonLabel,
} = await import("../static/js/views/decks/decklog-import-ui.js");
const { buildSimplifiedDeckLogView } = await import("../static/js/views/decks/decklog-simplify.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

test("G4-5: parseDeckLogEnInput acepta códigos/URLs EN y rechaza JP o dominios ajenos", () => {
  assert.deepEqual(parseDeckLogEnInput("3WACT"), { code: "3WACT", region: "en" });
  assert.deepEqual(parseDeckLogEnInput("  https://decklog-en.bushiroad.com/view/3WACT  "), {
    code: "3WACT",
    region: "en",
  });

  assert.throws(() => parseDeckLogEnInput(""), /Ingresa un código/i);
  assert.throws(
    () => parseDeckLogEnInput("https://decklog.bushiroad.com/view/6ADJR"),
    /decklog-en\.bushiroad\.com|JP/i
  );
  assert.throws(
    () => parseDeckLogEnInput("https://decklog-en.bushiroad.com/ja/view/3WACT"),
    /decklog-en\.bushiroad\.com|JP/i
  );
  assert.throws(
    () => parseDeckLogEnInput("https://decklog-en.bushiroad.com/jp/view/3WACT"),
    /decklog-en\.bushiroad\.com|JP/i
  );
  assert.throws(
    () => parseDeckLogEnInput("https://evil.example/view/3WACT"),
    /Dominio no compatible/i
  );
});

test("G4-2/G4-5: normalizeBackendPayloadToRecipe y parsePastedNormalizedRecipeJson validan y normalizan líneas", () => {
  const recipe = normalizeBackendPayloadToRecipe(
    {
      title: "Iroha Control",
      code: "3WACT",
      region: "en",
      gameTitleId: 8,
      lines: [
        { zone: "oshi", cardNumber: "hBP06-003", quantity: 1, manage_id: 1449, rare: "OSR", img: "hBP06/EN_hBP06-003_OSR.webp" },
        { zone: "main", card_number: "hSD01-018", quantity: 2, manage_id: "570", rare: "P", img: "hPR/EN_hSD01-018_P.webp" },
      ],
    },
    "FALLBACK"
  );

  assert.equal(recipe.title, "Iroha Control");
  assert.equal(recipe.code, "3WACT");
  assert.equal(recipe.gameTitleId, 8);
  assert.equal(recipe.lines[0].manage_id, "1449");
  assert.equal(recipe.lines[1].cardNumber, "hSD01-018");

  assert.throws(
    () => normalizeBackendPayloadToRecipe({ region: "jp", gameTitleId: 8, lines: [] }),
    /Región no soportada/i
  );
  assert.throws(
    () => normalizeBackendPayloadToRecipe({ region: "en", gameTitleId: 99, lines: [] }),
    /gameTitleId/i
  );
  assert.throws(() => parsePastedNormalizedRecipeJson("{"), /JSON inválido/i);

  const pasted = parsePastedNormalizedRecipeJson(JSON.stringify(recipe));
  assert.equal(pasted.lines.length, 2);
});

test("G4-3: formatDeckLogReasonLabel traduce razones técnicas al español", () => {
  assert.match(formatDeckLogReasonLabel("multi_edition"), /varias ediciones/i);
  assert.match(formatDeckLogReasonLabel("exclusive_promo_without_base"), /Promo exclusiva/i);
  assert.match(formatDeckLogReasonLabel("verified_base_unavailable_in_active_catalog"), /ausente/i);
  assert.equal(formatDeckLogReasonLabel("custom_tag"), "Requiere revisión manual");
});

test("G4-3/G4-4: flujo real con decklog_en_index.json y cards_cleaned.json genera borrador fiel y simplificado para Studio", () => {
  const index = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "static", "data", "decklog_en_index.json"), "utf-8")
  );
  const realCatalog = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "resources", "cards_cleaned.json"), "utf-8")
  );

  const recipe = parsePastedNormalizedRecipeJson(
    JSON.stringify({
      title: "Prueba Deck Log EN",
      code: "3WACT",
      region: "en",
      gameTitleId: 8,
      lines: [
        { zone: "oshi", cardNumber: "hBP06-003", quantity: 1, manage_id: "1386", rare: "OSR", img: "hBP06/EN_hBP06-003_OSR01.webp" },
        { zone: "main", cardNumber: "hSD01-018", quantity: 2, manage_id: "570", rare: "P", img: "hPR/EN_hSD01-018_P.webp" },
        { zone: "main", cardNumber: "hBP06-025", quantity: 2, manage_id: "1550", rare: "S", img: "hBP06/EN_hBP06-025_S01.webp" },
        { zone: "cheer", cardNumber: "hY02-001", quantity: 20, manage_id: "1837", rare: "S", img: "hEB01/EN_hY02-001_S.webp" },
      ],
    })
  );

  // Owned: 646608 = hSD01-018 C (base), 699318 = hBP06-025 U (base)
  const owned = new Map([
    [646608, 2],
    [699318, 2],
  ]);

  const faithfulView = buildSimplifiedDeckLogView(recipe, index, realCatalog, owned, {
    simplifyRarities: false,
  });
  const faithfulDraft = buildStudioDraftFromResolvedView(faithfulView);
  assert.equal(faithfulDraft.name, "Prueba Deck Log EN");
  assert.equal(faithfulDraft.oshiCard.cardNumber, "hBP06-003");
  assert.equal(faithfulDraft.cards.length, 3);
  assert.equal(faithfulDraft.unresolvedCodes.length, 0);

  const simplifiedView = buildSimplifiedDeckLogView(recipe, index, realCatalog, owned, {
    simplifyRarities: true,
  });
  assert.equal(simplifiedView.changes.length, 3);
  assert.equal(simplifiedView.changes[1].cardNumber, "hBP06-025");
  assert.equal(simplifiedView.keptOriginal.length, 0);
  const simplifiedDraft = buildStudioDraftFromResolvedView(simplifiedView);
  const simplifiedProductIds = new Set(simplifiedDraft.cards.map((c) => c.productId));
  assert.ok(simplifiedProductIds.has(699318));
  assert.ok(simplifiedProductIds.has(646608));
  assert.ok(simplifiedProductIds.has(646622));
});

test("HOCG-010: comparación por número, transiciones separadas y cobertura real", async () => {
  const { renderDeckLogSummary } = await import("../static/js/views/decks/decklog-summary.js");
  const row = { cardNumber: "hSD01-018", sourceIndex: 0, quantity: 1, before: { rare: "P" },
    after: { rare: "C" }, artChanged: true };
  const original = { coveredQty: 2, missingQty: 0, pendingQty: 1 };
  const view = {
    faithful: { zoneTotals: { total: original }, groupedByZoneAndProduct: [
      { sourceLineIndices: [0], card: { name: "<img>" + "L".repeat(220) } },
    ] },
    zoneTotals: { total: { ...original, coveredQty: 0, missingQty: 2 } },
    comparison: { changedCopiesCount: 2 }, simplifyRarities: true,
    changes: [row, { ...row, before: { rare: "S" } }], keptOriginal: [],
  };
  const summary = () => renderDeckLogSummary(view, formatDeckLogReasonLabel);
  assert.match(summary().balance, /2 copias más.*Propias 2 → 0.*Faltantes 0 → 2.*Pendientes 1/);
  assert.match(summary().html, /1 carta · 2 copias/);
  assert.match(summary().html, /Promo → Común/);
  assert.match(summary().html, /Especial → Común/);
  assert.match(summary().html, /&lt;img&gt;/);
  assert.doesNotMatch(summary().html, /<img>/);
  view.zoneTotals.total = original;
  assert.match(summary().balance, /Mismos faltantes/);
  view.faithful.zoneTotals.total = { coveredQty: 0, missingQty: 2 };
  assert.match(summary().balance, /2 copias menos/);
  view.simplifyRarities = false;
  assert.match(summary().forecast, /2 copias/);
  assert.equal(summary().html, "");
  view.simplifyRarities = true;
  view.changes = [];
  view.comparison.changedCopiesCount = 0;
  assert.match(summary().forecast, /No hay versiones base/);
  assert.equal(summary().html, "");
});
