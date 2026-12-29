import { apiFetch, showSnackbar } from "../../core/api.js";
import { downloadJsonFile, escapeHtml } from "../../core/formatters.js";
import { filterImpressions, matchOwnedImpressions, ownedCopies, validateCollectionPayload, countLabel } from "./export-rules.js";

import { addUnselectedVisibleCopies, adjustSelectedQuantity, retainMissingSelectedItems, selectedCollectionItems, selectedQuantity, selectionConflicts, selectedStockDecreased } from "./export-selection.js";
import { printCollectionPdf, renderCollectionPdf } from "./export-pdf.js";

const el = id => document.getElementById("collection-export-" + id);
let session;

function currentOwner() {
  const cloud = window.HololiveCloudBackend;
  return cloud?.isCloudMode() ? cloud.getCurrentUser()?.uid ?? "guest" : "local";
}

async function fetchSnapshot() {
  return validateCollectionPayload(await apiFetch("/api/collection/export", { cache: "no-store", freshCollection: true }));
}

async function fetchOwnedImpressions(payload) {
  if (!payload.entries.some(entry => ownedCopies(entry) > 0)) return [];
  const cards = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const data = await apiFetch(`/api/cards?item_category=all&sort=number_asc&per_page=250&page=${page}`, { cache: "no-store" });
    if (!Array.isArray(data.items) || !Number.isInteger(data.totalPages) || data.totalPages < 1 ||
        (page > 1 && totalPages !== data.totalPages)) throw new Error("La colección cambió durante la carga.");
    totalPages = data.totalPages;
    cards.push(...data.items);
  }
  if (new Set(cards.map(card => Number(card.productId))).size !== cards.length) {
    throw new Error("La colección cambió durante la carga.");
  }
  return matchOwnedImpressions(payload, cards);
}

function isCurrent(active) {
  return session === active && el("dialog").open;
}

function checkOwner(active) {
  if (active.owner !== currentOwner()) throw new Error("La sesión cambió. Cierra y abre el exportador de nuevo.");
}

function visibleItems() {
  const items = (session.items || []).filter(card => card.copies > 0 || session.selected.has(Number(card.productId)));
  return filterImpressions(items, el("search").value, el("edition").value, el("group").value);
}

function chosenItems(active = session) {
  const items = active.items || [];
  return active.mode === "all" ? items.filter(card => card.copies > 0) : selectedCollectionItems(items, active.selected);
}

function conflicts(active = session) {
  return selectionConflicts(active.items || [], active.selected);
}

class StockChangedError extends Error {}

function renderPreview() {
  const chosen = chosenItems();
  const copies = chosen.reduce((sum, card) => sum + card.copies, 0);
  el("count").textContent = `${countLabel(chosen.length, "impresión", "impresiones")} · ${countLabel(copies, "copia", "copias")}`;
  el("preview").innerHTML = chosen.length ? renderCollectionPdf(chosen, el("order").value, { preview: true }) : "";
  const pages = el("preview").childElementCount;
  el("pages").textContent = pages ? `${pages} ${pages === 1 ? "página" : "páginas"}` : "";
  el("preview-empty").textContent = chosen.length ? "" : !session.items ? "Vista previa aún no disponible."
    : session.items.length ? "Elige al menos una impresión." : "No tienes impresiones de cartas poseídas.";
}

function renderSelection() {
  const items = (session.items || []).filter(card => card.copies > 0 || session.selected.has(Number(card.productId)));
  const selected = session.selected;
  const visible = visibleItems();
  const selectedCopies = [...selected.values()].reduce((sum, quantity) => sum + quantity, 0);
  el("results").textContent = `${visible.length} de ${countLabel(items.length, "impresión", "impresiones")} · ${countLabel(selected.size, "seleccionada", "seleccionadas")} · ${countLabel(selectedCopies, "copia", "copias")}`;
  el("select-visible").disabled = session.busy || !visible.some(card => card.copies > 0 && !selected.has(Number(card.productId)));
  el("clear-selection").disabled = session.busy || !selected.size;
  el("clear-filters").disabled = session.busy || (!el("search").value && !el("edition").value && !el("group").value);
  const shortage = conflicts();
  el("stock-alert").hidden = !shortage.length || session.mode !== "partial";
  const warning = shortage.length
    ? `Hay ${countLabel(shortage.length, "impresión", "impresiones")} con menos copias disponibles de las elegidas. Reduce o quita esas cantidades antes de imprimir.` : "";
  if (el("stock-warning").textContent !== warning) el("stock-warning").textContent = warning;
  el("review-stock").disabled = session.busy;
}

function renderList() {
  const visible = visibleItems();
  el("list").innerHTML = visible.map(card => {
    const id = Number(card.productId);
    const image = /^https?:\/\//i.test(card.imageUrl || "") ? `<img src="${escapeHtml(card.imageUrl)}" alt="" loading="lazy">` : "";
    const name = escapeHtml(card.name);
    const description = escapeHtml([card.cardNumber || "Sin código", card.rarity || "Sin rareza", card.editionAbbr || card.editionName || "Sin edición", "#" + id].join(" · "));
    return `<article class="collection-export-card" data-product-id="${id}" data-available="${card.copies}">
      <button type="button" class="collection-export-card-main" data-qty-action="add" aria-label="Añadir una copia de ${name}" title="Clic izquierdo: añadir · clic derecho: quitar">${image}<span><strong>${name}</strong><small>${description}</small></span></button>
      <div class="collection-export-stepper" role="group" aria-label="Cantidad para ${name}">
        <button type="button" data-qty-action="subtract" aria-label="Quitar una copia de ${name}">−</button>
        <output data-selected-qty></output>
        <button type="button" data-qty-action="add" aria-label="Añadir una copia de ${name}">+</button>
        <small data-stock-qty></small>
      </div>
    </article>`;
  }).join("") || '<p class="muted-text">No hay impresiones que coincidan.</p>';
  for (const row of el("list").querySelectorAll("[data-product-id]")) syncRow(row);
  renderSelection();
}

function syncRow(row) {
  const id = Number(row.dataset.productId);
  const available = Number(row.dataset.available);
  const quantity = selectedQuantity(session.selected, id);
  row.classList.toggle("is-selected", quantity > 0);
  row.classList.toggle("is-stock-conflict", quantity > available);
  row.querySelector("[data-selected-qty]").textContent = quantity;
  row.querySelector("[data-selected-qty]").setAttribute("aria-label", countLabel(quantity, "elegida", "elegidas"));
  row.querySelector("[data-stock-qty]").textContent = `${countLabel(quantity, "elegida", "elegidas")} · ${countLabel(available, "disponible", "disponibles")}`;
  for (const button of row.querySelectorAll("button[data-qty-action]")) {
    button.disabled = session.busy;
    // The image/details surface also handles right click and must remain usable.
    if (button.classList.contains("collection-export-card-main")) continue;
    const limited = button.dataset.qtyAction === "add" ? quantity >= available : quantity === 0;
    button.setAttribute("aria-disabled", String(limited));
  }
}

function adjustRow(row, delta) {
  if (!row || session.busy || session.mode !== "partial") return;
  const card = { productId: Number(row.dataset.productId), copies: Number(row.dataset.available) };
  const quantity = adjustSelectedQuantity(session.selected, card, delta);
  if (quantity === 0 && card.copies === 0) {
    renderList();
    el("search").focus();
  } else {
    syncRow(row);
  }
  renderPreview();
  updateControls();
}

function clearFilters() {
  el("search").value = "";
  el("edition").value = "";
  el("group").value = "";
  renderList();
}

function updateControls() {
  const shortage = conflicts();
  if (session.stockReview && !shortage.length) {
    session.stockReview = false;
    el("status").textContent = "Cantidades revisadas. Puedes continuar con la selección.";
  }
  el("picker").hidden = session.mode !== "partial" || !session.items;
  el("retry").hidden = !session.error;
  el("download").disabled = session.busy || Boolean(session.error) || !chosenItems().length ||
    (session.mode === "partial" && shortage.length > 0);
  el("json").disabled = session.busy || !session.payload?.entries.length;
  el("order").disabled = session.busy;
  el("dialog").querySelectorAll('input[name="collection-export-mode"]').forEach(input => input.disabled = session.busy);
  el("picker").querySelectorAll("input,select").forEach(input => input.disabled = session.busy);
  if (session.mode === "partial" && session.items) {
    for (const button of el("list").querySelectorAll("button[data-qty-action]")) button.disabled = session.busy;
    renderSelection();
  }
}

function refreshItems(active, payload, freshItems) {
  active.payload = payload;
  active.items = retainMissingSelectedItems(freshItems, active.items || [], active.selected);
  const editions = new Map(active.items.map(card => [card.editionName || card.editionAbbr ? String(card.groupId) : "missing", card.editionName || card.editionAbbr || "Sin edición"]));
  const previous = el("edition").value;
  el("edition").replaceChildren(new Option("Todas las ediciones", ""), ...Array.from(editions, ([id, name]) => new Option(name, id)));
  el("edition").value = editions.has(previous) ? previous : "";
  renderList();
  renderPreview();
}

async function load() {
  const active = session;
  active.busy = true;
  active.error = false;
  active.payload = null;
  el("status").textContent = "Cargando colección…";
  updateControls();
  try {
    const payload = await fetchSnapshot();
    if (!isCurrent(active)) return;
    checkOwner(active);
    active.payload = payload;
    const items = await fetchOwnedImpressions(payload);
    if (!isCurrent(active)) return;
    checkOwner(active);
    refreshItems(active, payload, items);
    el("status").textContent = "";
    el("json-status").textContent = payload.entries.length ? `${payload.entries.length} entradas en el respaldo completo.` : "Tu colección está vacía.";
  } catch (error) {
    if (!isCurrent(active)) return;
    active.error = true;
    renderPreview();
    el("status").textContent = `No se pudo cargar: ${error.message}`;
  } finally {
    if (isCurrent(active)) {
      active.busy = false;
      updateControls();
    }
  }
}

async function download() {
  const active = session;
  if (active.busy || !chosenItems().length) return;
  active.busy = true;
  el("status").textContent = "Verificando datos y preparando imágenes…";
  updateControls();
  try {
    const fresh = await fetchSnapshot();
    const items = await fetchOwnedImpressions(fresh);
    if (!isCurrent(active)) return;
    checkOwner(active);
    const decreased = active.mode === "partial" && selectedStockDecreased(active.items || [], items, active.selected);
    refreshItems(active, fresh, items);
    if (active.mode === "partial" && (decreased || conflicts(active).length)) {
      throw new StockChangedError(conflicts(active).length
        ? "Las existencias cambiaron. Revisa las cantidades elegidas."
        : "Disminuyeron las existencias. Revisa la nueva disponibilidad y vuelve a imprimir. Tus cantidades elegidas se conservan.");
    }
    const chosen = chosenItems(active);
    if (!chosen.length) throw new Error("No tienes impresiones de cartas poseídas.");
    await printCollectionPdf(chosen, el("order").value, async () => {
      if (!isCurrent(active)) throw new Error("Se cerró el exportador.");
      checkOwner(active);
      if (active.mode !== "partial") return;
      // Images may take time to load. Recheck stock immediately before opening print.
      const latest = await fetchSnapshot();
      if (!isCurrent(active)) throw new Error("Se cerró el exportador.");
      checkOwner(active);
      const latestStock = new Map(latest.entries.map(entry => [Number(entry.productId), ownedCopies(entry)]));
      const currentItems = active.items.map(card => ({ ...card, copies: latestStock.get(Number(card.productId)) ?? 0 }));
      const decreasedDuringPreparation = selectedStockDecreased(active.items, currentItems, active.selected);
      const shortage = selectionConflicts(currentItems, active.selected);
      if (currentItems.some((card, index) => card.copies !== active.items[index].copies)) {
        refreshItems(active, latest, currentItems.filter(card => card.copies > 0));
      }
      if (decreasedDuringPreparation || shortage.length) {
        throw new StockChangedError("Las existencias cambiaron mientras se preparaban las imágenes. Revisa las cantidades elegidas y vuelve a imprimir.");
      }
    });
    if (isCurrent(active)) el("status").textContent = "";
  } catch (error) {
    if (!isCurrent(active)) return;
    const stockChanged = error instanceof StockChangedError;
    active.stockReview = stockChanged && conflicts(active).length > 0;
    active.error = !stockChanged;
    el("status").textContent = `No se pudo exportar: ${error.message}`;
  } finally {
    if (isCurrent(active)) {
      active.busy = false;
      updateControls();
    }
  }
}

async function downloadBackup() {
  const active = session;
  if (active.busy) return;
  active.busy = true;
  el("json-status").textContent = "Verificando respaldo…";
  updateControls();
  try {
    const fresh = await fetchSnapshot();
    if (!isCurrent(active)) return;
    checkOwner(active);
    if (!fresh.entries.length) throw new Error("Tu colección está vacía.");
    downloadJsonFile(`hololive_ocg_collection_${new Date().toISOString().slice(0, 10)}.json`, fresh);
    el("json-status").textContent = `Exportadas ${fresh.entries.length} entradas. La selección PDF no interviene.`;
    showSnackbar(`Exportadas ${fresh.entries.length} entradas de colección`);
  } catch (error) {
    if (isCurrent(active)) el("json-status").textContent = `No se descargó el respaldo: ${error.message}`;
  } finally {
    if (isCurrent(active)) {
      active.busy = false;
      updateControls();
    }
  }
}

function open(focusBackup = false) {
  if (el("dialog").open) return;
  session = { owner: currentOwner(), mode: "all", selected: new Map(), items: null, payload: null, busy: false, error: false };
  el("search").value = "";
  el("group").value = "";
  el("order").value = "edition";
  el("edition").replaceChildren(new Option("Todas las ediciones", ""));
  el("json-status").textContent = "";
  el("dialog").querySelector('[value="all"]').checked = true;
  el("dialog").showModal();
  load().then(() => {
    if (focusBackup && el("dialog").open && !el("json").disabled) el("json").focus();
  });
}

export function bindCollectionExportEvents() {
  document.getElementById("export-btn-top")?.addEventListener("click", () => open(true));
  document.getElementById("export-collection-btn")?.addEventListener("click", () => open());
  el("close").addEventListener("click", () => el("dialog").close());
  el("dialog").addEventListener("keydown", event => { if (event.key === "Escape") event.stopPropagation(); });
  el("dialog").addEventListener("close", () => { if (!el("dialog").open) session = null; });
  el("dialog").querySelectorAll('input[name="collection-export-mode"]').forEach(input => input.addEventListener("change", () => {
    session.mode = input.value;
    renderList();
    renderPreview();
    updateControls();
  }));
  el("search").addEventListener("input", renderList);
  el("edition").addEventListener("change", renderList);
  el("group").addEventListener("change", renderList);
  el("order").addEventListener("change", renderPreview);
  el("list").addEventListener("click", event => {
    const button = event.target.closest("button[data-qty-action]");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    adjustRow(button.closest("[data-product-id]"), button.dataset.qtyAction === "add" ? 1 : -1);
  });
  el("list").addEventListener("contextmenu", event => {
    const surface = event.target.closest(".collection-export-card-main");
    if (!surface || event.button !== 2 || event.pointerType === "touch") return;
    event.preventDefault();
    adjustRow(surface.closest("[data-product-id]"), -1);
  });
  el("select-visible").addEventListener("click", () => {
    addUnselectedVisibleCopies(session.selected, visibleItems());
    renderList();
    renderPreview();
    updateControls();
    if (el("select-visible").disabled) el("count").focus({ preventScroll: true });
  });
  el("clear-selection").addEventListener("click", () => {
    session.selected.clear();
    renderList();
    renderPreview();
    updateControls();
    if (el("clear-selection").disabled) el("count").focus({ preventScroll: true });
  });
  el("clear-filters").addEventListener("click", () => {
    clearFilters();
    el("search").focus();
  });
  el("review-stock").addEventListener("click", () => {
    const first = conflicts()[0];
    if (!first) return;
    clearFilters();
    el("list").querySelector(`[data-product-id="${first.id}"] [data-qty-action="subtract"]`)?.focus();
  });
  el("retry").addEventListener("click", load);
  el("download").addEventListener("click", download);
  el("json").addEventListener("click", downloadBackup);
}
