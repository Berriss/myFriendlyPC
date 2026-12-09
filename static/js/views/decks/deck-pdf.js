import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml, formatEffectTextHtml } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import {
  buildCheerCascadeItems,
  computeProxySelectionPreset,
  getDeckPdfEntryKey,
  getDeckSheetMainGridLayout,
  getHighResCardImageUrls,
  getOshiPastelTheme,
  getPaperSpec,
  getProxyCardSizeSpec,
  paginateProxyCards,
  sortDeckSheetMainCards,
} from "./deck-pdf-rules.js";
import { evaluateDeckRules } from "./rules.js";

const MM_TO_PX = 96 / 25.4;
let deckPdfEventsBound = false;

function cloneDeckSnapshot(deck) {
  if (!deck) return null;
  return {
    id: deck.id ?? null,
    name: String(deck.name || "Mi Mazo"),
    oshiProductId: deck.oshiProductId ? Number(deck.oshiProductId) : null,
    oshiCard: deck.oshiCard ? { ...deck.oshiCard } : null,
    cards: Array.isArray(deck.cards) ? deck.cards.map((c) => ({ ...c })) : [],
  };
}

function advanceImgFallback(img) {
  const list = String(img?.dataset?.dpdfFallbacks || "")
    .split("|")
    .filter(Boolean);
  if (!list.length) {
    if (img) img.dataset.fbDone = "1";
    return false;
  }
  const nextUrl = list.shift();
  img.dataset.dpdfFallbacks = list.join("|");
  img.src = nextUrl;
  return true;
}

function renderHiResImgHtml(rawUrl, altText, className = "") {
  const urls = getHighResCardImageUrls(rawUrl);
  if (!urls.length) {
    return `<div class="art-fallback ${escapeHtml(className)}">${escapeHtml(altText || "Sin imagen")}</div>`;
  }
  const [primary, ...rest] = urls;
  return `<img${className ? ` class="${escapeHtml(className)}"` : ""} src="${escapeHtml(primary)}" data-dpdf-fallbacks="${escapeHtml(rest.join("|"))}" alt="${escapeHtml(altText || "")}" loading="eager" />`;
}

function attachDeckPdfImageFallbacks(container) {
  if (!container) return;
  container.querySelectorAll("img[data-dpdf-fallbacks]").forEach((img) => {
    if (img.dataset.dpdfFallbackBound === "1") return;
    img.dataset.dpdfFallbackBound = "1";
    img.addEventListener("error", () => {
      advanceImgFallback(img);
    });
    if (img.complete && img.naturalWidth === 0) {
      advanceImgFallback(img);
    }
  });
}

function waitForDeckPdfImages(container, timeoutMs = 8000) {
  attachDeckPdfImageFallbacks(container);
  const imgs = Array.from(container.querySelectorAll("img"));
  const isSettled = (img) =>
    (img.complete && img.naturalWidth > 0) || img.dataset.fbDone === "1";
  if (imgs.every(isSettled)) return Promise.resolve();

  return new Promise((resolve) => {
    const start = Date.now();
    const timer = setInterval(() => {
      imgs.forEach((img) => {
        if (img.complete && img.naturalWidth === 0 && img.dataset.fbDone !== "1") {
          advanceImgFallback(img);
        }
      });
      if (imgs.every(isSettled) || Date.now() - start >= timeoutMs) {
        clearInterval(timer);
        resolve();
      }
    }, 90);
  });
}

function getCanonicalDeckEntries(deck) {
  if (!deck) return [];
  const entries = [];
  if (deck.oshiProductId && deck.oshiCard) {
    entries.push({
      key: getDeckPdfEntryKey(deck.oshiProductId, "oshi"),
      zone: "oshi",
      deckQty: 1,
      card: { ...deck.oshiCard, zone: "oshi" },
    });
  }
  const mainSorted = sortDeckSheetMainCards(deck.cards || []);
  for (const item of mainSorted) {
    entries.push({
      key: getDeckPdfEntryKey(item.productId, "main"),
      zone: "main",
      deckQty: Math.max(0, Number(item.quantity || 0)),
      card: item,
    });
  }
  const cheerSorted = (deck.cards || [])
    .filter((c) => c.zone === "cheer" && Number(c.quantity || 0) > 0)
    .slice()
    .sort(
      (a, b) =>
        String(a.color || "").localeCompare(String(b.color || "")) ||
        String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
        String(a.name || "").localeCompare(String(b.name || ""))
    );
  for (const item of cheerSorted) {
    entries.push({
      key: getDeckPdfEntryKey(item.productId, "cheer"),
      zone: "cheer",
      deckQty: Math.max(0, Number(item.quantity || 0)),
      card: item,
    });
  }
  return entries;
}

function getSelectedProxyEntries(deck) {
  const sel = state.deckPdf.proxySelected || new Map();
  const out = [];
  for (const item of getCanonicalDeckEntries(deck)) {
    const qty = Math.max(0, Math.trunc(Number(sel.get(item.key) || 0)));
    if (qty > 0) {
      out.push({ card: item.card, zone: item.zone, qty });
    }
  }
  return out;
}

function getSkillDensityClass(effectText) {
  const len = String(effectText || "").trim().length;
  if (len > 620) return "is-skill-dense";
  if (len > 360) return "is-skill-compact";
  return "";
}

function renderDeckSheetSparklesSvg() {
  return `
    <svg class="dpdf-sparkles" viewBox="0 0 800 1000" preserveAspectRatio="none" aria-hidden="true">
      <path d="M52 108 L57 123 L72 128 L57 133 L52 148 L47 133 L32 128 L47 123 Z" />
      <path d="M742 84 L748 104 L768 110 L748 116 L742 136 L736 116 L716 110 L736 104 Z" />
      <path d="M294 218 L297 227 L306 230 L297 233 L294 242 L291 233 L282 230 L291 227 Z" />
      <path d="M754 452 L758 465 L771 469 L758 473 L754 486 L750 473 L737 469 L750 465 Z" />
      <path d="M68 892 L72 906 L86 910 L72 914 L68 928 L64 914 L50 910 L64 906 Z" />
      <path d="M694 920 L699 936 L715 941 L699 946 L694 962 L689 946 L673 941 L689 936 Z" />
    </svg>`;
}

export function buildDeckSheetPageHtml(deck, opts = state.deckPdf) {
  if (!deck) return "";
  const paper = getPaperSpec(opts.paperSize);
  const rules = evaluateDeckRules(deck);
  const oshi = deck.oshiCard || null;
  const theme = getOshiPastelTheme(oshi?.color, opts.theme);
  const mainCards = sortDeckSheetMainCards(deck.cards || []);
  const layout = getDeckSheetMainGridLayout(mainCards.length);
  const cheerCards = (deck.cards || []).filter((c) => c.zone === "cheer");
  const cheerCascade = buildCheerCascadeItems(cheerCards);

  const titleText = String(opts.title || deck.name || "Mi Mazo").trim() || "Mi Mazo";
  const subtitleText = String(opts.subtitle || "").trim();
  const showCodes = Boolean(opts.showCodes);
  const showOwnership = Boolean(opts.showOwnership);

  const oshiHasLife = oshi && oshi.life !== null && oshi.life !== undefined && oshi.life !== "";
  const oshiOwned = Number(oshi?.ownedQuantity || 0);
  const skillDensityCls = getSkillDensityClass(oshi?.effectText);

  const cheerMetaParts = [];
  if (cheerCascade.breakdown.length >= 2) {
    cheerMetaParts.push(cheerCascade.breakdown.map((b) => `${b.qty} ${b.color}`).join(" · "));
  }
  if (showOwnership && cheerCards.length) {
    const cheerOwned = cheerCards.reduce((sum, c) => sum + Math.min(Number(c.quantity || 0), Number(c.ownedQuantity || 0)), 0);
    cheerMetaParts.push(`Tienes ${cheerOwned}/${rules.cheerCount}`);
  }
  if (showCodes && cheerCards.length) {
    const codes = Array.from(new Set(cheerCards.map((c) => c.cardNumber).filter(Boolean))).join(", ");
    if (codes) cheerMetaParts.push(codes);
  }

  const totalCheer = cheerCascade.items.length;
  const cheerTrackExpr =
    totalCheer <= 1
      ? "auto"
      : totalCheer >= 14
        ? "100%"
        : `min(100%, calc(var(--dpdf-cheer-w) + ${(totalCheer - 1) * 7}mm))`;

  const inlineVars = [
    `--dpdf-page-w:${paper.widthMm}mm`,
    `--dpdf-page-h:${paper.heightMm}mm`,
    `--dpdf-bg:${theme.bg}`,
    `--dpdf-border:${theme.border}`,
    `--dpdf-accent:${theme.accent}`,
    `--dpdf-text:${theme.text}`,
    `--dpdf-muted:${theme.mutedText}`,
    `--dpdf-card-bg:${theme.cardBg}`,
    `--dpdf-card-border:${theme.cardBorder}`,
    `--dpdf-badge-bg:${theme.badgeBg}`,
    `--dpdf-badge-fg:${theme.badgeFg}`,
    `--dpdf-main-cols:${layout.cols}`,
    `--dpdf-cheer-h:${layout.cheerHeightMm}mm`,
  ].join(";");

  return `
    <section class="dpdf-page dpdf-sheet-page is-density-${layout.density} ${showCodes ? "has-codes" : ""} ${theme.id === "ink_saver" ? "is-ink-saver" : ""}" style="${escapeHtml(inlineVars)}">
      ${theme.sparkles ? renderDeckSheetSparklesSvg() : ""}
      <header class="dpdf-sheet-header">
        <div class="dpdf-sheet-title-wrap">
          <h2 class="dpdf-sheet-title">${escapeHtml(titleText)}</h2>
          ${subtitleText ? `<p class="dpdf-sheet-subtitle">${escapeHtml(subtitleText)}</p>` : ""}
        </div>
        <div class="dpdf-sheet-counts-pill">Oshi ${rules.hasOshi ? 1 : 0} · Main ${rules.mainCount} · Cheer ${rules.cheerCount}</div>
      </header>

      <div class="dpdf-sheet-body">
        <div class="dpdf-oshi-col">
          <div class="dpdf-zone-heading">
            <span>Oshi holomem</span>
            <span>${rules.hasOshi ? "1 / 1" : "0 / 1"}</span>
          </div>
          ${
            deck.oshiProductId && oshi
              ? `
                <div class="dpdf-oshi-art-frame">
                  ${renderHiResImgHtml(oshi.imageUrl, oshi.name, "dpdf-oshi-img")}
                  ${
                    showOwnership
                      ? `<span class="dpdf-owned-tag ${oshiOwned >= 1 ? "is-ok" : "is-short"}">${oshiOwned >= 1 ? "✓ 1/1" : "0/1"}</span>`
                      : ""
                  }
                </div>
                <div class="dpdf-oshi-identity">
                  <div class="dpdf-oshi-name-col">
                    <span class="dpdf-oshi-name">${escapeHtml(oshi.name)}</span>
                    ${showCodes && oshi.cardNumber ? `<span class="dpdf-oshi-code">${escapeHtml(oshi.cardNumber)}</span>` : ""}
                  </div>
                  ${oshiHasLife ? `<span class="dpdf-oshi-life">LIFE ${escapeHtml(oshi.life)}</span>` : ""}
                </div>
                <div class="dpdf-oshi-skills-card ${skillDensityCls}">
                  <div class="dpdf-oshi-skills-title">Oshi Skills</div>
                  <div class="dpdf-oshi-skills-body">${
                    oshi.effectText
                      ? formatEffectTextHtml(oshi.effectText)
                      : `<span class="muted-text">Sin habilidades registradas.</span>`
                  }</div>
                </div>`
              : `<div class="dpdf-zone-empty-note">Sin Oshi Holomem seleccionado</div>`
          }
        </div>

        <div class="dpdf-right-col">
          <div class="dpdf-main-section">
            <div class="dpdf-zone-heading">
              <span>Main Deck</span>
              <span>${rules.mainCount} / 50</span>
            </div>
            ${
              mainCards.length
                ? `
                  <div class="dpdf-main-grid">
                    ${mainCards
                      .map((card) => {
                        const qty = Math.max(1, Number(card.quantity || 1));
                        const owned = Math.max(0, Number(card.ownedQuantity || 0));
                        const ok = owned >= qty;
                        return `
                          <article class="dpdf-main-card">
                            <div class="dpdf-main-art-wrap">
                              ${renderHiResImgHtml(card.imageUrl, card.name, "dpdf-main-img")}
                              ${qty >= 2 ? `<span class="dpdf-qty-circle">${qty}</span>` : ""}
                              ${
                                showOwnership
                                  ? `<span class="dpdf-owned-tag ${ok ? "is-ok" : "is-short"}">${ok ? `✓ ${owned}/${qty}` : `${owned}/${qty}`}</span>`
                                  : ""
                              }
                            </div>
                            ${
                              showCodes
                                ? `<div class="dpdf-card-code">${escapeHtml(card.cardNumber || "S/N")}</div>`
                                : ""
                            }
                          </article>`;
                      })
                      .join("")}
                  </div>`
                : `<div class="dpdf-zone-empty-note">Sin cartas en Main Deck</div>`
            }
          </div>

          <div class="dpdf-cheer-section">
            <div class="dpdf-zone-heading">
              <span>Cheer Deck</span>
              <span class="dpdf-cheer-heading-right">
                ${cheerMetaParts.length ? `<span class="dpdf-cheer-breakdown">${escapeHtml(cheerMetaParts.join(" · "))}</span>` : ""}
                <span>${rules.cheerCount} / 20</span>
              </span>
            </div>
            ${
              cheerCascade.items.length
                ? `
                  <div class="dpdf-cheer-cascade-wrap">
                    <div class="dpdf-cheer-cascade" style="width:${escapeHtml(cheerTrackExpr)};">
                      ${cheerCascade.items
                        .map((item) => {
                          const pos = totalCheer <= 1 ? 0 : item.index / (totalCheer - 1);
                          return `
                            <div class="dpdf-cheer-card ${item.isLast ? "is-last" : ""}" style="--cheer-pos:${pos.toFixed(6)};z-index:${item.index + 1};">
                              ${renderHiResImgHtml(item.card.imageUrl, item.card.name, "dpdf-cheer-img")}
                              ${item.isLast ? `<span class="dpdf-qty-circle">${cheerCascade.totalCopies}</span>` : ""}
                            </div>`;
                        })
                        .join("")}
                    </div>
                  </div>`
                : `<div class="dpdf-zone-empty-note">Sin cartas en Cheer Deck</div>`
            }
          </div>
        </div>
      </div>

      <footer class="dpdf-sheet-footer">
        <span>hololive-ocg-tracker-sb.web.app</span>
      </footer>
    </section>`;
}

export function buildProxyPagesHtml(deck, opts = state.deckPdf) {
  const paper = getPaperSpec(opts.paperSize);
  const cardSpec = getProxyCardSizeSpec(opts.cardSize);
  const gapMm = Number(opts.gapMm) === 2 ? 2 : 0;
  const cutLines = Boolean(opts.cutLines);
  const watermark = Boolean(opts.proxyWatermark);
  const entries = getSelectedProxyEntries(deck);
  const pages = paginateProxyCards(entries, 9);

  if (!pages.length) return [];

  const pageVars = [
    `--dpdf-page-w:${paper.widthMm}mm`,
    `--dpdf-page-h:${paper.heightMm}mm`,
    `--dpdf-card-w:${cardSpec.widthMm}mm`,
    `--dpdf-card-h:${cardSpec.heightMm}mm`,
    `--dpdf-gap:${gapMm}mm`,
  ].join(";");

  return pages.map(
    (cards, pageIdx) => `
      <section class="dpdf-page dpdf-proxy-page" data-proxy-page="${pageIdx + 1}" style="${escapeHtml(pageVars)}">
        <div class="dpdf-proxy-grid ${cutLines ? "has-cut-lines" : ""} ${gapMm === 0 ? "is-contiguous" : ""}">
          ${cards
            .map(
              (slot) => `
                <article class="dpdf-proxy-card ${cutLines ? "has-cut-lines" : ""}">
                  ${renderHiResImgHtml(slot.card.imageUrl, slot.card.name, "dpdf-proxy-img")}
                  ${watermark ? `<span class="dpdf-proxy-watermark">PROXY</span>` : ""}
                </article>`
            )
            .join("")}
        </div>
      </section>`
  );
}

function getTotalSelectedProxyCount() {
  let total = 0;
  for (const qty of (state.deckPdf.proxySelected || new Map()).values()) {
    total += Math.max(0, Number(qty || 0));
  }
  return total;
}

function updateModalControlsVisibility() {
  const { mode, theme, proxyFilterZone, activePreset, previewTab } = state.deckPdf;
  const hasSheet = mode !== "proxies";
  const hasProxies = mode !== "sheet";

  document.getElementById("dpdf-sheet-config")?.classList.toggle("hidden", !hasSheet);
  document.getElementById("dpdf-proxy-config")?.classList.toggle("hidden", !hasProxies);
  document.getElementById("dpdf-preview-switch-wrap")?.classList.toggle("hidden", mode !== "both");

  document.querySelectorAll("#dpdf-mode-switch [data-dpdf-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-dpdf-mode") === mode);
  });
  document.querySelectorAll("#dpdf-theme-chips [data-dpdf-theme]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-dpdf-theme") === theme);
  });
  document.querySelectorAll("#dpdf-proxy-presets [data-dpdf-preset]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-dpdf-preset") === activePreset);
  });
  document.querySelectorAll("#dpdf-proxy-zone-chips [data-dpdf-pzone]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-dpdf-pzone") === proxyFilterZone);
  });
  document.querySelectorAll("#dpdf-preview-switch [data-dpdf-ptab]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-dpdf-ptab") === previewTab);
  });
}

function renderProxyChecklist() {
  const host = document.getElementById("dpdf-proxy-checklist");
  const countBadge = document.getElementById("dpdf-proxy-selected-badge");
  const deck = state.deckPdf.deck;
  if (!host || !deck) return;

  const sel = state.deckPdf.proxySelected || new Map();
  const filterZone = state.deckPdf.proxyFilterZone || "all";
  const entries = getCanonicalDeckEntries(deck).filter(
    (entry) => filterZone === "all" || entry.zone === filterZone
  );

  const totalSelected = getTotalSelectedProxyCount();
  if (countBadge) {
    countBadge.textContent = `${totalSelected} ${totalSelected === 1 ? "carta" : "cartas"}`;
  }

  if (!entries.length) {
    host.innerHTML = `<div class="muted-text" style="padding:12px;text-align:center;">Sin cartas en esta zona del mazo.</div>`;
    return;
  }

  host.innerHTML = entries
    .map((item) => {
      const c = item.card;
      const qty = Math.max(0, Math.trunc(Number(sel.get(item.key) || 0)));
      const owned = Math.max(0, Number(c.ownedQuantity || 0));
      const zoneLabel = item.zone === "oshi" ? "Oshi" : item.zone === "cheer" ? "Cheer" : "Main";
      return `
        <div class="dpdf-check-row ${qty > 0 ? "is-selected" : ""}" data-dpdf-row="${escapeHtml(item.key)}">
          ${
            c.imageUrl
              ? `<img class="dpdf-check-thumb" src="${escapeHtml(c.imageUrl)}" alt="" loading="lazy" />`
              : `<div class="dpdf-check-thumb is-ph">?</div>`
          }
          <div class="dpdf-check-info">
            <strong class="truncate" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</strong>
            <span class="muted-text">${escapeHtml(c.cardNumber || "S/N")} · ${zoneLabel} ×${item.deckQty} · Tienes ${owned}</span>
          </div>
          <div class="dpdf-check-stepper">
            <button class="step-btn" data-dpdf-step="${escapeHtml(item.key)}:-1" type="button" aria-label="Restar copia" ${qty <= 0 ? "disabled" : ""}>−</button>
            <span class="dpdf-step-val">${qty}</span>
            <button class="step-btn plus" data-dpdf-step="${escapeHtml(item.key)}:1" type="button" aria-label="Sumar copia" ${qty >= 99 ? "disabled" : ""}>+</button>
          </div>
        </div>`;
    })
    .join("");
}

export function syncDeckPdfPreviewScale() {
  const stage = document.getElementById("dpdf-preview-stage");
  if (!stage) return;
  const paper = getPaperSpec(state.deckPdf.paperSize);
  const availPx = Math.max(240, stage.clientWidth - 20);
  const pageWidthPx = paper.widthMm * MM_TO_PX;
  const pageHeightPx = paper.heightMm * MM_TO_PX;
  const scale = Math.min(1, availPx / pageWidthPx);

  stage.querySelectorAll(".dpdf-preview-page-slot").forEach((slot) => {
    slot.style.setProperty("--dpdf-preview-scale", scale.toFixed(4));
    slot.style.width = `${(pageWidthPx * scale).toFixed(1)}px`;
    slot.style.height = `${(pageHeightPx * scale).toFixed(1)}px`;
  });
}

function updateSummaryAndExportButton(proxyPagesCount, proxyTotalCards) {
  const { mode } = state.deckPdf;
  const sumEl = document.getElementById("dpdf-export-summary");
  const exportBtn = document.getElementById("dpdf-export-btn");

  if (sumEl) {
    if (mode === "sheet") {
      sumEl.textContent = "1 pág. Deck Sheet";
    } else if (mode === "both") {
      sumEl.textContent = `1 pág. Deck Sheet + ${proxyPagesCount} ${proxyPagesCount === 1 ? "pág." : "págs."} Proxies (${proxyTotalCards} ${proxyTotalCards === 1 ? "carta" : "cartas"})`;
    } else {
      sumEl.textContent = `${proxyPagesCount} ${proxyPagesCount === 1 ? "pág." : "págs."} Proxies (${proxyTotalCards} ${proxyTotalCards === 1 ? "carta" : "cartas"})`;
    }
  }

  if (exportBtn) {
    const blocked = (mode === "proxies" && proxyTotalCards === 0) || !state.deckPdf.deck;
    exportBtn.disabled = blocked;
  }
}

export function renderDeckPdfPreview() {
  const stage = document.getElementById("dpdf-preview-stage");
  const deck = state.deckPdf.deck;
  if (!stage || !deck) return;

  updateModalControlsVisibility();

  const { mode } = state.deckPdf;
  let { previewTab } = state.deckPdf;
  if (mode === "sheet") previewTab = "sheet";
  else if (mode === "proxies") previewTab = "proxies";

  const proxyPages = buildProxyPagesHtml(deck, state.deckPdf);
  const proxyTotalCards = getTotalSelectedProxyCount();

  const tabProxyBtn = document.getElementById("dpdf-ptab-proxies-btn");
  if (tabProxyBtn) {
    tabProxyBtn.textContent = `Ver Hojas Proxies (${proxyPages.length} ${proxyPages.length === 1 ? "pág." : "págs."})`;
  }

  if (previewTab === "proxies") {
    if (!proxyPages.length) {
      stage.innerHTML = `<div class="dpdf-empty-stage">Selecciona al menos 1 copia en la lista de Proxies o pulsa un preset rápido para previsualizar las hojas 3×3.</div>`;
    } else {
      stage.innerHTML = proxyPages
        .map((html) => `<div class="dpdf-preview-page-slot">${html}</div>`)
        .join("");
    }
  } else {
    stage.innerHTML = `<div class="dpdf-preview-page-slot">${buildDeckSheetPageHtml(deck, state.deckPdf)}</div>`;
  }

  attachDeckPdfImageFallbacks(stage);
  syncDeckPdfPreviewScale();
  updateSummaryAndExportButton(proxyPages.length, proxyTotalCards);
}

function hydrateOshiLifeIfMissing(deckSnapshot) {
  if (!deckSnapshot?.oshiProductId || !deckSnapshot?.oshiCard || deckSnapshot.oshiCard.life != null) {
    return;
  }
  const expectedPid = Number(deckSnapshot.oshiProductId);
  apiFetch(`/api/cards/${expectedPid}`)
    .then((fullCard) => {
      if (
        state.deckPdf.deck === deckSnapshot &&
        Number(state.deckPdf.deck?.oshiProductId) === expectedPid &&
        state.deckPdf.deck?.oshiCard &&
        fullCard?.life != null
      ) {
        state.deckPdf.deck.oshiCard.life = fullCard.life;
        if (!document.getElementById("deck-pdf-modal")?.classList.contains("hidden")) {
          renderDeckPdfPreview();
        }
      }
    })
    .catch(() => {});
}

export function openDeckPdfModal(deck) {
  const modal = document.getElementById("deck-pdf-modal");
  if (!modal || !deck) return;

  const snapshot = cloneDeckSnapshot(deck);
  const initialPreset = computeProxySelectionPreset(snapshot, "missing");

  state.deckPdf.deck = snapshot;
  state.deckPdf.mode = "sheet";
  state.deckPdf.theme = "oshi";
  state.deckPdf.title = snapshot.name || "Mi Mazo";
  state.deckPdf.subtitle = "Hololive OCG Tracker";
  state.deckPdf.showCodes = false;
  state.deckPdf.showOwnership = false;
  state.deckPdf.paperSize = "letter";
  state.deckPdf.cardSize = "standard";
  state.deckPdf.gapMm = 0;
  state.deckPdf.cutLines = true;
  state.deckPdf.proxyWatermark = false;
  state.deckPdf.proxyFilterZone = "all";
  state.deckPdf.proxySelected = initialPreset.selected;
  state.deckPdf.activePreset = initialPreset.appliedPreset;
  state.deckPdf.previewTab = "sheet";

  const titleEl = document.getElementById("dpdf-title-input");
  const subEl = document.getElementById("dpdf-subtitle-input");
  const codesEl = document.getElementById("dpdf-show-codes");
  const ownEl = document.getElementById("dpdf-show-ownership");
  const paperEl = document.getElementById("dpdf-paper-size");
  const sizeEl = document.getElementById("dpdf-card-size");
  const gapEl = document.getElementById("dpdf-gap-mm");
  const cutEl = document.getElementById("dpdf-cut-lines");
  const wmEl = document.getElementById("dpdf-watermark");

  if (titleEl) titleEl.value = state.deckPdf.title;
  if (subEl) subEl.value = state.deckPdf.subtitle;
  if (codesEl) codesEl.checked = false;
  if (ownEl) ownEl.checked = false;
  if (paperEl) paperEl.value = "letter";
  if (sizeEl) sizeEl.value = "standard";
  if (gapEl) gapEl.value = "0";
  if (cutEl) cutEl.checked = true;
  if (wmEl) wmEl.checked = false;

  modal.classList.remove("hidden");
  renderProxyChecklist();
  renderDeckPdfPreview();
  hydrateOshiLifeIfMissing(snapshot);
}

export async function exportDeckToPdf() {
  const deck = state.deckPdf.deck;
  const printRoot = document.getElementById("deck-pdf-print-root");
  const exportBtn = document.getElementById("dpdf-export-btn");
  if (!deck || !printRoot) return;

  const { mode } = state.deckPdf;
  const proxyTotal = getTotalSelectedProxyCount();
  if (mode === "proxies" && proxyTotal === 0) {
    showSnackbar("Selecciona al menos 1 carta para generar las hojas de Proxies.");
    return;
  }

  const parts = [];
  if (mode !== "proxies") {
    parts.push(buildDeckSheetPageHtml(deck, state.deckPdf));
  }
  if (mode !== "sheet" && proxyTotal > 0) {
    parts.push(...buildProxyPagesHtml(deck, state.deckPdf));
  }
  if (!parts.length) return;

  const paper = getPaperSpec(state.deckPdf.paperSize);
  const prevBtnText = exportBtn?.textContent || "📄 Exportar / Guardar PDF";
  if (exportBtn) {
    exportBtn.disabled = true;
    exportBtn.textContent = "Preparando PDF...";
  }

  let pageStyleEl = document.getElementById("deck-pdf-page-style");
  if (!pageStyleEl) {
    pageStyleEl = document.createElement("style");
    pageStyleEl.id = "deck-pdf-page-style";
    document.head.appendChild(pageStyleEl);
  }
  pageStyleEl.textContent = `@media print { @page { size: ${paper.cssSize}; margin: 0; } }`;

  printRoot.innerHTML = `<div class="dpdf-pages-stack">${parts.join("")}</div>`;
  await waitForDeckPdfImages(printRoot, 8000);

  const prevTitle = document.title;
  const rawTitle = String(state.deckPdf.title || deck.name || "Mazo_Hololive_OCG");
  const slug = rawTitle
    .replace(/[^\w\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 48);
  const today = new Date().toISOString().slice(0, 10);

  let cleaned = false;
  let fallbackTimer = null;
  const cleanupPrint = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    document.body.classList.remove("printing-deck-pdf");
    document.title = prevTitle;
    printRoot.innerHTML = "";
    pageStyleEl?.remove();
  };

  window.addEventListener("afterprint", cleanupPrint, { once: true });
  document.title = `Deck_${slug || "Hololive_OCG"}_${today}`;
  document.body.classList.add("printing-deck-pdf");

  try {
    window.print();
    showSnackbar("Elige 'Guardar como PDF' · Escala 100% · Activa 'Gráficos de fondo'");
  } finally {
    if (exportBtn) {
      exportBtn.disabled = state.deckPdf.mode === "proxies" && getTotalSelectedProxyCount() === 0;
      exportBtn.textContent = prevBtnText;
    }
    fallbackTimer = setTimeout(cleanupPrint, 1500);
  }
}

export function bindDeckPdfEvents() {
  if (deckPdfEventsBound) return;
  deckPdfEventsBound = true;

  const closeDeckPdfModal = () => {
    document.getElementById("deck-pdf-modal")?.classList.add("hidden");
  };

  document.getElementById("dpdf-modal-close")?.addEventListener("click", closeDeckPdfModal);
  document.getElementById("dpdf-cancel-btn")?.addEventListener("click", closeDeckPdfModal);
  document.getElementById("deck-pdf-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "deck-pdf-modal") closeDeckPdfModal();
  });

  document.querySelectorAll("#dpdf-mode-switch [data-dpdf-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextMode = btn.getAttribute("data-dpdf-mode") || "sheet";
      state.deckPdf.mode = nextMode;
      if (nextMode === "proxies") state.deckPdf.previewTab = "proxies";
      else if (nextMode === "sheet") state.deckPdf.previewTab = "sheet";
      renderDeckPdfPreview();
    });
  });

  document.getElementById("dpdf-title-input")?.addEventListener("input", (e) => {
    state.deckPdf.title = e.target.value;
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-subtitle-input")?.addEventListener("input", (e) => {
    state.deckPdf.subtitle = e.target.value;
    renderDeckPdfPreview();
  });

  document.querySelectorAll("#dpdf-theme-chips [data-dpdf-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.deckPdf.theme = btn.getAttribute("data-dpdf-theme") || "oshi";
      renderDeckPdfPreview();
    });
  });

  document.getElementById("dpdf-show-codes")?.addEventListener("change", (e) => {
    state.deckPdf.showCodes = e.target.checked;
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-show-ownership")?.addEventListener("change", (e) => {
    state.deckPdf.showOwnership = e.target.checked;
    renderDeckPdfPreview();
  });

  document.querySelectorAll("#dpdf-proxy-presets [data-dpdf-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const presetKey = btn.getAttribute("data-dpdf-preset") || "missing";
      const res = computeProxySelectionPreset(state.deckPdf.deck, presetKey);
      state.deckPdf.proxySelected = res.selected;
      state.deckPdf.activePreset = res.appliedPreset;
      if (presetKey === "missing" && res.fellBackFromMissing) {
        showSnackbar("Ya tienes el 100% del mazo — seleccionando mazo sin Cheers.");
      }
      renderProxyChecklist();
      renderDeckPdfPreview();
    });
  });

  document.getElementById("dpdf-paper-size")?.addEventListener("change", (e) => {
    state.deckPdf.paperSize = e.target.value === "a4" ? "a4" : "letter";
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-card-size")?.addEventListener("change", (e) => {
    state.deckPdf.cardSize = e.target.value === "sleeve" ? "sleeve" : "standard";
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-gap-mm")?.addEventListener("change", (e) => {
    state.deckPdf.gapMm = Number(e.target.value) === 2 ? 2 : 0;
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-cut-lines")?.addEventListener("change", (e) => {
    state.deckPdf.cutLines = e.target.checked;
    renderDeckPdfPreview();
  });

  document.getElementById("dpdf-watermark")?.addEventListener("change", (e) => {
    state.deckPdf.proxyWatermark = e.target.checked;
    renderDeckPdfPreview();
  });

  document.querySelectorAll("#dpdf-proxy-zone-chips [data-dpdf-pzone]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.deckPdf.proxyFilterZone = btn.getAttribute("data-dpdf-pzone") || "all";
      updateModalControlsVisibility();
      renderProxyChecklist();
    });
  });

  document.getElementById("dpdf-proxy-checklist")?.addEventListener("click", (e) => {
    const stepBtn = e.target.closest("[data-dpdf-step]");
    if (!stepBtn) return;
    const raw = stepBtn.getAttribute("data-dpdf-step") || "";
    const lastColon = raw.lastIndexOf(":");
    if (lastColon <= 0) return;
    const key = raw.slice(0, lastColon);
    const delta = Number(raw.slice(lastColon + 1));
    if (!Number.isFinite(delta)) return;

    const sel = state.deckPdf.proxySelected;
    const prev = Math.max(0, Math.trunc(Number(sel.get(key) || 0)));
    const next = Math.max(0, Math.min(99, prev + delta));
    if (next <= 0) sel.delete(key);
    else sel.set(key, next);
    state.deckPdf.activePreset = "custom";
    renderProxyChecklist();
    renderDeckPdfPreview();
  });

  document.querySelectorAll("#dpdf-preview-switch [data-dpdf-ptab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.deckPdf.previewTab = btn.getAttribute("data-dpdf-ptab") === "proxies" ? "proxies" : "sheet";
      renderDeckPdfPreview();
    });
  });

  document.getElementById("dpdf-export-btn")?.addEventListener("click", exportDeckToPdf);

  window.addEventListener("resize", () => {
    const modal = document.getElementById("deck-pdf-modal");
    if (modal && !modal.classList.contains("hidden")) {
      syncDeckPdfPreviewScale();
    }
  });
}
