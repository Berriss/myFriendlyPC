/**
 * Motor puro de probabilidades (hipergeométrico + Monte Carlo) y máquina de estados
 * para el Simulador de mano inicial, mulligan oficial y curva T1→T3 de hololive OCG.
 *
 * Extensible mediante `profile`: permite añadir en el futuro variables avanzadas
 * (outs de buscadores hacia 1st/2nd, Supports/Tools/Fans/Mascots clave en T1, etc.).
 */

export const DEFAULT_CURVE_PROFILE = Object.freeze({
  openingSize: 7,
  maxTurns: 3,
  officialMulliganRule: true,
});

const DUO_LINEAGE_MAP = new Map([
  ["fuwamoco", ["Fuwawa Abyssgard", "Mococo Abyssgard"]],
  ["soraz", ["Tokino Sora", "AZKi"]],
  ["micomet", ["Sakura Miko", "Hoshimachi Suisei"]],
  ["lambduck", ["Tsunomaki Watame", "Oozora Subaru"]],
]);

const SEARCH_OR_DRAW_RE =
  /\b(draw \d+|look at the top \d+|reveal the top \d+|reveal [^\n]* from your deck|search [^\n]* from your deck|search your deck)\b/i;

const LIMITED_RULE_RE = /(?:^|\r?\n)\s*LIMITED\s*:/i;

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
 * Detecta cartas Support con regla oficial LIMITED: (sin falsos positivos en texto de efecto).
 */
export function isSimLimitedCard(card) {
  if (!card) return false;
  if (String(card.cardType || "").trim() !== "Support") return false;
  return LIMITED_RULE_RE.test(String(card.effectText || ""));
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
 * Indica si la carta posee efecto de robo, mirar tope o búsqueda en el mazo.
 */
export function hasSearchOrDrawEffect(card) {
  if (!card) return false;
  return SEARCH_OR_DRAW_RE.test(String(card.effectText || ""));
}

/**
 * Detecta PCs de Soporte no limitados que bajan o buscan Debut al Stage (Normal PC, Friendly PC, Summer PC).
 */
export function isNonLimitedDebutPc(card) {
  if (!card) return false;
  if (String(card.cardType || "").trim() !== "Support") return false;
  if (isSimLimitedCard(card)) return false;
  const cleanName = String(card.name || "").replace(/\s*\([^)]*\)/g, "").trim();
  if (!/\bpc\b/i.test(cleanName)) return false;
  const eff = String(card.effectText || "");
  return /\bdebut\b/i.test(eff) && /\bplace\b[^\n]*\bstage\b/i.test(eff);
}

/**
 * Detecta soportes LIMITED enfocados en robo o búsqueda en el mazo.
 */
export function isLimitedSearchOrDraw(card) {
  return isSimLimitedCard(card) && hasSearchOrDrawEffect(card);
}

/**
 * Normaliza el nombre base de personaje (desde `card.name`) y resuelve typos/dúos 1st.
 * Cartas `Spot` devuelven `[]` porque no participan en cadenas de Bloom.
 */
export function getHolomemLineageKeys(card) {
  if (!card) return [];
  const cardType = String(card.cardType || "").trim();
  if (cardType !== "Holomem" && cardType !== "Buzz Holomem") return [];
  const bloomLevel = String(card.bloomLevel || "").trim().toLowerCase();
  if (bloomLevel === "spot") return [];

  let base = String(card.name || "").trim();
  if (!base) return [];
  base = base.replace(/\s*\([^)]*\)/g, "");
  base = base.replace(/\s*-\s*h[a-z]{2}\d+-\d+.*$/i, "");
  base = base.replace(/\s+/g, " ").trim();
  if (!base) return [];

  if (/^Ouro Kuronii$/i.test(base)) {
    base = "Ouro Kronii";
  }

  const duo = DUO_LINEAGE_MAP.get(base.toLowerCase());
  if (duo) return [...duo];
  return [base];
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
    const lineageKeys = getHolomemLineageKeys(item);

    for (let i = 0; i < qty; i++) {
      seq += 1;
      expanded.push({
        uid: `${Number(item.productId || 0)}-${seq}`,
        productId: Number(item.productId || 0),
        name: String(item.name || item.cardNumber || "Carta"),
        cardNumber: String(item.cardNumber || ""),
        cardType: String(item.cardType || ""),
        bloomLevel,
        color: String(item.color || ""),
        rarity: String(item.rarity || ""),
        imageUrl: String(item.imageUrl || ""),
        effectText: String(item.effectText || ""),
        category,
        isSpot,
        hasSearchOrDraw,
        isDebutPc,
        isLimitedEngine,
        lineageKeys,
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

/**
 * Ejecuta el análisis híbrido (hipergeométrico exacto + Monte Carlo 15.000 manos)
 * sobre las cartas del Main Deck.
 */
export function analyzeDeckProbabilities(
  cardsInput,
  { iterations = 15000, profile = DEFAULT_CURVE_PROFILE, rng = Math.random } = {}
) {
  const expanded = Array.isArray(cardsInput) && (cardsInput.length === 0 || "category" in cardsInput[0])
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

  const emptyTurnTable = [
    { turn: 0, label: `Apertura (${openN})`, handCount: openN, debutPct: 0, twoDebutsPct: 0, debutPcPct: 0, stableStagePct: 0, limitedEnginePct: 0, strongKeepPct: 0, line1stPct: 0, line2ndPct: 0, limitedPct: 0 },
    { turn: 1, label: `Turno 1 (${Math.min(N, openN + 1)})`, handCount: Math.min(N, openN + 1), debutPct: 0, twoDebutsPct: 0, debutPcPct: 0, stableStagePct: 0, limitedEnginePct: 0, strongKeepPct: 0, line1stPct: 0, line2ndPct: 0, limitedPct: 0 },
    { turn: 2, label: `Turno 2 (${Math.min(N, openN + 2)})`, handCount: Math.min(N, openN + 2), debutPct: 0, twoDebutsPct: 0, debutPcPct: 0, stableStagePct: 0, limitedEnginePct: 0, strongKeepPct: 0, line1stPct: 0, line2ndPct: 0, limitedPct: 0 },
    { turn: 3, label: `Turno 3 (${Math.min(N, openN + 3)})`, handCount: Math.min(N, openN + 3), debutPct: 0, twoDebutsPct: 0, debutPcPct: 0, stableStagePct: 0, limitedEnginePct: 0, strongKeepPct: 0, line1stPct: 0, line2ndPct: 0, limitedPct: 0 },
  ];

  if (N < 7 || iterations <= 0) {
    return {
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
      turnTable: emptyTurnTable,
    };
  }

  // Pre-codificación entera para Monte Carlo ultra rápido (<45ms para 15.000 iteraciones)
  const lineageIdMap = new Map();
  let nextLineageId = 0;
  const catCode = new Uint8Array(N); // 0=other, 1=debut, 2=first, 3=second, 4=limited
  const isDebutPcArr = new Uint8Array(N);
  const isLimEngArr = new Uint8Array(N);
  const lin1 = new Int16Array(N);
  const lin2 = new Int16Array(N);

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
  }

  const L = Math.max(1, nextLineageId);
  const linDebutTurn = new Int8Array(L);
  const linFirstTurn = new Int8Array(L);
  const linSecondTurn = new Int8Array(L);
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

  for (let iter = 0; iter < iterations; iter++) {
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

    // 3. Robos de Turno 1, 2 y 3 desde el resto del mazo (prefijo ya barajado hasta handLen)
    const availableTurns = Math.min(maxTurns, N - handLen);
    for (let t = 1; t <= availableTurns; t++) {
      const idx = handLen + t - 1;
      const swap = idx + Math.floor(rng() * (N - idx));
      const tmp = work[idx];
      work[idx] = work[swap];
      work[swap] = tmp;
    }

    // 4. Evaluación temprana por linaje y turno (9 = no visto)
    linDebutTurn.fill(9);
    linFirstTurn.fill(9);
    linSecondTurn.fill(9);

    let firstDebutTurn = 9;
    let secondDebutTurn = 9;
    let debutSeenCount = 0;
    let firstDebutPcTurn = 9;
    let firstLimEngTurn = 9;
    let firstLimitedTurn = 9;
    const totalCardsDrawn = handLen + availableTurns;

    for (let i = 0; i < totalCardsDrawn; i++) {
      const cardIdx = work[i];
      const turn = i < handLen ? 0 : i - handLen + 1;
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
    }

    for (let t = 0; t <= 3; t++) {
      if (firstDebutTurn <= t) debutHits[t] += 1;
      if (firstLimitedTurn <= t) limitedHits[t] += 1;

      const hasTwoDebut = secondDebutTurn <= t;
      const hasPc = firstDebutPcTurn <= t;
      const hasStable = hasTwoDebut || (firstDebutTurn <= t && hasPc);
      const hasLimEng = firstLimEngTurn <= t;

      if (hasTwoDebut) twoDebutsHits[t] += 1;
      if (hasPc) debutPcHits[t] += 1;
      if (hasStable) stableStageHits[t] += 1;
      if (hasLimEng) limEngHits[t] += 1;
      if (hasStable && hasLimEng) strongKeepHits[t] += 1;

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
    }
  }

  const pct = (hits) => (hits / iterations) * 100;
  const turnTable = [
    {
      turn: 0,
      label: `Apertura (${openN})`,
      handCount: openN,
      debutPct: pct(debutHits[0]),
      twoDebutsPct: pct(twoDebutsHits[0]),
      debutPcPct: pct(debutPcHits[0]),
      stableStagePct: pct(stableStageHits[0]),
      limitedEnginePct: pct(limEngHits[0]),
      strongKeepPct: pct(strongKeepHits[0]),
      line1stPct: pct(line1stHits[0]),
      line2ndPct: pct(line2ndHits[0]),
      limitedPct: pct(limitedHits[0]),
    },
    {
      turn: 1,
      label: `Turno 1 (${Math.min(N, openN + 1)})`,
      handCount: Math.min(N, openN + 1),
      debutPct: pct(debutHits[1]),
      twoDebutsPct: pct(twoDebutsHits[1]),
      debutPcPct: pct(debutPcHits[1]),
      stableStagePct: pct(stableStageHits[1]),
      limitedEnginePct: pct(limEngHits[1]),
      strongKeepPct: pct(strongKeepHits[1]),
      line1stPct: pct(line1stHits[1]),
      line2ndPct: pct(line2ndHits[1]),
      limitedPct: pct(limitedHits[1]),
    },
    {
      turn: 2,
      label: `Turno 2 (${Math.min(N, openN + 2)})`,
      handCount: Math.min(N, openN + 2),
      debutPct: pct(debutHits[2]),
      twoDebutsPct: pct(twoDebutsHits[2]),
      debutPcPct: pct(debutPcHits[2]),
      stableStagePct: pct(stableStageHits[2]),
      limitedEnginePct: pct(limEngHits[2]),
      strongKeepPct: pct(strongKeepHits[2]),
      line1stPct: pct(line1stHits[2]),
      line2ndPct: pct(line2ndHits[2]),
      limitedPct: pct(limitedHits[2]),
    },
    {
      turn: 3,
      label: `Turno 3 (${Math.min(N, openN + 3)})`,
      handCount: Math.min(N, openN + 3),
      debutPct: pct(debutHits[3]),
      twoDebutsPct: pct(twoDebutsHits[3]),
      debutPcPct: pct(debutPcHits[3]),
      stableStagePct: pct(stableStageHits[3]),
      limitedEnginePct: pct(limEngHits[3]),
      strongKeepPct: pct(strongKeepHits[3]),
      line1stPct: pct(line1stHits[3]),
      line2ndPct: pct(line2ndHits[3]),
      limitedPct: pct(limitedHits[3]),
    },
  ];

  return {
    totals,
    iterations,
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
    turnTable,
  };
}

let globalDealSeq = 0;

function dealCardsFromShuffledPool(expandedCards, handSize, rng) {
  const pool = expandedCards.map((c) => ({ ...c, drawnAtTurn: 0 }));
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
    phase: "mulligan_decision",
    mulligansUsed: 0,
    penaltyHandSize: openSize,
    hadForcedPenalty: false,
    mustMulligan,
    mustForcedMulligan: false,
    currentTurn: 0,
    maxTurns: DEFAULT_CURVE_PROFILE.maxTurns,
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
      mulligansUsed: 1,
      penaltyHandSize: openSize,
      hadForcedPenalty: stillZeroDebut,
      mustMulligan: stillZeroDebut,
      mustForcedMulligan: stillZeroDebut,
      phase: stillZeroDebut ? "mulligan_decision" : "ready_for_turns",
      currentTurn: 0,
      dealId: globalDealSeq,
      lastAction: "mulligan_free",
    };
  }

  // Mulligan forzado penalizado (-1 carta por intento hasta conseguir >= 1 Debut o llegar a 1)
  const nextSize = Math.max(1, (handState.penaltyHandSize || 7) - 1);
  const { hand, deckRemaining } = dealCardsFromShuffledPool(pool, nextSize, rng);
  const debutCount = countHandDebuts(hand);
  const stillZeroDebut = deckHasDebut && debutCount === 0 && nextSize > 1;

  globalDealSeq += 1;
  return {
    ...handState,
    hand,
    deckRemaining,
    mulligansUsed: handState.mulligansUsed + 1,
    penaltyHandSize: nextSize,
    hadForcedPenalty: true,
    mustMulligan: stillZeroDebut,
    mustForcedMulligan: stillZeroDebut,
    phase: stillZeroDebut ? "mulligan_decision" : "ready_for_turns",
    currentTurn: 0,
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
    phase: "turns",
    lastAction: "keep",
  };
}

/**
 * Roba 1 carta del Main Deck para avanzar al siguiente turno (T1 → T2 → T3).
 */
export function drawInteractiveTurn(handState) {
  if (!handState) return handState;
  if (handState.phase === "mulligan_decision" && handState.mustMulligan) return handState;
  if (handState.currentTurn >= handState.maxTurns) return handState;
  if (!handState.deckRemaining || handState.deckRemaining.length === 0) return handState;

  const nextTurn = handState.currentTurn + 1;
  const drawn = { ...handState.deckRemaining[0], drawnAtTurn: nextTurn };
  return {
    ...handState,
    hand: [...handState.hand, drawn],
    deckRemaining: handState.deckRemaining.slice(1),
    phase: "turns",
    currentTurn: nextTurn,
    lastAction: `draw_t${nextTurn}`,
  };
}

/**
 * Evalúa la mano interactiva actual para píldoras en vivo, estado textual y conteo de curva T2/T3.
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
  const debutByT1 = new Set();
  const firstByT2 = new Set();
  const secondByT3 = new Set();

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

  const hasStableStage = counts.debut >= 2 || (counts.debut >= 1 && debutPcCount >= 1);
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
      ? `⚠ Sin Debut tras Mulligan libre — Mulligan forzado a ${Math.max(1, (handState.penaltyHandSize || 7) - 1)} cartas`
      : "⚠ Sin Debut en apertura — Mulligan obligatorio";
  } else if (deckHasDebut && counts.debut === 0) {
    statusTone = "warn";
    statusText = "⚠ Mano finalizada sin Debut";
  } else if (turn >= 3) {
    if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T3: Curva 2nd completa (${connected2ndNames[0]})`;
    } else if (connected1stNames.length > 0) {
      statusTone = "ok";
      statusText = `✓ T2: 1st conectada (${connected1stNames[0]}) · sin 2nd en T3`;
    } else {
      statusTone = "warn";
      statusText = "⚠ Curva incompleta hasta Turno 3";
    }
  } else if (turn === 2) {
    if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T2: 1st conectada y 2nd lista (${connected2ndNames[0]})`;
    } else if (connected1stNames.length > 0) {
      statusTone = "great";
      statusText = `✓ T2: 1st conectada (${connected1stNames[0]})`;
    } else {
      statusTone = "warn";
      statusText = "⚠ T2: Sin 1st compatible aún";
    }
  } else {
    const penaltyNote = handState?.hadForcedPenalty ? ` (${hand.length} cartas)` : "";
    if (turn === 0 && hasStableStage && hasLimitedEngine) {
      statusTone = "great";
      const curveSuffix = connected1stNames.length > 0 ? " · 1st lista" : "";
      statusText = `✓ Apertura ideal (Mesa segura + LIMITED 🔍)${curveSuffix}${penaltyNote}`;
    } else if (turn === 0 && counts.debut === 1 && debutPcCount === 0) {
      statusTone = "ok";
      statusText = `○ Solo 1 Debut — evalúa Mulligan por mesa/PC o LIMITED${penaltyNote}`;
    } else if (connected2ndNames.length > 0) {
      statusTone = "great";
      statusText = `✓ Curva Debut → 1st → 2nd lista (${connected2ndNames[0]})${penaltyNote}`;
    } else if (connected1stNames.length > 0) {
      statusTone = "great";
      statusText = `✓ Debut + 1st listas (${connected1stNames[0]})${penaltyNote}`;
    } else {
      statusText = `✓ Debut lista para T1${penaltyNote}`;
    }
  }

  return {
    counts,
    debutPcCount,
    limitedEngineCount,
    hasStableStage,
    hasDebut: counts.debut > 0,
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
