import { PilotError } from "./validation.mjs";

function requireField(valid) {
  if (!valid) throw new PilotError(502, "invalid_recipe");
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
    throw new PilotError(502, "invalid_game");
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
  return { title, code, region: "en", gameTitleId: 8, lines };
}
