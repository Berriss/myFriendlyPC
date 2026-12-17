import { apiFetch } from "../../core/api.js";

export async function addMissingToWishlist(missingCards, request = apiFetch) {
  // Las cantidades son totales de la receta, no copias pendientes ni reservas.
  const required = new Map();
  for (const { productId, requiredQty } of missingCards) {
    const id = Number(productId);
    required.set(id, Math.max(required.get(id) || 1, requiredQty));
  }

  // Leer las metas al pulsar el botón. Si alguna lectura falla, no escribir el lote.
  const cards = await Promise.all(Array.from(required.keys(), async (id) => {
    const card = await request(`/api/cards/${id}`);
    if (card?.productId !== id || typeof card.isWishlist !== "boolean" ||
        !Number.isFinite(card.totalOwned) || (card.isWishlist && !Number.isFinite(card.wishlistTargetQty))) {
      throw new Error(`No se pudo consultar la meta de la carta ${id}.`);
    }
    return card;
  }));

  let updated = 0;
  for (const card of cards) {
    const qty = required.get(card.productId);
    if (card.totalOwned >= qty || (card.isWishlist && card.wishlistTargetQty >= qty)) continue;

    await request(`/api/collection/${card.productId}`, {
      method: "POST",
      body: JSON.stringify({ isWishlist: true, wishlistTargetQty: qty }),
    });
    updated += 1;
  }
  return updated;
}
