/**
 * Clasificador puro de efectos de Soporte (4 patrones de robo/búsqueda/reinicio)
 * y helpers de metadatos (tags, subtipos, linajes, reglas LIMITED) para el Simulador.
 *
 * Módulo 100% puro (sin DOM, sin estado mutable global).
 */

const DUO_LINEAGE_MAP = new Map([
  ["fuwamoco", ["Fuwawa Abyssgard", "Mococo Abyssgard"]],
  ["soraz", ["Tokino Sora", "AZKi"]],
  ["micomet", ["Sakura Miko", "Hoshimachi Suisei"]],
  ["lambduck", ["Tsunomaki Watame", "Oozora Subaru"]],
]);

const LIMITED_RULE_RE = /(?:^|\r?\n)\s*LIMITED\s*:/i;

const SEARCH_OR_DRAW_RE =
  /\b(draw \d+|look at the top \d+|reveal the top \d+|reveal [^\n]* from your deck|search [^\n]* from your deck|search your deck)\b/i;

const KNOWN_SUBTYPES = new Set(["Event", "Fan", "Item", "Mascot", "Staff", "Tool"]);

const DRAW_EXACT_BY_CARD_NUMBER = new Map([
  ["HSD01-016", { pattern: "draw", drawCount: 3, shortLabel: "Robar 3" }],
  ["HBP06-090", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  ["HBP07-099", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  ["HBP07-092", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  ["HBP05-079", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  ["HEB01-030", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  ["HEB01-026", { pattern: "draw", drawCount: 2, shortLabel: "Robar 2" }],
  [
    "HEB01-032",
    {
      pattern: "draw",
      drawCount: 3,
      returnToBottomCount: 1,
      shortLabel: "Robar 3 y devolver 1",
    },
  ],
  [
    "HBP02-084",
    {
      pattern: "draw",
      drawCount: 2,
      dieRoll: true,
      shortLabel: "Robar 2 + dado",
    },
  ],
]);

const SHUFFLE_DRAW_BY_CARD_NUMBER = new Map([
  [
    "HSD01-017",
    {
      pattern: "shuffle_draw",
      drawCount: 5,
      requireOtherHandCard: true,
      shuffleAfter: true,
      shortLabel: "Reiniciar mano → 5",
    },
  ],
  [
    "HBP07-094",
    {
      pattern: "shuffle_draw",
      drawCount: 4,
      requireOtherHandCard: false,
      shuffleAfter: true,
      shortLabel: "Reiniciar mano → 4",
    },
  ],
]);

const LOOK_TOP_SPECIAL_BY_CARD_NUMBER = new Map([
  [
    "HBP05-080",
    {
      pattern: "look_top",
      drawCount: 2,
      lookCount: 5,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 1,
      shortLabel: "Robar 2 + Top 5 → 1st",
      buckets: [
        {
          id: "first",
          label: "Hasta 1 holomem 1st",
          min: 0,
          max: 1,
          filter: { kind: "first" },
        },
      ],
    },
  ],
  [
    "HSD01-018",
    {
      pattern: "look_top",
      lookCount: 5,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 1,
      shortLabel: "Mirar Top 5 → LIMITED",
      buckets: [
        {
          id: "limited_support",
          label: "Hasta 1 soporte LIMITED",
          min: 0,
          max: 1,
          filter: { kind: "limited_support" },
        },
      ],
    },
  ],
  [
    "HBP03-085",
    {
      pattern: "look_top",
      lookCount: 4,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 2,
      shortLabel: "Mirar Top 4 → Debut y/o 1st",
      buckets: [
        {
          id: "debut",
          label: "Hasta 1 Debut",
          min: 0,
          max: 1,
          filter: { kind: "debut" },
        },
        {
          id: "first",
          label: "Hasta 1 holomem 1st",
          min: 0,
          max: 1,
          filter: { kind: "first" },
        },
      ],
    },
  ],
  [
    "HBP03-090",
    {
      pattern: "look_top",
      lookCount: 4,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 4,
      shortLabel: "Mirar Top 4 → Debuts",
      buckets: [
        {
          id: "debut",
          label: "Cualquier cantidad de Debuts",
          min: 0,
          max: 4,
          filter: { kind: "debut" },
        },
      ],
    },
  ],
  [
    "HBP04-090",
    {
      pattern: "look_top",
      lookCount: 4,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 2,
      shortLabel: "Mirar Top 4 → Holomem + T/M/F",
      buckets: [
        {
          id: "holomem",
          label: "Hasta 1 holomem",
          min: 0,
          max: 1,
          filter: { kind: "holomem" },
        },
        {
          id: "tmf",
          label: "Hasta 1 Tool, Mascot o Fan",
          min: 0,
          max: 1,
          filter: { kind: "tool_mascot_fan" },
        },
      ],
    },
  ],
]);

const NAMED_TOP4_HOLOMEMS_BY_CARD_NUMBER = new Map([
  ["HBP01-109", ["Usada Pekora", "Moona Hoshinova"]],
  ["HSD01-021", ["Tokino Sora", "AZKi"]],
  ["HBP02-078", ["Amane Kanata", "AZKi", "Sakamata Chloe"]],
  [
    "HSD03-012",
    [
      "Nekomata Okayu",
      "Takane Lui",
      "Ookami Mio",
      "Shirakami Fubuki",
      "La+ Darknesss",
      "Inugami Korone",
    ],
  ],
  ["HSD04-012", ["Oozora Subaru", "Yuzuki Choco", "Himemori Luna"]],
  ["HSD02-012", ["Shirakami Fubuki", "Ookami Mio", "Nakiri Ayame"]],
  [
    "HSD07-014",
    ["Shiranui Flare", "Omaru Polka", "Sakura Miko", "Hoshimachi Suisei", "Shirogane Noel"],
  ],
  ["HBP05-077", ["Shirakami Fubuki", "Shiranui Flare", "Tsunomaki Watame", "Omaru Polka"]],
]);

const SEARCH_DECK_BY_CARD_NUMBER = new Map([
  [
    "HBP01-104",
    {
      pattern: "search_deck",
      dest: "stage",
      shuffleAfter: true,
      totalPickMax: 1,
      shortLabel: "Buscar 1 Debut",
      buckets: [
        {
          id: "debut",
          label: "Elige 1 Debut para colocar en el Stage",
          min: 0,
          max: 1,
          filter: { kind: "debut" },
        },
      ],
    },
  ],
  [
    "HBP05-074",
    {
      pattern: "search_deck",
      dest: "stage",
      shuffleAfter: true,
      returnToBottomOnTwo: true,
      totalPickMax: 2,
      shortLabel: "Buscar 1–2 Debuts [Extra]",
      buckets: [
        {
          id: "unlimited_debut",
          label: "Elige 1 o 2 Debuts [Extra] ilimitadas",
          min: 0,
          max: 2,
          filter: { kind: "unlimited_debut" },
        },
      ],
    },
  ],
  [
    "HEB01-025",
    {
      pattern: "search_deck",
      dest: "stage",
      shuffleAfter: true,
      totalPickMax: 1,
      shortLabel: "Buscar 1 Debut #Summer",
      buckets: [
        {
          id: "debut_summer",
          label: "Elige 1 Debut #Summer para el Stage",
          min: 0,
          max: 1,
          filter: { kind: "debut_tag", tag: "#Summer" },
        },
      ],
    },
  ],
  [
    "HSD01-019",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 1,
      shortLabel: "Buscar 1st o 2nd",
      buckets: [
        {
          id: "bloom_no_buzz",
          label: "Elige 1 holomem 1st o 2nd (no Buzz)",
          min: 0,
          max: 1,
          filter: { kind: "first_or_second_no_buzz" },
        },
      ],
    },
  ],
  [
    "HBP06-093",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 2,
      shortLabel: "Buscar ≤2 #holoX",
      buckets: [
        {
          id: "holox",
          label: "Hasta 2 holomems #holoX",
          min: 0,
          max: 2,
          filter: { kind: "holomem_tag", tag: "#holoX" },
        },
      ],
    },
  ],
  [
    "HBP06-095",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 2,
      shortLabel: "Buscar ≤2 #ID Gen 1",
      buckets: [
        {
          id: "id_gen_1",
          label: "Hasta 2 holomems #ID Gen 1",
          min: 0,
          max: 2,
          filter: { kind: "holomem_tag", tag: "#ID Gen 1" },
        },
      ],
    },
  ],
  [
    "HBP07-097",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 2,
      shortLabel: "Buscar ≤2 #Promise",
      buckets: [
        {
          id: "promise",
          label: "Hasta 2 holomems #Promise",
          min: 0,
          max: 2,
          filter: { kind: "holomem_tag", tag: "#Promise" },
        },
      ],
    },
  ],
  [
    "HBP06-085",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 3,
      shortLabel: "Buscar Debut + Buzz / #Buzz Merch",
      buckets: [
        {
          id: "debut",
          label: "Hasta 1 Debut",
          min: 0,
          max: 1,
          filter: { kind: "debut" },
        },
        {
          id: "buzz",
          label: "Hasta 1 Buzz (misma holomem que la Debut)",
          min: 0,
          max: 1,
          filter: { kind: "buzz", pairSameNameWithBucket: "debut" },
        },
        {
          id: "buzz_merch",
          label: "Hasta 1 soporte #Buzz Merch",
          min: 0,
          max: 1,
          filter: { kind: "support_tag", tag: "#Buzz Merch" },
        },
      ],
    },
  ],
  [
    "HBP03-086",
    {
      pattern: "search_deck",
      dest: "stage",
      shuffleAfter: true,
      totalPickMax: 2,
      shortLabel: "Buscar 1–2 Debuts [Extra]",
      buckets: [
        {
          id: "unlimited_debut",
          label: "Elige 1 o 2 Debuts [Extra] ilimitadas",
          min: 0,
          max: 2,
          filter: { kind: "unlimited_debut" },
        },
      ],
    },
  ],
  [
    "HBP03-089",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 1,
      shortLabel: "Buscar 1 Fan",
      buckets: [
        {
          id: "fan",
          label: "Elige 1 soporte Fan de tu mazo",
          min: 0,
          max: 1,
          filter: { kind: "fan" },
        },
      ],
    },
  ],
  [
    "HBP04-095",
    {
      pattern: "search_deck",
      dest: "hand",
      shuffleAfter: true,
      totalPickMax: 1,
      shortLabel: "Buscar 1 Mascot",
      buckets: [
        {
          id: "mascot",
          label: "Elige 1 soporte Mascot de tu mazo",
          min: 0,
          max: 1,
          filter: { kind: "mascot" },
        },
      ],
    },
  ],
]);

const CARD_NUMBER_FALLBACK_TAGS = new Map([
  ["HBP06-084", ["#JP", "#holoX", "#Kemomimi"]],
  ["HBP06-083", ["#JP", "#Gen 2", "#Gen 4", "#Bird", "#Kemomimi", "#Singing"]],
  ["HBP06-097", ["#Buzz Merch"]],
]);

const HOLOMEM_BASE_NAME_FALLBACK_TAGS = new Map([
  ["kazama iroha", ["#JP", "#holoX"]],
  ["la+ darknesss", ["#JP", "#holoX", "#Shooter"]],
  ["takane lui", ["#JP", "#holoX", "#Bird", "#Alcohol"]],
  ["hakui koyori", ["#JP", "#holoX", "#Kemomimi"]],
  ["sakamata chloe", ["#JP", "#holoX", "#Sea"]],
  ["ai koyori", ["#JP", "#holoX", "#Kemomimi"]],
  ["hakos baelz", ["#EN", "#Promise", "#Kemomimi"]],
  ["ouro kronii", ["#EN", "#Promise"]],
  ["nanashi mumei", ["#EN", "#Promise", "#Bird", "#Painting"]],
  ["irys", ["#EN", "#Promise", "#Singing"]],
  ["moona hoshinova", ["#ID", "#ID Gen 1", "#Singing"]],
  ["ayunda risu", ["#ID", "#ID Gen 1", "#Singing", "#Kemomimi"]],
  ["airani iofifteen", ["#ID", "#ID Gen 1", "#Painting"]],
  ["isaki riona", ["#DEV_IS", "#FLOW GLOW"]],
  ["kikirara vivi", ["#DEV_IS", "#FLOW GLOW"]],
  ["mizumiya su", ["#DEV_IS", "#FLOW GLOW"]],
  ["rindo chihaya", ["#DEV_IS", "#FLOW GLOW"]],
  ["koganei niko", ["#DEV_IS", "#FLOW GLOW"]],
]);

export function normalizeCardNumber(val) {
  return String(val || "").trim().toUpperCase();
}

function normalizeTagToken(tag) {
  const clean = String(tag || "")
    .trim()
    .replace(/^#/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return clean ? `#${clean}` : "";
}

/**
 * Extrae etiquetas `#Tag` normalizadas desde `tagsList` o `tags`,
 * con respaldo defensivo por `cardNumber`/nombre base si la carta llegó sin `tags`.
 */
export function parseCardTags(card) {
  if (!card) return [];
  let rawList = Array.isArray(card.tagsList)
    ? card.tagsList
    : Array.isArray(card.tags)
      ? card.tags
      : String(card.tags || "")
          .split(/[;,]/)
          .map((item) => item.trim())
          .filter(Boolean);

  if (rawList.length === 0) {
    const code = normalizeCardNumber(card.cardNumber);
    if (code && CARD_NUMBER_FALLBACK_TAGS.has(code)) {
      rawList = CARD_NUMBER_FALLBACK_TAGS.get(code);
    } else {
      const cardType = String(card.cardType || "").trim();
      if (cardType === "Holomem" || cardType === "Buzz Holomem") {
        let base = String(card.name || "")
          .replace(/\s*\([^)]*\)/g, "")
          .replace(/\s*-\s*h[a-z]{2}\d+-\d+.*$/i, "")
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase();
        if (base === "ouro kuronii") base = "ouro kronii";
        if (base && HOLOMEM_BASE_NAME_FALLBACK_TAGS.has(base)) {
          rawList = HOLOMEM_BASE_NAME_FALLBACK_TAGS.get(base);
        }
      }
    }
  }

  const seen = new Set();
  const out = [];
  for (const raw of rawList) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const withHash = clean.startsWith("#") ? clean : `#${clean}`;
    const norm = normalizeTagToken(withHash);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(withHash);
  }
  return out;
}

export function hasCardTag(card, targetTag) {
  const targetNorm = normalizeTagToken(targetTag);
  if (!targetNorm) return false;
  const tags = parseCardTags(card);
  return tags.some((t) => normalizeTagToken(t) === targetNorm);
}

/**
 * Devuelve el subtipo oficial de Soporte (`Event`, `Fan`, `Item`, `Mascot`, `Staff`, `Tool`) o `""`.
 */
export function getSupportSubtype(card) {
  if (!card) return "";
  if (String(card.cardType || "").trim() !== "Support") return "";

  const rawSubtype = String(card.subtype || card.subType || "").trim();
  if (rawSubtype) {
    for (const candidate of KNOWN_SUBTYPES) {
      if (candidate.toLowerCase() === rawSubtype.toLowerCase()) {
        return candidate;
      }
    }
  }

  const eff = String(card.effectText || "");
  if (/\bthis\s+tool\b/i.test(eff)) return "Tool";
  if (/\bthis\s+fan\b/i.test(eff)) return "Fan";
  if (/\bthis\s+mascot\b/i.test(eff)) return "Mascot";
  if (/\bthis\s+staff\b/i.test(eff)) return "Staff";
  if (/\bthis\s+item\b/i.test(eff)) return "Item";
  if (/\bthis\s+event\b/i.test(eff)) return "Event";
  return "";
}

/**
 * Detecta cartas Support con regla oficial LIMITED: (sin falsos positivos en texto de efecto).
 */
export function isSimLimitedCard(card) {
  if (!card) return false;
  if (String(card.cardType || "").trim() !== "Support") return false;
  if (normalizeCardNumber(card.cardNumber) === "HPR-002") return true;
  return LIMITED_RULE_RE.test(String(card.effectText || ""));
}

/**
 * Detecta Debuts con regla [Extra] ("you may include any number...").
 */
export function isUnlimitedDebutCard(card) {
  if (!card) return false;
  const cardType = String(card.cardType || "").trim();
  const bloomLevel = String(card.bloomLevel || "").trim();
  if ((cardType !== "Holomem" && cardType !== "Buzz Holomem") || bloomLevel !== "Debut") {
    return false;
  }
  const rulesBlob = `${card.effectText || ""} ${card.specialRules || ""}`;
  return /you may include any number/i.test(rulesBlob);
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

function cloneSpec(baseSpec, limited) {
  return {
    ...baseSpec,
    limited: Boolean(limited),
    buckets: Array.isArray(baseSpec.buckets)
      ? baseSpec.buckets.map((bucket) => ({
          ...bucket,
          filter: {
            ...bucket.filter,
            names: bucket.filter?.names ? [...bucket.filter.names] : undefined,
          },
        }))
      : undefined,
  };
}

function buildTagTopLookSpec(tag, lookCount, pickMax, limited) {
  const cleanTag = String(tag || "").trim();
  const normalizedTag = cleanTag.startsWith("#") ? cleanTag : `#${cleanTag}`;
  const maxPick = Math.max(1, Math.min(lookCount, Number(pickMax || lookCount)));
  return {
    pattern: "look_top",
    limited,
    lookCount,
    dest: "hand",
    shuffleAfter: false,
    totalPickMax: maxPick,
    shortLabel: `Mirar Top ${lookCount} → ${normalizedTag}`,
    buckets: [
      {
        id: "holomem_tag",
        label:
          maxPick >= lookCount
            ? `Cualquier cantidad de holomems ${normalizedTag}`
            : `Hasta ${maxPick} holomems ${normalizedTag}`,
        min: 0,
        max: maxPick,
        filter: { kind: "holomem_tag", tag: normalizedTag },
      },
    ],
  };
}

function parseRegexSupportFallback(card, limited) {
  const eff = String(card?.effectText || "");
  if (!eff) return null;

  const lookMatch = eff.match(/look at the top\s+(\d+)\s+cards?/i);
  if (lookMatch) {
    const lookCount = Math.max(1, Math.min(8, Number(lookMatch[1]) || 4));
    if (/\bholomem\b/i.test(eff)) {
      const tagMatch =
        eff.match(
          /(?:holomem\s+with|with)\s+\[?#([A-Za-z0-9][A-Za-z0-9 \t\-']*?)\]?(?=\s*(?:from|holomem|cards?|among|into|and\b|or\b|[.,;\n\]\)]|$))/i
        ) ||
        eff.match(
          /(?:any number|up to\s+\d+)[^\n.]*?\[?#([A-Za-z0-9][A-Za-z0-9 \t\-']*?)\]?(?=\s*(?:holomem|cards?|from|among|into|and\b|or\b|[.,;\n\]\)]|$))/i
        ) ||
        eff.match(/\[#([A-Za-z0-9][A-Za-z0-9 \t\-']*?)\]/i);
      if (tagMatch?.[1]) {
        const upToMatch = eff.match(/up to\s+(\d+)/i);
        const pickMax = upToMatch ? Number(upToMatch[1]) || lookCount : lookCount;
        return buildTagTopLookSpec(tagMatch[1], lookCount, pickMax, limited);
      }
      if (/\bdebut\b/i.test(eff) && !/\b1st\b|\b2nd\b/i.test(eff)) {
        const upToMatch = eff.match(/up to\s+(\d+)/i);
        const pickMax = upToMatch ? Number(upToMatch[1]) || 1 : lookCount;
        return {
          pattern: "look_top",
          limited,
          lookCount,
          dest: "hand",
          shuffleAfter: false,
          totalPickMax: pickMax,
          shortLabel: `Mirar Top ${lookCount} → Debuts`,
          buckets: [
            {
              id: "debut",
              label:
                pickMax === 1
                  ? "Hasta 1 Debut"
                  : `Hasta ${pickMax} Debuts`,
              min: 0,
              max: pickMax,
              filter: { kind: "debut" },
            },
          ],
        };
      }
    }
  }

  if (
    limited &&
    !/look at the top|return all|shuffle|search your deck|if that holomem downs|downs your opponent/i.test(eff)
  ) {
    const drawMatch = eff.match(/\bdraw\s+([1-5])\s+cards?\b/i);
    if (drawMatch?.[1]) {
      const drawCount = Number(drawMatch[1]);
      return {
        pattern: "draw",
        limited: true,
        drawCount,
        shortLabel: `Robar ${drawCount}`,
      };
    }
  }

  return null;
}

/**
 * Clasifica una carta `Support` en uno de los 4 patrones puros de consistencia,
 * o devuelve `null` si requiere resolución manual.
 */
export function classifySupportEffect(card) {
  if (!card) return null;
  if (String(card.cardType || "").trim() !== "Support") return null;

  const limited = isSimLimitedCard(card);
  const code = normalizeCardNumber(card.cardNumber);

  if (code && DRAW_EXACT_BY_CARD_NUMBER.has(code)) {
    return cloneSpec(DRAW_EXACT_BY_CARD_NUMBER.get(code), limited);
  }
  if (code && SHUFFLE_DRAW_BY_CARD_NUMBER.has(code)) {
    return cloneSpec(SHUFFLE_DRAW_BY_CARD_NUMBER.get(code), limited);
  }
  if (code && LOOK_TOP_SPECIAL_BY_CARD_NUMBER.has(code)) {
    return cloneSpec(LOOK_TOP_SPECIAL_BY_CARD_NUMBER.get(code), limited);
  }
  if (code && SEARCH_DECK_BY_CARD_NUMBER.has(code)) {
    return cloneSpec(SEARCH_DECK_BY_CARD_NUMBER.get(code), limited);
  }
  if (code && NAMED_TOP4_HOLOMEMS_BY_CARD_NUMBER.has(code)) {
    const names = NAMED_TOP4_HOLOMEMS_BY_CARD_NUMBER.get(code);
    return {
      pattern: "look_top",
      limited,
      lookCount: 4,
      dest: "hand",
      shuffleAfter: false,
      totalPickMax: 4,
      shortLabel: "Mirar Top 4 → Holomems",
      buckets: [
        {
          id: "holomem_names",
          label: `Cualquier cantidad de: ${names.join(" / ")}`,
          min: 0,
          max: 4,
          filter: { kind: "holomem_names", names: [...names] },
        },
      ],
    };
  }

  return parseRegexSupportFallback(card, limited);
}

function getLineageSet(cards) {
  const names = new Set();
  for (const c of cards || []) {
    for (const key of getHolomemLineageKeys(c)) {
      names.add(key.toLowerCase());
    }
  }
  return names;
}

/**
 * Evalúa si una carta candidata cumple un filtro de bucket concreto.
 */
export function matchesBucketFilter(candidateCard, filter, contextSelections = {}) {
  if (!candidateCard || !filter) return false;
  const cardType = String(candidateCard.cardType || "").trim();
  const bloomLevel = String(candidateCard.bloomLevel || "").trim();
  const isHolomem = cardType === "Holomem" || cardType === "Buzz Holomem";

  switch (filter.kind) {
    case "any":
      return true;
    case "debut":
      return isHolomem && bloomLevel === "Debut";
    case "unlimited_debut":
      return isUnlimitedDebutCard(candidateCard);
    case "debut_tag":
      return isHolomem && bloomLevel === "Debut" && hasCardTag(candidateCard, filter.tag);
    case "first":
      return cardType === "Buzz Holomem" || (cardType === "Holomem" && bloomLevel === "1st");
    case "first_or_second_no_buzz":
      return cardType === "Holomem" && (bloomLevel === "1st" || bloomLevel === "2nd");
    case "limited_support":
      return cardType === "Support" && isSimLimitedCard(candidateCard);
    case "holomem":
      return isHolomem;
    case "holomem_tag":
      return isHolomem && hasCardTag(candidateCard, filter.tag);
    case "holomem_names": {
      if (!isHolomem) return false;
      const targetNames = new Set(
        (filter.names || []).map((n) => String(n || "").trim().toLowerCase())
      );
      const keys = getHolomemLineageKeys(candidateCard);
      return keys.some((k) => targetNames.has(k.toLowerCase()));
    }
    case "tool_mascot_fan": {
      if (cardType !== "Support") return false;
      const sub = getSupportSubtype(candidateCard);
      return sub === "Tool" || sub === "Mascot" || sub === "Fan";
    }
    case "fan":
      return cardType === "Support" && getSupportSubtype(candidateCard) === "Fan";
    case "mascot":
      return cardType === "Support" && getSupportSubtype(candidateCard) === "Mascot";
    case "support_tag":
      return cardType === "Support" && hasCardTag(candidateCard, filter.tag);
    case "buzz": {
      if (cardType !== "Buzz Holomem") return false;
      if (!filter.pairSameNameWithBucket) return true;
      const pairedCards = contextSelections[filter.pairSameNameWithBucket] || [];
      if (!pairedCards.length) return false;
      const debutLineages = getLineageSet(pairedCards);
      return getHolomemLineageKeys(candidateCard).some((k) =>
        debutLineages.has(k.toLowerCase())
      );
    }
    default:
      return false;
  }
}

/**
 * Devuelve true si la carta es potencialmente elegible en al menos un bucket del efecto
 * (ignorando requisitos cruzados entre buckets cuando `ignorePairing` está activo).
 */
export function isCardEligibleForSpec(spec, candidateCard, { ignorePairing = true } = {}) {
  if (!spec?.buckets?.length || !candidateCard) return false;
  return spec.buckets.some((bucket) => {
    if (ignorePairing && bucket.filter?.pairSameNameWithBucket) {
      return matchesBucketFilter(
        candidateCard,
        { ...bucket.filter, pairSameNameWithBucket: undefined },
        {}
      );
    }
    return matchesBucketFilter(candidateCard, bucket.filter, {});
  });
}

/**
 * Encuentra el ID de bucket disponible donde podría agregarse `candidateCard`,
 * respetando cupos máximos de cada bucket y `totalPickMax`.
 */
export function findAvailableBucketForCard(spec, candidateCard, selectedCardsByBucket) {
  if (!spec?.buckets?.length || !candidateCard) return null;
  const totalSelected = Object.values(selectedCardsByBucket || {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  if (spec.totalPickMax != null && totalSelected >= spec.totalPickMax) {
    return null;
  }

  for (const bucket of spec.buckets) {
    const current = selectedCardsByBucket?.[bucket.id] || [];
    if (bucket.max != null && current.length >= bucket.max) continue;
    if (matchesBucketFilter(candidateCard, bucket.filter, selectedCardsByBucket)) {
      return bucket.id;
    }
  }
  return null;
}

/**
 * Verifica si un soporte con `effectSpec` puede activarse en el estado actual de la mesa.
 */
export function checkSupportPlayable(card, { turnOrder = "first", currentTurn = 0, turnLimitedUsed = false, handSize = 0, deckCount = 0 } = {}) {
  const spec = card?.effectSpec || classifySupportEffect(card);
  if (!spec) {
    return { ok: false, reason: "Soporte sin resolución automática; usa Bajar." };
  }
  if (spec.limited) {
    if (turnOrder === "first" && currentTurn <= 1) {
      return { ok: false, reason: "Yendo 1° no puedes usar LIMITED en Turno 1." };
    }
    if (turnLimitedUsed) {
      return { ok: false, reason: "Ya usaste 1 soporte LIMITED en este turno." };
    }
  }
  if (spec.requireOtherHandCard && handSize < 2) {
    return { ok: false, reason: "Requiere al menos 1 otra carta en mano." };
  }
  if (deckCount <= 0 && spec.pattern !== "shuffle_draw") {
    return { ok: false, reason: "No quedan cartas en el mazo." };
  }
  return { ok: true, reason: "", spec };
}
