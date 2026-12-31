import { displayName } from "../../components/card-detail.js";
import { buildCollectionIdentityResolver } from "./export-identity.js";

// The same printed code may refer to several TCGplayer products. Never guess a URL.
export function tcgProductUrl(card) {
  const id = Number(card?.productId);
  if (!Number.isSafeInteger(id) || id < 1 || typeof card.url !== "string") return null;
  const match = /^https:\/\/(?:www\.)?tcgplayer\.com\/product\/([1-9]\d*)(?:\/[a-z0-9_~-]+)?\/?(?:[?#][^\s]*)?$/i.exec(card.url);
  return match?.[1] === String(id) ? card.url : null;
}

export function ownedCopies(entry) {
  return Number(entry.quantity ?? (Number(entry.quantityNormal || 0) + Number(entry.quantityFoil || 0)));
}

export function validateCollectionPayload(payload) {
  if (payload?.version !== "1.0" || !Array.isArray(payload.entries)) {
    throw new Error("Respuesta de colección inválida.");
  }
  const ids = new Set();
  for (const entry of payload.entries) {
    const id = Number(entry?.productId);
    if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id) ||
        !Number.isSafeInteger(ownedCopies(entry)) || ownedCopies(entry) < 0) {
      throw new Error("Respuesta de colección incompleta o con entradas inválidas.");
    }
    ids.add(id);
  }
  return payload;
}

export function matchOwnedImpressions(payload, catalog) {
  const byId = new Map(catalog.map(card => [Number(card.productId), card]));
  const resolveIdentity = buildCollectionIdentityResolver(catalog);
  return payload.entries.filter(entry => ownedCopies(entry) > 0).flatMap(entry => {
    const card = byId.get(Number(entry.productId));
    if (!card) throw new Error("No se pudo identificar toda la colección. Reintenta la carga.");
    return card.itemCategory === "card" ? [{ ...card, copies: ownedCopies(entry), collectionHolomemName: resolveIdentity(card) }] : [];
  });
}

export function filterImpressions(items, query, edition, group = "") {
  const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const search = normalize(query.trim());
  return items.filter(card => (!edition || String(card.groupId ?? "") === edition || (edition === "missing" && !card.editionName && !card.editionAbbr)) &&
    (!group || collectionGroup(card) === group) &&
    normalize([card.name, card.cardNumber, card.rarity, card.editionAbbr, card.editionName].join(" ")).includes(search));
}

const compare = (a, b) => String(a).localeCompare(String(b), "es", { numeric: true });
export function collectionGroup(card) {
  switch (card.cardType) {
    case "Holomem":
    case "Buzz Holomem":
    case "Oshi Holomem":
      return displayName(card).trim() ? "holomem" : "unknown";
    case "Support":
      if (/(?:^|\r?\n)\s*LIMITED\s*:/i.test(String(card.effectText || ""))) return "support-limited";
      return String(card.effectText || "").trim() ? "support-normal" : "support-unknown";
    case "Cheer":
      return "cheer";
    default:
      return "unknown";
  }
}
const supportSubtitles = {
  "support-normal": "Soporte normal",
  "support-limited": "Soporte limitado",
  "support-unknown": "Soporte sin clasificación",
};

function holomemGroup(card, resolveIdentity) {
  const group = collectionGroup(card);
  if (group === "holomem") return { rank: 0, title: card.collectionHolomemName ?? resolveIdentity(card) };
  if (Object.hasOwn(supportSubtitles, group)) return { rank: 1, title: "Soporte", subtitle: supportSubtitles[group] };
  if (group === "cheer") return { rank: 2, title: "Cheer" };
  return { rank: 3, title: "Sin holomem identificado",
    subtitle: ["Holomem", "Buzz Holomem", "Oshi Holomem"].includes(card.cardType) ? "Holomem sin nombre" : "Sin tipo identificado" };
}
export const rarityLabel = card => String(card.rarity || "").trim() || "Sin rareza";
export const countLabel = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;
const editionLabel = card => card.editionName || card.editionAbbr || "Sin edición";

export function groupCollectionImpressions(items, order) {
  const groups = new Map();
  const resolveIdentity = buildCollectionIdentityResolver(items);
  for (const card of items) {
    let rank = 0;
    let title;
    let subtitle = "";
    if (order === "holomem" || order === "holomem-rarity") {
      const group = holomemGroup(card, resolveIdentity);
      rank = group.rank;
      title = group.title;
      subtitle = [group.subtitle, order === "holomem-rarity" ? rarityLabel(card) : ""].filter(Boolean).join(" · ");
    } else {
      title = order === "rarity" ? rarityLabel(card) : editionLabel(card);
    }
    const key = JSON.stringify([rank, title, subtitle]);
    if (!groups.has(key)) groups.set(key, { rank, title, subtitle, cards: [] });
    groups.get(key).cards.push(card);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank || compare(a.title, b.title) || compare(a.subtitle, b.subtitle)).map(({ title, subtitle, cards }) => ({
    title,
    subtitle,
    cards: cards.sort((a, b) => compare(a.cardNumber || "", b.cardNumber || "") ||
      compare(editionLabel(a), editionLabel(b)) || compare(a.rarity || "", b.rarity || "") ||
      Number(a.productId) - Number(b.productId)),
  }));
}

// Millimetres match the named A4 print page in styles.css.
const COLUMNS = 6;
const ROW_HEIGHT = 45;
const TITLE_HEIGHT = 6;
const SUBTITLE_HEIGHT = 5;
const PAGE_BUDGET = 260;

export function paginateCollectionGroups(groups) {
  const pages = [];
  let sections = [];
  let used = 0;
  let lastTitle = null;

  for (const group of groups) {
    for (let offset = 0; offset < group.cards.length;) {
      let showTitle = !sections.length || sections.at(-1).title !== group.title;
      let heading = (showTitle ? TITLE_HEIGHT : 0) + (group.subtitle ? SUBTITLE_HEIGHT : 0);
      if (PAGE_BUDGET - used < heading + ROW_HEIGHT) {
        pages.push(sections);
        sections = [];
        used = 0;
        showTitle = true;
        heading = TITLE_HEIGHT + (group.subtitle ? SUBTITLE_HEIGHT : 0);
      }
      const rows = Math.floor((PAGE_BUDGET - used - heading) / ROW_HEIGHT);
      const cards = group.cards.slice(offset, offset + rows * COLUMNS);
      sections.push({
        title: group.title, subtitle: group.subtitle, cards,
        continued: showTitle && lastTitle === group.title,
      });
      used += heading + Math.ceil(cards.length / COLUMNS) * ROW_HEIGHT;
      offset += cards.length;
      lastTitle = group.title;
    }
  }
  if (sections.length) pages.push(sections);
  return pages;
}
