import { HttpError, fetchJson } from "./http.mjs";

const origin = "https://decklog-en.bushiroad.com";
const codePattern = /^[a-z0-9]{3,20}$/i;
const view = /^https:\/\/decklog-en\.bushiroad\.com\/view\/([a-z0-9]{3,20})\/?$/i;

export function parseInput(input) {
  if (!input || typeof input.codeOrUrl !== "string" ||
      Object.keys(input).some((k) => !["codeOrUrl", "region", "gameTitleId", "game_title_id"].includes(k))) {
    throw new HttpError(400, "invalid_input");
  }
  const raw = input.codeOrUrl.trim();
  if ((input.region !== undefined && input.region !== "en") ||
      /^(?:https?:\/\/)?decklog\.bushiroad\.com\/|\/(ja|jp)\//i.test(raw)) {
    throw new HttpError(422, "unsupported_region");
  }
  for (const key of ["gameTitleId", "game_title_id"]) {
    if (key in input && ![8, "8"].includes(input[key])) throw new HttpError(422, "invalid_game");
  }
  const code = view.exec(raw)?.[1] ?? raw;
  if (!codePattern.test(code)) throw new HttpError(400, "invalid_code");
  return code.toUpperCase();
}

function requireField(valid) {
  if (!valid) throw new HttpError(502, "invalid_recipe");
}

function integer(value) {
  requireField(typeof value === "number" || (typeof value === "string" && /^[1-9]\d*$/.test(value)));
  const n = Number(value);
  requireField(Number.isSafeInteger(n) && n > 0);
  return n;
}

function printing(item, zone) {
  requireField(item && typeof item === "object");
  const { card_number: cardNumber, manage_id, rare, img } = item;
  requireField(typeof cardNumber === "string" && /^[a-z0-9-]{1,32}$/i.test(cardNumber));
  requireField(typeof rare === "string" && rare.trim() && rare.length <= 32);
  requireField(typeof img === "string" && img.length <= 200 && /^[\w/-]+\.[a-z0-9]+$/i.test(img) && !img.startsWith("/"));
  integer(manage_id);
  const quantity = integer(item.num === undefined ? item._num : item.num);
  if (zone === "oshi") requireField(quantity === 1);
  return { zone, cardNumber, quantity, manage_id: String(manage_id), rare, img };
}

export function normalizeRecipe(payload, code) {
  requireField(payload && typeof payload === "object" && !Array.isArray(payload));
  if (payload.game_title_id !== 8 && payload.game_title_id !== "8") {
    throw new HttpError(422, "invalid_game");
  }
  const { title, p_list, list, sub_list } = payload;
  requireField(typeof title === "string" && title.trim() && title.length <= 256);
  requireField(Array.isArray(p_list) && p_list.length === 1);
  requireField(Array.isArray(list) && list.length > 0 && list.length <= 50);
  requireField(Array.isArray(sub_list) && sub_list.length > 0 && sub_list.length <= 20);
  // A row represents a printing. Even repeated numbers in one zone stay distinct.
  const lines = [
    printing(p_list[0], "oshi"),
    ...list.map((item) => printing(item, "main")),
    ...sub_list.map((item) => printing(item, "cheer")),
  ];
  // The legacy Admin editor resolves by number. Mis Mazos consumes only lines.
  const grouped = new Map();
  for (const { cardNumber, zone, quantity } of lines.slice(1)) {
    const key = zone + ":" + cardNumber.toUpperCase();
    const row = grouped.get(key) || { cardNumber, zone, quantity: 0 };
    row.quantity += quantity;
    requireField(Number.isSafeInteger(row.quantity));
    grouped.set(key, row);
  }
  return { title, code, region: "en", gameTitleId: 8, lines,
    oshiCardNumber: lines[0].cardNumber, cards: [...grouped.values()] };
}

export async function loadRecipe(code, transport = fetch) {
  if (!codePattern.test(code)) throw new HttpError(400, "invalid_code");
  const { data } = await fetchJson(origin + "/system/app/api/view/" + code, {
    method: "POST", body: "",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "HololiveOCGTracker/1.0 (Deck Log EN)",
      Origin: origin, Referer: origin + "/view/" + code,
    },
  }, 256 * 1024, 10000, transport);
  return normalizeRecipe(data, code);
}
