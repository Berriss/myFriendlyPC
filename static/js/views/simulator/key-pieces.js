/**
 * Módulo puro de Piezas Clave para el Simulador v2:
 * - Agrupa cartas únicas del Main Deck por número de carta (sin duplicar rarezas)
 * - Detecta subtipos de Soporte presentes en el mazo (Tool, Fan, Mascot, Event, etc. + LIMITED)
 * - Calcula sensibilidad −1 / Actual / +1 copia (hipergeométrico exacto o Monte Carlo cacheado)
 *
 * Importa exclusivamente `./engine.js` (sin DOM).
 */

import {
  normalizeCardNumber,
  getSupportSubtype,
  isSimLimitedCard,
  cardMatchesKeyTarget,
  hypergeomAtLeastOne,
  analyzeDeckProbabilities,
} from "./engine.js";

export { cardMatchesKeyTarget };

const SUBTYPE_LABELS = new Map([
  ["Tool", "Soportes Tool"],
  ["Fan", "Soportes Fan"],
  ["Mascot", "Soportes Mascot"],
  ["Event", "Soportes Event"],
  ["Item", "Soportes Item"],
  ["Staff", "Soportes Staff"],
]);

const CATEGORY_ORDER = new Map([
  ["debut", 1],
  ["first", 2],
  ["second", 3],
  ["limited", 4],
  ["support", 5],
]);

/**
 * Devuelve la etiqueta de nivel oficial para Holomems (Debut, 1st, 1st Buzz, 2nd, Spot),
 * o "" si la carta no es una Holomem.
 */
export function getHolomemLevelLabel(card) {
  if (!card) return "";
  const cardType = String(card.cardType || "").trim();
  if (cardType !== "Holomem" && cardType !== "Buzz Holomem") return "";
  const rawBloom = String(card.bloomLevel || "").trim();
  const lower = rawBloom.toLowerCase();
  if (cardType === "Buzz Holomem") {
    if (lower === "1st" || !rawBloom) return "1st Buzz";
    return `${rawBloom} Buzz`;
  }
  if (lower === "debut") return "Debut";
  if (lower === "1st") return "1st";
  if (lower === "2nd") return "2nd";
  if (lower === "spot") return "Spot";
  return rawBloom;
}

/**
 * Construye el catálogo de piezas elegibles del Main Deck sin duplicar impresiones/rarezas.
 */
export function buildEligibleKeyPieces(expandedCards = []) {
  const cardMap = new Map();
  const subtypeCounts = new Map();
  let limitedCount = 0;

  for (const c of expandedCards) {
    const code = normalizeCardNumber(c.cardNumber) || `PID-${c.productId || 0}`;
    const existing = cardMap.get(code);
    if (existing) {
      existing.copies += 1;
      if (!existing.imageUrl && c.imageUrl) existing.imageUrl = c.imageUrl;
      if (c.isUnlimitedDebut) existing.isUnlimitedDebut = true;
    } else {
      const baseName = String(c.name || code).replace(/\s*\([^)]*\)/g, "").trim();
      const levelLabel = getHolomemLevelLabel(c);
      cardMap.set(code, {
        id: `card:${code}`,
        kind: "card",
        cardNumber: code,
        baseName,
        levelLabel,
        label: levelLabel ? `${baseName} (${levelLabel})` : baseName,
        fullName: String(c.name || code),
        category: c.category || "support",
        bloomLevel: c.bloomLevel || "",
        cardType: c.cardType || "",
        subtype: getSupportSubtype(c),
        imageUrl: c.imageUrl || "",
        isUnlimitedDebut: Boolean(c.isUnlimitedDebut),
        copies: 1,
      });
    }

    if (String(c.cardType || "").trim() === "Support") {
      if (isSimLimitedCard(c)) limitedCount += 1;
      const sub = getSupportSubtype(c);
      if (sub) {
        subtypeCounts.set(sub, (subtypeCounts.get(sub) || 0) + 1);
      }
    }
  }

  const cards = Array.from(cardMap.values()).sort((a, b) => {
    const ca = CATEGORY_ORDER.get(a.category) || 9;
    const cb = CATEGORY_ORDER.get(b.category) || 9;
    if (ca !== cb) return ca - cb;
    if (b.copies !== a.copies) return b.copies - a.copies;
    return a.label.localeCompare(b.label, "es");
  });

  const groups = [];
  if (limitedCount > 0) {
    groups.push({
      id: "limited",
      kind: "limited",
      label: "Cualquier Soporte LIMITED",
      shortLabel: "Soporte LIMITED",
      copies: limitedCount,
    });
  }
  for (const [sub, copies] of Array.from(subtypeCounts.entries()).sort((a, b) => b[1] - a[1])) {
    groups.push({
      id: `subtype:${sub}`,
      kind: "subtype",
      subtype: sub,
      label: SUBTYPE_LABELS.get(sub) || `Soportes ${sub}`,
      shortLabel: sub,
      copies,
    });
  }

  return { cards, groups };
}

/**
 * Reconstruye un arreglo expandido ajustado en -1 o +1 copia de `target`,
 * manteniendo el tamaño del mazo (`N`) mediante reemplazo con una carta neutra.
 */
function buildAdjustedExpandedDeck(expandedCards, target, delta) {
  if (delta === 0) return expandedCards;
  const list = expandedCards.map((c) => ({ ...c }));

  if (delta < 0) {
    const removeIdx = list.findIndex((c) => cardMatchesKeyTarget(c, target));
    if (removeIdx < 0) return list;
    list[removeIdx] = {
      uid: `filler-neutral-${removeIdx}`,
      productId: 0,
      name: "Carta neutra",
      cardNumber: "__FILLER__",
      normalizedCardNumber: "__FILLER__",
      cardType: "Support",
      bloomLevel: "",
      subtype: "",
      tagsList: [],
      category: "support",
      isSpot: false,
      hasSearchOrDraw: false,
      isDebutPc: false,
      isLimitedEngine: false,
      isUnlimitedDebut: false,
      lineageKeys: [],
      effectSpec: null,
    };
    return list;
  }

  // delta > 0: clonamos una muestra del target sobre la primera carta neutra / no-target
  const sample = list.find((c) => cardMatchesKeyTarget(c, target));
  if (!sample) return list;

  // Preferir reemplazar una carta de soporte sin motor o holomem no coincidente para preservar el resto
  let replaceIdx = list.findIndex(
    (c) => !cardMatchesKeyTarget(c, target) && !c.effectSpec && c.category === "support"
  );
  if (replaceIdx < 0) {
    replaceIdx = list.findIndex((c) => !cardMatchesKeyTarget(c, target));
  }
  if (replaceIdx < 0) return list;

  list[replaceIdx] = {
    ...sample,
    uid: `${sample.uid}-plus-${replaceIdx}`,
  };
  return list;
}

const sensitivityCache = new Map();

export function clearKeyPieceSensitivityCache() {
  sensitivityCache.clear();
}

/**
 * Calcula la sensibilidad −1 / Actual / +1 copia para una Pieza Clave en Apertura, T1, T2 y T3.
 */
export function computeKeyPieceSensitivity(
  expandedCards,
  target,
  {
    simMode = "natural",
    turnOrder = "first",
    currentAnalysis = null,
    deckSignature = "",
  } = {}
) {
  const N = expandedCards.length;
  const matching = expandedCards.filter((c) => cardMatchesKeyTarget(c, target));
  const currentCopies = matching.length;
  const isUnlimited = matching.some((c) => c.isUnlimitedDebut);
  const canAddPlusOne =
    target.kind !== "card" ? currentCopies < N : isUnlimited || currentCopies < 4;

  const resolvedMode = simMode === "engine" ? "engine" : "natural";
  const resolvedOrder = turnOrder === "second" ? "second" : "first";
  const cacheKey = `${deckSignature}|${N}|${resolvedMode}|${resolvedOrder}|${target.id}|${currentCopies}`;
  if (sensitivityCache.has(cacheKey)) {
    return sensitivityCache.get(cacheKey);
  }

  const evalVariant = (delta) => {
    const copies = Math.max(0, Math.min(N, currentCopies + delta));
    if (delta < 0 && currentCopies <= 0) {
      return { delta, copies: 0, disabled: true, reason: "0 copias", pctByTurn: [0, 0, 0, 0] };
    }
    if (delta > 0 && !canAddPlusOne) {
      return {
        delta,
        copies: currentCopies,
        disabled: true,
        reason: "Máx. 4 copias",
        pctByTurn: null,
      };
    }

    if (delta === 0 && currentAnalysis?.keyResults) {
      const existing = currentAnalysis.keyResults.find((r) => r.id === target.id);
      if (existing) {
        return {
          delta: 0,
          copies: currentCopies,
          disabled: false,
          pctByTurn: [...existing.pctByTurn],
        };
      }
    }

    if (resolvedMode === "natural") {
      return {
        delta,
        copies,
        disabled: false,
        pctByTurn: [
          hypergeomAtLeastOne(N, copies, Math.min(N, 7)),
          hypergeomAtLeastOne(N, copies, Math.min(N, 8)),
          hypergeomAtLeastOne(N, copies, Math.min(N, 9)),
          hypergeomAtLeastOne(N, copies, Math.min(N, 10)),
        ],
      };
    }

    const adjustedDeck = buildAdjustedExpandedDeck(expandedCards, target, delta);
    const res = analyzeDeckProbabilities(adjustedDeck, {
      iterations: 3000,
      turnOrder: resolvedOrder,
      simMode: "engine",
      keyTargets: [target],
    });
    const entry = res.keyResults?.[0];
    return {
      delta,
      copies,
      disabled: false,
      pctByTurn: entry ? [...entry.pctByTurn] : [0, 0, 0, 0],
    };
  };

  const result = {
    targetId: target.id,
    currentCopies,
    rows: [evalVariant(-1), evalVariant(0), evalVariant(1)],
  };

  if (sensitivityCache.size > 120) {
    sensitivityCache.clear();
  }
  sensitivityCache.set(cacheKey, result);
  return result;
}
