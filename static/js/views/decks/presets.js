import { coverageContext, coverageForPreset, renderPresetCoverage } from "./preset-coverage.js";
import { bindGalleryMenus } from "./gallery-menu.js";
import { renderEnBadge } from "./en-restrictions-ui.js";
import { escapeHtml, fmtMoney } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { state } from "../../core/state.js";
import {
  filterAndSortDeckPresets,
  getPresetTypeLabel,
  hasActivePresetFilters,
} from "./presets-rules.js";

let presetsSearchTimer = null;
let presetsEventsBound = false;
let handlers = {};

function getTierClass(tier) {
  const clean = String(tier || "A").toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean || "a";
}

function colorDotClass(color) {
  const c = String(color || "").trim().toLowerCase();
  if (["white", "green", "red", "blue", "purple", "yellow", "colorless"].includes(c)) {
    return `dot-${c}`;
  }
  return "dot-colorless";
}

export function updateDeckGalleryTabCounts() {
  const mineCount = document.getElementById("decks-tab-mine-count");
  const presetsCount = document.getElementById("decks-tab-presets-count");
  if (mineCount) mineCount.textContent = String((state.decks || []).length);
  if (presetsCount) presetsCount.textContent = String((state.deckPresets || []).length);
}

export function setDecksGalleryTab(tab) {
  const nextTab = tab === "presets" ? "presets" : "mine";
  state.deckPresetsView.tab = nextTab;

  document.querySelectorAll("#decks-gallery-tabs [data-decks-tab]").forEach((btn) => {
    const active = btn.getAttribute("data-decks-tab") === nextTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  document.getElementById("decks-mine-pane")?.classList.toggle("hidden", nextTab !== "mine");
  document.getElementById("decks-presets-pane")?.classList.toggle("hidden", nextTab !== "presets");

  if (nextTab === "presets") {
    renderDeckPresetsView();
  }
}

function syncPresetFilterControls() {
  const f = state.deckPresetsView;

  const qEl = document.getElementById("presets-filter-q");
  if (qEl && qEl.value !== f.q) qEl.value = f.q || "";
  document
    .getElementById("presets-filter-q-clear")
    ?.classList.toggle("hidden", !String(f.q || "").trim());

  const typeEl = document.getElementById("presets-filter-type");
  if (typeEl) typeEl.value = f.presetType || "all";

  const priceEl = document.getElementById("presets-filter-price-range");
  if (priceEl) priceEl.value = f.priceRange || "all";

  const minEl = document.getElementById("presets-filter-min-price");
  if (minEl && minEl.value !== String(f.minPrice ?? "")) minEl.value = f.minPrice || "";

  const maxEl = document.getElementById("presets-filter-max-price");
  if (maxEl && maxEl.value !== String(f.maxPrice ?? "")) maxEl.value = f.maxPrice || "";

  const sortEl = document.getElementById("presets-filter-sort");
  if (sortEl) sortEl.value = f.sort || "tier_asc";

  document.querySelectorAll("#presets-color-chips [data-preset-color]").forEach((btn) => {
    const active = btn.getAttribute("data-preset-color") === (f.color || "");
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  document.getElementById("presets-filter-tier").value = f.tier || "";
  const activeCount = [f.color, f.tier, f.presetType !== "all", f.priceRange !== "all",
    String(f.minPrice || "").trim() || String(f.maxPrice || "").trim(), f.sort !== "tier_asc"].filter(Boolean).length;
  document.getElementById("presets-filter-summary").textContent = `Filtros (${activeCount})`;

  const clearBtn = document.getElementById("presets-clear-filters-btn");
  if (clearBtn) {
    const active = hasActivePresetFilters(f);
    clearBtn.disabled = !active;
    clearBtn.classList.toggle("has-active-filters", active);
  }
}

function resetPresetFilters() {
  clearTimeout(presetsSearchTimer);
  const currentTab = state.deckPresetsView.tab;
  state.deckPresetsView = {
    tab: currentTab,
    q: "",
    color: "",
    tier: "",
    presetType: "all",
    priceRange: "all",
    minPrice: "",
    maxPrice: "",
    sort: "tier_asc",
  };
  renderDeckPresetsView();
  document.getElementById("presets-filter-q")?.focus();
}

export function renderDeckPresetsView() {
  updateDeckGalleryTabCounts();
  syncPresetFilterControls();

  const host = document.getElementById("deck-presets-grid");
  const metaEl = document.getElementById("presets-results-meta");
  if (!host) return;

  const canManage = hasPermission("decks:manage_presets");
  const allPresets = state.deckPresets || [];
  const context = coverageContext(state.kpis);
  const coverageOption = document.querySelector('#presets-filter-sort option[value="coverage_desc"]');
  const enabled = ["ready", "empty"].includes(context.status);
  if (coverageOption) coverageOption.disabled = !enabled;
  const filtered = filterAndSortDeckPresets(allPresets, state.deckPresetsView);
  if (!enabled && state.deckPresetsView.sort === "coverage_desc") {
    state.deckPresetsView.sort = "tier_asc";
    syncPresetFilterControls();
  }
  if (enabled && state.deckPresetsView.sort === "coverage_desc") {
    filtered.sort((a, b) => {
      const first = coverageForPreset(a, context), second = coverageForPreset(b, context);
      return (second.required ? second.owned / second.required : -1) -
        (first.required ? first.owned / first.required : -1);
    });
  }

  if (metaEl) {
    metaEl.textContent = allPresets.length
      ? `Mostrando ${filtered.length} de ${allPresets.length} ${allPresets.length === 1 ? "mazo recomendado" : "mazos recomendados"}`
      : "0 mazos publicados todavía";
  }

  if (!allPresets.length) {
    host.innerHTML = `
      <div class="panel-card preset-empty-card" style="grid-column:1/-1;">
        <h3>Aún no hay Mazos Trial o Recomendados publicados</h3>
        <p class="muted-text">Explora recetas oficiales y arquetipos por Oshi en cuanto el administrador publique los primeros mazos.</p>
        ${
          canManage
            ? `<div style="margin-top:12px;">
                 <button id="presets-empty-create-btn" class="filled-btn" type="button">+ Crear primer Mazo Recomendado</button>
               </div>`
            : ""
        }
      </div>`;
    if (canManage) {
      document.getElementById("presets-empty-create-btn")?.addEventListener("click", () => {
        handlers.onCreatePreset?.();
      });
    }
    return;
  }

  if (!filtered.length) {
    host.innerHTML = `
      <div class="panel-card preset-empty-card" style="grid-column:1/-1;">
        <h3>Sin coincidencias con los filtros actuales</h3>
        <p class="muted-text">Prueba cambiando el color, tier, rango de precio o texto de búsqueda.</p>
        <div style="margin-top:12px;">
          <button id="presets-empty-reset-btn" class="tonal-btn" type="button">Limpiar filtros</button>
        </div>
      </div>`;
    document.getElementById("presets-empty-reset-btn")?.addEventListener("click", resetPresetFilters);
    return;
  }

  // Una actualización de inventario puede reemplazar el botón recién enfocado tras Escape.
  const active = document.activeElement;
  const focusedRecipe = host.contains(active) && active.matches('[data-preset-action="preview"]')
    ? active.dataset.presetId : null;
  host.innerHTML = filtered
    .map((p) => {
      const idStr = escapeHtml(String(p.id));
      const tier = String(p.tier || "A");
      const tierCls = getTierClass(tier);
      const isTrial = String(p.presetType || "").toLowerCase() === "trial";
      const colors = Array.isArray(p.colors) && p.colors.length ? p.colors : p.oshiColor ? [p.oshiColor] : [];

      return `
        <article class="deck-gallery-card preset-card" data-open-preset="${idStr}">
          <div class="deck-gallery-top">
            ${
              p.oshiImageUrl
                ? `<img class="deck-gallery-thumb" src="${escapeHtml(p.oshiImageUrl)}" alt="${escapeHtml(p.oshiName || p.name)}" loading="lazy" />`
                : `<div class="deck-gallery-thumb-placeholder">Oshi</div>`
            }
            <div class="deck-gallery-info">
              <div class="preset-badge-row">
                <span class="tier-badge tier-${tierCls}">Tier ${escapeHtml(tier)}</span>
                <span class="preset-type-badge ${isTrial ? "is-trial" : "is-recommended"}">${escapeHtml(getPresetTypeLabel(p.presetType))}</span>
              </div>
              <h3 class="deck-gallery-title" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h3>
              <div class="card-sub-meta">
                <span>Oshi: ${escapeHtml(p.oshiName || p.oshiCardNumber || "Sin definir")}</span>
              </div>
            </div>
          </div>

          ${renderEnBadge(p)}
          <div class="preset-meta-chips">
            ${colors
              .map(
                (col) =>
                  `<span class="attr-chip"><span class="color-dot ${colorDotClass(col)}" style="margin-right:4px;"></span>${escapeHtml(col)}</span>`
              )
              .join("")}
            ${p.difficulty ? `<span class="attr-chip">${escapeHtml(p.difficulty)}</span>` : ""}
            ${p.playstyle ? `<span class="attr-chip">${escapeHtml(p.playstyle)}</span>` : ""}
            <span class="attr-chip">${p.oshiProductId ? 1 : 0}·${Number(p.mainCount || 0)}·${Number(p.cheerCount || 0)}</span>
          </div>

          ${renderPresetCoverage(coverageForPreset(p, context))}
          <div class="preset-build-price-row">
            <span class="muted-text">Precio estimado de armado</span>
            <strong class="preset-build-price">${fmtMoney(p.estimatedCostUsd)}</strong>
          </div>

          ${
            p.summary
              ? `<p class="preset-card-summary">${escapeHtml(p.summary)}</p>`
              : ""
          }

          <div class="deck-gallery-actions preset-card-actions">
            <button class="tonal-btn compact-action-btn" data-preset-action="preview" data-preset-id="${idStr}" type="button">Ver receta y guía</button>
            <button class="outlined-btn compact-action-btn" data-preset-action="clone" data-preset-id="${idStr}" type="button">Usar como base</button>
            <button class="outlined-btn compact-action-btn" data-preset-action="compare" data-preset-id="${idStr}" type="button">Comparar con…</button>
          </div>
          ${canManage ? `<details class="deck-gallery-more"><summary aria-label="Más acciones para ${escapeHtml(p.name)}">Más acciones</summary><div class="deck-gallery-menu">
            <button class="deck-mini-btn" data-preset-action="edit" data-preset-id="${idStr}" data-requires-permission="decks:manage_presets" type="button">Editar</button>
            <hr><button class="deck-mini-btn danger" data-preset-action="delete" data-preset-id="${idStr}" data-requires-permission="decks:manage_presets" type="button">Eliminar</button>
          </div></details>` : ""}
        </article>`;
    })
    .join("");

  host.querySelectorAll("[data-open-preset]").forEach((cardEl) => {
    cardEl.addEventListener("click", (e) => {
      if (e.target.closest("[data-preset-action], .deck-gallery-more")) return;
      handlers.onOpenPreview?.(cardEl.getAttribute("data-open-preset"));
    });
  });

  bindGalleryMenus(host);
  if (focusedRecipe) {
    const recipe = [...host.querySelectorAll('[data-preset-action="preview"]')]
      .find(button => button.dataset.presetId === focusedRecipe);
    (recipe || document.getElementById("decks-tab-presets"))?.focus({ preventScroll: true });
  }
  host.querySelectorAll("[data-preset-action]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const presetId = btn.getAttribute("data-preset-id");
      const action = btn.getAttribute("data-preset-action");
      if ((action === "edit" || action === "delete") && !hasPermission("decks:manage_presets")) return;
      if (action === "preview") handlers.onOpenPreview?.(presetId, btn);
      else if (action === "compare") handlers.onCompare?.(presetId, btn);
      else if (action === "clone") handlers.onClonePreset?.(presetId);
      else if (action === "edit") handlers.onEditPreset?.(presetId);
      else if (action === "delete") { await handlers.onDeletePreset?.(presetId); if (btn.isConnected) btn.focus({preventScroll:true}); }
    });
  });
}

export function bindDeckPresetsEvents(nextHandlers = {}) {
  handlers = nextHandlers;
  if (presetsEventsBound) return;
  presetsEventsBound = true;

  document.querySelectorAll("#decks-gallery-tabs [data-decks-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setDecksGalleryTab(btn.getAttribute("data-decks-tab"));
    });
  });

  document.getElementById("new-deck-preset-btn")?.addEventListener("click", () => {
    handlers.onCreatePreset?.();
  });

  document.getElementById("presets-filter-q")?.addEventListener("input", (e) => {
    clearTimeout(presetsSearchTimer);
    const val = e.target.value;
    document
      .getElementById("presets-filter-q-clear")
      ?.classList.toggle("hidden", !String(val || "").trim());
    state.deckPresetsView.q = val;
    presetsSearchTimer = setTimeout(() => {
      renderDeckPresetsView();
    }, 150);
  });

  document.getElementById("presets-filter-q-clear")?.addEventListener("click", () => {
    clearTimeout(presetsSearchTimer);
    state.deckPresetsView.q = "";
    renderDeckPresetsView();
    document.getElementById("presets-filter-q").focus();
  });

  document.querySelectorAll("#presets-color-chips [data-preset-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const color = btn.getAttribute("data-preset-color") || "";
      state.deckPresetsView.color = state.deckPresetsView.color === color ? "" : color;
      renderDeckPresetsView();
    });
  });

  document.getElementById("presets-filter-tier")?.addEventListener("change", (e) => {
    state.deckPresetsView.tier = e.target.value;
    renderDeckPresetsView();
  });

  document.getElementById("presets-filter-type")?.addEventListener("change", (e) => {
    state.deckPresetsView.presetType = e.target.value || "all";
    renderDeckPresetsView();
  });

  document.getElementById("presets-filter-price-range")?.addEventListener("change", (e) => {
    state.deckPresetsView.priceRange = e.target.value || "all";
    state.deckPresetsView.minPrice = "";
    state.deckPresetsView.maxPrice = "";
    renderDeckPresetsView();
  });

  document.getElementById("presets-filter-min-price")?.addEventListener("input", (e) => {
    state.deckPresetsView.minPrice = e.target.value;
    if (e.target.value !== "") state.deckPresetsView.priceRange = "all";
    renderDeckPresetsView();
  });

  document.getElementById("presets-filter-max-price")?.addEventListener("input", (e) => {
    state.deckPresetsView.maxPrice = e.target.value;
    if (e.target.value !== "") state.deckPresetsView.priceRange = "all";
    renderDeckPresetsView();
  });

  document.getElementById("presets-filter-sort")?.addEventListener("change", (e) => {
    state.deckPresetsView.sort = e.target.value || "tier_asc";
    renderDeckPresetsView();
  });

  document.getElementById("presets-clear-filters-btn")?.addEventListener("click", resetPresetFilters);
}
