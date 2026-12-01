import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { MAIN_GROUP_ORDER_RANK } from "../../core/constants.js";
import { escapeHtml, fmtMoney, getDeckGroupCategory } from "../../core/formatters.js";

const MAX_REPLACEMENTS = 30;
const MAX_MULLIGAN_PER_LANE = 25;
const TECH_PER_PAGE = 12;

let pickersEventsBound = false;
let techSearchTimer = null;
let pickerHooks = {
  getDraft: null,
  onChange: null,
};

let uiState = {
  mulliganQuery: "",
  techQuery: "",
  techCardType: "",
  techPage: 1,
  techTotalPages: 1,
  techTotal: 0,
  techItems: [],
  techLoading: false,
  techError: "",
};

function normalizeCardRefFromItem(item) {
  const price =
    item?.marketPrice !== null && item?.marketPrice !== undefined
      ? Number(item.marketPrice)
      : item?.foilMarketPrice !== null && item?.foilMarketPrice !== undefined
        ? Number(item.foilMarketPrice)
        : null;
  return {
    productId: Number(item.productId),
    cardNumber: String(item.cardNumber || ""),
    name: String(item.name || `#${item.productId}`),
    rarity: String(item.rarity || ""),
    color: String(item.color || ""),
    cardType: String(item.cardType || ""),
    bloomLevel: String(item.bloomLevel || ""),
    imageUrl: String(item.imageUrl || ""),
    marketPrice: Number.isFinite(price) ? price : null,
    ownedQuantity: Number(item.ownedQuantity ?? item.totalOwned ?? 0),
  };
}

export function getOrderedMainRecipeCards(cards) {
  const merged = new Map();
  for (const c of cards || []) {
    if (!c || (c.zone || "main") === "cheer") continue;
    const pid = Number(c.productId);
    if (!Number.isFinite(pid) || pid <= 0) continue;
    const prev = merged.get(pid);
    if (prev) {
      prev.quantity = Number(prev.quantity || 0) + Number(c.quantity || 1);
    } else {
      merged.set(pid, {
        ...normalizeCardRefFromItem(c),
        quantity: Number(c.quantity || 1),
      });
    }
  }

  return Array.from(merged.values()).sort((a, b) => {
    const ra = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(a)] || 9;
    const rb = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(b)] || 9;
    if (ra !== rb) return ra - rb;
    return (
      String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  });
}

export function reconcileMulliganSelections(cards, mulliganFirst = [], mulliganSecond = []) {
  const mainCards = getOrderedMainRecipeCards(cards);
  const byPid = new Map();
  const byCode = new Map();

  for (const c of mainCards) {
    byPid.set(Number(c.productId), c);
    const code = String(c.cardNumber || "").trim().toUpperCase();
    if (code && !byCode.has(code)) byCode.set(code, c);
  }

  const filterList = (list) => {
    const seen = new Set();
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const pid = Number(raw?.productId);
      const code = String(raw?.cardNumber || "").trim().toUpperCase();
      const matched = (Number.isFinite(pid) && byPid.get(pid)) || (code && byCode.get(code));
      if (!matched) continue;
      if (seen.has(matched.productId)) continue;
      seen.add(matched.productId);
      out.push(normalizeCardRefFromItem(matched));
      if (out.length >= MAX_MULLIGAN_PER_LANE) break;
    }
    return out;
  };

  return {
    mulliganFirst: filterList(mulliganFirst),
    mulliganSecond: filterList(mulliganSecond),
  };
}

export function resetPresetPickersUi() {
  clearTimeout(techSearchTimer);
  uiState = {
    mulliganQuery: "",
    techQuery: "",
    techCardType: "",
    techPage: 1,
    techTotalPages: 1,
    techTotal: 0,
    techItems: [],
    techLoading: false,
    techError: "",
  };

  const searchInput = document.getElementById("preset-tech-search");
  if (searchInput) searchInput.value = "";
  document.getElementById("preset-tech-search-clear")?.classList.add("hidden");
  document.querySelectorAll("#preset-tech-type-chips [data-preset-tech-type]").forEach((btn) => {
    btn.classList.toggle("active", (btn.getAttribute("data-preset-tech-type") || "") === "");
  });

  const mulliganInput = document.getElementById("preset-mulligan-search-input");
  if (mulliganInput) mulliganInput.value = "";
  document.getElementById("preset-mulligan-search-clear")?.classList.add("hidden");
}

function renderMulliganLaneHtml(laneKey, title, items) {
  return `
    <div class="preset-mulligan-lane is-${laneKey}">
      <div class="preset-mulligan-lane-head">
        <strong>${escapeHtml(title)}</strong>
        <span class="chip-count">${items.length}</span>
      </div>
      <div class="preset-mulligan-lane-chips">
        ${
          items.length
            ? items
                .map(
                  (c) => `
                    <span class="preset-mulligan-pill">
                      ${
                        c.imageUrl
                          ? `<img class="preset-mulligan-pill-thumb" src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" />`
                          : ""
                      }
                      <span class="preset-mulligan-pill-label" title="${escapeHtml(c.name)} (${escapeHtml(c.cardNumber || "")})">
                        ${escapeHtml(c.name)}
                        ${c.cardNumber ? `<small>${escapeHtml(c.cardNumber)}</small>` : ""}
                      </span>
                      <button
                        class="preset-mulligan-pill-remove"
                        type="button"
                        data-mulligan-remove="${laneKey}"
                        data-pid="${c.productId}"
                        aria-label="Quitar ${escapeHtml(c.name)}">✕</button>
                    </span>`
                )
                .join("")
            : `<span class="muted-text preset-mulligan-lane-empty">Sin cartas seleccionadas aún.</span>`
        }
      </div>
    </div>`;
}

export function renderPresetMulliganEditor(draft) {
  const host = document.getElementById("preset-mulligan-editor-host");
  if (!host || !draft) return;

  const mainCards = getOrderedMainRecipeCards(draft.cards);
  if (!mainCards.length) {
    host.innerHTML = `
      <div class="preset-recipe-empty muted-text">
        Carga primero una receta en la sección 1 para seleccionar aquí qué cartas buscar en tu mano inicial al <strong>partir primero</strong> o <strong>partir segundo</strong>.
      </div>`;
    return;
  }

  if (!host.querySelector(".preset-mulligan-shell")) {
    host.innerHTML = `
      <div class="preset-mulligan-shell">
        <div class="preset-mulligan-toolbar">
          <div class="search-field has-clear">
            <svg viewBox="0 0 24 24" class="search-icon"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
            <input id="preset-mulligan-search-input" type="search" placeholder="Filtrar cartas del mazo por nombre, código o Bloom..." autocomplete="off" />
            <button id="preset-mulligan-search-clear" class="search-clear-btn hidden" type="button" aria-label="Limpiar filtro">✕</button>
          </div>
          <div class="preset-mulligan-toolbar-right">
            <span id="preset-mulligan-counts" class="preset-mulligan-counts"></span>
            <button id="preset-mulligan-clear-all-btn" class="text-btn danger" type="button">Limpiar selección</button>
          </div>
        </div>
        <div id="preset-mulligan-lanes" class="preset-mulligan-selected-lanes"></div>
        <div id="preset-mulligan-deck-grid" class="preset-mulligan-deck-grid"></div>
      </div>`;
  }

  const firstList = Array.isArray(draft.mulliganFirst) ? draft.mulliganFirst : [];
  const secondList = Array.isArray(draft.mulliganSecond) ? draft.mulliganSecond : [];
  const firstSet = new Set(firstList.map((c) => Number(c.productId)));
  const secondSet = new Set(secondList.map((c) => Number(c.productId)));

  const countsEl = document.getElementById("preset-mulligan-counts");
  if (countsEl) {
    countsEl.textContent = `1° Primero: ${firstList.length} · 2° Segundo: ${secondList.length}`;
  }
  const clearAllBtn = document.getElementById("preset-mulligan-clear-all-btn");
  if (clearAllBtn) {
    clearAllBtn.disabled = firstList.length === 0 && secondList.length === 0;
  }

  const searchInput = document.getElementById("preset-mulligan-search-input");
  if (searchInput && searchInput.value !== uiState.mulliganQuery) {
    searchInput.value = uiState.mulliganQuery;
  }
  document
    .getElementById("preset-mulligan-search-clear")
    ?.classList.toggle("hidden", !String(uiState.mulliganQuery || "").trim());

  const lanesHost = document.getElementById("preset-mulligan-lanes");
  if (lanesHost) {
    lanesHost.innerHTML =
      renderMulliganLaneHtml("first", "1° Cartas para partir primero", firstList) +
      renderMulliganLaneHtml("second", "2° Cartas para partir segundo", secondList);
  }

  const q = String(uiState.mulliganQuery || "").trim().toLowerCase();
  const visibleCards = q
    ? mainCards.filter((c) =>
        `${c.name} ${c.cardNumber} ${c.bloomLevel} ${c.cardType}`.toLowerCase().includes(q)
      )
    : mainCards;

  const gridHost = document.getElementById("preset-mulligan-deck-grid");
  if (!gridHost) return;

  if (!visibleCards.length) {
    gridHost.innerHTML = `<div class="muted-text" style="grid-column:1/-1;padding:12px;">Ninguna carta del Main Deck coincide con "${escapeHtml(uiState.mulliganQuery)}".</div>`;
    return;
  }

  gridHost.innerHTML = visibleCards
    .map((c) => {
      const pid = Number(c.productId);
      const isFirst = firstSet.has(pid);
      const isSecond = secondSet.has(pid);
      const subTag = c.bloomLevel || c.cardType || "";
      return `
        <div class="preset-mulligan-pick-card ${isFirst || isSecond ? "is-selected" : ""}">
          <div class="preset-mulligan-pick-main">
            ${
              c.imageUrl
                ? `<img class="preset-mulligan-pick-thumb" data-preset-open-card="${pid}" src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" loading="lazy" />`
                : `<div class="preset-pick-thumb-fallback">?</div>`
            }
            <div class="preset-mulligan-pick-info">
              <strong class="preset-mulligan-pick-name" data-preset-open-card="${pid}" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</strong>
              <div class="preset-mulligan-pick-meta">
                <span>${escapeHtml(c.cardNumber || `#${pid}`)}</span>
                ${subTag ? `<span class="attr-chip">${escapeHtml(subTag)}</span>` : ""}
                <span class="preset-mulligan-qty">×${Number(c.quantity || 1)}</span>
              </div>
            </div>
          </div>
          <div class="preset-mulligan-pick-toggles">
            <button
              type="button"
              class="preset-mulligan-toggle is-first ${isFirst ? "active" : ""}"
              data-mulligan-toggle="first"
              data-pid="${pid}"
              aria-pressed="${isFirst ? "true" : "false"}">
              ${isFirst ? "✓ " : ""}1° Primero
            </button>
            <button
              type="button"
              class="preset-mulligan-toggle is-second ${isSecond ? "active" : ""}"
              data-mulligan-toggle="second"
              data-pid="${pid}"
              aria-pressed="${isSecond ? "true" : "false"}">
              ${isSecond ? "✓ " : ""}2° Segundo
            </button>
          </div>
        </div>`;
    })
    .join("");
}

export function renderPresetTechResults(draft) {
  const metaEl = document.getElementById("preset-tech-results-meta");
  const gridEl = document.getElementById("preset-tech-results");
  const pagerEl = document.getElementById("preset-tech-pagination");
  if (!gridEl) return;

  if (uiState.techLoading) {
    if (metaEl) metaEl.textContent = "Buscando cartas en el catálogo...";
    gridEl.innerHTML = `<div class="muted-text" style="grid-column:1/-1;padding:14px;">Cargando cartas...</div>`;
    if (pagerEl) pagerEl.innerHTML = "";
    return;
  }

  if (uiState.techError) {
    if (metaEl) metaEl.textContent = "No se pudo consultar el catálogo";
    gridEl.innerHTML = `<div class="muted-text" style="grid-column:1/-1;padding:14px;">${escapeHtml(uiState.techError)}</div>`;
    if (pagerEl) pagerEl.innerHTML = "";
    return;
  }

  if (metaEl) {
    metaEl.textContent = uiState.techTotal
      ? `Mostrando ${uiState.techItems.length} de ${uiState.techTotal} cartas (pág. ${uiState.techPage} de ${uiState.techTotalPages})`
      : "0 cartas encontradas";
  }

  const selectedIds = new Set(
    (draft?.replacementOptions || []).map((opt) => Number(opt.productId))
  );

  if (!uiState.techItems.length) {
    gridEl.innerHTML = `<div class="muted-text" style="grid-column:1/-1;padding:14px;">Sin coincidencias. Prueba otro término o tipo de carta.</div>`;
    if (pagerEl) pagerEl.innerHTML = "";
    return;
  }

  gridEl.innerHTML = uiState.techItems
    .map((entry) => {
      const card = normalizeCardRefFromItem(entry);
      const pid = card.productId;
      const added = selectedIds.has(pid);
      return `
        <div class="preset-tech-result-card ${added ? "is-added" : ""}">
          <div class="preset-tech-result-top">
            ${
              card.imageUrl
                ? `<img class="preset-tech-thumb" data-preset-open-card="${pid}" src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" loading="lazy" />`
                : `<div class="preset-pick-thumb-fallback">?</div>`
            }
            <div class="preset-tech-result-info">
              <strong class="preset-tech-result-name" data-preset-open-card="${pid}" title="${escapeHtml(card.name)}">${escapeHtml(card.name)}</strong>
              <div class="preset-tech-result-meta">
                <span>${escapeHtml(card.cardNumber || `#${pid}`)}</span>
                ${card.rarity ? `<span class="attr-chip">${escapeHtml(card.rarity)}</span>` : ""}
              </div>
              <div class="preset-tech-result-sub">
                <span>${escapeHtml(card.color || card.cardType || "")}</span>
                <strong>${fmtMoney(card.marketPrice)}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            class="${added ? "outlined-btn is-selected-tech" : "tonal-btn"} preset-tech-add-btn"
            data-tech-add="${pid}"
            ${added ? "disabled" : ""}>
            ${added ? "✓ Agregada" : "+ Agregar opción"}
          </button>
        </div>`;
    })
    .join("");

  if (pagerEl) {
    if (uiState.techTotalPages <= 1) {
      pagerEl.innerHTML = "";
    } else {
      pagerEl.innerHTML = `
        <button class="outlined-btn compact-action-btn" data-tech-page="${uiState.techPage - 1}" type="button" ${uiState.techPage <= 1 ? "disabled" : ""}>← Anterior</button>
        <span class="muted-text" style="font-size:0.78rem;">Página ${uiState.techPage} / ${uiState.techTotalPages}</span>
        <button class="outlined-btn compact-action-btn" data-tech-page="${uiState.techPage + 1}" type="button" ${uiState.techPage >= uiState.techTotalPages ? "disabled" : ""}>Siguiente →</button>`;
    }
  }
}

export function renderPresetReplacementOptions(draft) {
  const host = document.getElementById("preset-replacements-selected");
  const countEl = document.getElementById("preset-tech-selected-count");
  const list = Array.isArray(draft?.replacementOptions) ? draft.replacementOptions : [];

  if (countEl) {
    countEl.textContent = `${list.length} / ${MAX_REPLACEMENTS}`;
  }
  if (!host) return;

  if (!list.length) {
    host.innerHTML = `
      <div class="preset-recipe-empty muted-text">
        Todavía no agregas opciones de reemplazo. Busca cartas del catálogo a la izquierda para sugerir techs y explicar cuándo o por qué incorporarlas.
      </div>`;
    return;
  }

  host.innerHTML = list
    .map((item) => {
      const pid = Number(item.productId);
      const note = String(item.note || "");
      return `
        <div class="preset-tech-selected-card" data-tech-card="${pid}">
          <div class="preset-tech-selected-top">
            ${
              item.imageUrl
                ? `<img class="preset-tech-thumb" data-preset-open-card="${pid}" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
                : `<div class="preset-pick-thumb-fallback">?</div>`
            }
            <div class="preset-tech-selected-info">
              <strong class="preset-tech-result-name" data-preset-open-card="${pid}">${escapeHtml(item.name)}</strong>
              <div class="preset-tech-result-meta">
                <span>${escapeHtml(item.cardNumber || `#${pid}`)}</span>
                ${item.rarity ? `<span class="attr-chip">${escapeHtml(item.rarity)}</span>` : ""}
                ${item.color ? `<span class="attr-chip">${escapeHtml(item.color)}</span>` : ""}
                <strong>${fmtMoney(item.marketPrice)}</strong>
              </div>
            </div>
            <button class="text-btn danger preset-tech-remove-btn" data-tech-remove="${pid}" type="button">Quitar</button>
          </div>
          <div class="field-group" style="margin-top:8px;">
            <div class="field-label-row">
              <label for="preset-tech-note-${pid}">Por qué agregar esta carta (tech)</label>
              <span class="field-char-counter preset-tech-note-counter">${note.length} / 400</span>
            </div>
            <textarea
              id="preset-tech-note-${pid}"
              class="preset-tech-note-input"
              data-tech-note-pid="${pid}"
              rows="2"
              maxlength="400"
              placeholder="Ej. Útil contra mazos Aggro para recuperar ritmo o en lugar de 1 copia de...">${escapeHtml(note)}</textarea>
          </div>
        </div>`;
    })
    .join("");
}

export async function loadPresetTechCatalog(draft, { resetPage = false } = {}) {
  if (resetPage) uiState.techPage = 1;
  uiState.techLoading = true;
  uiState.techError = "";
  renderPresetTechResults(draft);

  const params = new URLSearchParams({
    item_category: "card",
    page: String(uiState.techPage),
    per_page: String(TECH_PER_PAGE),
    sort: "number_asc",
  });
  if (String(uiState.techQuery || "").trim()) params.set("q", uiState.techQuery.trim());
  if (String(uiState.techCardType || "").trim()) params.set("card_type", uiState.techCardType.trim());

  try {
    const res = await apiFetch(`/api/cards?${params.toString()}`);
    uiState.techLoading = false;
    uiState.techItems = Array.isArray(res?.items) ? res.items : [];
    uiState.techTotal = Number(res?.total || 0);
    uiState.techPage = Number(res?.page || 1);
    uiState.techTotalPages = Math.max(1, Number(res?.totalPages || 1));
    renderPresetTechResults(draft);
  } catch (err) {
    uiState.techLoading = false;
    uiState.techItems = [];
    uiState.techError = err?.message || "Error consultando catálogo";
    renderPresetTechResults(draft);
  }
}

export function rerenderPresetPickersCurrency(draft) {
  if (!draft) return;
  renderPresetTechResults(draft);
  renderPresetReplacementOptions(draft);
}

function toggleMulliganSelection(draft, lane, pid) {
  if (!draft) return;
  const field = lane === "second" ? "mulliganSecond" : "mulliganFirst";
  const current = Array.isArray(draft[field]) ? draft[field] : [];
  const existsIdx = current.findIndex((c) => Number(c.productId) === pid);

  if (existsIdx >= 0) {
    current.splice(existsIdx, 1);
    draft[field] = current;
  } else {
    if (current.length >= MAX_MULLIGAN_PER_LANE) {
      showSnackbar(`Máximo ${MAX_MULLIGAN_PER_LANE} cartas por lista de Mulligan.`);
      return;
    }
    const card = getOrderedMainRecipeCards(draft.cards).find((c) => Number(c.productId) === pid);
    if (!card) return;
    current.push(normalizeCardRefFromItem(card));
    draft[field] = current;
  }

  renderPresetMulliganEditor(draft);
  pickerHooks.onChange?.();
}

function addTechCardToDraft(draft, pid) {
  if (!draft) return;
  const list = Array.isArray(draft.replacementOptions) ? draft.replacementOptions : [];
  if (list.some((item) => Number(item.productId) === pid)) return;
  if (list.length >= MAX_REPLACEMENTS) {
    showSnackbar(`Máximo ${MAX_REPLACEMENTS} opciones de reemplazo por mazo.`);
    return;
  }
  const source = uiState.techItems.find((item) => Number(item.productId) === pid);
  if (!source) return;
  list.push({
    ...normalizeCardRefFromItem(source),
    note: "",
  });
  draft.replacementOptions = list;
  renderPresetTechResults(draft);
  renderPresetReplacementOptions(draft);
  pickerHooks.onChange?.();
  document.getElementById(`preset-tech-note-${pid}`)?.focus();
}

export function bindPresetPickersEvents({ getDraft, onChange } = {}) {
  pickerHooks = {
    getDraft: typeof getDraft === "function" ? getDraft : null,
    onChange: typeof onChange === "function" ? onChange : null,
  };
  if (pickersEventsBound) return;
  pickersEventsBound = true;

  const mulliganHost = document.getElementById("preset-mulligan-editor-host");
  mulliganHost?.addEventListener("input", (e) => {
    const input = e.target.closest("#preset-mulligan-search-input");
    if (!input) return;
    uiState.mulliganQuery = input.value;
    document
      .getElementById("preset-mulligan-search-clear")
      ?.classList.toggle("hidden", !String(input.value || "").trim());
    const draft = pickerHooks.getDraft?.();
    if (draft) renderPresetMulliganEditor(draft);
  });

  mulliganHost?.addEventListener("click", (e) => {
    const draft = pickerHooks.getDraft?.();
    if (!draft) return;

    const openEl = e.target.closest("[data-preset-open-card]");
    if (openEl) {
      actions.openCardModal?.(Number(openEl.getAttribute("data-preset-open-card")));
      return;
    }

    if (e.target.closest("#preset-mulligan-search-clear")) {
      uiState.mulliganQuery = "";
      renderPresetMulliganEditor(draft);
      document.getElementById("preset-mulligan-search-input")?.focus();
      return;
    }

    if (e.target.closest("#preset-mulligan-clear-all-btn")) {
      draft.mulliganFirst = [];
      draft.mulliganSecond = [];
      renderPresetMulliganEditor(draft);
      pickerHooks.onChange?.();
      return;
    }

    const removeBtn = e.target.closest("[data-mulligan-remove]");
    if (removeBtn) {
      const lane = removeBtn.getAttribute("data-mulligan-remove");
      const pid = Number(removeBtn.getAttribute("data-pid"));
      const field = lane === "second" ? "mulliganSecond" : "mulliganFirst";
      draft[field] = (draft[field] || []).filter((c) => Number(c.productId) !== pid);
      renderPresetMulliganEditor(draft);
      pickerHooks.onChange?.();
      return;
    }

    const toggleBtn = e.target.closest("[data-mulligan-toggle]");
    if (toggleBtn) {
      const lane = toggleBtn.getAttribute("data-mulligan-toggle");
      const pid = Number(toggleBtn.getAttribute("data-pid"));
      toggleMulliganSelection(draft, lane, pid);
    }
  });

  const techSearchEl = document.getElementById("preset-tech-search");
  techSearchEl?.addEventListener("input", (e) => {
    clearTimeout(techSearchTimer);
    uiState.techQuery = e.target.value;
    document
      .getElementById("preset-tech-search-clear")
      ?.classList.toggle("hidden", !String(uiState.techQuery || "").trim());
    techSearchTimer = setTimeout(() => {
      const draft = pickerHooks.getDraft?.();
      if (draft) loadPresetTechCatalog(draft, { resetPage: true });
    }, 220);
  });

  document.getElementById("preset-tech-search-clear")?.addEventListener("click", () => {
    clearTimeout(techSearchTimer);
    uiState.techQuery = "";
    const el = document.getElementById("preset-tech-search");
    if (el) el.value = "";
    document.getElementById("preset-tech-search-clear")?.classList.add("hidden");
    const draft = pickerHooks.getDraft?.();
    if (draft) loadPresetTechCatalog(draft, { resetPage: true });
  });

  document.getElementById("preset-tech-type-chips")?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-preset-tech-type]");
    if (!chip) return;
    uiState.techCardType = chip.getAttribute("data-preset-tech-type") || "";
    document.querySelectorAll("#preset-tech-type-chips [data-preset-tech-type]").forEach((btn) => {
      btn.classList.toggle("active", (btn.getAttribute("data-preset-tech-type") || "") === uiState.techCardType);
    });
    const draft = pickerHooks.getDraft?.();
    if (draft) loadPresetTechCatalog(draft, { resetPage: true });
  });

  document.getElementById("preset-tech-results")?.addEventListener("click", (e) => {
    const draft = pickerHooks.getDraft?.();
    if (!draft) return;

    const openEl = e.target.closest("[data-preset-open-card]");
    if (openEl) {
      actions.openCardModal?.(Number(openEl.getAttribute("data-preset-open-card")));
      return;
    }

    const addBtn = e.target.closest("[data-tech-add]");
    if (addBtn) {
      addTechCardToDraft(draft, Number(addBtn.getAttribute("data-tech-add")));
    }
  });

  document.getElementById("preset-tech-pagination")?.addEventListener("click", (e) => {
    const pageBtn = e.target.closest("[data-tech-page]");
    if (!pageBtn || pageBtn.disabled) return;
    const targetPage = Math.max(1, Number(pageBtn.getAttribute("data-tech-page") || 1));
    uiState.techPage = targetPage;
    const draft = pickerHooks.getDraft?.();
    if (draft) loadPresetTechCatalog(draft, { resetPage: false });
  });

  const selectedHost = document.getElementById("preset-replacements-selected");
  selectedHost?.addEventListener("click", (e) => {
    const draft = pickerHooks.getDraft?.();
    if (!draft) return;

    const openEl = e.target.closest("[data-preset-open-card]");
    if (openEl) {
      actions.openCardModal?.(Number(openEl.getAttribute("data-preset-open-card")));
      return;
    }

    const removeBtn = e.target.closest("[data-tech-remove]");
    if (removeBtn) {
      const pid = Number(removeBtn.getAttribute("data-tech-remove"));
      draft.replacementOptions = (draft.replacementOptions || []).filter(
        (item) => Number(item.productId) !== pid
      );
      renderPresetTechResults(draft);
      renderPresetReplacementOptions(draft);
      pickerHooks.onChange?.();
    }
  });

  selectedHost?.addEventListener("input", (e) => {
    const ta = e.target.closest("[data-tech-note-pid]");
    if (!ta) return;
    const draft = pickerHooks.getDraft?.();
    if (!draft) return;
    const pid = Number(ta.getAttribute("data-tech-note-pid"));
    const nextNote = String(ta.value || "").slice(0, 400);
    const target = (draft.replacementOptions || []).find((item) => Number(item.productId) === pid);
    if (target) {
      target.note = nextNote;
    }
    const counter = ta.closest(".field-group")?.querySelector(".preset-tech-note-counter");
    if (counter) {
      counter.textContent = `${nextNote.length} / 400`;
    }
    pickerHooks.onChange?.({ skipPickerRerender: true });
  });
}
