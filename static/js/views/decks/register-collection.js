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

export function bindRegistration(syncStock) {
  const open = document.getElementById("studio-register");
  const dialog = document.getElementById("studio-register-dialog");
  const status = dialog.querySelector("output");
  const submit = dialog.querySelector("button[value=apply]");
  const mode = dialog.querySelector("select");
  const cloud = () => Boolean(window.HololiveCloudBackend?.isCloudMode());
  let request;
  let busy = false;
  function describe() {
    const { copies, owner: uid } = request;
    const onlyMissing = mode.value === "missing";
    const key = operationKey(uid, onlyMissing, copies, request.cloud);
    const saved = JSON.parse(localStorage.getItem(key));
    request = { ...request, onlyMissing, key, previousId: saved?.completed ? saved.id : null };
    const total = copies.reduce((sum, [,qty]) => sum + qty, 0);
    status.textContent = total + " copias en el borrador. El mazo no se guarda. " +
      (saved?.completed ? "Este lote ya se registró. Confirmar inicia otro registro." :
       saved ? "Resultado pendiente. Se comprobará el recibo y se reintentará con el mismo identificador." : "");
    submit.textContent = saved?.completed ? "Confirmar otro registro" : saved ? "Recuperar operación" : "Confirmar registro";
  }
  mode.onchange = () => {
    try { describe(); } catch (error) { submit.disabled = true; status.textContent = error.message; }
  };
  open.onclick = () => {
    try {
      request = { owner: owner(), copies: deckCopies(state.editingDeck), cloud: cloud() };
      mode.value = "missing";
      mode.disabled = submit.disabled = false;
      describe();
      dialog.showModal();
    } catch (error) { window.alert(error.message); }
  };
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
        if (!sameSession() || JSON.stringify(deckCopies(state.editingDeck)) !== JSON.stringify(copies))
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
