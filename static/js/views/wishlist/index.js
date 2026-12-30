import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { HIGH_RARITIES } from "../../core/constants.js";
import {
  downloadJsonFile,
  escapeHtml,
  fmtMoney,
  isCardFoil,
} from "../../core/formatters.js";
import { runtime, state } from "../../core/state.js";
import { bindWishlistPickerEvents, openWishlistAddModal } from "./picker.js";
import {
  buildWishlistExportPayload,
  buildWishlistShareText,
  computeWishlistFilterCounts,
  completedWishlistTransitions,
  computeWishlistSummary,
  filterAndSortWishlistItems,
  getWishlistProgress,
} from "./rules.js";

const PAGE_STEP = 48;
const RARITY_ORDER = ["SEC", "OUR", "OSR", "UR", "SR", "RR", "S", "SY", "HR", "R", "U", "C", "OC", "P"];
const pendingActionIds = new Set();

let searchTimer = null;
let eventsBound = false;
let lastWishlistOwner = null;
let wishlistLoadSequence = 0;
let clearSnapshot = null;
let clearTrigger = null;
let clearLoading = false;
let clearExecuting = false;
let clearRequest = 0;

async function fetchAllWishlistItems(fresh = false) {
  const options = fresh && window.HololiveCloudBackend?.isCloudMode() ? {freshWishlist:true} : {};
  const first = await apiFetch(
    "/api/cards?ownership=wishlist&item_category=all&sort=number_asc&per_page=250&page=1", options
  );
  const all = Array.isArray(first?.items) ? first.items.slice() : [];
  const totalPages = Number(first?.totalPages || 1);
  for (let p = 2; p <= totalPages; p += 1) {
    const next = await apiFetch(
      `/api/cards?ownership=wishlist&item_category=all&sort=number_asc&per_page=250&page=${p}`
    );
    if (Array.isArray(next?.items)) all.push(...next.items);
  }
  return all;
}

function populateWishlistEditionSelect(items) {
  const select = document.getElementById("wishlist-filter-edition");
  if (!select) return;

  const editionMap = new Map();
  for (const card of items || []) {
    if (card?.groupId === undefined || card?.groupId === null || card.groupId === "") continue;
    const key = String(card.groupId);
    const existing = editionMap.get(key) || {
      groupId: key,
      name: card.editionName || `Set ${key}`,
      abbr: card.editionAbbr || "",
      count: 0,
    };
    existing.count += 1;
    editionMap.set(key, existing);
  }

  const editions = Array.from(editionMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const currentVal = String(state.wishlist.group_id || "");

  select.innerHTML = `<option value="">Todas (${editions.length})</option>`;
  for (const ed of editions) {
    const opt = document.createElement("option");
    opt.value = ed.groupId;
    const abbr = ed.abbr ? `[${ed.abbr}] ` : "";
    opt.textContent = `${abbr}${ed.name} (${ed.count})`;
    select.appendChild(opt);
  }

  if (currentVal && editionMap.has(currentVal)) {
    select.value = currentVal;
  } else if (currentVal) {
    state.wishlist.group_id = "";
    select.value = "";
  }
}

function populateWishlistRaritySelect(items) {
  const select = document.getElementById("wishlist-filter-rarity");
  if (!select) return;

  const rarityCounts = new Map();
  for (const card of items || []) {
    const rar = String(card?.rarity || "").trim().toUpperCase();
    if (!rar) continue;
    rarityCounts.set(rar, (rarityCounts.get(rar) || 0) + 1);
  }

  const rarities = Array.from(rarityCounts.keys()).sort((a, b) => {
    const ia = RARITY_ORDER.indexOf(a);
    const ib = RARITY_ORDER.indexOf(b);
    const ra = ia >= 0 ? ia : 99;
    const rb = ib >= 0 ? ib : 99;
    return ra - rb || a.localeCompare(b);
  });

  const currentVal = String(state.wishlist.rarity || "").toUpperCase();
  select.innerHTML = `<option value="">Todas</option>`;
  for (const rar of rarities) {
    const opt = document.createElement("option");
    opt.value = rar;
    opt.textContent = `${rar} (${rarityCounts.get(rar)})`;
    select.appendChild(opt);
  }

  if (currentVal && rarityCounts.has(currentVal)) {
    select.value = currentVal;
  } else if (currentVal) {
    state.wishlist.rarity = "";
    select.value = "";
  }
}

function populateWishlistFilterSelects(items) {
  const status = state.wishlist.status;
  const scoped = items.filter(card => status === "all" || (status === "fulfilled") === getWishlistProgress(card).isFulfilled);
  populateWishlistEditionSelect(scoped);
  populateWishlistRaritySelect(scoped);
}

function hasActiveWishlistFilters() {
  const w = state.wishlist;
  return Boolean(
    String(w.q || "").trim() ||
      (w.status && w.status !== "pending") ||
      (w.category && w.category !== "all") ||
      w.group_id ||
      w.rarity ||
      (w.sort && w.sort !== "price_desc")
  );
}

function syncWishlistControls(fulfilledCount) {
  const w = state.wishlist;
  const qEl = document.getElementById("wishlist-filter-q");
  if (qEl && qEl.value !== w.q) qEl.value = w.q || "";

  document
    .getElementById("wishlist-filter-q-clear")
    ?.classList.toggle("hidden", !String(w.q || "").trim());

  const edEl = document.getElementById("wishlist-filter-edition");
  if (edEl) edEl.value = w.group_id || "";

  const rarEl = document.getElementById("wishlist-filter-rarity");
  if (rarEl) rarEl.value = w.rarity || "";

  const sortEl = document.getElementById("wishlist-filter-sort");
  if (sortEl) sortEl.value = w.sort || "price_desc";

  document.querySelectorAll("#wishlist-status-chips [data-wish-status]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-wish-status") === w.status);
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-wish-status") === w.status));
  });

  document.querySelectorAll("#wishlist-category-chips [data-wish-cat]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-wish-cat") === w.category);
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-wish-cat") === w.category));
  });

  const isList = w.viewMode === "list";
  const gridBtn = document.getElementById("wishlist-view-grid");
  const listBtn = document.getElementById("wishlist-view-list");
  gridBtn?.classList.toggle("active", !isList);
  gridBtn?.setAttribute("aria-pressed", String(!isList));
  listBtn?.classList.toggle("active", isList);
  listBtn?.setAttribute("aria-pressed", String(isList));

  const busy = clearLoading || w.isLoading || pendingActionIds.size > 0;
  const destructive = document.getElementById("wishlist-empty-all-btn");
  if (destructive) destructive.disabled = busy || !w.items.length;
  const completed = document.getElementById("wishlist-remove-fulfilled-btn");
  if (completed) {
    const count = fulfilledCount ?? w.items.filter(card => getWishlistProgress(card).isFulfilled).length;
    completed.hidden = w.status !== "fulfilled" || !w.items.length;
    completed.textContent = `Quitar completadas (${count})`;
    completed.disabled = busy || count === 0;
  }
  const clearBtn = document.getElementById("wishlist-clear-filters-btn");
  if (clearBtn) {
    const active = hasActiveWishlistFilters();
    clearBtn.disabled = !active;
    clearBtn.classList.toggle("has-active-filters", active);
  }
  const secBadge = document.getElementById("wishlist-secondary-filters-count");
  if (secBadge) {
    let secCount = 0;
    if (w.group_id) secCount += 1;
    if (w.rarity) secCount += 1;
    if (w.category && w.category !== "all") secCount += 1;
    if (w.sort && w.sort !== "price_desc") secCount += 1;
    secBadge.textContent = String(secCount);
    secBadge.classList.toggle("hidden", secCount === 0);
  }
}

function renderWishlistSummary(summary) {
  const strip = document.getElementById("wishlist-summary-strip");
  if (!strip) return;

  strip.innerHTML = `
    <article class="wishlist-balance-card is-wish-primary">
      <div class="kpi-label">Cartas en Wishlist</div>
      <div class="kpi-value">${summary.totalCards.toLocaleString()}</div>
      <div class="kpi-sub">${summary.pendingCards} pendientes · ${summary.fulfilledCards} completadas</div>
    </article>

    <article class="collection-balance-card">
      <div class="kpi-label">Progreso de Copias</div>
      <div class="kpi-value">${summary.completionPct}%</div>
      <div class="md3-progress-track" style="margin:2px 0;">
        <div class="md3-progress-fill" style="width:${summary.completionPct}%"></div>
      </div>
      <div class="kpi-sub">${summary.totalCoveredCopies} cubiertas de ${summary.totalTargetCopies} meta · faltan ${summary.totalPendingCopies}</div>
    </article>

    <article class="collection-balance-card">
      <div class="kpi-label">Desglose por Tipo</div>
      <div class="kpi-value">${summary.editionCount} <span style="font-size:0.86rem;font-weight:600;">${summary.editionCount === 1 ? "set" : "sets"}</span></div>
      <div class="kpi-sub">Oshi ${summary.categoryCounts.oshi} · Main ${summary.categoryCounts.main} · Cheer ${summary.categoryCounts.cheer} · Sellados ${summary.categoryCounts.sealed}</div>
    </article>
  `;
}

function updateChipBadges(counts, summary) {
  const { statusCounts, categoryCounts } = counts;
  document.querySelectorAll("#wishlist-status-chips [data-wish-status]").forEach((btn) => {
    const key = btn.getAttribute("data-wish-status");
    const countEl = btn.querySelector(".chip-count");
    if (countEl && key in statusCounts) countEl.textContent = String(statusCounts[key]);
  });

  document.querySelectorAll("#wishlist-category-chips [data-wish-cat]").forEach((btn) => {
    const key = btn.getAttribute("data-wish-cat");
    const countEl = btn.querySelector(".chip-count");
    if (countEl && key in categoryCounts) {
      countEl.textContent = String(categoryCounts[key]);
    }
  });

  const pdfBtn = document.getElementById("wishlist-open-pdf-btn");
  if (pdfBtn) {
    pdfBtn.textContent =
      summary.pendingCards > 0 ? `📄 Exportar PDF (${summary.pendingCards})` : "📄 Exportar PDF";
  }
}

function renderWishlistCardTile(card) {
  const pid = Number(card.productId);
  const prog = getWishlistProgress(card);
  const isHigh = HIGH_RARITIES.has(card.rarity);
  const isFoil = isCardFoil(card);
  const busy = pendingActionIds.has(pid);

  return `
    <article class="wishlist-card ${prog.isFulfilled ? "is-fulfilled" : ""}" data-wish-pid="${pid}">
      <div class="wishlist-card-art" data-wish-open-detail="${pid}">
        ${
          card.imageUrl
            ? `<img src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
               <div class="art-fallback hidden">${escapeHtml(card.name)}</div>`
            : `<div class="art-fallback">${escapeHtml(card.name)}</div>`
        }
        <div class="badge-top-left">
          ${card.rarity ? `<span class="pill-tag ${isHigh ? "rarity-high" : ""}">${escapeHtml(card.rarity)}</span>` : ""}
          ${isFoil ? `<span class="pill-tag foil-tier">✦ Foil</span>` : ""}
          <span class="wish-status-pill ${prog.isFulfilled ? "is-fulfilled" : "is-pending"}">
            ${prog.isFulfilled ? "✓ Meta cumplida" : `Faltan ${prog.pending}`}
          </span>
        </div>
        <div class="badge-top-right">
          <button class="mini-icon-btn ${card.isFavorite ? "fav-active" : ""}" data-wish-fav="${pid}" type="button" title="${card.isFavorite ? "Quitar de favoritas" : "Marcar como favorita"}" aria-label="Favorita">★</button>
        </div>
      </div>

      <div class="wishlist-card-body">
        <button class="card-title-btn" data-wish-open-detail="${pid}" type="button">${escapeHtml(card.name)}</button>
        <div class="card-sub-meta">
          <span>${escapeHtml(card.cardNumber || "S/N")}</span>
          <span class="truncate" title="${escapeHtml(card.editionName)}">${escapeHtml(card.editionAbbr || card.editionName || "—")}</span>
        </div>

        <div class="card-attr-chips">
          ${card.color ? `<span class="attr-chip">${escapeHtml(card.color)}</span>` : ""}
          ${card.cardType ? `<span class="attr-chip">${escapeHtml(card.cardType)}</span>` : ""}
          ${card.bloomLevel ? `<span class="attr-chip">${escapeHtml(card.bloomLevel)}</span>` : ""}
        </div>

        <div class="wishlist-price-summary">
          <div>
            <span class="price-main">${fmtMoney(prog.unitUsd)}</span>
            <span class="muted-text" style="font-size:0.74rem;display:inline;margin-left:4px;">c/u</span>
          </div>
          <span class="wishlist-remaining-cost ${prog.isFulfilled ? "is-done" : ""}">
            ${prog.isFulfilled ? "Meta cubierta" : `${prog.pending} por conseguir`}
          </span>
        </div>

        ${
          card.notes
            ? `<div class="wishlist-note-line truncate" title="${escapeHtml(card.notes)}">📝 ${escapeHtml(card.notes)}</div>`
            : ""
        }

        <div class="wishlist-progress-block">
          <div class="wishlist-progress-labels">
            <span>Tienes <strong>${prog.owned}</strong> / ${prog.target}</span>
            <span>${prog.pct}%</span>
          </div>
          <div class="md3-progress-track">
            <div class="md3-progress-fill ${prog.isFulfilled ? "is-complete" : ""}" style="width:${prog.pct}%"></div>
          </div>
        </div>

        <div class="wishlist-target-row">
          <span class="stepper-label">Meta buscada</span>
          <div class="stepper-controls">
            <button class="step-btn ${prog.target <= 1 ? "is-remove-step" : ""}" data-wish-target-delta="${pid}:-1" type="button" ${busy ? "disabled" : ""} title="${prog.target <= 1 ? "Quitar de Wishlist" : "Reducir meta"}" aria-label="${prog.target <= 1 ? "Quitar de Wishlist" : "Reducir meta"}">−</button>
            <span class="step-qty">×${prog.target}</span>
            <button class="step-btn plus" data-wish-target-delta="${pid}:1" type="button" ${busy || prog.target >= 99 ? "disabled" : ""} aria-label="Aumentar meta">+</button>
          </div>
        </div>

        <div class="wishlist-card-actions">
          <button class="tonal-btn compact-action-btn wishlist-acquire-btn" data-wish-acquire="${pid}" type="button" ${busy ? "disabled" : ""}>
            ${prog.isFulfilled ? "+1 Extra" : "+1 Obtenida"}
          </button>
          <button class="outlined-btn compact-action-btn" data-wish-trade="${pid}" type="button" title="Registrar compra en Trading">
            ⇄ Comprar
          </button>
          <button class="text-btn danger compact-action-btn wishlist-remove-btn" data-wish-remove="${pid}" type="button" ${busy ? "disabled" : ""} title="Quitar de Wishlist" aria-label="Quitar de Wishlist">
            ✕
          </button>
        </div>
      </div>
    </article>`;
}

function renderWishlistListRow(card) {
  const pid = Number(card.productId);
  const prog = getWishlistProgress(card);
  const busy = pendingActionIds.has(pid);

  return `
    <article class="wishlist-list-row ${prog.isFulfilled ? "is-fulfilled" : ""}" data-wish-pid="${pid}">
      <div class="wishlist-list-main">
        <div class="wishlist-list-thumb-wrap" data-wish-open-detail="${pid}">
          ${
            card.imageUrl
              ? `<img class="wishlist-list-thumb" src="${escapeHtml(card.imageUrl)}" alt="" loading="lazy" />`
              : `<div class="trade-item-thumb-ph">?</div>`
          }
        </div>
        <div class="wishlist-list-info">
          <div class="wishlist-list-title-row">
            <button class="card-title-btn wishlist-list-name" data-wish-open-detail="${pid}" type="button">${escapeHtml(card.name)}</button>
            <span class="wish-status-pill ${prog.isFulfilled ? "is-fulfilled" : "is-pending"}">
              ${prog.isFulfilled ? "✓ Completa" : `Faltan ${prog.pending}`}
            </span>
          </div>
          <div class="wishlist-list-meta muted-text">
            <span>${escapeHtml(card.cardNumber || "S/N")}</span>
            <span>· ${escapeHtml(card.editionAbbr || card.editionName || "—")}</span>
            <span>· ${escapeHtml(card.rarity || "—")}</span>
            ${card.color ? `<span>· ${escapeHtml(card.color)}</span>` : ""}
            <span>· ${fmtMoney(prog.unitUsd)} c/u</span>
          </div>
          ${
            card.notes
              ? `<div class="wishlist-note-line truncate">📝 ${escapeHtml(card.notes)}</div>`
              : ""
          }
        </div>
      </div>

      <div class="wishlist-list-controls">
        <div class="wishlist-list-progress">
          <span class="wishlist-list-ratio">Tienes <strong>${prog.owned}</strong> / ${prog.target}</span>
          <span class="wishlist-remaining-cost ${prog.isFulfilled ? "is-done" : ""}">
            ${prog.isFulfilled ? "Meta cubierta" : `Faltan ${prog.pending}`}
          </span>
        </div>

        <div class="stepper-controls" title="Meta buscada">
          <button class="step-btn ${prog.target <= 1 ? "is-remove-step" : ""}" data-wish-target-delta="${pid}:-1" type="button" ${busy ? "disabled" : ""} title="${prog.target <= 1 ? "Quitar de Wishlist" : "Reducir meta"}" aria-label="${prog.target <= 1 ? "Quitar de Wishlist" : "Reducir meta"}">−</button>
          <span class="step-qty" title="Meta buscada">×${prog.target}</span>
          <button class="step-btn plus" data-wish-target-delta="${pid}:1" type="button" ${busy || prog.target >= 99 ? "disabled" : ""} aria-label="Aumentar meta">+</button>
        </div>

        <div class="wishlist-list-btns">
          <button class="tonal-btn compact-action-btn" data-wish-acquire="${pid}" type="button" ${busy ? "disabled" : ""}>+1</button>
          <button class="outlined-btn compact-action-btn" data-wish-trade="${pid}" type="button" title="Registrar compra en Trading">⇄</button>
          <button class="text-btn danger compact-action-btn" data-wish-remove="${pid}" type="button" ${busy ? "disabled" : ""} title="Quitar de Wishlist">✕</button>
        </div>
      </div>
    </article>`;
}

function resetWishlistFilters() {
  clearTimeout(searchTimer);
  state.wishlist.q = "";
  state.wishlist.status = "pending";
  state.wishlist.category = "all";
  state.wishlist.group_id = "";
  state.wishlist.rarity = "";
  state.wishlist.sort = "price_desc";
  state.wishlist.visibleLimit = PAGE_STEP;
  renderWishlistView();
}

export function renderWishlistView() {
  const items = state.wishlist.items || [];
  populateWishlistFilterSelects(items);
  const summary = computeWishlistSummary(items);
  const filterCounts = computeWishlistFilterCounts(items, state.wishlist);
  renderWishlistSummary(summary);
  updateChipBadges(filterCounts, summary);
  syncWishlistControls(summary.fulfilledCards);

  const fulfilledBanner = document.getElementById("wishlist-fulfilled-banner");
  const fulfilledText = document.getElementById("wishlist-fulfilled-text");
  if (fulfilledBanner && fulfilledText) {
    fulfilledBanner.classList.toggle("hidden", summary.fulfilledCards === 0);
    if (summary.fulfilledCards > 0) {
      fulfilledText.textContent = `Tienes ${summary.fulfilledCards} ${
        summary.fulfilledCards === 1
          ? "carta con su meta ya completada"
          : "cartas con su meta ya completada"
      } en tu colección.`;
    }
  }

  const metaEl = document.getElementById("wishlist-results-meta");
  const container = document.getElementById("wishlist-items-container");
  const loadMoreWrap = document.getElementById("wishlist-load-more-wrap");
  if (!container) return;

  if (state.wishlist.isLoading && !items.length) {
    if (metaEl) metaEl.textContent = "Cargando tu Wishlist...";
    container.className = "";
    container.innerHTML = `<div class="panel-card" style="text-align:center;padding:32px;"><p class="muted-text" style="margin:0;">Cargando Wishlist...</p></div>`;
    if (loadMoreWrap) loadMoreWrap.innerHTML = "";
    return;
  }

  if (!items.length) {
    if (metaEl) metaEl.textContent = "0 cartas en Wishlist";
    container.className = "";
    container.innerHTML = `
      <div class="panel-card wishlist-empty-card">
        <h3>Tu Wishlist está vacía</h3>
        <p class="muted-text">Centraliza aquí las cartas que buscas comprar o intercambiar y controla cuántas copias te faltan.</p>
        <div class="action-row" style="justify-content:center;margin-top:16px;">
          <button id="wishlist-empty-add-btn" class="filled-btn" type="button">+ Agregar cartas a mi Wishlist</button>
          <button id="wishlist-empty-catalog-btn" class="outlined-btn" type="button">Explorar Catálogo</button>
        </div>
      </div>`;
    if (loadMoreWrap) loadMoreWrap.innerHTML = "";
    document.getElementById("wishlist-empty-add-btn")?.addEventListener("click", openWishlistAddModal);
    document.getElementById("wishlist-empty-catalog-btn")?.addEventListener("click", () => {
      actions.jumpToCatalogForAdding?.();
    });
    return;
  }

  const filtered = filterAndSortWishlistItems(items, state.wishlist);
  const visibleCount = Math.min(filtered.length, Math.max(PAGE_STEP, state.wishlist.visibleLimit));
  const slice = filtered.slice(0, visibleCount);

  if (metaEl) {
    const filteredPendingCopies = filtered.reduce(
      (sum, c) => sum + getWishlistProgress(c).pending,
      0
    );
    metaEl.textContent = `Mostrando ${slice.length} de ${filtered.length} carta(s) · ${filteredPendingCopies} copia(s) pendientes`;
  }

  if (!filtered.length) {
    container.className = "";
    container.innerHTML = `
      <div class="panel-card wishlist-empty-card">
        <h3>${state.wishlist.status === "pending" && !summary.pendingCards ? "¡Todas tus metas están cubiertas!" : "Sin coincidencias con los filtros actuales"}</h3>
        <p class="muted-text">${state.wishlist.status === "pending" && !summary.pendingCards ? "Tus metas siguen activas y volverán a Pendientes si disminuyen tus copias." : "Prueba quitando el filtro de texto, edición, estado o categoría."}</p>
        <div style="margin-top:14px;">
          <button id="wishlist-empty-reset-btn" class="tonal-btn" type="button">Limpiar filtros</button>
        </div>
      </div>`;
    if (loadMoreWrap) loadMoreWrap.innerHTML = "";
    document.getElementById("wishlist-empty-reset-btn")?.addEventListener("click", resetWishlistFilters);
    return;
  }

  if (state.wishlist.viewMode === "list") {
    container.className = "wishlist-list-rows";
    container.innerHTML = slice.map(renderWishlistListRow).join("");
  } else {
    container.className = "wishlist-cards-grid";
    container.innerHTML = slice.map(renderWishlistCardTile).join("");
  }

  if (loadMoreWrap) {
    if (visibleCount < filtered.length) {
      const rem = filtered.length - visibleCount;
      loadMoreWrap.innerHTML = `
        <button id="wishlist-load-more-btn" class="sentinel-load-more-btn" type="button">
          + Mostrar más (${rem.toLocaleString()} restantes)
        </button>`;
      document.getElementById("wishlist-load-more-btn")?.addEventListener("click", () => {
        state.wishlist.visibleLimit += PAGE_STEP;
        renderWishlistView();
      });
    } else {
      loadMoreWrap.innerHTML = "";
    }
  }
}

function wishlistOwner() {
  const cloud = window.HololiveCloudBackend;
  return cloud?.isCloudMode() ? cloud.getCurrentUser()?.uid ?? "guest" : "local";
}

function replaceWishlistItems(items) {
  const owner = wishlistOwner();
  const previous = state.wishlist.items;
  const completed = owner === lastWishlistOwner ? completedWishlistTransitions(previous, items) : [];
  const reopened = owner === lastWishlistOwner && completedWishlistTransitions(items, previous).length > 0;
  const changedOwner = owner !== lastWishlistOwner;
  lastWishlistOwner = owner;
  state.wishlist.items = items;
  if (completed.length) {
    const message = completed.length === 1
      ? `Meta completada: ${completed[0].name}. Se conserva en Completadas.`
      : `${completed.length} metas completadas. Se conservan en Completadas.`;
    document.getElementById("wishlist-transition-status").textContent = message;
  } else if (changedOwner || reopened) {
    document.getElementById("wishlist-transition-status").textContent = "";
  }
}

function upsertWishlistStateItem(updatedCard) {
  if (!updatedCard) return;
  const pid = Number(updatedCard.productId);
  const next = (state.wishlist.items || []).filter((c) => Number(c.productId) !== pid);
  if (updatedCard.isWishlist) next.push(updatedCard);
  ++wishlistLoadSequence;
  state.wishlist.isLoading = false;
  replaceWishlistItems(next);
  populateWishlistFilterSelects(next);
  renderWishlistView();
}

async function syncCrossViewsAfterMutation(updatedCard) {
  if (updatedCard) {
    actions.syncEditingDeckOwnedCount?.(updatedCard.productId, updatedCard.totalOwned);
  }
  await Promise.all([
    actions.loadKpis?.(),
    actions.loadEditions?.(),
    actions.loadCards?.(),
  ]);
}

async function handleWishlistItemMutation(pid, fn) {
  if (pendingActionIds.has(pid)) return;
  pendingActionIds.add(pid);
  runtime.suppressCloudCardsReloadUntil = Date.now() + 700;
  renderWishlistView();

  try {
    const updated = await fn();
    if (updated) {
      upsertWishlistStateItem(updated);
      await syncCrossViewsAfterMutation(updated);
    }
  } catch (err) {
    showSnackbar(`Error al actualizar Wishlist: ${err.message}`);
  } finally {
    pendingActionIds.delete(pid);
    renderWishlistView();
  }
}

async function copyWishlistTextToClipboard() {
  const filtered = filterAndSortWishlistItems(state.wishlist.items || [], state.wishlist).filter(card => !getWishlistProgress(card).isFulfilled);
  const text = buildWishlistShareText(filtered);
  if (!text) {
    showSnackbar("No hay cartas en el listado actual para copiar");
    return;
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error("clipboard_unavailable");
    }
    showSnackbar(`📋 Lista copiada (${filtered.length} carta(s))`);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand("copy");
      showSnackbar(`📋 Lista copiada (${filtered.length} carta(s))`);
    } catch {
      showSnackbar("No se pudo acceder al portapapeles");
    } finally {
      ta.remove();
    }
  }
}

function exportWishlistJson() {
  const items = state.wishlist.items || [];
  if (!items.length) {
    showSnackbar("Tu Wishlist está vacía");
    return;
  }
  const payload = buildWishlistExportPayload(items);
  downloadJsonFile(
    `hololive_ocg_wishlist_${new Date().toISOString().slice(0, 10)}.json`,
    payload
  );
  showSnackbar(`Exportadas ${items.length} cartas de Wishlist en JSON`);
}

export async function loadWishlist(fresh = false) {
  const sequence = ++wishlistLoadSequence;
  const owner = wishlistOwner();
  if (lastWishlistOwner !== null && owner !== lastWishlistOwner) {
    replaceWishlistItems([]);
    document.getElementById("wishlist-clear-status").textContent = "";
  }
  state.wishlist.isLoading = true;
  syncWishlistControls();
  if (!state.wishlist.items.length) renderWishlistView();

  try {
    const items = await fetchAllWishlistItems(fresh);
    if (sequence !== wishlistLoadSequence || owner !== wishlistOwner()) return;
    replaceWishlistItems(items);
    state.wishlist.isLoading = false;
    populateWishlistFilterSelects(items);
    renderWishlistView();
  } catch (err) {
    if (sequence !== wishlistLoadSequence || owner !== wishlistOwner()) return;
    state.wishlist.isLoading = false;
    const container = document.getElementById("wishlist-items-container");
    if (container) {
      container.className = "";
      container.innerHTML = `<div class="panel-card">Error cargando Wishlist: ${escapeHtml(err.message)}</div>`;
    }
  }
}

function closeClearWishlistDialog() {
  if (clearExecuting) return;
  ++clearRequest;
  clearLoading = false;
  clearSnapshot = null;
  document.getElementById("wishlist-clear-dialog")?.close();
  syncWishlistControls();
  if (clearTrigger && !clearTrigger.hidden && !clearTrigger.disabled) clearTrigger.focus();
  else document.getElementById("wishlist-clear-status")?.focus();
  clearTrigger = null;
}

async function openClearWishlistDialog(fulfilledOnly) {
  if (clearLoading || pendingActionIds.size || runtime.pendingAdjustments.size || state.wishlist.isLoading || !state.wishlist.items.length) return;
  clearTrigger = document.getElementById(fulfilledOnly ? "wishlist-remove-fulfilled-btn" : "wishlist-empty-all-btn");
  const title = document.getElementById("wishlist-clear-confirm-title");
  const scope = document.getElementById("wishlist-clear-confirm-scope");
  title.textContent = fulfilledOnly ? "¿Quitar las metas completadas?" : "¿Vaciar toda tu Wishlist?";
  scope.textContent = fulfilledOnly
    ? "Se quitarán de tu Wishlist todas las metas completadas, incluso las que ocultan la búsqueda o los filtros. Conservarás tus metas pendientes y todas las cartas de tu colección."
    : "Solo se desactivarán las metas confirmadas. Tus copias, favoritos, notas, condiciones y precios de compra se conservan.";
  const modal = document.getElementById("wishlist-clear-dialog");
  const owner = wishlistOwner();
  const count = document.getElementById("wishlist-clear-confirm-count");
  const confirm = document.getElementById("wishlist-clear-confirm-btn");
  const request = ++clearRequest;
  clearSnapshot = null;
  clearLoading = true;
  confirm.textContent = fulfilledOnly ? "Quitar completadas" : "Vaciar Wishlist";
  count.textContent = "Verificando todas tus metas…";
  confirm.disabled = true;
  modal.showModal();
  document.getElementById("wishlist-clear-cancel-btn").focus();
  syncWishlistControls();
  try {
    const snapshot = await apiFetch("/api/wishlist/clear", { cache: "no-store" });
    if (request !== clearRequest) return;
    if (owner !== wishlistOwner()) throw new Error("La sesión cambió.");
    if (!Array.isArray(snapshot)) throw new Error("Datos de Wishlist no válidos.");
    if (fulfilledOnly && snapshot.some(goal => typeof goal.revision !== "string")) {
      count.textContent = "Actualiza el servicio de Wishlist antes de continuar.";
      return;
    }
    const goals = fulfilledOnly ? snapshot.filter(goal => getWishlistProgress({
      totalOwned: goal.quantityNormal + goal.quantityFoil,
      wishlistTargetQty: goal.wishlistTargetQty,
    }).isFulfilled) : snapshot;
    clearSnapshot = { owner, goals, fulfilledOnly };
    const amount = `${goals.length} ${goals.length === 1 ? "meta" : "metas"}`;
    if (fulfilledOnly) {
      if (goals.length) {
        title.textContent = goals.length === 1 ? "¿Quitar 1 meta completada?" : `¿Quitar las ${amount} completadas?`;
        confirm.textContent = `Quitar ${amount}`;
      }
      count.textContent = goals.length ? "" : "Ya no hay metas completadas.";
    } else {
      count.textContent = goals.length
        ? `Se desactivarán ${amount} activas, incluidas las completadas y las que no ves por los filtros.`
        : "Tu Wishlist ya está vacía.";
    }
    confirm.disabled = goals.length === 0;
  } catch (err) {
    if (request !== clearRequest) return;
    count.textContent = "No se pudieron verificar las metas. Cancela e inténtalo de nuevo.";
  } finally {
    if (request === clearRequest) {
      clearLoading = false;
      syncWishlistControls();
    }
  }
}

async function confirmClearWishlist() {
  if (clearLoading || !clearSnapshot?.goals.length) return;
  const { owner, goals, fulfilledOnly } = clearSnapshot;
  if (owner !== wishlistOwner()) {
    closeClearWishlistDialog();
    showSnackbar("La sesión cambió. Vuelve a confirmar la operación.");
    return;
  }
  clearLoading = true;
  clearExecuting = true;
  const confirm = document.getElementById("wishlist-clear-confirm-btn");
  const cancel = document.getElementById("wishlist-clear-cancel-btn");
  const count = document.getElementById("wishlist-clear-confirm-count");
  const feedback = document.getElementById("wishlist-clear-status");
  confirm.disabled = true;
  cancel.disabled = true;
  count.textContent = "Desactivando las metas confirmadas…";
  syncWishlistControls();
  try {
    const result = await apiFetch("/api/wishlist/clear", {
      method: "POST",
      body: JSON.stringify({ goals, fulfilledOnly, owner: owner === "guest" || owner === "local" ? null : owner }),
    });
    if (owner !== wishlistOwner()) return;
    if (!Array.isArray(result.cleared) || !Array.isArray(result.skipped) || !Array.isArray(result.failed)) throw new Error("Resultado incompleto.");
    const { cleared, skipped, failed } = result;
    if (cleared.length + skipped.length + failed.length !== goals.length) throw new Error("Resultado incompleto.");
    feedback.textContent = `${cleared.length} ${cleared.length === 1 ? "meta desactivada" : "metas desactivadas"}.${skipped.length ? ` ${skipped.length} ${skipped.length === 1 ? "cambió y se conservó" : "cambiaron y se conservaron"}.` : ""}${failed.length ? ` ${failed.length} ${failed.length === 1 ? "no se pudo actualizar" : "no se pudieron actualizar"}.` : ""}${skipped.length || failed.length ? " Revisa la lista y vuelve a confirmar si quieres quitar las restantes." : ""}`;
  } catch (err) {
    if (owner !== wishlistOwner()) return;
    feedback.textContent = "No se pudo confirmar la operación. Actualiza la lista y revisa las metas restantes antes de reintentar.";
  } finally {
    clearSnapshot = null;
    clearLoading = false;
    clearExecuting = false;
    cancel.disabled = false;
    closeClearWishlistDialog();
    await Promise.allSettled([loadWishlist(true), actions.loadKpis?.(), actions.loadEditions?.(), actions.loadCards?.()]);
    syncWishlistControls();
  }
}

export function bindWishlistEvents() {
  if (eventsBound) return;
  eventsBound = true;
  window.addEventListener("hocg-decklog-session", () => {
    if (document.getElementById("wishlist-clear-dialog")?.open) closeClearWishlistDialog();
  });
  document.getElementById("wishlist-empty-all-btn")?.addEventListener("click", () => openClearWishlistDialog(false));
  document.getElementById("wishlist-remove-fulfilled-btn")?.addEventListener("click", () => openClearWishlistDialog(true));
  document.getElementById("wishlist-clear-confirm-btn")?.addEventListener("click", confirmClearWishlist);
  document.getElementById("wishlist-clear-cancel-btn")?.addEventListener("click", closeClearWishlistDialog);
  document.getElementById("wishlist-clear-dialog")?.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const buttons = [...event.currentTarget.querySelectorAll("button:not(:disabled)")];
    const first = buttons[0], last = buttons.at(-1);
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  });
  document.getElementById("wishlist-clear-dialog")?.addEventListener("cancel", event => {
    event.preventDefault();
    closeClearWishlistDialog();
  });

  document.getElementById("wishlist-open-add-btn")?.addEventListener("click", openWishlistAddModal);
  document.getElementById("wishlist-open-pdf-btn")?.addEventListener("click", () => {
    actions.openWishlistPdfModal?.();
  });
  document.getElementById("wishlist-copy-text-btn")?.addEventListener("click", copyWishlistTextToClipboard);
  document.getElementById("wishlist-export-json-btn")?.addEventListener("click", exportWishlistJson);
  document.getElementById("wishlist-show-fulfilled-btn")?.addEventListener("click", () => {
    state.wishlist.status = "fulfilled";
    state.wishlist.visibleLimit = PAGE_STEP;
    renderWishlistView();
  });

  document.getElementById("wishlist-filter-q")?.addEventListener("input", (e) => {
    const val = e.target.value;
    document.getElementById("wishlist-filter-q-clear")?.classList.toggle("hidden", !val.trim());
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.wishlist.q = val;
      state.wishlist.visibleLimit = PAGE_STEP;
      renderWishlistView();
    }, 180);
  });

  document.getElementById("wishlist-filter-q-clear")?.addEventListener("click", () => {
    clearTimeout(searchTimer);
    const inp = document.getElementById("wishlist-filter-q");
    if (inp) {
      inp.value = "";
      inp.focus();
    }
    state.wishlist.q = "";
    state.wishlist.visibleLimit = PAGE_STEP;
    renderWishlistView();
  });

  document.getElementById("wishlist-filter-edition")?.addEventListener("change", (e) => {
    state.wishlist.group_id = e.target.value;
    state.wishlist.visibleLimit = PAGE_STEP;
    renderWishlistView();
  });

  document.getElementById("wishlist-filter-rarity")?.addEventListener("change", (e) => {
    state.wishlist.rarity = e.target.value;
    state.wishlist.visibleLimit = PAGE_STEP;
    renderWishlistView();
  });

  document.getElementById("wishlist-filter-sort")?.addEventListener("change", (e) => {
    state.wishlist.sort = e.target.value || "price_desc";
    state.wishlist.visibleLimit = PAGE_STEP;
    renderWishlistView();
  });

  document.querySelectorAll("#wishlist-status-chips [data-wish-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.wishlist.status = btn.getAttribute("data-wish-status") || "all";
      state.wishlist.visibleLimit = PAGE_STEP;
      renderWishlistView();
    });
  });

  document.querySelectorAll("#wishlist-category-chips [data-wish-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.wishlist.category = btn.getAttribute("data-wish-cat") || "all";
      state.wishlist.visibleLimit = PAGE_STEP;
      renderWishlistView();
    });
  });

  document.getElementById("wishlist-clear-filters-btn")?.addEventListener("click", resetWishlistFilters);

  document.getElementById("wishlist-view-grid")?.addEventListener("click", () => {
    if (state.wishlist.viewMode === "grid") return;
    state.wishlist.viewMode = "grid";
    localStorage.setItem("hocg-wishlist-view", "grid");
    renderWishlistView();
  });

  document.getElementById("wishlist-view-list")?.addEventListener("click", () => {
    if (state.wishlist.viewMode === "list") return;
    state.wishlist.viewMode = "list";
    localStorage.setItem("hocg-wishlist-view", "list");
    renderWishlistView();
  });

  document.getElementById("wishlist-items-container")?.addEventListener("click", (e) => {
    const targetBtn = e.target.closest("[data-wish-target-delta]");
    if (targetBtn) {
      e.stopPropagation();
      const [pidStr, deltaStr] = targetBtn.getAttribute("data-wish-target-delta").split(":");
      const pid = Number(pidStr);
      const delta = Number(deltaStr);
      const card = (state.wishlist.items || []).find((c) => Number(c.productId) === pid);
      if (!card) return;
      const currentTarget = Math.max(1, Number(card.wishlistTargetQty || 1));
      const rawNext = currentTarget + delta;
      if (rawNext <= 0) {
        handleWishlistItemMutation(pid, async () => {
          const updated = await apiFetch(`/api/collection/${pid}`, {
            method: "POST",
            body: JSON.stringify({ isWishlist: false, wishlistTargetQty: 1 }),
          });
          if (updated) showSnackbar(`${updated.name} quitada de Wishlist`);
          return updated;
        });
        return;
      }
      const nextTarget = Math.min(99, rawNext);
      if (nextTarget === currentTarget) return;
      handleWishlistItemMutation(pid, async () => {
        const updated = await apiFetch(`/api/collection/${pid}`, {
          method: "POST",
          body: JSON.stringify({ isWishlist: true, wishlistTargetQty: nextTarget }),
        });
        if (updated) showSnackbar(`♥ ${updated.name} en Wishlist (×${nextTarget})`);
        return updated;
      });
      return;
    }

    const acquireBtn = e.target.closest("[data-wish-acquire]");
    if (acquireBtn) {
      e.stopPropagation();
      const pid = Number(acquireBtn.getAttribute("data-wish-acquire"));
      handleWishlistItemMutation(pid, async () => {
        const updated = await apiFetch(`/api/collection/${pid}/adjust`, {
          method: "PATCH",
          body: JSON.stringify({ delta: 1 }),
        });
        if (updated) {
          const prog = getWishlistProgress(updated);
          if (!prog.isFulfilled) showSnackbar(`${updated.name}: ${prog.owned}/${prog.target} en colección`);
        }
        return updated;
      });
      return;
    }

    const tradeBtn = e.target.closest("[data-wish-trade]");
    if (tradeBtn) {
      e.stopPropagation();
      const pid = Number(tradeBtn.getAttribute("data-wish-trade"));
      const card = (state.wishlist.items || []).find((c) => Number(c.productId) === pid);
      if (card) actions.openTradeEditor?.(null, "buy", card);
      return;
    }

    const removeBtn = e.target.closest("[data-wish-remove]");
    if (removeBtn) {
      e.stopPropagation();
      const pid = Number(removeBtn.getAttribute("data-wish-remove"));
      handleWishlistItemMutation(pid, async () => {
        const updated = await apiFetch(`/api/collection/${pid}`, {
          method: "POST",
          body: JSON.stringify({ isWishlist: false }),
        });
        if (updated) showSnackbar(`${updated.name} quitada de Wishlist`);
        return updated;
      });
      return;
    }

    const favBtn = e.target.closest("[data-wish-fav]");
    if (favBtn) {
      e.stopPropagation();
      const pid = Number(favBtn.getAttribute("data-wish-fav"));
      handleWishlistItemMutation(pid, async () => {
        const updated = await apiFetch(`/api/collection/${pid}/adjust`, {
          method: "PATCH",
          body: JSON.stringify({ toggleFavorite: true }),
        });
        if (updated) {
          showSnackbar(
            updated.isFavorite
              ? `★ ${updated.name} marcada como favorita`
              : `${updated.name} quitada de favoritas`
          );
        }
        return updated;
      });
      return;
    }

    const detailEl = e.target.closest("[data-wish-open-detail]");
    if (detailEl) {
      const pid = Number(detailEl.getAttribute("data-wish-open-detail"));
      actions.openCardModal?.(pid);
    }
  });

  bindWishlistPickerEvents({
    onWishlistChanged: async (updatedCard) => {
      upsertWishlistStateItem(updatedCard);
      await syncCrossViewsAfterMutation(updatedCard);
    },
  });
}
