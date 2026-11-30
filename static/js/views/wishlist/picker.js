import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml, fmtMoney } from "../../core/formatters.js";
import { runtime } from "../../core/state.js";
import { getCardUnitMarketUsd } from "./rules.js";

const PICKER_PER_PAGE = 24;

const pickerState = {
  scope: "all",
  page: 0,
  totalPages: 1,
  total: 0,
  items: [],
  cardMap: new Map(),
  isLoading: false,
  requestSeq: 0,
};

const draftQtyMap = new Map();
const pendingIds = new Set();
let searchTimer = null;
let pickerEventsBound = false;
let changeHandler = null;

function getEls() {
  return {
    modal: document.getElementById("wishlist-add-modal"),
    searchInput: document.getElementById("wishlist-add-search"),
    clearBtn: document.getElementById("wishlist-add-search-clear"),
    countEl: document.getElementById("wishlist-add-count"),
    resultsEl: document.getElementById("wishlist-add-results"),
  };
}

function getDraftQty(pid) {
  const n = Math.trunc(Number(draftQtyMap.get(pid) || 1));
  return Math.max(1, Math.min(99, Number.isFinite(n) ? n : 1));
}

function renderPickerRowHtml(card) {
  const pid = Number(card.productId);
  const price = getCardUnitMarketUsd(card);
  const inWish = Boolean(card.isWishlist);
  const targetQty = Math.max(1, Number(card.wishlistTargetQty || 1));
  const ownedQty = Math.max(0, Number(card.totalOwned || 0));
  const draftQty = getDraftQty(pid);
  const busy = pendingIds.has(pid);

  return `
    <div class="wadd-picker-row ${inWish ? "is-in-wishlist" : ""}" data-wadd-pid="${pid}">
      ${
        card.imageUrl
          ? `<img class="trade-item-thumb" src="${escapeHtml(card.imageUrl)}" alt="" loading="lazy" />`
          : `<div class="trade-item-thumb-ph">?</div>`
      }
      <div class="wadd-picker-info">
        <strong class="wadd-picker-name">${escapeHtml(card.name)}</strong>
        <span class="muted-text wadd-picker-meta">
          ${escapeHtml(card.cardNumber || "S/N")} · ${escapeHtml(card.editionAbbr || card.editionName || "—")} · ${escapeHtml(card.rarity || "—")} · ${fmtMoney(price)}
          ${ownedQty > 0 ? ` · Tienes: ${ownedQty}` : ""}
        </span>
      </div>
      <div class="wadd-picker-actions">
        ${
          inWish
            ? `
              <div class="wadd-inline-target is-in-wishlist" aria-label="Cantidad en Wishlist">
                <button class="step-btn ${targetQty <= 1 ? "is-remove-step" : ""}" data-wadd-target-delta="${pid}:-1" type="button" ${busy ? "disabled" : ""} title="${targetQty <= 1 ? "Quitar de Wishlist" : "Restar cantidad"}" aria-label="${targetQty <= 1 ? "Quitar de Wishlist" : "Restar cantidad"}">−</button>
                <span class="wadd-target-val" title="Cantidad en Wishlist">×${targetQty}</span>
                <button class="step-btn plus" data-wadd-target-delta="${pid}:1" type="button" ${busy || targetQty >= 99 ? "disabled" : ""} aria-label="Sumar cantidad">+</button>
              </div>
              <button class="wish-toggle-btn is-wishlisted wadd-row-btn" data-wadd-remove="${pid}" type="button" ${busy ? "disabled" : ""} title="Quitar de Wishlist">♥ En Wishlist</button>
            `
            : `
              <div class="wadd-inline-target wadd-inline-draft" aria-label="Cantidad a agregar">
                <button class="step-btn" data-wadd-draft-delta="${pid}:-1" type="button" ${busy || draftQty <= 1 ? "disabled" : ""} aria-label="Restar cantidad">−</button>
                <span class="wadd-target-val" title="Cantidad a agregar">×${draftQty}</span>
                <button class="step-btn plus" data-wadd-draft-delta="${pid}:1" type="button" ${busy || draftQty >= 99 ? "disabled" : ""} aria-label="Sumar cantidad">+</button>
              </div>
              <button class="filled-btn compact-action-btn wadd-row-btn" data-wadd-add="${pid}" type="button" ${busy ? "disabled" : ""}>+ Agregar</button>
            `
        }
      </div>
    </div>`;
}

function renderPickerResultsList({ errorMsg = null } = {}) {
  const { countEl, resultsEl } = getEls();
  if (!resultsEl) return;

  if (countEl) {
    if (errorMsg) {
      countEl.textContent = "Error al buscar";
    } else if (pickerState.isLoading && !pickerState.items.length) {
      countEl.textContent = "Buscando cartas...";
    } else {
      countEl.textContent = `Mostrando ${pickerState.items.length.toLocaleString()} de ${Number(pickerState.total || 0).toLocaleString()} resultados`;
    }
  }

  if (errorMsg) {
    resultsEl.innerHTML = `<div class="muted-text trade-picker-empty">${escapeHtml(errorMsg)}</div>`;
    return;
  }

  if (pickerState.isLoading && !pickerState.items.length) {
    resultsEl.innerHTML = `<div class="muted-text trade-picker-empty">Cargando catálogo...</div>`;
    return;
  }

  if (!pickerState.items.length) {
    resultsEl.innerHTML = `<div class="muted-text trade-picker-empty">Sin coincidencias con ese filtro.</div>`;
    return;
  }

  const remaining = Math.max(0, Number(pickerState.total || 0) - pickerState.items.length);
  const footerHtml =
    pickerState.page < pickerState.totalPages && remaining > 0
      ? `<div class="trade-picker-footer">
           <button class="trade-picker-load-more" data-wadd-more="1" type="button" ${pickerState.isLoading ? "disabled" : ""}>
             ${pickerState.isLoading ? "Cargando más..." : `Cargar más (${remaining.toLocaleString()} restantes)`}
           </button>
         </div>`
      : `<div class="trade-picker-footer"><div class="trade-picker-end-msg">Mostrando todas (${pickerState.items.length.toLocaleString()})</div></div>`;

  const prevScroll = resultsEl.scrollTop;
  resultsEl.innerHTML = `
    <div class="wadd-picker-list">
      ${pickerState.items.map(renderPickerRowHtml).join("")}
    </div>
    ${footerHtml}
  `;
  resultsEl.scrollTop = prevScroll;
}

async function fetchPickerPage(page, { reset = false } = {}) {
  const { searchInput } = getEls();
  const q = (searchInput?.value || "").trim();
  const scope = pickerState.scope;

  if (reset) {
    pickerState.page = 0;
    pickerState.totalPages = 1;
    pickerState.total = 0;
    pickerState.items = [];
    pickerState.cardMap.clear();
  }

  if (pickerState.isLoading && !reset) return;
  if (!reset && page > pickerState.totalPages) return;

  const seq = ++pickerState.requestSeq;
  pickerState.isLoading = true;
  renderPickerResultsList();

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("per_page", String(PICKER_PER_PAGE));
  if (q) params.set("q", q);
  if (scope === "cards") {
    params.set("item_category", "card");
  } else if (scope === "sealed") {
    params.set("item_category", "sealed");
  } else if (scope === "missing") {
    params.set("item_category", "all");
    params.set("ownership", "missing");
  } else {
    params.set("item_category", "all");
  }
  params.set("sort", "price_desc");

  try {
    const data = await apiFetch(`/api/cards?${params.toString()}`);
    if (seq !== pickerState.requestSeq) return;
    const incoming = Array.isArray(data?.items) ? data.items : [];
    const nextItems = reset ? [] : pickerState.items.slice();
    for (const c of incoming) {
      const pid = Number(c.productId);
      if (!pickerState.cardMap.has(pid)) {
        pickerState.cardMap.set(pid, c);
        nextItems.push(c);
      }
    }
    pickerState.items = nextItems;
    pickerState.page = Number(data?.page || page);
    pickerState.totalPages = Math.max(1, Number(data?.totalPages || 1));
    pickerState.total = Number(data?.total ?? nextItems.length);
    pickerState.isLoading = false;
    renderPickerResultsList();
  } catch (err) {
    if (seq !== pickerState.requestSeq) return;
    pickerState.isLoading = false;
    renderPickerResultsList({ errorMsg: `Error al buscar: ${err.message}` });
  }
}

async function updateCardWishlistState(pid, payload) {
  if (pendingIds.has(pid)) return;
  pendingIds.add(pid);
  runtime.suppressCloudCardsReloadUntil = Date.now() + 700;
  updateSinglePickerRowDom(pid);

  try {
    const updated = await apiFetch(`/api/collection/${pid}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (updated) {
      pickerState.cardMap.set(pid, updated);
      const idx = pickerState.items.findIndex((c) => Number(c.productId) === pid);
      if (idx >= 0) pickerState.items[idx] = updated;
      await changeHandler?.(updated);
      showSnackbar(
        updated.isWishlist
          ? `♥ ${updated.name} en Wishlist (×${updated.wishlistTargetQty})`
          : `${updated.name} quitada de Wishlist`
      );
    }
  } catch (err) {
    showSnackbar(`Error al actualizar Wishlist: ${err.message}`);
  } finally {
    pendingIds.delete(pid);
    updateSinglePickerRowDom(pid);
  }
}

function updateSinglePickerRowDom(pid) {
  const { resultsEl } = getEls();
  const card = pickerState.cardMap.get(pid);
  const rowEl = resultsEl?.querySelector(`[data-wadd-pid="${pid}"]`);
  if (!rowEl || !card) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = renderPickerRowHtml(card);
  const nextRow = wrap.firstElementChild;
  if (nextRow) rowEl.replaceWith(nextRow);
}

export async function openWishlistAddModal() {
  const { modal, searchInput, clearBtn } = getEls();
  if (!modal) return;

  draftQtyMap.clear();
  pickerState.scope = "all";
  if (searchInput) searchInput.value = "";
  clearBtn?.classList.add("hidden");
  document.querySelectorAll("#wishlist-add-scope-chips [data-wadd-scope]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-wadd-scope") === "all");
  });

  modal.classList.remove("hidden");
  await fetchPickerPage(1, { reset: true });
  searchInput?.focus();
}

export function closeWishlistAddModal() {
  getEls().modal?.classList.add("hidden");
}

export function bindWishlistPickerEvents({ onWishlistChanged } = {}) {
  changeHandler = onWishlistChanged || null;
  if (pickerEventsBound) return;
  pickerEventsBound = true;

  const { modal, searchInput, clearBtn, resultsEl } = getEls();

  document.getElementById("wishlist-add-close")?.addEventListener("click", closeWishlistAddModal);
  document.getElementById("wishlist-add-done-btn")?.addEventListener("click", closeWishlistAddModal);
  modal?.addEventListener("click", (e) => {
    if (e.target.id === "wishlist-add-modal") closeWishlistAddModal();
  });

  searchInput?.addEventListener("input", () => {
    clearBtn?.classList.toggle("hidden", !searchInput.value.trim());
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      fetchPickerPage(1, { reset: true });
    }, 220);
  });

  clearBtn?.addEventListener("click", () => {
    clearTimeout(searchTimer);
    if (!searchInput) return;
    searchInput.value = "";
    clearBtn.classList.add("hidden");
    fetchPickerPage(1, { reset: true });
    searchInput.focus();
  });

  document.querySelectorAll("#wishlist-add-scope-chips [data-wadd-scope]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#wishlist-add-scope-chips .filter-chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      pickerState.scope = btn.getAttribute("data-wadd-scope") || "all";
      fetchPickerPage(1, { reset: true });
    });
  });

  resultsEl?.addEventListener("scroll", () => {
    if (
      !pickerState.isLoading &&
      pickerState.page < pickerState.totalPages &&
      resultsEl.scrollTop + resultsEl.clientHeight >= resultsEl.scrollHeight - 90
    ) {
      fetchPickerPage(pickerState.page + 1);
    }
  });

  resultsEl?.addEventListener("click", (e) => {
    const moreBtn = e.target.closest("[data-wadd-more]");
    if (moreBtn) {
      fetchPickerPage(pickerState.page + 1);
      return;
    }

    const draftDeltaBtn = e.target.closest("[data-wadd-draft-delta]");
    if (draftDeltaBtn) {
      const [pidStr, deltaStr] = draftDeltaBtn.getAttribute("data-wadd-draft-delta").split(":");
      const pid = Number(pidStr);
      const delta = Number(deltaStr);
      const next = Math.max(1, Math.min(99, getDraftQty(pid) + delta));
      draftQtyMap.set(pid, next);
      updateSinglePickerRowDom(pid);
      return;
    }

    const addBtn = e.target.closest("[data-wadd-add]");
    if (addBtn) {
      const pid = Number(addBtn.getAttribute("data-wadd-add"));
      const qty = getDraftQty(pid);
      updateCardWishlistState(pid, { isWishlist: true, wishlistTargetQty: qty });
      return;
    }

    const removeBtn = e.target.closest("[data-wadd-remove]");
    if (removeBtn) {
      const pid = Number(removeBtn.getAttribute("data-wadd-remove"));
      draftQtyMap.delete(pid);
      updateCardWishlistState(pid, { isWishlist: false, wishlistTargetQty: 1 });
      return;
    }

    const deltaBtn = e.target.closest("[data-wadd-target-delta]");
    if (deltaBtn) {
      const [pidStr, deltaStr] = deltaBtn.getAttribute("data-wadd-target-delta").split(":");
      const pid = Number(pidStr);
      const delta = Number(deltaStr);
      const card = pickerState.cardMap.get(pid);
      if (!card) return;
      const currentQty = Math.max(1, Number(card.wishlistTargetQty || 1));
      const nextQty = currentQty + delta;
      if (nextQty <= 0) {
        draftQtyMap.delete(pid);
        updateCardWishlistState(pid, { isWishlist: false, wishlistTargetQty: 1 });
      } else {
        updateCardWishlistState(pid, {
          isWishlist: true,
          wishlistTargetQty: Math.min(99, nextQty),
        });
      }
    }
  });
}
