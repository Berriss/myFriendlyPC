import { apiFetch, showSnackbar } from "../../core/api.js";
import { downloadJsonFile, escapeHtml } from "../../core/formatters.js";
import { filterImpressions, matchOwnedImpressions, ownedCopies, validateCollectionPayload, countLabel } from "./export-rules.js";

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
  return filterImpressions(session.items || [], el("search").value, el("edition").value, el("group").value);
}

function chosenItems(active = session) {
  return (active.items || []).filter(card => active.mode === "all" || active.selected.has(Number(card.productId)));
}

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
  const items = session.items || [];
  const selected = session.selected;
  const visible = visibleItems();
  const selectedCopies = items.reduce((sum, item) => sum + (selected.has(Number(item.productId)) ? item.copies : 0), 0);
  el("results").textContent = `${visible.length} de ${countLabel(items.length, "impresión", "impresiones")} · ${countLabel(selected.size, "seleccionada", "seleccionadas")} · ${countLabel(selectedCopies, "copia", "copias")}`;
  el("select-visible").disabled = session.busy || !visible.some(card => !selected.has(Number(card.productId)));
  el("clear-selection").disabled = session.busy || !selected.size;
  el("clear-filters").disabled = session.busy || (!el("search").value && !el("edition").value && !el("group").value);
}

function renderList() {
  const visible = visibleItems();
  el("list").innerHTML = visible.map(card => {
    const id = Number(card.productId);
    const image = /^https?:\/\//i.test(card.imageUrl || "") ? `<img src="${escapeHtml(card.imageUrl)}" alt="" loading="lazy">` : "";
    return `<label class="collection-export-card"><input type="checkbox" value="${id}" ${session.selected.has(id) ? "checked" : ""}>${image}<span><strong>${escapeHtml(card.name)}</strong><small>${escapeHtml([card.cardNumber || "Sin código", card.rarity || "Sin rareza", card.editionAbbr || card.editionName || "Sin edición", "#" + id].join(" · "))}</small></span><strong>×${card.copies}</strong></label>`;
  }).join("") || '<p class="muted-text">No hay impresiones que coincidan.</p>';
  renderSelection();
}

function updateControls() {
  el("picker").hidden = session.mode !== "partial" || !session.items;
  el("retry").hidden = !session.error;
  el("download").disabled = session.busy || Boolean(session.error) || !chosenItems().length;
  el("json").disabled = session.busy || !session.payload?.entries.length;
  el("order").disabled = session.busy;
  el("dialog").querySelectorAll('input[name="collection-export-mode"]').forEach(input => input.disabled = session.busy);
  el("picker").querySelectorAll("input,select").forEach(input => input.disabled = session.busy);
  if (session.mode === "partial" && session.items) renderSelection();
}

async function load() {
  const active = session;
  active.busy = true;
  active.error = false;
  active.payload = null;
  active.items = null;
  el("status").textContent = "Cargando colección…";
  renderPreview();
  updateControls();
  try {
    const payload = await fetchSnapshot();
    if (!isCurrent(active)) return;
    checkOwner(active);
    active.payload = payload;
    const items = await fetchOwnedImpressions(payload);
    if (!isCurrent(active)) return;
    checkOwner(active);
    active.items = items;
    active.selected = new Set(items.filter(card => active.selected.has(Number(card.productId))).map(card => Number(card.productId)));
    const editions = new Map(items.map(card => [card.editionName || card.editionAbbr ? String(card.groupId) : "missing", card.editionName || card.editionAbbr || "Sin edición"]));
    const previous = el("edition").value;
    el("edition").replaceChildren(new Option("Todas las ediciones", ""), ...Array.from(editions, ([id, name]) => new Option(name, id)));
    el("edition").value = editions.has(previous) ? previous : "";
    renderList();
    renderPreview();
    el("status").textContent = "";
    el("json-status").textContent = payload.entries.length ? `${payload.entries.length} entradas en el respaldo completo.` : "Tu colección está vacía.";
  } catch (error) {
    if (!isCurrent(active)) return;
    active.error = true;
    active.items = null;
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
    const chosen = active.mode === "partial" ? items.filter(card => active.selected.has(Number(card.productId))) : items;
    if (active.mode === "partial" && chosen.length !== active.selected.size) {
      throw new Error("Algunas impresiones seleccionadas ya no están poseídas. Actualiza la selección.");
    }
    if (!chosen.length) throw new Error("No tienes impresiones de cartas poseídas.");
    active.payload = fresh;
    active.items = items;
    renderList();
    renderPreview();
    await printCollectionPdf(chosen, el("order").value, () => {
      if (!isCurrent(active)) throw new Error("Se cerró el exportador.");
      checkOwner(active);
    });
    if (isCurrent(active)) el("status").textContent = "";
  } catch (error) {
    if (!isCurrent(active)) return;
    active.error = true;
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
  session = { owner: currentOwner(), mode: "all", selected: new Set(), items: null, payload: null, busy: false, error: false };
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
  el("list").addEventListener("change", event => {
    const id = Number(event.target.value);
    if (event.target.checked) session.selected.add(id);
    else session.selected.delete(id);
    renderPreview();
    updateControls();
  });
  el("select-visible").addEventListener("click", () => {
    visibleItems().forEach(card => session.selected.add(Number(card.productId)));
    renderList();
    renderPreview();
    updateControls();
  });
  el("clear-selection").addEventListener("click", () => {
    session.selected.clear();
    renderList();
    renderPreview();
    updateControls();
  });
  el("clear-filters").addEventListener("click", () => {
    el("search").value = "";
    el("edition").value = "";
    el("group").value = "";
    renderList();
    el("search").focus();
  });
  el("retry").addEventListener("click", load);
  el("download").addEventListener("click", download);
  el("json").addEventListener("click", downloadBackup);
}
