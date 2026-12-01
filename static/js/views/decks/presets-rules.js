export const PRESET_TIERS = Object.freeze(["S", "A", "B", "C", "Fun", "Trial"]);

export const PRESET_TIER_RANK = Object.freeze({
  S: 1,
  A: 2,
  B: 3,
  C: 4,
  Fun: 5,
  Trial: 6,
});

export const PRESET_TYPES = Object.freeze([
  { value: "recommended", label: "Recomendado" },
  { value: "trial", label: "Trial / Start" },
]);

export const PRESET_DIFFICULTIES = Object.freeze(["Principiante", "Intermedio", "Avanzado"]);

export const PRESET_PRICE_RANGES = Object.freeze({
  all: [null, null],
  under_50: [0, 50],
  "50_120": [50, 120],
  "120_250": [120, 250],
  over_250: [250, null],
});

export function getPresetTypeLabel(type) {
  return String(type || "").toLowerCase() === "trial" ? "Trial / Start" : "Recomendado";
}

export function hasActivePresetFilters(filters = {}) {
  return Boolean(
    String(filters.q || "").trim() ||
      filters.color ||
      filters.tier ||
      (filters.presetType && filters.presetType !== "all") ||
      (filters.priceRange && filters.priceRange !== "all") ||
      String(filters.minPrice || "").trim() ||
      String(filters.maxPrice || "").trim() ||
      (filters.sort && filters.sort !== "tier_asc")
  );
}

function getPresetColorList(preset) {
  if (Array.isArray(preset?.colors) && preset.colors.length) {
    return preset.colors.map((c) => String(c).trim().toLowerCase()).filter(Boolean);
  }
  return String(preset?.oshiColor || "")
    .split("/")
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
}

export function filterAndSortDeckPresets(presets, filters = {}) {
  const q = String(filters.q || "").trim().toLowerCase();
  const color = String(filters.color || "").trim().toLowerCase();
  const tier = String(filters.tier || "").trim();
  const presetType = String(filters.presetType || "all").trim().toLowerCase();
  const priceRange = String(filters.priceRange || "all").trim();
  const sort = String(filters.sort || "tier_asc").trim();

  const [bucketMin, bucketMax] = PRESET_PRICE_RANGES[priceRange] || [null, null];
  const minRaw = String(filters.minPrice ?? "").trim();
  const maxRaw = String(filters.maxPrice ?? "").trim();
  const customMin = minRaw !== "" && Number.isFinite(Number(minRaw)) ? Number(minRaw) : null;
  const customMax = maxRaw !== "" && Number.isFinite(Number(maxRaw)) ? Number(maxRaw) : null;

  const effectiveMin = customMin !== null ? customMin : bucketMin;
  const effectiveMax = customMax !== null ? customMax : bucketMax;

  const filtered = (presets || []).filter((p) => {
    if (!p) return false;
    if (color) {
      const cols = getPresetColorList(p);
      if (!cols.includes(color)) return false;
    }
    if (tier && String(p.tier || "") !== tier) return false;
    if (presetType !== "all" && String(p.presetType || "recommended").toLowerCase() !== presetType) {
      return false;
    }

    const cost = Number(p.estimatedCostUsd || 0);
    if (effectiveMin !== null && cost < effectiveMin) return false;
    if (effectiveMax !== null && cost > effectiveMax) return false;

    if (q) {
      const hay = [
        p.name,
        p.oshiName,
        p.oshiCardNumber,
        p.playstyle,
        p.summary,
        p.tier,
        p.difficulty,
        p.decklogCode,
        ...(Array.isArray(p.colors) ? p.colors : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  return filtered.slice().sort((a, b) => {
    const costA = Number(a.estimatedCostUsd || 0);
    const costB = Number(b.estimatedCostUsd || 0);
    const rankA = PRESET_TIER_RANK[a.tier] || 9;
    const rankB = PRESET_TIER_RANK[b.tier] || 9;
    const nameCmp = String(a.name || "").localeCompare(String(b.name || ""));

    if (sort === "price_asc") {
      return costA - costB || rankA - rankB || nameCmp;
    }
    if (sort === "price_desc") {
      return costB - costA || rankA - rankB || nameCmp;
    }
    if (sort === "name_asc") {
      return nameCmp || rankA - rankB;
    }
    return rankA - rankB || costA - costB || nameCmp;
  });
}

export function buildPresetClonePayload(preset) {
  if (!preset) return null;
  const parts = [];
  if (String(preset.summary || "").trim()) {
    parts.push(`[Resumen] ${String(preset.summary).trim()}`);
  }
  if (String(preset.mulligan || "").trim()) {
    parts.push(`[Mulligan] ${String(preset.mulligan).trim()}`);
  }
  if (String(preset.gameplan || "").trim()) {
    parts.push(`[Gameplan] ${String(preset.gameplan).trim()}`);
  }
  const techLines = (Array.isArray(preset.replacementOptions) ? preset.replacementOptions : [])
    .map((item) => {
      const head = item.cardNumber ? `${item.name} (${item.cardNumber})` : item.name;
      const note = String(item.note || "").trim();
      return note ? `• ${head}: ${note}` : `• ${head}`;
    })
    .filter(Boolean);
  if (String(preset.upgrades || "").trim()) {
    techLines.push(String(preset.upgrades).trim());
  }
  if (techLines.length) {
    parts.push(`[Opciones de Reemplazo]\n${techLines.join("\n")}`);
  }

  return {
    id: null,
    name: `${String(preset.name || "Mazo").trim()} (Base)`.slice(0, 120),
    oshiProductId: preset.oshiProductId ? Number(preset.oshiProductId) : null,
    oshiCard: preset.oshiCard ? { ...preset.oshiCard } : null,
    description: parts.join("\n\n").slice(0, 1000),
    cards: (preset.cards || []).map((c) => ({ ...c })),
  };
}
