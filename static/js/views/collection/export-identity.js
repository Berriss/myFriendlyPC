import { displayName } from "../../components/card-detail.js";

const HOLOMEM_TYPES = new Set(["Holomem", "Buzz Holomem", "Oshi Holomem"]);
const PRINTING_SUFFIX = /\s+\((?:Alternate Art|Bloom Cup|Bloom Cup DX|C|U|R|RR|P|S|UR|SR|SY|OUR|OSR|SEC|HR|OC)\)$/;
const normalizeName = name => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");

function exactAlias(name, card) {
  switch (normalizeName(name)) {
    case "la+ darknesss":
    case "la+ darkness":
      return "La+ Darkness";
    case "ouro kuronii":
      return card.cardNumber === "hBP01-092" ? "Ouro Kronii" : name;
    case "ai koyori":
      return card.cardNumber === "hBP06-084" && card.cardType === "Holomem" && card.bloomLevel === "Spot"
        ? "Hakui Koyori" : name;
    default:
      return name;
  }
}

function printingBase(card) {
  let name = String(card.name || "").trim();
  for (let previous; previous !== name;) {
    previous = name;
    if (card.cardNumber && name.endsWith(` (${card.cardNumber})`)) {
      name = name.slice(0, -card.cardNumber.length - 3);
    }
    name = name.replace(PRINTING_SUFFIX, "");
  }
  return name;
}

export function buildCollectionIdentityResolver(catalog) {
  const oshiNames = new Map();
  const knownByNumber = new Map();

  for (const card of catalog) {
    if (!HOLOMEM_TYPES.has(card.cardType)) continue;
    const name = exactAlias(displayName(card).trim(), card);
    if (!name) continue;
    if (card.cardType === "Oshi Holomem") {
      oshiNames.set(normalizeName(name), name);
    }
    if (card.cardNumber) {
      if (!knownByNumber.has(card.cardNumber)) knownByNumber.set(card.cardNumber, new Map());
      knownByNumber.get(card.cardNumber).set(normalizeName(name), name);
    }
  }

  return card => {
    if (!HOLOMEM_TYPES.has(card.cardType)) return "";
    const display = exactAlias(displayName(card).trim(), card);
    if (!display) return "";

    // A name suffix may describe an alternate printing even when its rarity metadata
    // differs. Strip it only if an exact Oshi name or another known print confirms it.
    const candidate = exactAlias(printingBase(card), card);
    const key = normalizeName(candidate);
    const confirmed = oshiNames.get(key) || knownByNumber.get(card.cardNumber)?.get(key);
    return confirmed || oshiNames.get(normalizeName(display)) || display;
  };
}
