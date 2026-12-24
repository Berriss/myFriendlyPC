import { actions } from "../../core/actions.js";
import { apiFetch } from "../../core/api.js";
import { state } from "../../core/state.js";
import { openDeckCompareView } from "./compare.js";

const el = suffix => document.getElementById(`gallery-compare-${suffix}`);
const key = (mode, id) => JSON.stringify([mode, String(id)]);
let invocation;

function validate() {
  const a = el("a").value;
  const b = el("b").value;
  const same = a && a === b;
  el("status").textContent = same ? "Elige dos mazos distintos." : !a || !b ? "Selecciona ambos mazos." : "";
  el("form").querySelector('[type="submit"]').disabled = !a || !b || Boolean(same);
}

export async function openGalleryCompare(trigger, mode, id) {
  const dialog = el("dialog");
  const request = {};
  invocation = request;
  for (const slot of ["a", "b"]) {
    el(slot).replaceChildren(new Option("Elige un mazo", ""));
    el(slot).disabled = true;
  }
  el("form").querySelector('[type="submit"]').disabled = true;
  el("status").textContent = "Cargando mazos…";
  dialog.showModal();
  await Promise.allSettled([
    state.decks.length ? null : actions.loadDecks?.(),
    state.deckPresets.length ? null : actions.loadDeckPresets?.(),
  ]);
  if (!dialog.open || invocation !== request) return;
  for (const slot of ["a", "b"]) {
    const select = el(slot);
    for (const [type, decks] of [["user", state.decks], ["preset", state.deckPresets]]) {
      const group = document.createElement("optgroup");
      group.label = type === "user" ? "Mis Mazos" : "Trial & Recomendados";
      group.replaceChildren(...decks.map(deck => new Option(deck.name, key(type, deck.id))));
      select.append(group);
    }
    select.disabled = false;
  }
  if (mode) el("a").value = key(mode, id);
  validate();
  el(el("a").value ? "b" : "a").focus();
  request.trigger = trigger;
}

export function bindGalleryCompareEvents() {
  el("btn").addEventListener("click", event => openGalleryCompare(event.currentTarget));
  el("cancel").addEventListener("click", () => el("dialog").close());
  el("dialog").addEventListener("keydown", event => { if (event.key === "Escape") event.stopPropagation(); });
  for (const slot of ["a", "b"]) el(slot).addEventListener("change", validate);
  el("form").addEventListener("submit", async event => {
    event.preventDefault();
    const a = el("a").value, b = el("b").value, request = invocation;
    const submit = event.currentTarget.querySelector('[type="submit"]');
    if (!a || !b || a === b || submit.disabled) return;
    const pairs = [a, b].map(value => JSON.parse(value));
    for (const slot of ["a", "b"]) el(slot).disabled = true;
    submit.disabled = true;
    el("status").textContent = "Cargando recetas…";
    try {
      const [first, second] = await Promise.all(pairs.map(([mode, id]) => apiFetch(
        `/api/${mode === "preset" ? "deck-presets" : "decks"}/${encodeURIComponent(id)}`
      )));
      if (invocation !== request || !el("dialog").open) return;
      el("dialog").close();
      openDeckCompareView(first, pairs[0][0], second, pairs[1][0], request.trigger);
    } catch (error) {
      if (invocation !== request || !el("dialog").open) return;
      for (const slot of ["a", "b"]) el(slot).disabled = false;
      validate();
      el("status").textContent = `No se pudieron cargar las recetas: ${error.message}`;
    }
  });
}
