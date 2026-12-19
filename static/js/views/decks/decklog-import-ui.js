import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import { buildSimplifiedDeckLogView } from "./decklog-simplify.js";
import { renderEnWarnings } from "./en-restrictions-ui.js";
import { evaluateDeckRules } from "./rules.js";
import {
  openDeckEditor,
  renderDeckPanel,
  resetEditingDeckHistory,
  selectOshiForDeck,
  setDeckDirty,
  setDeckMobilePane,
  setDeckRightTab,
  setDeckZoneTab,
  syncDeckBrowserCardsInPlace,
} from "./studio.js";

const DECKLOG_CACHE_TTL_MS = 15 * 60 * 1000;
const DECKLOG_CACHE_PREFIX = "hocg-decklog-en-cache:v1:";
const CODE_RE = /^[A-Za-z0-9]{3,20}$/;

let cachedIndexPromise = null;
const memoryRecipeCache = new Map();

let modalState = {
  activeTab: "list",
  recipe: null,
  sourceMeta: "",
  simplifyRarities: false,
  currentView: null,
  isBusy: false,
};

const REASON_LABELS = {
  inconsistent_base: "No se pudo confirmar la equivalencia de la impresión base",
  verified_base_entry_missing_in_index: "Falta la impresión base en el índice",
  no_base_printing_in_source: "Sin versión base documentada",
  intra_edition_product_conflict: "Varios productos contradictorios en la misma edición",
  multi_edition: "Misma impresión en varias ediciones EN",
  multi_product_same_edition: "Múltiples promos bajo el mismo código y edición",
  discrepancy: "Discrepancia entre catálogo y fuente",
  catalog_rarity_or_edition_mismatch: "Rareza o edición distinta en catálogo",
  missing_product: "Producto ausente en el catálogo activo",
  no_matching_product_in_catalog: "Producto ausente en el catálogo activo",
  product_missing_from_active_catalog: "Producto ausente en el catálogo activo",
  no_candidate_available_in_active_catalog: "Sin candidatos disponibles en el catálogo activo",
  collision: "Colisión de identificador Deck Log",
  duplicate_en_printing_key_collision: "Colisión de identificador Deck Log",
  contradictory_image_ref: "La imagen de la receta contradice al índice auxiliar",
  unknown_edition: "Edición desconocida en la fuente o catálogo",
  unresolved_in_faithful_mode: "Línea pendiente desde la resolución fiel",
  exclusive_promo_without_base: "Promo exclusiva sin versión base conocida",
  ambiguous_or_unverified_base_arts: "Hay varios artes base sin equivalencia verificada",
  verified_base_unavailable_in_active_catalog: "Versión base ausente en el catálogo activo",
};

export function formatDeckLogReasonLabel(reason) {
  const key = String(reason || "").trim();
  return Object.hasOwn(REASON_LABELS, key) ? REASON_LABELS[key] : "Requiere revisión manual";
}

/**
 * Validate user input as an EN Deck Log code or `decklog-en.bushiroad.com` URL.
 * Rejects JP hosts/paths and unrelated URLs before any network request is made.
 */
export function parseDeckLogEnInput(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    throw new Error("Ingresa un código (ej. 3WACT) o enlace EN de Bushiroad Deck Log.");
  }

  if (raw.includes("://") || raw.includes("/")) {
    const candidate = raw.includes("://") ? raw : `https://${raw}`;
    let parsed;
    try {
      parsed = new URL(candidate);
    } catch (_) {
      throw new Error("La URL ingresada no es válida.");
    }
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();

    if (host === "decklog.bushiroad.com" || pathLower.includes("/ja/") || pathLower.includes("/jp/")) {
      throw new Error(
        "Solo se admite Bushiroad Deck Log EN (decklog-en.bushiroad.com). Los mazos JP aún no están soportados."
      );
    }
    if (host !== "decklog-en.bushiroad.com") {
      throw new Error(
        `Dominio no compatible (${host}). Usa https://decklog-en.bushiroad.com/view/... o solo el código.`
      );
    }

    const code = /^https:\/\/decklog-en\.bushiroad\.com\/view\/([a-z0-9]{3,20})\/?$/i.exec(candidate)?.[1];
    if (!code || !CODE_RE.test(code)) {
      throw new Error("No se encontró un código Deck Log válido en la URL EN.");
    }
    return { code, region: "en" };
  }

  if (!CODE_RE.test(raw)) {
    throw new Error(`Código inválido "${raw}". Usa entre 3 y 20 caracteres alfanuméricos (ej. 3WACT).`);
  }
  return { code: raw, region: "en" };
}

export function normalizeBackendPayloadToRecipe(payload, fallbackCode = "") {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("La respuesta de Deck Log no es un objeto válido.");
  }
  const region = String(payload.region || "en").toLowerCase();
  if (region !== "en") {
    throw new Error(`Región no soportada (${region.toUpperCase()}). Solo se admite Deck Log EN.`);
  }
  const gameTitleId = Number(payload.gameTitleId ?? payload.game_title_id);
  if (gameTitleId !== 8) {
    throw new Error(`Juego no compatible (gameTitleId=${payload.gameTitleId ?? "desconocido"}). Se esperaba Hololive OCG (8).`);
  }

  let rawLines = Array.isArray(payload.lines) ? payload.lines : null;
  if (!rawLines) {
    // Support raw Bushiroad shape if pasted directly with p_list/list/sub_list
    const hasRawLists =
      Array.isArray(payload.p_list) || Array.isArray(payload.list) || Array.isArray(payload.sub_list);
    if (hasRawLists) {
      rawLines = [
        ...(payload.p_list || []).map((x) => ({ ...x, zone: "oshi" })),
        ...(payload.list || []).map((x) => ({ ...x, zone: "main" })),
        ...(payload.sub_list || []).map((x) => ({ ...x, zone: "cheer" })),
      ];
    }
  }

  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    throw new Error("La receta no contiene líneas de impresión (`lines`) compatibles.");
  }

  const lines = rawLines.map((item) => ({
    zone: item.zone === "oshi" ? "oshi" : item.zone === "cheer" ? "cheer" : "main",
    cardNumber: String(item.cardNumber ?? item.card_number ?? "").trim(),
    quantity: Number(item.quantity ?? item.num ?? item._num ?? 1),
    manage_id: String(item.manage_id ?? "").trim(),
    rare: String(item.rare ?? "").trim(),
    img: String(item.img ?? "").trim(),
  }));

  const code = String(payload.code || fallbackCode || "MANUAL").trim();
  const title = String(payload.title || "").trim() || `Deck Log ${code}`;
  return { title, code, region: "en", gameTitleId: 8, lines };
}

export function parsePastedNormalizedRecipeJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || "").trim());
  } catch (_) {
    throw new Error("JSON inválido. Pega un objeto JSON con `title`, `code`, `region`, `gameTitleId` y `lines`.");
  }
  return normalizeBackendPayloadToRecipe(parsed, parsed?.code || "MANUAL");
}

export function buildStudioDraftFromResolvedView(view) {
  const recipeTitle = String(view?.recipe?.title || "").trim();
  const recipeCode = String(view?.recipe?.code || "").trim();
  const name = (recipeTitle || (recipeCode ? `Deck Log ${recipeCode}` : "Mazo Deck Log")).slice(0, 120);

  let oshiCard = null;
  const cards = [];
  for (const item of view?.groupedByZoneAndProduct || []) {
    if (!item?.card) continue;
    if (item.zone === "oshi") {
      if (!oshiCard) {
        oshiCard = {
          ...item.card,
          ownedQuantity: item.card.totalOwned ?? item.coveredQty ?? 0,
        };
      }
      continue;
    }
    cards.push({
      productId: Number(item.productId),
      zone: item.zone === "cheer" ? "cheer" : "main",
      quantity: Number(item.quantity || 1),
      ownedQuantity: item.card.totalOwned ?? item.coveredQty ?? 0,
      name: item.card.name || "",
      cardNumber: item.card.cardNumber || item.cardNumber || "",
      cardType: item.card.cardType || "",
      bloomLevel: item.card.bloomLevel || "",
      color: item.card.color || "",
      rarity: item.card.rarity || item.rarity || "",
      effectText: item.card.effectText || "",
      imageUrl: item.card.imageUrl || "",
      marketPrice: item.card.marketPrice ?? item.card.foilMarketPrice ?? null,
    });
  }

  const unresolvedCodes = (view?.pending || [])
    .map((p) => String(p.cardNumber || "").trim())
    .filter(Boolean);

  return { name, oshiCard, cards, unresolvedCodes };
}

function isWebGuest() {
  const cloud = window.HololiveCloudBackend;
  const user = cloud?.getCurrentUser();
  return cloud?.isCloudMode() && (!user || user.isAnonymous);
}

// Only local Rust uses this cache. On the web both editors share the session
// cache inside the authenticated Firebase adapter.
function readRecipeCache(code) {
  const key = `${DECKLOG_CACHE_PREFIX}${code.toUpperCase()}`;
  const now = Date.now();
  const mem = memoryRecipeCache.get(key);
  if (mem && now - mem.cachedAt < DECKLOG_CACHE_TTL_MS) {
    return mem.recipe;
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.recipe && now - Number(parsed.cachedAt || 0) < DECKLOG_CACHE_TTL_MS) {
      memoryRecipeCache.set(key, parsed);
      return parsed.recipe;
    }
    sessionStorage.removeItem(key);
  } catch (_) {}
  return null;
}

function writeRecipeCache(code, recipe) {
  const key = `${DECKLOG_CACHE_PREFIX}${code.toUpperCase()}`;
  const record = { cachedAt: Date.now(), recipe };
  memoryRecipeCache.set(key, record);
  try {
    sessionStorage.setItem(key, JSON.stringify(record));
  } catch (_) {}
}

async function loadDeckLogEnIndex() {
  if (!cachedIndexPromise) {
    cachedIndexPromise = fetch("/data/decklog_en_index.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} cargando índice EN`);
        return res.json();
      })
      .catch((err) => {
        cachedIndexPromise = null;
        throw err;
      });
  }
  return cachedIndexPromise;
}

async function loadActiveCatalogAndOwned() {
  const firstPage = await apiFetch("/api/cards?item_category=card&per_page=250&page=1");
  const allItems = [...(firstPage.items || [])];
  const totalPages = Math.max(1, Number(firstPage.totalPages || 1));

  if (totalPages > 1) {
    const restPromises = [];
    for (let p = 2; p <= totalPages; p += 1) {
      restPromises.push(apiFetch(`/api/cards?item_category=card&per_page=250&page=${p}`));
    }
    const pages = await Promise.all(restPromises);
    for (const pg of pages) {
      if (Array.isArray(pg?.items)) allItems.push(...pg.items);
    }
  }

  const ownedMap = new Map();
  for (const card of allItems) {
    if (card?.productId) ownedMap.set(Number(card.productId), Number(card.totalOwned || 0));
  }
  return { activeCatalog: allItems, ownedByProductId: ownedMap };
}

function setDeckLogStatus(msg, isError = false) {
  const el = document.getElementById("decklog-en-status");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("is-error", Boolean(isError && msg));
  el.classList.toggle("hidden", !msg);
}

function syncImportModalTabs(nextTab) {
  const resolved = nextTab === "decklog" ? "decklog" : "list";
  modalState.activeTab = resolved;

  document.querySelectorAll("[data-deck-import-tab]").forEach((btn) => {
    const active = btn.getAttribute("data-deck-import-tab") === resolved;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });

  document.getElementById("deck-import-pane-list")?.classList.toggle("hidden", resolved !== "list");
  document.getElementById("deck-import-pane-decklog")?.classList.toggle("hidden", resolved !== "decklog");

  const web = window.HololiveCloudBackend?.isCloudMode();
  const guest = isWebGuest();
  document.getElementById("decklog-en-input")?.closest(".field-group")?.classList.toggle("hidden", Boolean(guest));
  const notice = document.getElementById("decklog-web-proxy-notice");
  notice?.classList.toggle("hidden", !web);
  if (web && notice) {
    notice.querySelector("span").textContent = guest
      ? "Inicia sesión con Google para importar códigos. Como invitado puedes pegar el JSON normalizado o usar Lista / JSON."
      : "Consulta directa EN habilitada. Las recetas se guardan en caché durante 15 minutos. Actualizar consume una de tus 5 consultas por minuto.";
    notice.querySelector("button").classList.toggle("hidden", !guest);
    const details = document.getElementById("decklog-manual-json-details");
    if (details && guest) details.open = true;
  }
  const fetchBtn = document.getElementById("decklog-fetch-btn");
  if (fetchBtn) {
    fetchBtn.disabled = Boolean(guest || modalState.isBusy);
    fetchBtn.textContent = modalState.isBusy ? "Consultando..." : "Traer receta";
  }
}

function renderDeckLogPreview() {
  const host = document.getElementById("decklog-en-preview");
  const openBtn = document.getElementById("decklog-open-studio-btn");
  if (!host) return;

  const view = modalState.currentView;
  if (!view) {
    host.classList.add("hidden");
    host.innerHTML = "";
    if (openBtn) openBtn.disabled = true;
    return;
  }

  host.classList.remove("hidden");

  const zt = view.zoneTotals || {};
  const total = zt.total || {};
  const oshiGroup = (view.groupedByZoneAndProduct || []).find((g) => g.zone === "oshi");
  const oshiName = oshiGroup?.card?.name || "Sin Oshi asignada";
  const draftForRestrictions = buildStudioDraftFromResolvedView(view);
  const rulesEval = evaluateDeckRules({
    oshiProductId: draftForRestrictions.oshiCard?.productId || null,
    oshiCard: draftForRestrictions.oshiCard,
    cards: draftForRestrictions.cards,
    unresolvedCodes: draftForRestrictions.unresolvedCodes,
  });
  const enWarningsHtml = renderEnWarnings(rulesEval.enRestrictions);

  const artChangeSet = new Set();
  for (const ch of view.changes || []) {
    if (ch.requiresArtReview) artChangeSet.add(ch.sourceIndex);
  }

  const changesHtml =
    modalState.simplifyRarities && (view.changes.length || view.keptOriginal.length)
      ? `
      <div class="decklog-diff-box">
        <div class="decklog-diff-head">
          <strong>Cambios al simplificar rarezas (${view.changes.length} línea(s) · ${view.comparison.changedCopiesCount} copias · ${view.artChangesCount} con revisión de arte)</strong>
        </div>
        ${
          view.changes.length
            ? `<ul class="decklog-diff-list">
                ${view.changes
                  .map(
                    (c) => `
                  <li class="decklog-diff-item ${c.requiresArtReview ? "is-art-review" : ""}">
                    <span class="decklog-diff-code">${escapeHtml(c.cardNumber)} ×${c.quantity}</span>
                    <span>${escapeHtml(c.before.rare)} → <strong>${escapeHtml(c.after.rare)}</strong></span>
                    ${c.requiresArtReview ? `<span class="decklog-pill is-warn">⚠ Cambia la ilustración</span>` : `<span class="decklog-pill is-ok">Misma ilustración</span>`}
                  </li>`
                  )
                  .join("")}
              </ul>`
            : `<p class="muted-text" style="margin:6px 0 0;font-size:0.82rem;">Ninguna línea se simplificó a rareza base.</p>`
        }
        ${
          view.keptOriginal.length
            ? `<div class="decklog-kept-block">
                <span class="muted-text" style="font-size:0.8rem;font-weight:600;">Conservadas sin cambios (${view.keptOriginal.length}):</span>
                <ul class="decklog-diff-list">
                  ${view.keptOriginal
                    .map(
                      (k) => `
                    <li class="decklog-diff-item">
                      <span class="decklog-diff-code">${escapeHtml(k.cardNumber)} (${escapeHtml(k.rare)}) ×${k.quantity}</span>
                      <span class="muted-text">${escapeHtml(formatDeckLogReasonLabel(k.reason))}</span>
                    </li>`
                    )
                    .join("")}
                </ul>
              </div>`
            : ""
        }
      </div>`
      : "";

  const pendingHtml = view.pending?.length
    ? `
      <div class="decklog-pending-box">
        <strong>⚠ Impresiones pendientes de asignación (${view.pending.length} línea(s) · ${total.pendingQty || 0} copia(s))</strong>
        <ul class="decklog-diff-list">
          ${view.pending
            .map((p) => {
              return `
              <li class="decklog-diff-item is-pending">
                <span class="decklog-diff-code">[${escapeHtml(p.zone || "?")}] ${escapeHtml(p.cardNumber || "—")} (${escapeHtml(p.rare || "?")}) ×${p.quantity}</span>
                <span>${escapeHtml(formatDeckLogReasonLabel(p.reason))}</span>
              </li>`;
            })
            .join("")}
        </ul>
      </div>`
    : "";

  const groupedByZone = { oshi: [], main: [], cheer: [] };
  for (const g of view.groupedByZoneAndProduct || []) {
    if (groupedByZone[g.zone]) groupedByZone[g.zone].push(g);
  }

  const renderGroupSection = (title, items) => {
    if (!items.length) return "";
    return `
      <div class="decklog-zone-group">
        <div class="decklog-zone-title">${escapeHtml(title)}</div>
        <div class="decklog-cards-mini-list">
          ${items
            .map((g) => {
              const needsArt = (g.sourceLineIndices || []).some((idx) => artChangeSet.has(idx));
              const covClass = g.missingQty > 0 ? "is-missing" : "is-covered";
              const covText = g.missingQty > 0 ? `Cubiertas ${g.coveredQty}/${g.quantity} (Faltan ${g.missingQty})` : `✓ Tienes ${g.coveredQty}/${g.quantity}`;
              return `
              <div class="decklog-card-row">
                <div class="decklog-card-main">
                  <span class="decklog-qty-pill">×${g.quantity}</span>
                  <div>
                    <div class="decklog-card-name">${escapeHtml(g.card?.name || g.cardNumber)}</div>
                    <div class="decklog-card-meta">${escapeHtml(g.cardNumber)} · ${escapeHtml(g.rarity)} · ${escapeHtml(g.editionCode || g.card?.editionAbbr || "")}</div>
                  </div>
                </div>
                <div class="decklog-card-badges">
                  ${needsArt ? `<span class="decklog-pill is-warn">⚠ Arte cambiado</span>` : ""}
                  <span class="decklog-pill ${covClass}">${covText}</span>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </div>`;
  };

  host.innerHTML = `
    <div class="decklog-preview-header">
      <div>
        <div class="decklog-preview-title">${escapeHtml(view.recipe?.title || "Receta Deck Log EN")}</div>
        <div class="muted-text" style="font-size:0.8rem;">
          Código <code>${escapeHtml(view.recipe?.code || "")}</code> · Oshi: <strong>${escapeHtml(oshiName)}</strong> · ${escapeHtml(modalState.sourceMeta)}
        </div>
      </div>
      <label class="decklog-simplify-switch">
        <input id="decklog-simplify-toggle" type="checkbox" ${modalState.simplifyRarities ? "checked" : ""} />
        <span>Simplificar rarezas</span>
      </label>
    </div>

    <div class="decklog-stats-strip">
      <span class="decklog-stat-pill">Oshi: <strong>${zt.oshi?.sourceQty || 0}/1</strong></span>
      <span class="decklog-stat-pill">Main: <strong>${zt.main?.sourceQty || 0}/50</strong></span>
      <span class="decklog-stat-pill">Cheer: <strong>${zt.cheer?.sourceQty || 0}/20</strong></span>
      <span class="decklog-stat-pill is-ok">Propias: <strong>${total.coveredQty || 0}</strong></span>
      <span class="decklog-stat-pill ${total.missingQty > 0 ? "is-warn" : ""}">Faltantes: <strong>${total.missingQty || 0}</strong></span>
      ${total.pendingQty > 0 ? `<span class="decklog-stat-pill is-error">Pendientes: <strong>${total.pendingQty}</strong></span>` : ""}
    </div>

    ${enWarningsHtml}
    ${changesHtml}
    ${pendingHtml}

    <div class="decklog-groups-scroll">
      ${renderGroupSection("Oshi", groupedByZone.oshi)}
      ${renderGroupSection("Main Deck", groupedByZone.main)}
      ${renderGroupSection("Cheer Deck", groupedByZone.cheer)}
    </div>
  `;

  if (openBtn) {
    const hasAnyAssigned = (view.groupedByZoneAndProduct || []).length > 0;
    openBtn.disabled = !hasAnyAssigned;
  }

  document.getElementById("decklog-simplify-toggle")?.addEventListener("change", (e) => {
    const simplifyRarities = e.target.checked;
    const { recipe, index, catalogData } = modalState;
    modalState.currentView = buildSimplifiedDeckLogView(
      recipe, index, catalogData.activeCatalog, catalogData.ownedByProductId, { simplifyRarities }
    );
    modalState.simplifyRarities = simplifyRarities;
    renderDeckLogPreview();
  });
}

async function recomputeCurrentDeckLogView(recipe = modalState.recipe, sourceMeta = modalState.sourceMeta,
    simplifyRarities = modalState.simplifyRarities) {
  if (!recipe) return false;
  const snapshot = modalState;
  const [index, catalogData] = await Promise.all([loadDeckLogEnIndex(), loadActiveCatalogAndOwned()]);
  if (snapshot !== modalState) return false;
  const currentView = buildSimplifiedDeckLogView(
    recipe, index, catalogData.activeCatalog, catalogData.ownedByProductId, { simplifyRarities }
  );
  Object.assign(modalState, { recipe, sourceMeta, simplifyRarities, currentView, index, catalogData });
  renderDeckLogPreview();
  return true;
}

async function handleFetchDeckLogEn({ forceRefresh = false } = {}) {
  if (modalState.isBusy) return;
  const inputVal = document.getElementById("decklog-en-input")?.value || "";
  let parsed;
  try {
    parsed = parseDeckLogEnInput(inputVal);
  } catch (err) {
    setDeckLogStatus(err.message, true);
    showSnackbar(err.message);
    return;
  }

  if (isWebGuest()) {
    setDeckLogStatus("Inicia sesión con Google para consultar Deck Log EN.", true);
    return;
  }
  const snapshot = modalState;
  const web = window.HololiveCloudBackend?.isCloudMode();
  const fetchBtn = document.getElementById("decklog-fetch-btn");
  const refreshBtn = document.getElementById("decklog-refresh-btn");
  modalState.isBusy = true;
  if (fetchBtn) {
    fetchBtn.disabled = true;
    fetchBtn.textContent = "Consultando...";
  }
  if (refreshBtn) refreshBtn.disabled = true;
  setDeckLogStatus(`Consultando Deck Log EN (${parsed.code})...`);

  try {
    let recipe = web || forceRefresh ? null : readRecipeCache(parsed.code);
    let sourceMeta = "Caché sesión (15 min)";
    if (!recipe) {
      const apiRes = await apiFetch("/api/import/decklog", {
        method: "POST",
        body: JSON.stringify({ codeOrUrl: parsed.code, region: "en", ...(web && { forceRefresh }) }),
      });
      if (snapshot !== modalState) return;
      recipe = normalizeBackendPayloadToRecipe(apiRes, parsed.code);
      if (!web) writeRecipeCache(parsed.code, recipe);
      if (!apiRes.fromCache) sourceMeta = "Consulta Deck Log EN";
    }

    if (!await recomputeCurrentDeckLogView(recipe, sourceMeta, false)) return;
    const pendingCount = modalState.currentView?.pending?.length || 0;
    setDeckLogStatus(
      pendingCount > 0
        ? `Receta "${recipe.title}" cargada con ${pendingCount} línea(s) pendiente(s) de revisión.`
        : `✓ Receta "${recipe.title}" lista en modo fiel (${recipe.lines.length} líneas).`
    );
  } catch (err) {
    if (snapshot !== modalState) return;
    setDeckLogStatus(err.message, true);
    showSnackbar(`Deck Log: ${err.message}`);
  } finally {
    if (snapshot !== modalState) return;
    modalState.isBusy = false;
    if (fetchBtn) {
      fetchBtn.disabled = false;
      fetchBtn.textContent = "Traer receta";
    }
    if (refreshBtn) refreshBtn.disabled = !modalState.recipe;
  }
}

async function handlePreviewManualJson() {
  const rawJson = document.getElementById("decklog-manual-json-input")?.value || "";
  try {
    const recipe = parsePastedNormalizedRecipeJson(rawJson);
    if (!await recomputeCurrentDeckLogView(recipe, "JSON normalizado pegado", false)) return;
    setDeckLogStatus(`✓ Vista previa generada para "${recipe.title}" (${recipe.lines.length} líneas).`);
    const refreshBtn = document.getElementById("decklog-refresh-btn");
    if (refreshBtn) refreshBtn.disabled = true;
  } catch (err) {
    setDeckLogStatus(err.message, true);
    showSnackbar(err.message);
  }
}

async function handleOpenDeckLogInStudio() {
  const view = modalState.currentView;
  if (!view) return;
  const draft = buildStudioDraftFromResolvedView(view);
  if (!draft.oshiCard && draft.cards.length === 0) {
    showSnackbar("No hay cartas resueltas para abrir en el Studio.");
    return;
  }

  await openDeckEditor(null);
  state.editingDeck.name = draft.name;
  state.editingDeck.description = "";
  const nameEl = document.getElementById("deck-name-input");
  const descEl = document.getElementById("deck-desc-input");
  if (nameEl) nameEl.value = draft.name;
  if (descEl) descEl.value = "";

  if (draft.oshiCard) {
    selectOshiForDeck(draft.oshiCard, { recordHistory: false });
  }
  state.editingDeck.cards = draft.cards;
  state.editingDeck.unresolvedCodes = draft.unresolvedCodes;

  resetEditingDeckHistory();
  setDeckDirty(true);
  setDeckRightTab("search");
  setDeckMobilePane("deck");
  setDeckZoneTab("main");
  renderDeckPanel();
  syncDeckBrowserCardsInPlace();

  document.getElementById("deck-import-modal")?.classList.add("hidden");
  const pendingNote = view.pending?.length
    ? ` (${view.pending.length} línea(s) pendiente(s) quedaron fuera para revisión)`
    : "";
  showSnackbar(`Borrador "${draft.name}" abierto en el editor${pendingNote}. Pulsa Guardar Mazo para conservarlo.`);
}

export function resetDeckLogImportModalState() {
  modalState = {
    activeTab: "list",
    recipe: null,
    sourceMeta: "",
    simplifyRarities: false,
    currentView: null,
    isBusy: false,
  };
  const input = document.getElementById("decklog-en-input");
  if (input) input.value = "";
  const manualJson = document.getElementById("decklog-manual-json-input");
  if (manualJson) manualJson.value = "";
  const details = document.getElementById("decklog-manual-json-details");
  if (details) details.open = Boolean(isWebGuest());
  const refreshBtn = document.getElementById("decklog-refresh-btn");
  if (refreshBtn) refreshBtn.disabled = true;
  setDeckLogStatus("");
  renderDeckLogPreview();
  syncImportModalTabs("list");
}

export function bindDeckLogImportEvents() {
  window.addEventListener("hocg-decklog-session", () => {
    const tab = modalState.activeTab;
    resetDeckLogImportModalState();
    syncImportModalTabs(tab);
  });
  document.querySelectorAll("[data-deck-import-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncImportModalTabs(btn.getAttribute("data-deck-import-tab"));
    });
  });

  document.getElementById("decklog-switch-to-list-btn")?.addEventListener("click", () => {
    syncImportModalTabs("list");
  });

  document.getElementById("decklog-fetch-btn")?.addEventListener("click", () => {
    handleFetchDeckLogEn({ forceRefresh: false });
  });
  document.getElementById("decklog-refresh-btn")?.addEventListener("click", () => {
    handleFetchDeckLogEn({ forceRefresh: true });
  });
  document.getElementById("decklog-en-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleFetchDeckLogEn({ forceRefresh: false });
    }
  });

  document.getElementById("decklog-manual-json-preview-btn")?.addEventListener("click", handlePreviewManualJson);
  document.getElementById("decklog-en-cancel-btn")?.addEventListener("click", () => {
    document.getElementById("deck-import-modal")?.classList.add("hidden");
  });
  document.getElementById("decklog-open-studio-btn")?.addEventListener("click", handleOpenDeckLogInStudio);
}
