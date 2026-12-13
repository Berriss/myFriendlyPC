/**
 * Motor puro de probabilidades (hipergeométrico + Monte Carlo Natural y Con Motor)
 * y máquina de estados interactiva del Simulador (resolución de Soportes, Usadas/En mesa,
 * Ir 1° / Ir 2°, Piezas Clave y Deshacer) para hololive OCG.
 *
 * Regla de nomenclatura: holomems, Debut, 1st y 2nd en género femenino; usar siempre "hacer Bloom".
 */

import {
  normalizeCardNumber,
  parseCardTags,
  hasCardTag,
  getSupportSubtype,
  isSimLimitedCard,
  isUnlimitedDebutCard,
  hasSearchOrDrawEffect,
  isNonLimitedDebutPc,
  isLimitedSearchOrDraw,
  getHolomemLineageKeys,
  classifySupportEffect,
  matchesBucketFilter,
  isCardEligibleForSpec,
  findAvailableBucketForCard,
  checkSupportPlayable,
} from "./effects.js";

export {
  normalizeCardNumber,
  parseCardTags,
  hasCardTag,
  getSupportSubtype,
  isSimLimitedCard,
  isUnlimitedDebutCard,
  hasSearchOrDrawEffect,
  isNonLimitedDebutPc,
  isLimitedSearchOrDraw,
  getHolomemLineageKeys,
  classifySupportEffect,
};

export const DEFAULT_CURVE_PROFILE = Object.freeze({
  openingSize: 7,
  maxTurns: 3,
  officialMulliganRule: true,
});

const MAX_UNDO_STEPS = 25;

/**
 * Devuelve true si la carta pertenece al Main Deck jugable en el simulador.
 */
export function isMainDeckSimCard(card) {
  if (!card) return false;
  const zone = String(card.zone || "").trim().toLowerCase();
  if (zone === "oshi" || zone === "cheer") return false;
  const cardType = String(card.cardType || "").trim();
  const itemCat = String(card.itemCategory || "").trim().toLowerCase();
  if (
    cardType === "Oshi Holomem" ||
    cardType === "Cheer" ||
    cardType === "Sealed" ||
    itemCat === "sealed"
  ) {
    return false;
  }
  return true;
}

/**
 * Clasifica una carta del Main Deck en una de las 5 categorías visuales mutuamente excluyentes.
 */
export function classifySimCard(card) {
  const cardType = String(card?.cardType || "").trim();
  const bloomLevel = String(card?.bloomLevel || "").trim();
  if ((cardType === "Holomem" || cardType === "Buzz Holomem") && bloomLevel === "Debut") {
    return "debut";
  }
  if (
    (cardType === "Buzz Holomem" || (cardType === "Holomem" && bloomLevel === "1st")) &&
    bloomLevel !== "Debut"
  ) {
    return "first";
  }
  if (cardType === "Holomem" && bloomLevel === "2nd") {
    return "second";
  }
  if (isSimLimitedCard(card)) {
    return "limited";
  }
  return "support";
}

/**
 * Expande las copias del Main Deck en un arreglo plano de instancias individuales simulables.
 */
export function expandMainDeckCards(deckOrCards) {
  const rawList = Array.isArray(deckOrCards)
    ? deckOrCards
    : Array.isArray(deckOrCards?.cards)
      ? deckOrCards.cards
      : [];

  const expanded = [];
  let seq = 0;

  for (const item of rawList) {
    if (!isMainDeckSimCard(item)) continue;
    const qty = Math.max(0, Math.floor(Number(item.quantity ?? 1) || 0));
    if (qty <= 0) continue;

    const category = classifySimCard(item);
    const bloomLevel = String(item.bloomLevel || "").trim();
    const isSpot = bloomLevel.toLowerCase() === "spot";
    const hasSearchOrDraw = hasSearchOrDrawEffect(item);
    const isDebutPc = isNonLimitedDebutPc(item);
    const isLimitedEngine = isLimitedSearchOrDraw(item);
    const isUnlimitedDebut = isUnlimitedDebutCard(item);
    const subtype = getSupportSubtype(item);
    const tagsList = parseCardTags(item);
    const lineageKeys = getHolomemLineageKeys(item);
    const effectSpec = classifySupportEffect(item);
    const normCode = normalizeCardNumber(item.cardNumber);

    for (let i = 0; i < qty; i++) {
      seq += 1;
      expanded.push({
        uid: `${Number(item.productId || 0)}-${seq}`,
        productId: Number(item.productId || 0),
        name: String(item.name || item.cardNumber || "Carta"),
        cardNumber: String(item.cardNumber || ""),
        normalizedCardNumber: normCode,
        cardType: String(item.cardType || ""),
        bloomLevel,
        color: String(item.color || ""),
        rarity: String(item.rarity || ""),
        subtype,
        tags: item.tags || "",
        tagsList,
        specialRules: String(item.specialRules || ""),
        imageUrl: String(item.imageUrl || ""),
        effectText: String(item.effectText || ""),
        category,
        isSpot,
        hasSearchOrDraw,
        isDebutPc,
        isLimitedEngine,
        isUnlimitedDebut,
        lineageKeys,
        effectSpec,
      });
    }
  }

  return expanded;
}

/**
 * Calcula los totales del Main Deck por las 5 categorías visuales.
 */
export function computeDeckCategoryTotals(expandedCards = []) {
  const totals = {
    total: expandedCards.length,
    debut: 0,
    first: 0,
    second: 0,
    support: 0,
    limited: 0,
    debutPc: 0,
    limitedEngine: 0,
  };
  for (const c of expandedCards) {
    if (c.category === "debut") totals.debut += 1;
    else if (c.category === "first") totals.first += 1;
    else if (c.category === "second") totals.second += 1;
    else if (c.category === "limited") totals.limited += 1;
    else totals.support += 1;
    if (c.isDebutPc) totals.debutPc += 1;
    if (c.isLimitedEngine) totals.limitedEngine += 1;
  }
  return totals;
}

/**
 * Probabilidad hipergeométrica exacta P(X >= 1) de sacar al menos 1 éxito en `draws` sin reemplazo.
 */
export function hypergeomAtLeastOne(populationSize, successCount, draws) {
  const N = Math.max(0, Math.floor(populationSize));
  const K = Math.max(0, Math.min(N, Math.floor(successCount)));
  const n = Math.max(0, Math.min(N, Math.floor(draws)));
  if (N === 0 || K === 0 || n === 0) return 0;
  if (n > N - K) return 100;

  let probZero = 1;
  for (let i = 0; i < n; i++) {
    probZero *= (N - K - i) / (N - i);
  }
  return Math.max(0, Math.min(100, (1 - probZero) * 100));
}

function shuffleInPlace(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function drawPrefixIndices(work, count, rng) {
  const len = work.length;
  const k = Math.min(count, len);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (len - i));
    const tmp = work[i];
    work[i] = work[j];
    work[j] = tmp;
  }
}

/**
 * Comprueba si una carta expandida coincide con un target de Pieza Clave.
 */
export function cardMatchesKeyTarget(card, target) {
  if (!card || !target) return false;
  if (target.kind === "card") {
    return (
      normalizeCardNumber(card.cardNumber) === normalizeCardNumber(target.cardNumber)
    );
  }
  if (target.kind === "subtype") {
    return (
      String(card.cardType || "").trim() === "Support" &&
      getSupportSubtype(card) === String(target.subtype || "").trim()
    );
  }
  if (target.kind === "limited") {
    return isSimLimitedCard(card);
  }
  return false;
}

/**
 * Evalúa una línea de tiempo simulada `{ openingCards, turn1Card, turn2Card, turn3Card }`
 * comprobando Debut en T0/T1, conexión 1st del mismo personaje en T2 y conexión 2nd en T3.
 */
export function evaluateSimulatedTimeline(timeline, _profile = DEFAULT_CURVE_PROFILE) {
  const opening = Array.isArray(timeline?.openingCards) ? timeline.openingCards : [];
  const t1Cards = timeline?.turn1Card ? [...opening, timeline.turn1Card] : opening;
  const t2Cards = timeline?.turn2Card ? [...t1Cards, timeline.turn2Card] : t1Cards;
  const t3Cards = timeline?.turn3Card ? [...t2Cards, timeline.turn3Card] : t2Cards;

  const evalTurn = (turnIdx) => {
    const cardsThroughTurn =
      turnIdx === 0 ? opening : turnIdx === 1 ? t1Cards : turnIdx === 2 ? t2Cards : t3Cards;
    const debutLimit = turnIdx === 0 ? opening : t1Cards;
    const firstLimit = turnIdx === 0 ? opening : turnIdx === 1 ? t1Cards : t2Cards;

    let hasDebut = false;
    let hasLimited = false;
    const debutSet = new Set();
    const firstThroughTurnSet = new Set();
    const firstByT2Set = new Set();
    const secondSet = new Set();

    for (const c of debutLimit) {
      if (c.category === "debut") {
        hasDebut = true;
        for (const k of c.lineageKeys || []) debutSet.add(k);
      }
    }
    for (const c of firstLimit) {
      if (c.category === "first") {
        for (const k of c.lineageKeys || []) firstByT2Set.add(k);
      }
    }
    for (const c of cardsThroughTurn) {
      if (c.category === "limited") hasLimited = true;
      if (c.category === "debut") hasDebut = true;
      if (c.category === "first") {
        for (const k of c.lineageKeys || []) firstThroughTurnSet.add(k);
      }
      if (c.category === "second") {
        for (const k of c.lineageKeys || []) secondSet.add(k);
      }
    }

    let has1stLine = false;
    let has2ndLine = false;
    for (const key of debutSet) {
      if (firstThroughTurnSet.has(key)) {
        has1stLine = true;
      }
      if (firstByT2Set.has(key) && secondSet.has(key)) {
        has2ndLine = true;
      }
    }

    return { hasDebut, has1stLine, has2ndLine, hasLimited };
  };

  const t0 = evalTurn(0);
  const t1 = evalTurn(1);
  const t2 = evalTurn(2);
  const t3 = evalTurn(3);

  return {
    t0,
    t1,
    t2,
    t3,
    connect1stByT2: t2.has1stLine,
    connect2ndByT3: t3.has2ndLine,
    t1HasLimited: t1.hasLimited,
  };
}

function getEngineLimitedPriority(spec) {
  if (!spec || !spec.limited) return 0;
  if (spec.pattern === "look_top" && spec.drawCount >= 2) return 100; // SorAZ Celebration
  if (spec.pattern === "draw" && spec.drawCount >= 3) return 92; // Nodoka / STAR START
  if (spec.pattern === "search_deck") return 86; // Amazing PC, Favorite PC, Lui, IDENTIFY, Promise
  if (spec.pattern === "draw" && spec.dieRoll) return 82; // Mikkorone 24
  if (spec.pattern === "look_top") return 74; // Super PC / Work PC / Named / Tag top-4
  if (spec.pattern === "draw") return 66; // Draw 2
  if (spec.pattern === "shuffle_draw") return 55; // Manager-chan / Borderline Evil Robot
  return 0;
}

/**
 * Ejecuta el análisis híbrido (hipergeométrico exacto + Monte Carlo Natural / Con Motor)
 * sobre las cartas del Main Deck, considerando Ir 1° / Ir 2°, Mulligan recomendado y Piezas Clave.
 */
export function analyzeDeckProbabilities(
  cardsInput,
  {
    iterations,
    turnOrder = "first",
    simMode = "natural",
    mulliganCardNumbers = [],
    keyTargets = [],
    profile = DEFAULT_CURVE_PROFILE,
    rng = Math.random,
  } = {}
) {
  const resolvedMode = simMode === "engine" ? "engine" : "natural";
  const resolvedOrder = turnOrder === "second" ? "second" : "first";
  const resolvedIterations =
    iterations != null ? iterations : resolvedMode === "engine" ? 10000 : 15000;

  const expanded =
    Array.isArray(cardsInput) && (cardsInput.length === 0 || "category" in cardsInput[0])
      ? cardsInput
      : expandMainDeckCards(cardsInput);

  const totals = computeDeckCategoryTotals(expanded);
  const N = totals.total;
  const openN = Math.min(profile.openingSize || 7, N);

  const avgDebutOpening = N > 0 ? (openN * totals.debut) / N : 0;
  const avgLimitedOpening = N > 0 ? (openN * totals.limited) / N : 0;
  const avgLimitedEngineOpening = N > 0 ? (openN * totals.limitedEngine) / N : 0;
  const openingHasDebutPct = hypergeomAtLeastOne(N, totals.debut, openN);
  const openingHasLimitedPct = hypergeomAtLeastOne(N, totals.limited, openN);
  const openingHasLimitedEnginePct = hypergeomAtLeastOne(N, totals.limitedEngine, openN);

  const mulliganSet = new Set(
    (mulliganCardNumbers || []).map((c) => normalizeCardNumber(c)).filter(Boolean)
  );
  const activeKeyTargets = Array.isArray(keyTargets) ? keyTargets.slice(0, 3) : [];
  const K_count = activeKeyTargets.length;

  const emptyTurnTable = [0, 1, 2, 3].map((turn) => ({
    turn,
    label: turn === 0 ? `Apertura (${openN})` : `Turno ${turn} (${Math.min(N, openN + turn)})`,
    handCount: Math.min(N, openN + turn),
    debutPct: 0,
    twoDebutsPct: 0,
    debutPcPct: 0,
    stableStagePct: 0,
    limitedEnginePct: 0,
    strongKeepPct: 0,
    line1stPct: 0,
    line2ndPct: 0,
    limitedPct: 0,
    mulliganPct: 0,
  }));

  const emptyKeyResults = activeKeyTargets.map((target) => ({
    id: target.id,
    label: target.label,
    kind: target.kind,
    deckCopies: expanded.filter((c) => cardMatchesKeyTarget(c, target)).length,
    pctByTurn: [0, 0, 0, 0],
  }));

  if (N < 7 || resolvedIterations <= 0) {
    return {
      turnOrder: resolvedOrder,
      simMode: resolvedMode,
      totals,
      iterations: 0,
      avgDebutOpening,
      openingHasDebutPct,
      avgLimitedOpening,
      openingHasLimitedPct,
      avgLimitedEngineOpening,
      openingHasLimitedEnginePct,
      forcedPenalty6OrLessPct: 0,
      connect1stByT2Pct: 0,
      connect2ndByT3Pct: 0,
      t1HasLimitedPct: 0,
      t1HasLimitedEnginePct: 0,
      stableOpeningPct: 0,
      strongOpeningPct: 0,
      mulliganTargetsCount: mulliganSet.size,
      openingHasMulliganPct: 0,
      turnTable: emptyTurnTable,
      keyResults: emptyKeyResults,
    };
  }

  // Pre-codificación entera para Monte Carlo ultra rápido
  const lineageIdMap = new Map();
  let nextLineageId = 0;
  const catCode = new Uint8Array(N); // 0=other, 1=debut, 2=first, 3=second, 4=limited
  const isDebutPcArr = new Uint8Array(N);
  const isLimEngArr = new Uint8Array(N);
  const isMulliganArr = new Uint8Array(N);
  const keyMaskArr = new Uint8Array(N);
  const lin1 = new Int16Array(N);
  const lin2 = new Int16Array(N);

  const keyCopyCounts = new Array(K_count).fill(0);
  const specsByCard = new Array(N).fill(null);

  for (let i = 0; i < N; i++) {
    const c = expanded[i];
    catCode[i] =
      c.category === "debut"
        ? 1
        : c.category === "first"
          ? 2
          : c.category === "second"
            ? 3
            : c.category === "limited"
              ? 4
              : 0;
    isDebutPcArr[i] = c.isDebutPc ? 1 : 0;
    isLimEngArr[i] = c.isLimitedEngine ? 1 : 0;
    isMulliganArr[i] = mulliganSet.size > 0 && mulliganSet.has(c.normalizedCardNumber) ? 1 : 0;

    let kMask = 0;
    for (let k = 0; k < K_count; k++) {
      if (cardMatchesKeyTarget(c, activeKeyTargets[k])) {
        kMask |= 1 << k;
        keyCopyCounts[k] += 1;
      }
    }
    keyMaskArr[i] = kMask;

    const keys = c.lineageKeys || [];
    const getLid = (k) => {
      let id = lineageIdMap.get(k);
      if (id === undefined) {
        id = nextLineageId++;
        lineageIdMap.set(k, id);
      }
      return id;
    };
    lin1[i] = keys.length >= 1 ? getLid(keys[0]) : -1;
    lin2[i] = keys.length >= 2 ? getLid(keys[1]) : -1;
    specsByCard[i] = c.effectSpec || null;
  }

  // Pre-computar máscaras de buckets en O(1) para modo "engine"
  const compiledSpecs = new Array(N).fill(null);
  if (resolvedMode === "engine") {
    const specCache = new Map();
    for (let i = 0; i < N; i++) {
      const spec = specsByCard[i];
      if (!spec) continue;
      const cacheKey = expanded[i].normalizedCardNumber || expanded[i].name;
      if (specCache.has(cacheKey)) {
        compiledSpecs[i] = specCache.get(cacheKey);
        continue;
      }
      const compiledBuckets = (spec.buckets || []).map((bucket) => {
        const mask = new Uint8Array(N);
        for (let j = 0; j < N; j++) {
          const checkFilter = bucket.filter?.pairSameNameWithBucket
            ? { ...bucket.filter, pairSameNameWithBucket: undefined }
            : bucket.filter;
          if (matchesBucketFilter(expanded[j], checkFilter, {})) {
            mask[j] = 1;
          }
        }
        return {
          ...bucket,
          mask,
        };
      });
      const compiled = {
        ...spec,
        priority: getEngineLimitedPriority(spec),
        compiledBuckets,
      };
      specCache.set(cacheKey, compiled);
      compiledSpecs[i] = compiled;
    }
  }

  const L = Math.max(1, nextLineageId);
  const linDebutTurn = new Int8Array(L);
  const linFirstTurn = new Int8Array(L);
  const linSecondTurn = new Int8Array(L);
  const keyFirstTurn = new Int8Array(Math.max(1, K_count));
  const work = new Int16Array(N);
  for (let i = 0; i < N; i++) work[i] = i;

  const deckHasDebut = totals.debut > 0;
  const maxTurns = profile.maxTurns || 3;

  let forced6Count = 0;
  const debutHits = [0, 0, 0, 0];
  const twoDebutsHits = [0, 0, 0, 0];
  const debutPcHits = [0, 0, 0, 0];
  const stableStageHits = [0, 0, 0, 0];
  const limEngHits = [0, 0, 0, 0];
  const strongKeepHits = [0, 0, 0, 0];
  const line1stHits = [0, 0, 0, 0];
  const line2ndHits = [0, 0, 0, 0];
  const limitedHits = [0, 0, 0, 0];
  const mulliganHits = [0, 0, 0, 0];
  const keyTurnHits = Array.from({ length: K_count }, () => [0, 0, 0, 0]);

  const handList = [];
  const deckList = [];

  for (let iter = 0; iter < resolvedIterations; iter++) {
    // 1. Reparto inicial de 7 cartas
    drawPrefixIndices(work, openN, rng);
    let handLen = openN;
    let hasDebut = false;
    for (let i = 0; i < handLen; i++) {
      if (catCode[work[i]] === 1) {
        hasDebut = true;
        break;
      }
    }

    // 2. Regla oficial de Mulligan (1° libre a 7, luego forzado 6, 5, 4... si siguen 0 Debut)
    if (profile.officialMulliganRule && deckHasDebut && !hasDebut) {
      drawPrefixIndices(work, openN, rng);
      for (let i = 0; i < openN; i++) {
        if (catCode[work[i]] === 1) {
          hasDebut = true;
          break;
        }
      }
      if (!hasDebut) {
        forced6Count += 1;
        while (!hasDebut && handLen > 1) {
          handLen -= 1;
          drawPrefixIndices(work, handLen, rng);
          for (let i = 0; i < handLen; i++) {
            if (catCode[work[i]] === 1) {
              hasDebut = true;
              break;
            }
          }
        }
      }
    }

    linDebutTurn.fill(9);
    linFirstTurn.fill(9);
    linSecondTurn.fill(9);
    keyFirstTurn.fill(9);

    let firstDebutTurn = 9;
    let secondDebutTurn = 9;
    let debutSeenCount = 0;
    let firstDebutPcTurn = 9;
    let firstLimEngTurn = 9;
    let firstLimitedTurn = 9;
    let firstMulliganTurn = 9;

    const recordCardAtTurn = (cardIdx, turn) => {
      const cat = catCode[cardIdx];
      if (cat === 1) {
        debutSeenCount += 1;
        if (turn < firstDebutTurn) firstDebutTurn = turn;
        if (debutSeenCount === 2 && turn < secondDebutTurn) secondDebutTurn = turn;
        const a = lin1[cardIdx];
        if (a >= 0 && turn < linDebutTurn[a]) linDebutTurn[a] = turn;
        const b = lin2[cardIdx];
        if (b >= 0 && turn < linDebutTurn[b]) linDebutTurn[b] = turn;
      } else if (cat === 2) {
        const a = lin1[cardIdx];
        if (a >= 0 && turn < linFirstTurn[a]) linFirstTurn[a] = turn;
        const b = lin2[cardIdx];
        if (b >= 0 && turn < linFirstTurn[b]) linFirstTurn[b] = turn;
      } else if (cat === 3) {
        const a = lin1[cardIdx];
        if (a >= 0 && turn < linSecondTurn[a]) linSecondTurn[a] = turn;
        const b = lin2[cardIdx];
        if (b >= 0 && turn < linSecondTurn[b]) linSecondTurn[b] = turn;
      } else if (cat === 4) {
        if (turn < firstLimitedTurn) firstLimitedTurn = turn;
      }

      if (isDebutPcArr[cardIdx] === 1 && turn < firstDebutPcTurn) {
        firstDebutPcTurn = turn;
      }
      if (isLimEngArr[cardIdx] === 1 && turn < firstLimEngTurn) {
        firstLimEngTurn = turn;
      }
      if (isMulliganArr[cardIdx] === 1 && turn < firstMulliganTurn) {
        firstMulliganTurn = turn;
      }
      const km = keyMaskArr[cardIdx];
      if (km !== 0) {
        for (let k = 0; k < K_count; k++) {
          if ((km & (1 << k)) !== 0 && turn < keyFirstTurn[k]) {
            keyFirstTurn[k] = turn;
          }
        }
      }
    };

    const recordTurnSummary = (t) => {
      if (firstDebutTurn <= t) debutHits[t] += 1;
      if (firstLimitedTurn <= t) limitedHits[t] += 1;
      if (firstMulliganTurn <= t) mulliganHits[t] += 1;

      const hasTwoDebut = secondDebutTurn <= t;
      const hasPc = firstDebutPcTurn <= t;
      const hasStable = hasTwoDebut || (firstDebutTurn <= t && hasPc);
      const hasLimEng = firstLimEngTurn <= t;

      if (hasTwoDebut) twoDebutsHits[t] += 1;
      if (hasPc) debutPcHits[t] += 1;
      if (hasStable) stableStageHits[t] += 1;
      if (hasLimEng) limEngHits[t] += 1;
      if (hasStable && hasLimEng) strongKeepHits[t] += 1;

      for (let k = 0; k < K_count; k++) {
        if (keyFirstTurn[k] <= t) keyTurnHits[k][t] += 1;
      }

      const debutLimit = t === 0 ? 0 : 1;
      const firstLimit = t <= 2 ? t : 2;
      let ok1st = false;
      let ok2nd = false;
      for (let p = 0; p < nextLineageId; p++) {
        if (linDebutTurn[p] <= debutLimit && linFirstTurn[p] <= t) {
          ok1st = true;
          if (linFirstTurn[p] <= firstLimit && linSecondTurn[p] <= t) {
            ok2nd = true;
            break;
          }
        }
      }
      if (ok1st) line1stHits[t] += 1;
      if (ok2nd) line2ndHits[t] += 1;
    };

    if (resolvedMode === "natural") {
      const availableTurns = Math.min(maxTurns, N - handLen);
      for (let t = 1; t <= availableTurns; t++) {
        const idx = handLen + t - 1;
        const swap = idx + Math.floor(rng() * (N - idx));
        const tmp = work[idx];
        work[idx] = work[swap];
        work[swap] = tmp;
      }
      const totalCardsDrawn = handLen + availableTurns;
      for (let i = 0; i < totalCardsDrawn; i++) {
        const turn = i < handLen ? 0 : i - handLen + 1;
        recordCardAtTurn(work[i], turn);
      }
      for (let t = 0; t <= 3; t++) {
        recordTurnSummary(t);
      }
    } else {
      // Modo "Con motor (Soporte)"
      handList.length = 0;
      deckList.length = 0;
      for (let i = 0; i < handLen; i++) {
        handList.push(work[i]);
        recordCardAtTurn(work[i], 0);
      }
      for (let i = handLen; i < N; i++) {
        deckList.push(work[i]);
      }
      shuffleInPlace(deckList, rng);
      recordTurnSummary(0);

      const pickPriorityScore = (cardIdx) => {
        let score = 10;
        if (keyMaskArr[cardIdx] !== 0) {
          for (let k = 0; k < K_count; k++) {
            if ((keyMaskArr[cardIdx] & (1 << k)) !== 0 && keyFirstTurn[k] === 9) {
              score += 50;
            }
          }
        }
        const cat = catCode[cardIdx];
        const a = lin1[cardIdx];
        const b = lin2[cardIdx];
        if (cat === 3 && ((a >= 0 && linDebutTurn[a] <= 1) || (b >= 0 && linDebutTurn[b] <= 1))) {
          score += 36;
        } else if (
          cat === 2 &&
          ((a >= 0 && linDebutTurn[a] <= 1 && linFirstTurn[a] === 9) ||
            (b >= 0 && linDebutTurn[b] <= 1 && linFirstTurn[b] === 9))
        ) {
          score += 34;
        } else if (cat === 1) {
          score += a >= 0 && linFirstTurn[a] < 9 ? 28 : 20;
        } else if (cat === 4) {
          score += 18;
        }
        return score;
      };

      const returnLeastValuableFromHandToBottom = (count) => {
        for (let r = 0; r < count && handList.length > 0; r++) {
          let worstPos = 0;
          let worstScore = 999;
          for (let h = 0; h < handList.length; h++) {
            const cIdx = handList[h];
            let keepScore = pickPriorityScore(cIdx);
            if (isLimEngArr[cIdx] === 1) keepScore += 25;
            if (keepScore < worstScore) {
              worstScore = keepScore;
              worstPos = h;
            }
          }
          const [removed] = handList.splice(worstPos, 1);
          deckList.push(removed);
        }
      };

      const resolveSpecInEngine = (spec, turn) => {
        if (spec.pattern === "draw") {
          const draws = Math.min(spec.drawCount || 0, deckList.length);
          for (let d = 0; d < draws; d++) {
            const cIdx = deckList.shift();
            handList.push(cIdx);
            recordCardAtTurn(cIdx, turn);
          }
          if (spec.dieRoll) {
            const die = 1 + Math.floor(rng() * 6);
            if ((die === 3 || die === 5 || die === 6) && deckList.length > 0) {
              let bestPos = -1;
              let bestScore = -1;
              for (let j = 0; j < deckList.length; j++) {
                if (catCode[deckList[j]] === 1) {
                  const s = pickPriorityScore(deckList[j]);
                  if (s > bestScore) {
                    bestScore = s;
                    bestPos = j;
                  }
                }
              }
              if (bestPos >= 0) {
                const [found] = deckList.splice(bestPos, 1);
                handList.push(found);
                recordCardAtTurn(found, turn);
              }
              shuffleInPlace(deckList, rng);
            } else if ((die === 2 || die === 4) && deckList.length > 0) {
              const extra = deckList.shift();
              handList.push(extra);
              recordCardAtTurn(extra, turn);
            }
          } else if (spec.returnToBottomCount > 0) {
            returnLeastValuableFromHandToBottom(spec.returnToBottomCount);
          }
          return;
        }

        if (spec.pattern === "shuffle_draw") {
          // Las Holomems Debut/1st ya bajadas/útiles se mantienen en mesa en lin*Turn; devolvemos el resto de la mano al mazo
          while (handList.length > 0) {
            deckList.push(handList.pop());
          }
          shuffleInPlace(deckList, rng);
          const draws = Math.min(spec.drawCount || 5, deckList.length);
          for (let d = 0; d < draws; d++) {
            const cIdx = deckList.shift();
            handList.push(cIdx);
            recordCardAtTurn(cIdx, turn);
          }
          return;
        }

        if (spec.pattern === "look_top") {
          if (spec.drawCount > 0) {
            const preDraws = Math.min(spec.drawCount, deckList.length);
            for (let d = 0; d < preDraws; d++) {
              const cIdx = deckList.shift();
              handList.push(cIdx);
              recordCardAtTurn(cIdx, turn);
            }
          }
          const lookN = Math.min(spec.lookCount || 4, deckList.length);
          if (lookN <= 0) return;
          const top = deckList.splice(0, lookN);
          const taken = new Set();
          let totalTaken = 0;
          const totalMax = spec.totalPickMax || lookN;
          for (const bucket of spec.compiledBuckets || []) {
            let bucketTaken = 0;
            const bMax = bucket.max ?? lookN;
            // Ordenar índices de top por prioridad para elegir mejor carta disponible
            const ranked = top
              .map((cIdx, pos) => ({ cIdx, pos, score: pickPriorityScore(cIdx) }))
              .sort((x, y) => y.score - x.score);
            for (const entry of ranked) {
              if (bucketTaken >= bMax || totalTaken >= totalMax) break;
              if (taken.has(entry.pos)) continue;
              if (bucket.mask[entry.cIdx] === 1) {
                taken.add(entry.pos);
                bucketTaken += 1;
                totalTaken += 1;
                handList.push(entry.cIdx);
                recordCardAtTurn(entry.cIdx, turn);
              }
            }
          }
          for (let pos = 0; pos < top.length; pos++) {
            if (!taken.has(pos)) {
              deckList.push(top[pos]);
            }
          }
          return;
        }

        if (spec.pattern === "search_deck") {
          let totalTaken = 0;
          const totalMax = spec.totalPickMax || 1;
          let pickedDebutLineage = -1;

          for (const bucket of spec.compiledBuckets || []) {
            let bucketTaken = 0;
            const bMax = bucket.max ?? 1;
            while (bucketTaken < bMax && totalTaken < totalMax) {
              let bestPos = -1;
              let bestScore = -1;
              for (let j = 0; j < deckList.length; j++) {
                const cIdx = deckList[j];
                if (bucket.mask[cIdx] !== 1) continue;
                if (bucket.filter?.pairSameNameWithBucket && pickedDebutLineage >= 0) {
                  if (lin1[cIdx] !== pickedDebutLineage && lin2[cIdx] !== pickedDebutLineage) {
                    continue;
                  }
                } else if (bucket.filter?.pairSameNameWithBucket && pickedDebutLineage < 0) {
                  continue;
                }
                const sc = pickPriorityScore(cIdx);
                if (sc > bestScore) {
                  bestScore = sc;
                  bestPos = j;
                }
              }
              if (bestPos < 0) break;
              const [found] = deckList.splice(bestPos, 1);
              if (bucket.id === "debut" && lin1[found] >= 0) {
                pickedDebutLineage = lin1[found];
              }
              bucketTaken += 1;
              totalTaken += 1;
              if (spec.dest !== "stage") {
                handList.push(found);
              }
              recordCardAtTurn(found, turn);
            }
          }
          shuffleInPlace(deckList, rng);
          if (spec.returnToBottomOnTwo && totalTaken >= 2 && handList.length > 0) {
            returnLeastValuableFromHandToBottom(1);
          }
        }
      };

      const runNonLimitedPass = (turn) => {
        for (let guard = 0; guard < 6; guard++) {
          let playedAny = false;
          for (let h = 0; h < handList.length; h++) {
            const cIdx = handList[h];
            if (catCode[cIdx] === 4) continue;
            const spec = compiledSpecs[cIdx];
            if (!spec || spec.limited) continue;
            handList.splice(h, 1);
            resolveSpecInEngine(spec, turn);
            playedAny = true;
            break;
          }
          if (!playedAny) break;
        }
      };

      const hasCurrentCurveFor2nd = () => {
        for (let p = 0; p < nextLineageId; p++) {
          if (linDebutTurn[p] <= 1 && linFirstTurn[p] <= 2 && linSecondTurn[p] < 9) {
            return true;
          }
        }
        return false;
      };

      for (let t = 1; t <= maxTurns; t++) {
        if (deckList.length > 0) {
          const drawn = deckList.shift();
          handList.push(drawn);
          recordCardAtTurn(drawn, t);
        }

        // 1. Soportes no limitados (PCs, Sub PC, etc.)
        runNonLimitedPass(t);

        // 2. Máximo 1 LIMITED por turno (bloqueado en Turno 1 si vamos 1°)
        const canPlayLimited = !(resolvedOrder === "first" && t === 1);
        if (canPlayLimited) {
          let bestPos = -1;
          let bestPriority = -1;
          for (let h = 0; h < handList.length; h++) {
            const cIdx = handList[h];
            if (catCode[cIdx] !== 4) continue;
            const spec = compiledSpecs[cIdx];
            if (!spec) continue;
            if (spec.requireOtherHandCard && handList.length < 2) continue;
            if (spec.pattern === "shuffle_draw" && hasCurrentCurveFor2nd()) continue;
            if (spec.priority > bestPriority) {
              bestPriority = spec.priority;
              bestPos = h;
            }
          }
          if (bestPos >= 0) {
            const limitedIdx = handList[bestPos];
            const spec = compiledSpecs[limitedIdx];
            handList.splice(bestPos, 1);
            resolveSpecInEngine(spec, t);
            // Segundo pase de no-limitados si robamos un PC / Sub PC con la LIMITED
            runNonLimitedPass(t);
          }
        }

        recordTurnSummary(t);
      }
    }
  }

  const pct = (hits) => (hits / resolvedIterations) * 100;
  const turnTable = [0, 1, 2, 3].map((turn) => ({
    turn,
    label:
      turn === 0
        ? `Apertura (${openN})`
        : `Turno ${turn} (${Math.min(N, openN + turn)})`,
    handCount: Math.min(N, openN + turn),
    debutPct: pct(debutHits[turn]),
    twoDebutsPct: pct(twoDebutsHits[turn]),
    debutPcPct: pct(debutPcHits[turn]),
    stableStagePct: pct(stableStageHits[turn]),
    limitedEnginePct: pct(limEngHits[turn]),
    strongKeepPct: pct(strongKeepHits[turn]),
    line1stPct: pct(line1stHits[turn]),
    line2ndPct: pct(line2ndHits[turn]),
    limitedPct: pct(limitedHits[turn]),
    mulliganPct: pct(mulliganHits[turn]),
  }));

  const keyResults = activeKeyTargets.map((target, idx) => ({
    id: target.id,
    label: target.label,
    kind: target.kind,
    deckCopies: keyCopyCounts[idx] || 0,
    pctByTurn: [
      pct(keyTurnHits[idx][0]),
      pct(keyTurnHits[idx][1]),
      pct(keyTurnHits[idx][2]),
      pct(keyTurnHits[idx][3]),
    ],
  }));

  return {
    turnOrder: resolvedOrder,
    simMode: resolvedMode,
    totals,
    iterations: resolvedIterations,
    avgDebutOpening,
    openingHasDebutPct,
    avgLimitedOpening,
    openingHasLimitedPct,
    avgLimitedEngineOpening,
    openingHasLimitedEnginePct,
    forcedPenalty6OrLessPct: pct(forced6Count),
    connect1stByT2Pct: turnTable[2].line1stPct,
    connect2ndByT3Pct: turnTable[3].line2ndPct,
    t1HasLimitedPct: turnTable[1].limitedPct,
    t1HasLimitedEnginePct: turnTable[1].limitedEnginePct,
    stableOpeningPct: turnTable[0].stableStagePct,
    strongOpeningPct: turnTable[0].strongKeepPct,
    mulliganTargetsCount: mulliganSet.size,
    openingHasMulliganPct: mulliganSet.size > 0 ? turnTable[0].mulliganPct : 0,
    turnTable,
    keyResults,
  };
}

let globalDealSeq = 0;

function dealCardsFromShuffledPool(expandedCards, handSize, rng) {
  const pool = expandedCards.map((c) => ({
    ...c,
    drawnAtTurn: 0,
    isExtraDraw: false,
    viaSupport: false,
  }));
  shuffleInPlace(pool, rng);
  const n = Math.min(handSize, pool.length);
  return {
    hand: pool.slice(0, n),
    deckRemaining: pool.slice(n),
  };
}

function countHandDebuts(hand) {
  let count = 0;
  for (const c of hand) {
    if (c.category === "debut") count += 1;
  }
  return count;
}

function clonePendingAction(pa) {
  if (!pa) return null;
  const clonedBuckets = {};
  for (const [k, arr] of Object.entries(pa.selectedByBucket || {})) {
    clonedBuckets[k] = Array.isArray(arr) ? [...arr] : [];
  }
  return {
    ...pa,
    candidates: Array.isArray(pa.candidates) ? pa.candidates.map((c) => ({ ...c })) : [],
    selectedByBucket: clonedBuckets,
    selectedUids: Array.isArray(pa.selectedUids) ? [...pa.selectedUids] : [],
  };
}

function captureUndoSnapshot(handState) {
  return {
    hand: (handState.hand || []).map((c) => ({ ...c })),
    deckRemaining: (handState.deckRemaining || []).map((c) => ({ ...c })),
    used: (handState.used || []).map((c) => ({ ...c })),
    phase: handState.phase,
    mulligansUsed: handState.mulligansUsed,
    penaltyHandSize: handState.penaltyHandSize,
    hadForcedPenalty: handState.hadForcedPenalty,
    mustMulligan: handState.mustMulligan,
    mustForcedMulligan: handState.mustForcedMulligan,
    currentTurn: handState.currentTurn,
    turnLimitedUsed: Boolean(handState.turnLimitedUsed),
    extraDrawsCount: Number(handState.extraDrawsCount || 0),
    pendingAction: clonePendingAction(handState.pendingAction),
    selectedCardUid: handState.selectedCardUid || null,
    lastAction: handState.lastAction,
    lastLog: handState.lastLog || "",
  };
}

function pushUndo(handState) {
  const prev = Array.isArray(handState.undoStack) ? handState.undoStack : [];
  const snap = captureUndoSnapshot(handState);
  return [...prev.slice(-(MAX_UNDO_STEPS - 1)), snap];
}

export function canUndoInteractive(handState) {
  return Boolean(handState?.undoStack?.length);
}

/**
 * Deshace la última acción dentro de la mano actual (hasta 25 pasos),
 * preservando banderas de sesión ya contabilizadas para no duplicar métricas.
 */
export function undoInteractiveStep(handState) {
  if (!handState?.undoStack?.length) return handState;
  const stack = [...handState.undoStack];
  const prev = stack.pop();
  return {
    ...handState,
    ...prev,
    undoStack: stack,
    countedOpeningFinal: handState.countedOpeningFinal,
    countedT2: handState.countedT2,
    countedT3: handState.countedT3,
  };
}

/**
 * Crea una nueva mano inicial de 7 cartas aplicando la detección inicial de 0 Debut.
 */
export function createInteractiveHand(expandedCards = [], rng = Math.random) {
  const pool = Array.isArray(expandedCards) ? expandedCards : [];
  const totals = computeDeckCategoryTotals(pool);
  const deckHasDebut = totals.debut > 0;
  const openSize = Math.min(DEFAULT_CURVE_PROFILE.openingSize, pool.length);
  const { hand, deckRemaining } = dealCardsFromShuffledPool(pool, openSize, rng);
  const debutCount = countHandDebuts(hand);
  const mustMulligan = deckHasDebut && debutCount === 0;

  globalDealSeq += 1;
  return {
    allCards: pool,
    totals,
    hand,
    deckRemaining,
    used: [],
    phase: "mulligan_decision",
    mulligansUsed: 0,
    penaltyHandSize: openSize,
    hadForcedPenalty: false,
    mustMulligan,
    mustForcedMulligan: false,
    currentTurn: 0,
    maxTurns: DEFAULT_CURVE_PROFILE.maxTurns,
    turnLimitedUsed: false,
    extraDrawsCount: 0,
    pendingAction: null,
    selectedCardUid: null,
    lastLog: mustMulligan
      ? "Apertura sin Debut: realiza Mulligan obligatorio."
      : "Mano inicial repartida (7 cartas).",
    undoStack: [],
    dealId: globalDealSeq,
    lastAction: "new_hand",
    countedOpeningFinal: false,
    countedT2: false,
    countedT3: false,
  };
}

/**
 * Ejecuta el Mulligan oficial de hOCG (1° libre a 7 cartas; forzado a 6, 5, 4... si siguen 0 Debut).
 */
export function applyInteractiveMulligan(handState, rng = Math.random) {
  if (!handState || handState.phase !== "mulligan_decision") return handState;
  const pool = handState.allCards || [];
  const deckHasDebut = (handState.totals?.debut || 0) > 0;

  if (handState.mulligansUsed === 0) {
    const openSize = Math.min(DEFAULT_CURVE_PROFILE.openingSize, pool.length);
    const { hand, deckRemaining } = dealCardsFromShuffledPool(pool, openSize, rng);
    const debutCount = countHandDebuts(hand);
    const stillZeroDebut = deckHasDebut && debutCount === 0;

    globalDealSeq += 1;
    return {
      ...handState,
      hand,
      deckRemaining,
      used: [],
      mulligansUsed: 1,
      penaltyHandSize: openSize,
      hadForcedPenalty: stillZeroDebut,
      mustMulligan: stillZeroDebut,
      mustForcedMulligan: stillZeroDebut,
      phase: stillZeroDebut ? "mulligan_decision" : "ready_for_turns",
      currentTurn: 0,
      turnLimitedUsed: false,
      extraDrawsCount: 0,
      pendingAction: null,
      selectedCardUid: null,
      undoStack: [],
      lastLog: stillZeroDebut
        ? "Mulligan libre sin Debut: aplica Mulligan forzado a 6 cartas."
        : "Mulligan libre resuelto (7 cartas).",
      dealId: globalDealSeq,
      lastAction: "mulligan_free",
    };
  }

  const nextSize = Math.max(1, (handState.penaltyHandSize || 7) - 1);
  const { hand, deckRemaining } = dealCardsFromShuffledPool(pool, nextSize, rng);
  const debutCount = countHandDebuts(hand);
  const stillZeroDebut = deckHasDebut && debutCount === 0 && nextSize > 1;

  globalDealSeq += 1;
  return {
    ...handState,
    hand,
    deckRemaining,
    used: [],
    mulligansUsed: handState.mulligansUsed + 1,
    penaltyHandSize: nextSize,
    hadForcedPenalty: true,
    mustMulligan: stillZeroDebut,
    mustForcedMulligan: stillZeroDebut,
    phase: stillZeroDebut ? "mulligan_decision" : "ready_for_turns",
    currentTurn: 0,
    turnLimitedUsed: false,
    extraDrawsCount: 0,
    pendingAction: null,
    selectedCardUid: null,
    undoStack: [],
    lastLog: stillZeroDebut
      ? `Mulligan forzado sin Debut (${nextSize} cartas): repite con ${Math.max(1, nextSize - 1)}.`
      : `Mulligan forzado resuelto con ${nextSize} cartas.`,
    dealId: globalDealSeq,
    lastAction: "mulligan_forced",
  };
}

/**
 * Conserva la mano de apertura (bloqueada si salió 0 Debut y el mazo sí tiene Debuts).
 */
export function keepInteractiveHand(handState) {
  if (!handState || handState.phase !== "mulligan_decision" || handState.mustMulligan) {
    return handState;
  }
  return {
    ...handState,
    undoStack: pushUndo(handState),
    phase: "turns",
    selectedCardUid: null,
    lastAction: "keep",
    lastLog: "Mano conservada. Puedes jugar cartas o avanzar al Turno 1.",
  };
}

/**
 * Roba 1 carta del Main Deck para avanzar al siguiente turno (T1 → T2 → T3).
 */
export function drawInteractiveTurn(handState) {
  if (!handState) return handState;
  if (handState.pendingAction) return handState;
  if (handState.phase === "mulligan_decision" && handState.mustMulligan) return handState;
  if (handState.currentTurn >= handState.maxTurns) return handState;
  if (!handState.deckRemaining || handState.deckRemaining.length === 0) return handState;

  const nextTurn = handState.currentTurn + 1;
  const drawn = {
    ...handState.deckRemaining[0],
    drawnAtTurn: nextTurn,
    isExtraDraw: false,
    viaSupport: false,
  };
  return {
    ...handState,
    undoStack: pushUndo(handState),
    hand: [...handState.hand, drawn],
    deckRemaining: handState.deckRemaining.slice(1),
    phase: "turns",
    currentTurn: nextTurn,
    turnLimitedUsed: false,
    selectedCardUid: null,
    lastAction: `draw_t${nextTurn}`,
    lastLog: `Turno ${nextTurn}: robaste ${drawn.name}.`,
  };
}

/**
 * Roba 1 carta adicional (+E) para simular robos manuales por Bloom, Collab, Mascot o Artes.
 */
export function drawExtraInteractiveCard(handState) {
  if (!handState) return handState;
  if (handState.pendingAction) return handState;
  if (handState.mustMulligan) return handState;
  if (!handState.deckRemaining || handState.deckRemaining.length === 0) return handState;

  const drawn = {
    ...handState.deckRemaining[0],
    drawnAtTurn: handState.currentTurn,
    isExtraDraw: true,
    viaSupport: false,
  };
  return {
    ...handState,
    undoStack: pushUndo(handState),
    hand: [...handState.hand, drawn],
    deckRemaining: handState.deckRemaining.slice(1),
    phase: handState.phase === "mulligan_decision" ? "turns" : handState.phase,
    extraDrawsCount: Number(handState.extraDrawsCount || 0) + 1,
    selectedCardUid: null,
    lastAction: "draw_extra",
    lastLog: `+1 Carta extra (${drawn.name}).`,
  };
}

/**
 * Abre una búsqueda libre sobre todo el mazo restante para simular efectos de holomems en campo.
 */
export function openExtraDeckSearch(handState) {
  if (!handState) return handState;
  if (handState.pendingAction) return handState;
  if (handState.mustMulligan) return handState;
  if (!handState.deckRemaining || handState.deckRemaining.length === 0) return handState;

  const spec = {
    pattern: "search_deck",
    limited: false,
    dest: "hand",
    shuffleAfter: true,
    totalPickMax: 1,
    isExtraSearch: true,
    shortLabel: "Buscar en todo el mazo",
    buckets: [
      {
        id: "any",
        label: "Elige 1 carta de tu mazo para añadir a la mano y barajar",
        min: 0,
        max: 1,
        filter: { kind: "any" },
      },
    ],
  };

  return {
    ...handState,
    undoStack: pushUndo(handState),
    phase: handState.phase === "mulligan_decision" ? "turns" : handState.phase,
    selectedCardUid: null,
    pendingAction: {
      type: "search_deck",
      sourceCard: { name: "Búsqueda extra (Campo)" },
      spec,
      candidates: [...handState.deckRemaining],
      selectedByBucket: { any: [] },
      message:
        "Efecto de holomem en campo: elige 1 carta cualquiera del mazo para llevarla a tu mano y barajar.",
    },
    lastAction: "open_extra_search",
    lastLog: "Buscando 1 carta extra en todo el mazo...",
  };
}

/**
 * Selecciona o deselecciona una carta en la mano actual para mostrar acciones inline.
 */
export function selectInteractiveCard(handState, uid) {
  if (!handState) return handState;
  const nextUid = handState.selectedCardUid === uid ? null : uid;
  return {
    ...handState,
    selectedCardUid: nextUid,
  };
}

/**
 * Mueve cualquier carta de la mano hacia la pila "Usadas / En mesa".
 */
export function playCardToUsedPile(handState, uid) {
  if (!handState || handState.pendingAction || handState.mustMulligan) return handState;
  const idx = (handState.hand || []).findIndex((c) => c.uid === uid);
  if (idx < 0) return handState;

  const target = handState.hand[idx];
  const nextHand = [...handState.hand.slice(0, idx), ...handState.hand.slice(idx + 1)];
  const isStageHolomem =
    target.cardType === "Holomem" || target.cardType === "Buzz Holomem";
  const usedEntry = {
    ...target,
    usedAtTurn: handState.currentTurn,
    zoneDest: isStageHolomem ? "stage" : "used",
  };

  return {
    ...handState,
    undoStack: pushUndo(handState),
    hand: nextHand,
    used: [...(handState.used || []), usedEntry],
    phase: handState.phase === "mulligan_decision" ? "turns" : handState.phase,
    selectedCardUid: null,
    lastAction: "play_to_used",
    lastLog: `${target.name} enviada a Usadas / En mesa.`,
  };
}

function initSelectedByBucket(spec) {
  const out = {};
  for (const b of spec?.buckets || []) {
    out[b.id] = [];
  }
  return out;
}

/**
 * Activa el efecto automático de robo/búsqueda/reinicio de una carta Soporte en mano.
 */
export function activateSupportFromHand(
  handState,
  uid,
  { turnOrder = "first" } = {},
  rng = Math.random
) {
  if (!handState || handState.pendingAction || handState.mustMulligan) return handState;
  const idx = (handState.hand || []).findIndex((c) => c.uid === uid);
  if (idx < 0) return handState;
  const card = handState.hand[idx];

  const playable = checkSupportPlayable(card, {
    turnOrder,
    currentTurn: handState.currentTurn,
    turnLimitedUsed: Boolean(handState.turnLimitedUsed),
    handSize: handState.hand.length,
    deckCount: (handState.deckRemaining || []).length,
  });
  if (!playable.ok) {
    return {
      ...handState,
      lastLog: playable.reason,
    };
  }

  const spec = playable.spec;
  const undoStack = pushUndo(handState);
  let nextHand = [...handState.hand.slice(0, idx), ...handState.hand.slice(idx + 1)];
  let nextDeck = [...(handState.deckRemaining || [])];
  const nextUsed = [
    ...(handState.used || []),
    { ...card, usedAtTurn: handState.currentTurn, zoneDest: "used" },
  ];
  const nextTurnLimitedUsed = Boolean(handState.turnLimitedUsed || spec.limited);
  const nextPhase = handState.phase === "mulligan_decision" ? "turns" : handState.phase;

  if (spec.pattern === "draw") {
    const drawN = Math.min(spec.drawCount || 0, nextDeck.length);
    const drawnCards = nextDeck.slice(0, drawN).map((c) => ({
      ...c,
      drawnAtTurn: handState.currentTurn,
      isExtraDraw: false,
      viaSupport: true,
    }));
    nextHand = [...nextHand, ...drawnCards];
    nextDeck = nextDeck.slice(drawN);

    if (spec.dieRoll) {
      const die = 1 + Math.floor(rng() * 6);
      if (die === 3 || die === 5 || die === 6) {
        const searchSpec = {
          pattern: "search_deck",
          limited: spec.limited,
          dest: "hand",
          shuffleAfter: true,
          totalPickMax: 1,
          shortLabel: `Mikkorone (dado ${die}) → 1 Debut`,
          buckets: [
            {
              id: "debut",
              label: `Dado ${die}: elige 1 Debut del mazo para la mano`,
              min: 0,
              max: 1,
              filter: { kind: "debut" },
            },
          ],
        };
        const candidates = nextDeck.filter((c) => isCardEligibleForSpec(searchSpec, c));
        return {
          ...handState,
          undoStack,
          hand: nextHand,
          deckRemaining: nextDeck,
          used: nextUsed,
          phase: nextPhase,
          turnLimitedUsed: nextTurnLimitedUsed,
          selectedCardUid: null,
          pendingAction: {
            type: "search_deck",
            sourceCard: card,
            spec: searchSpec,
            candidates,
            selectedByBucket: initSelectedByBucket(searchSpec),
            message: `Mikkorone 24: robaste ${drawnCards.length} y salió ${die} en el dado → busca 1 Debut en el mazo.`,
          },
          lastAction: "support_die_search",
          lastLog: `Mikkorone 24: robaste ${drawnCards.length} y salió ${die} → busca 1 Debut.`,
        };
      }
      if (die === 2 || die === 4) {
        let extraMsg = "";
        if (nextDeck.length > 0) {
          const extraCard = {
            ...nextDeck[0],
            drawnAtTurn: handState.currentTurn,
            isExtraDraw: false,
            viaSupport: true,
          };
          nextHand = [...nextHand, extraCard];
          nextDeck = nextDeck.slice(1);
          extraMsg = ` + 1 adicional (${extraCard.name})`;
        }
        return {
          ...handState,
          undoStack,
          hand: nextHand,
          deckRemaining: nextDeck,
          used: nextUsed,
          phase: nextPhase,
          turnLimitedUsed: nextTurnLimitedUsed,
          selectedCardUid: null,
          pendingAction: null,
          lastAction: "support_draw",
          lastLog: `Mikkorone 24: robaste ${drawnCards.length} y salió ${die}${extraMsg}.`,
        };
      }
      return {
        ...handState,
        undoStack,
        hand: nextHand,
        deckRemaining: nextDeck,
        used: nextUsed,
        phase: nextPhase,
        turnLimitedUsed: nextTurnLimitedUsed,
        selectedCardUid: null,
        pendingAction: null,
        lastAction: "support_draw",
        lastLog: `Mikkorone 24: robaste ${drawnCards.length} y salió 1 (sin robo extra).`,
      };
    }

    if (spec.returnToBottomCount > 0 && nextHand.length > 0) {
      return {
        ...handState,
        undoStack,
        hand: nextHand,
        deckRemaining: nextDeck,
        used: nextUsed,
        phase: nextPhase,
        turnLimitedUsed: nextTurnLimitedUsed,
        selectedCardUid: null,
        pendingAction: {
          type: "return_bottom",
          sourceCard: card,
          count: spec.returnToBottomCount,
          selectedUids: [],
          message: `${card.name}: robaste ${drawnCards.length}. Elige ${spec.returnToBottomCount} carta de tu mano para devolver al fondo.`,
        },
        lastAction: "support_draw_return",
        lastLog: `${card.name}: robaste ${drawnCards.length}. Elige 1 carta para devolver al fondo.`,
      };
    }

    return {
      ...handState,
      undoStack,
      hand: nextHand,
      deckRemaining: nextDeck,
      used: nextUsed,
      phase: nextPhase,
      turnLimitedUsed: nextTurnLimitedUsed,
      selectedCardUid: null,
      pendingAction: null,
      lastAction: "support_draw",
      lastLog: `${card.name}: robaste ${drawnCards.length} cartas.`,
    };
  }

  if (spec.pattern === "shuffle_draw") {
    const returnedCount = nextHand.length;
    const pool = [
      ...nextDeck,
      ...nextHand.map((c) => ({ ...c, drawnAtTurn: 0, isExtraDraw: false, viaSupport: false })),
    ];
    shuffleInPlace(pool, rng);
    const drawN = Math.min(spec.drawCount || 5, pool.length);
    const newHand = pool.slice(0, drawN).map((c) => ({
      ...c,
      drawnAtTurn: handState.currentTurn,
      isExtraDraw: false,
      viaSupport: true,
    }));
    const newDeck = pool.slice(drawN);
    return {
      ...handState,
      undoStack,
      hand: newHand,
      deckRemaining: newDeck,
      used: nextUsed,
      phase: nextPhase,
      turnLimitedUsed: nextTurnLimitedUsed,
      selectedCardUid: null,
      pendingAction: null,
      lastAction: "support_shuffle_draw",
      lastLog: `${card.name}: devolviste ${returnedCount}, barajaste y robaste ${newHand.length}.`,
    };
  }

  if (spec.pattern === "look_top") {
    let preDrew = 0;
    if (spec.drawCount > 0) {
      const nPre = Math.min(spec.drawCount, nextDeck.length);
      const drawnCards = nextDeck.slice(0, nPre).map((c) => ({
        ...c,
        drawnAtTurn: handState.currentTurn,
        isExtraDraw: false,
        viaSupport: true,
      }));
      nextHand = [...nextHand, ...drawnCards];
      nextDeck = nextDeck.slice(nPre);
      preDrew = drawnCards.length;
    }
    const lookN = Math.min(spec.lookCount || 4, nextDeck.length);
    const candidates = nextDeck.slice(0, lookN);
    nextDeck = nextDeck.slice(lookN);
    const preNote = preDrew > 0 ? `Robaste ${preDrew} y miras ` : "Miras ";
    return {
      ...handState,
      undoStack,
      hand: nextHand,
      deckRemaining: nextDeck,
      used: nextUsed,
      phase: nextPhase,
      turnLimitedUsed: nextTurnLimitedUsed,
      selectedCardUid: null,
      pendingAction: {
        type: "look_top",
        sourceCard: card,
        spec,
        candidates,
        selectedByBucket: initSelectedByBucket(spec),
        message: `${card.name}: ${preNote}el Top ${candidates.length} del mazo. Selecciona las elegibles y el resto irá al fondo.`,
      },
      lastAction: "support_look_top",
      lastLog: `${card.name}: mirando Top ${candidates.length}.`,
    };
  }

  if (spec.pattern === "search_deck") {
    const candidates = nextDeck.filter((c) => isCardEligibleForSpec(spec, c, { ignorePairing: true }));
    return {
      ...handState,
      undoStack,
      hand: nextHand,
      deckRemaining: nextDeck,
      used: nextUsed,
      phase: nextPhase,
      turnLimitedUsed: nextTurnLimitedUsed,
      selectedCardUid: null,
      pendingAction: {
        type: "search_deck",
        sourceCard: card,
        spec,
        candidates,
        selectedByBucket: initSelectedByBucket(spec),
        message: `${card.name}: elige carta(s) elegibles del mazo (${candidates.length} disponibles).`,
      },
      lastAction: "support_search_deck",
      lastLog: `${card.name}: buscando en el mazo.`,
    };
  }

  return handState;
}

/**
 * Alterna la selección de una carta candidata dentro de `pendingAction` (`look_top`, `search_deck` o `return_bottom`).
 */
export function togglePendingCandidate(handState, uid) {
  const pa = handState?.pendingAction;
  if (!pa) return handState;

  if (pa.type === "return_bottom") {
    const inHand = (handState.hand || []).some((c) => c.uid === uid);
    if (!inHand) return handState;
    const prev = Array.isArray(pa.selectedUids) ? pa.selectedUids : [];
    const exists = prev.includes(uid);
    let nextUids;
    if (exists) {
      nextUids = prev.filter((id) => id !== uid);
    } else if ((pa.count || 1) === 1) {
      nextUids = [uid];
    } else {
      nextUids = prev.length >= pa.count ? [...prev.slice(1), uid] : [...prev, uid];
    }
    return {
      ...handState,
      pendingAction: {
        ...pa,
        selectedUids: nextUids,
      },
    };
  }

  const candidate = (pa.candidates || []).find((c) => c.uid === uid);
  if (!candidate) return handState;

  const nextSelectedByBucket = {};
  let removedFromBucket = null;
  for (const [bId, arr] of Object.entries(pa.selectedByBucket || {})) {
    const list = Array.isArray(arr) ? arr : [];
    if (list.includes(uid)) {
      nextSelectedByBucket[bId] = list.filter((id) => id !== uid);
      removedFromBucket = bId;
    } else {
      nextSelectedByBucket[bId] = [...list];
    }
  }

  // Si ya estaba seleccionada (ej. Debut en Favorite PC), deseleccionar también Buzz incompatible
  if (removedFromBucket) {
    for (const bucket of pa.spec?.buckets || []) {
      if (bucket.filter?.pairSameNameWithBucket === removedFromBucket) {
        const currentPairedCards = (nextSelectedByBucket[removedFromBucket] || [])
          .map((id) => pa.candidates.find((c) => c.uid === id))
          .filter(Boolean);
        nextSelectedByBucket[bucket.id] = (nextSelectedByBucket[bucket.id] || []).filter((id) => {
          const bCard = pa.candidates.find((c) => c.uid === id);
          return bCard && matchesBucketFilter(bCard, bucket.filter, { [removedFromBucket]: currentPairedCards });
        });
      }
    }
    return {
      ...handState,
      pendingAction: {
        ...pa,
        selectedByBucket: nextSelectedByBucket,
      },
    };
  }

  // Construir contexto de cartas seleccionadas por bucket para validaciones cruzadas (Favorite PC)
  const selectedCardsContext = {};
  for (const [bId, arr] of Object.entries(nextSelectedByBucket)) {
    selectedCardsContext[bId] = arr
      .map((id) => pa.candidates.find((c) => c.uid === id))
      .filter(Boolean);
  }

  // Buscar un bucket disponible (compatibilidad directa)
  const totalSelected = Object.values(nextSelectedByBucket).reduce((s, a) => s + a.length, 0);
  const maxTotal = pa.spec?.totalPickMax;
  let targetBucket = null;

  for (const bucket of pa.spec?.buckets || []) {
    const current = nextSelectedByBucket[bucket.id] || [];
    if (bucket.max != null && current.length >= bucket.max) continue;
    if (matchesBucketFilter(candidate, bucket.filter, selectedCardsContext)) {
      targetBucket = bucket.id;
      break;
    }
  }

  // Reemplazo rápido si es selección de máx 1 (por ejemplo elegir otro Debut distinto en Normal PC o 1st en SorAZ)
  if (
    !targetBucket &&
    (pa.spec?.buckets?.length || 0) === 1 &&
    pa.spec.buckets[0].max === 1 &&
    matchesBucketFilter(candidate, pa.spec.buckets[0].filter, selectedCardsContext)
  ) {
    const onlyId = pa.spec.buckets[0].id;
    nextSelectedByBucket[onlyId] = [uid];
    return {
      ...handState,
      pendingAction: {
        ...pa,
        selectedByBucket: nextSelectedByBucket,
      },
    };
  }

  if (!targetBucket) return handState;
  if (maxTotal != null && totalSelected >= maxTotal) return handState;

  nextSelectedByBucket[targetBucket].push(uid);
  return {
    ...handState,
    pendingAction: {
      ...pa,
      selectedByBucket: nextSelectedByBucket,
    },
  };
}

/**
 * Confirma la selección de la bandeja inline (`look_top`, `search_deck`, `return_bottom`).
 */
export function confirmPendingAction(handState, rng = Math.random) {
  const pa = handState?.pendingAction;
  if (!pa) return handState;

  if (pa.type === "return_bottom") {
    const required = pa.count || 1;
    const chosenSet = new Set(pa.selectedUids || []);
    if (chosenSet.size < Math.min(required, (handState.hand || []).length)) {
      return handState;
    }
    const kept = [];
    const returned = [];
    for (const c of handState.hand || []) {
      if (chosenSet.has(c.uid)) {
        returned.push({ ...c, drawnAtTurn: 0, isExtraDraw: false, viaSupport: false });
      } else {
        kept.push(c);
      }
    }
    return {
      ...handState,
      undoStack: pushUndo(handState),
      hand: kept,
      deckRemaining: [...(handState.deckRemaining || []), ...returned],
      pendingAction: null,
      lastAction: "confirm_return_bottom",
      lastLog: `${pa.sourceCard?.name || "Soporte"}: devolviste ${returned.length} carta al fondo del mazo.`,
    };
  }

  const chosenSet = new Set(Object.values(pa.selectedByBucket || {}).flat());

  if (pa.type === "look_top") {
    const picked = [];
    const rest = [];
    for (const c of pa.candidates || []) {
      if (chosenSet.has(c.uid)) {
        picked.push({
          ...c,
          drawnAtTurn: handState.currentTurn,
          isExtraDraw: false,
          viaSupport: true,
        });
      } else {
        rest.push(c);
      }
    }
    return {
      ...handState,
      undoStack: pushUndo(handState),
      hand: [...(handState.hand || []), ...picked],
      deckRemaining: [...(handState.deckRemaining || []), ...rest],
      pendingAction: null,
      lastAction: "confirm_look_top",
      lastLog: `${pa.sourceCard?.name || "Soporte"}: tomaste ${picked.length} carta(s) y ${rest.length} volvieron al fondo.`,
    };
  }

  if (pa.type === "search_deck") {
    const chosen = [];
    const remainingDeck = [];
    for (const c of handState.deckRemaining || []) {
      if (chosenSet.has(c.uid)) {
        chosen.push(c);
      } else {
        remainingDeck.push(c);
      }
    }
    if (pa.spec?.shuffleAfter !== false) {
      shuffleInPlace(remainingDeck, rng);
    }

    let nextHand = [...(handState.hand || [])];
    let nextUsed = [...(handState.used || [])];
    const isExtraSearch = Boolean(pa.spec?.isExtraSearch);
    if (pa.spec?.dest === "stage") {
      for (const c of chosen) {
        nextUsed.push({
          ...c,
          drawnAtTurn: handState.currentTurn,
          usedAtTurn: handState.currentTurn,
          zoneDest: "stage",
        });
      }
    } else {
      for (const c of chosen) {
        nextHand.push({
          ...c,
          drawnAtTurn: handState.currentTurn,
          isExtraDraw: isExtraSearch,
          viaSupport: !isExtraSearch,
        });
      }
    }

    if (pa.spec?.returnToBottomOnTwo && chosen.length >= 2 && nextHand.length >= 1) {
      return {
        ...handState,
        undoStack: pushUndo(handState),
        hand: nextHand,
        used: nextUsed,
        deckRemaining: remainingDeck,
        pendingAction: {
          type: "return_bottom",
          sourceCard: pa.sourceCard,
          count: 1,
          selectedUids: [],
          message: `${pa.sourceCard?.name || "Friendly PC"} colocó 2 Debuts y barajó: elige 1 carta de tu mano para devolver al fondo.`,
        },
        lastAction: "search_needs_return",
        lastLog: `Buscaste 2 Debuts al Stage y barajaste. Elige 1 carta de tu mano para devolver al fondo.`,
      };
    }

    const destLabel = pa.spec?.dest === "stage" ? "en Mesa / Stage" : "a tu mano";
    const nextExtraCount = isExtraSearch
      ? Number(handState.extraDrawsCount || 0) + chosen.length
      : Number(handState.extraDrawsCount || 0);
    const searchLog = isExtraSearch
      ? chosen.length > 0
        ? `Búsqueda extra: agregaste ${chosen[0].name} a tu mano y barajaste el mazo.`
        : "Búsqueda extra sin selección; mazo barajado."
      : `${pa.sourceCard?.name || "Soporte"}: ${chosen.length > 0 ? `colocaste ${chosen.length} ${destLabel} y barajaste.` : "sin selección; mazo barajado."}`;
    return {
      ...handState,
      undoStack: pushUndo(handState),
      hand: nextHand,
      used: nextUsed,
      deckRemaining: remainingDeck,
      extraDrawsCount: nextExtraCount,
      pendingAction: null,
      lastAction: "confirm_search_deck",
      lastLog: searchLog,
    };
  }

  return handState;
}

/**
 * Cancela la bandeja pendiente restaurando el paso anterior exacto.
 */
export function cancelPendingAction(handState) {
  if (!handState?.pendingAction) return handState;
  return undoInteractiveStep(handState);
}

/**
 * Devuelve directamente 1 carta de mano al fondo cuando `return_bottom` está activo.
 */
export function resolveReturnToBottomCard(handState, uid) {
  if (handState?.pendingAction?.type !== "return_bottom") return handState;
  const toggled = togglePendingCandidate(handState, uid);
  return confirmPendingAction(toggled);
}

/**
 * Evalúa la mano interactiva actual + Holomems colocadas en Mesa/Stage
 * para píldoras en vivo, estado textual y conteo de curva T2/T3.
 */
export function evaluateCurrentHandStatus(handState) {
  const counts = {
    debut: 0,
    first: 0,
    second: 0,
    support: 0,
    limited: 0,
  };
  let debutPcCount = 0;
  let limitedEngineCount = 0;
  const hand = handState?.hand || [];
  const used = handState?.used || [];

  const debutByT1 = new Set();
  const firstByT2 = new Set();
  const secondByT3 = new Set();
  let stageDebutCount = 0;

  for (const c of hand) {
    counts[c.category] = (counts[c.category] || 0) + 1;
    if (c.isDebutPc) debutPcCount += 1;
    if (c.isLimitedEngine) limitedEngineCount += 1;
    const t = Number(c.drawnAtTurn || 0);
    const keys = c.lineageKeys || [];
    if (c.category === "debut" && t <= 1) {
      for (const k of keys) debutByT1.add(k);
    } else if (c.category === "first" && t <= 2) {
      for (const k of keys) firstByT2.add(k);
    } else if (c.category === "second" && t <= 3) {
      for (const k of keys) secondByT3.add(k);
    }
  }

  for (const u of used) {
    const enterTurn = Math.min(
      Number(u.drawnAtTurn ?? u.usedAtTurn ?? 0),
      Number(u.usedAtTurn ?? 0)
    );
    const keys = u.lineageKeys || [];
    if (u.category === "debut" && enterTurn <= 1) {
      stageDebutCount += 1;
      for (const k of keys) debutByT1.add(k);
    } else if (u.category === "first" && enterTurn <= 2) {
      for (const k of keys) firstByT2.add(k);
    } else if (u.category === "second" && enterTurn <= 3) {
      for (const k of keys) secondByT3.add(k);
    }
  }

  const totalDebutsAvailable = counts.debut + stageDebutCount;
  const hasStableStage =
    totalDebutsAvailable >= 2 || (totalDebutsAvailable >= 1 && debutPcCount >= 1);
  const hasLimitedEngine = limitedEngineCount > 0;

  const connected1stNames = [];
  const connected2ndNames = [];
  for (const name of debutByT1) {
    if (firstByT2.has(name)) {
      connected1stNames.push(name);
      if (secondByT3.has(name)) {
        connected2ndNames.push(name);
      }
    }
  }

  const turn = Number(handState?.currentTurn || 0);
  const deckHasDebut = (handState?.totals?.debut || 0) > 0;
  let statusTone = "ok";
  let statusText = "✓ Debut lista";

  if (handState?.mustMulligan) {
    statusTone = "warn";
    statusText = handState.mustForcedMulligan
      ? `⚠ Sin ninguna Debut tras Mulligan libre — Mulligan forzado a ${Math.max(1, (handState.penaltyHandSize || 7) - 1)} cartas`
      : "⚠ Sin ninguna Debut en apertura — Mulligan obligatorio";
  } else if (deckHasDebut && totalDebutsAvailable === 0) {
    statusTone = "warn";
    statusText = "⚠ Mano finalizada sin ninguna Debut";
  } else if (turn >= 3) {
    if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T3: Curva para hacer Bloom a 2nd completa (${connected2ndNames[0]})`;
    } else if (connected1stNames.length > 0) {
      statusTone = "ok";
      statusText = `✓ T2: 1st conectada (${connected1stNames[0]}) · sin una 2nd para hacer Bloom en T3`;
    } else {
      statusTone = "warn";
      statusText = "⚠ Curva incompleta hasta Turno 3";
    }
  } else if (turn === 2) {
    if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T2: 1st conectada y 2nd lista para hacer Bloom (${connected2ndNames[0]})`;
    } else if (connected1stNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T2: 1st conectada para hacer Bloom (${connected1stNames[0]})`;
    } else {
      statusTone = "warn";
      statusText = "⚠ T2: Sin una 1st compatible aún";
    }
  } else {
    const penaltyNote = handState?.hadForcedPenalty ? ` (${hand.length} cartas)` : "";
    if (turn === 0 && hasStableStage && hasLimitedEngine) {
      statusTone = "great";
      const curveSuffix = connected1stNames.length > 0 ? " · una 1st lista" : "";
      statusText = `✓ Apertura ideal (Mesa segura + LIMITED 🔍)${curveSuffix}${penaltyNote}`;
    } else if (turn === 0 && totalDebutsAvailable === 1 && debutPcCount === 0) {
      statusTone = "ok";
      statusText = `○ Solo 1 Debut — evalúa Mulligan por mesa, PC o LIMITED${penaltyNote}`;
    } else if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ Curva Debut → 1st → 2nd lista para hacer Bloom (${connected2ndNames[0]})${penaltyNote}`;
    } else if (connected1stNames.length > 0) {
      statusTone = "great";
      statusText = `✓ Debut + una 1st listas para hacer Bloom (${connected1stNames[0]})${penaltyNote}`;
    } else {
      statusText = `✓ Debut lista para T1${penaltyNote}`;
    }
  }

  return {
    counts,
    stageDebutCount,
    totalDebutsAvailable,
    debutPcCount,
    limitedEngineCount,
    hasStableStage,
    hasDebut: totalDebutsAvailable > 0,
    hasLimited: counts.limited > 0,
    hasLimitedEngine,
    connected1stNames,
    connected2ndNames,
    hasConnected1st: connected1stNames.length > 0,
    hasConnected2nd: connected2ndNames.length > 0,
    statusTone,
    statusText,
  };
}
