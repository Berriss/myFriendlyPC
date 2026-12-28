import { operationKey, submitOperation } from "./collection-operation.js";
import { apiFetch } from "../../core/api.js";
import { state } from "../../core/state.js";
import { actions } from "../../core/actions.js";

export function deckCopies(deck) {
  const counts = new Map();
  const add = (id, qty) => {
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 71) {
      throw new Error("Falta una impresión exacta o la cantidad es inválida.");
    }
    counts.set(id, (counts.get(id) || 0) + qty);
  };
  if (deck.oshiProductId != null) add(deck.oshiProductId, 1);
  for (const card of deck.cards || []) add(card.productId, card.quantity);
  if (!counts.size || [...counts.values()].reduce((a,b) => a+b,0) > 71)
    throw new Error("Elige entre 1 y 71 copias.");
  return [...counts].sort(([a],[b]) => a-b);
}

function owner() {
  const cloud = window.HololiveCloudBackend;
  if (!cloud?.isCloudMode()) return "local";
  const user = cloud.getCurrentUser();
  if (!user || user.isAnonymous) throw new Error("Inicia sesión para registrar cartas.");
  return user.uid;
}

function inventory(deck) {
  const cards = new Map((deck.cards || []).map(card => [card.productId, card]));
  if (deck.oshiCard) cards.set(deck.oshiProductId, deck.oshiCard);
  return deckCopies(deck).map(([id, qty]) => {
    const card = cards.get(id);
    const have = Number(card?.ownedQuantity ?? 0);
    if (!Number.isSafeInteger(have) || have < 0) throw new Error("Inventario no disponible.");
    return { id, qty, have, missing: Math.max(0, qty - have), name: card?.name || "Carta" };
  });
}

export function renderInventoryActions(deck, preview = false, verified = true) {
  const prefix = preview ? "preview" : "studio";
  const wish = preview ? "preview-add-missing-wishlist-btn" : "deck-add-missing-wishlist-btn";
  let rows = [];
  let invReason = "";
  let regReason = "";
  try {
    rows = inventory(deck);
    if (!verified) invReason = "No se pudo comprobar la cobertura exacta.";
  } catch (error) { invReason = error.message; }
  try {
    owner();
    regReason = invReason;
  } catch (error) { regReason = invReason || error.message; }
  const count = rows.reduce((n,r) => n+r.qty,0);
  const missing = rows.reduce((n,r) => n+r.missing,0);
  const regDisabled = regReason ? "disabled" : "";
  const wishDisabled = invReason || !missing ? "disabled" : "";
  return `<div class="inventory-actions">
    <div><button type="button" id="${prefix}-register" data-register="${prefix}" aria-describedby="${prefix}-add-copy" class="filled-btn" ${regDisabled}>＋ Registrar mazo en mi colección</button>
    <p id="${prefix}-add-copy">${regReason || `Suma al inventario ${count} copias de la receta o solo las ${missing} que faltan.`}</p></div>
    <div><button type="button" id="${wish}" aria-describedby="${prefix}-wish-copy" class="deck-wishlist-cta-btn ${preview ? "is-preview" : "is-studio"} ${!missing ? "is-complete" : ""}" ${wishDisabled}>♥ <span>Añadir faltantes a Wishlist</span></button>
    <p id="${prefix}-wish-copy">${invReason ? "Convierte las copias que faltan en metas de Wishlist." : missing ? `Crea metas para las ${missing} copias que faltan.` : "Ya tienes todas las copias de esta receta."} Tu inventario queda igual.</p></div>
  </div>`;
}

export function bindRegistration(syncStock, refreshPreview) {
  let source, deck;
  const dialog = document.getElementById("studio-register-dialog");
  const status = dialog.querySelector("output");
  const submit = dialog.querySelector("button[value=apply]");
  const mode = dialog.querySelector("fieldset");
  const cloud = () => Boolean(window.HololiveCloudBackend?.isCloudMode());
  let request;
  let busy = false;
  function describe() {
    const { copies, owner: uid } = request;
    const onlyMissing = mode.querySelector(":checked").value === "missing";
    const rows = inventory(deck);
    const need = rows.reduce((n,r) => n+r.missing,0);
    const total = copies.reduce((sum, [,qty]) => sum + qty, 0);
    dialog.querySelector("#all-desc").textContent = `Agrega ${total} copias, incluso si ya tienes otras copias.`;
    dialog.querySelector("#missing-desc").textContent = `Agrega las ${need} copias necesarias para completar la receta.`;
    const zones = new Map([["Oshi", 0], ["Principal", 0], ["Cheer", 0]]);
    const remaining = new Map(rows.map(row => [row.id, onlyMissing ? row.have : 0]));
    function allocate(zone, id, qty) {
      const used = Math.min(remaining.get(id), qty);
      remaining.set(id, remaining.get(id) - used);
      zones.set(zone, zones.get(zone) + qty - used);
    }
    if (deck.oshiProductId != null) allocate("Oshi", deck.oshiProductId, 1);
    for (const card of deck.cards || []) allocate(card.zone === "cheer" ? "Cheer" : "Principal", card.productId, card.quantity);
    const breakdown = Array.from(zones, ([name,n]) => name + " +" + n).join(" · ");
    const table = dialog.querySelector("tbody");
    table.replaceChildren();
    for (const row of rows) {
      const delta = onlyMissing ? row.missing : row.qty;
      const tr = table.insertRow();
      for (const value of [row.name + " · #" + row.id, row.qty, row.have, "+" + delta, row.have + delta])
        tr.insertCell().textContent = value;
    }
    const key = operationKey(uid, onlyMissing, copies, request.cloud);
    const saved = JSON.parse(localStorage.getItem(key));
    request = { ...request, onlyMissing, key, previousId: saved?.completed ? saved.id : null };
    status.textContent = `Se añadirán ${onlyMissing ? need : total} copias · ${breakdown}. Se verificará al confirmar. ` +
      (saved?.completed ? "Este lote ya se registró. Confirmar inicia otro registro." :
       saved ? "Resultado pendiente. Se comprobará el recibo y se reintentará con el mismo identificador." : "");
    const added = onlyMissing ? need : total;
    submit.disabled = added === 0 && (!saved || saved.completed);
    submit.textContent = submit.disabled ? "Sin copias para agregar" : saved?.completed ? "Confirmar otro registro" :
      saved ? "Recuperar operación" : "Confirmar " + added + (added === 1 ? " copia" : " copias");
  }
  mode.onchange = () => {
    try { describe(); } catch (error) { submit.disabled = true; status.textContent = error.message; }
  };
  dialog.onclose = () => document.getElementById(source)?.focus({ preventScroll: true });
  document.addEventListener("click", event => {
    const open = event.target.closest("[data-register]");
    if (!open || busy) return;
    source = open.id;
    deck = open.dataset.register === "preview" ? state.previewDeck : state.editingDeck;
    try {
      request = { owner: owner(), copies: deckCopies(deck), cloud: cloud() };
      mode.querySelector('[value=all]').checked = true;
      dialog.querySelector("details").open = false;
      mode.disabled = submit.disabled = false;
      describe();
      dialog.showModal();
      mode.querySelector(":checked").focus();
    } catch (error) { window.alert(error.message); }
  });
  dialog.oncancel = e => { if (busy) e.preventDefault(); };
  dialog.querySelector("button[value=cancel]").onclick = () => { if (!busy) dialog.close(); };
  submit.onclick = async () => {
    if (busy) return;
    busy = true;
    submit.disabled = mode.disabled = true;
    status.textContent = "Verificando inventario…";
    const { owner: uid, copies, onlyMissing, key, previousId } = request;
    const sameSession = () => owner() === uid && request.cloud === cloud();
    let confirmed = false;
    try {
      const result = await submitOperation(key, previousId, operationId => {
        if (!sameSession() || JSON.stringify(deckCopies(deck)) !== JSON.stringify(copies))
          throw new Error("Cambió la sesión o el borrador.");
        const body = { operationId, onlyMissing, copies };
        if (request.cloud) body.owner = uid;
        return apiFetch("/api/collection/register-deck", { method: "POST", body: JSON.stringify(body) });
      });
      confirmed = true;
      if (!sameSession()) throw new Error("Cambió la sesión.");
      status.textContent = (result.recovered ? "Resultado recuperado. " : "") + "Copias añadidas: " + result.added;
      await Promise.all(copies.map(async ([id]) => {
        const card = await apiFetch("/api/cards/" + id);
        if (sameSession()) syncStock(id, card.totalOwned);
      }));
      if (sameSession() && state.previewDeck === deck && state.previewDeckMode === "preset") await refreshPreview(deck);
      await actions.loadKpis?.();
    } catch (error) {
      if (confirmed) {
        status.textContent = "Registro confirmado. Actualiza la colección antes de continuar.";
      } else {
        submit.disabled = false;
        submit.textContent = "Recuperar operación";
        status.textContent = error.message + " Conserva este lote para reintentar. Puedes cerrar y usar otro mazo.";
      }
    } finally { busy = false; }
  };
}
