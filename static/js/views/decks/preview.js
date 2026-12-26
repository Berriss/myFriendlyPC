import { coverageContext, coverageForPreset, renderPresetZoneCoverage } from "./preset-coverage.js";
import { renderEnWarnings } from "./en-restrictions-ui.js";
import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { MAIN_GROUP_ORDER_RANK } from "../../core/constants.js";
import { escapeHtml, fmtMoney, getDeckGroupCategory, wishHeartSvg } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { state } from "../../core/state.js";
import { renderCheerRatioChartHtml, renderMainColorVerticalChartHtml } from "./charts.js";
import { getPresetTypeLabel } from "./presets-rules.js";
import { evaluateDeckRules } from "./rules.js";

let previewEventsBound = false;

export async function openDeckPreview(deckId) {
  try {
    const detail = await apiFetch(`/api/decks/${encodeURIComponent(deckId)}`);
    state.previewDeck = detail;
    state.previewDeckMode = "user";
    actions.setDeckSubView?.("preview");
    renderDeckPreview(detail);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    showSnackbar(`Error cargando vista previa: ${err.message}`);
  }
}

let presetOrigin = null;

export async function openDeckPresetPreview(presetId, trigger = document.activeElement) {
  presetOrigin = trigger;
  try {
    const detail = await apiFetch(`/api/deck-presets/${encodeURIComponent(presetId)}`);
    state.previewDeck = detail;
    state.previewDeckMode = "preset";
    actions.setDeckSubView?.("preview");
    renderDeckPreview(detail);
    document.getElementById("close-deck-preview")?.focus({preventScroll:true});
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    showSnackbar(`Error cargando mazo recomendado: ${err.message}`);
  }
}

export function closeDeckPreview() {
  document.getElementById("preset-mulligan-modal")?.classList.add("hidden");
  const id = state.previewDeckMode === "preset" ? state.previewDeck?.id : null;
  state.previewDeck = null;
  state.previewDeckMode = "user";
  actions.setDeckSubView?.("gallery");
  if (id != null) {
    const button = [...document.querySelectorAll('[data-preset-action="preview"]')].find(btn => btn.dataset.presetId === String(id));
    (presetOrigin?.isConnected && presetOrigin.closest?.("[data-open-preset]") ? presetOrigin : button || document.getElementById("decks-tab-presets"))?.focus();
    presetOrigin = null;
  }
}

function renderMulliganModalColumnHtml(kind, title, badgeText, cards) {
  const list = Array.isArray(cards) ? cards : [];
  return `
    <section class="preset-mulligan-col is-${kind}">
      <div class="preset-mulligan-col-head">
        <div class="preset-mulligan-col-title-row">
          <span class="preset-mulligan-turn-badge is-${kind}">${escapeHtml(badgeText)}</span>
          <h3>${escapeHtml(title)}</h3>
        </div>
        <span class="chip-count">${list.length}</span>
      </div>
      ${
        list.length
          ? `<div class="preset-mulligan-cards-grid">
              ${list
                .map((c) => {
                  const pid = Number(c.productId);
                  const owned = Number(c.ownedQuantity || 0);
                  const subTag = c.bloomLevel || c.cardType || "";
                  return `
                    <button
                      type="button"
                      class="preset-mulligan-card-tile"
                      data-mulligan-card-zoom="${pid}"
                      title="Ver detalle de ${escapeHtml(c.name)}">
                      <div class="preset-mulligan-card-art">
                        ${
                          c.imageUrl
                            ? `<img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" loading="lazy" />`
                            : `<div class="art-fallback">${escapeHtml(c.name)}</div>`
                        }
                        <span class="preview-owned-badge ${owned > 0 ? "owned-ok" : "owned-short"}">
                          ${owned > 0 ? `Tienes ${owned}` : "0 copias"}
                        </span>
                      </div>
                      <div class="preset-mulligan-card-meta">
                        <strong class="preset-mulligan-card-name">${escapeHtml(c.name)}</strong>
                        <span class="preset-mulligan-card-sub">${escapeHtml(c.cardNumber || `#${pid}`)}${subTag ? ` · ${escapeHtml(subTag)}` : ""}</span>
                      </div>
                    </button>`;
                })
                .join("")}
            </div>`
          : `<p class="muted-text preset-mulligan-col-empty">Sin cartas específicas designadas para esta situación.</p>`
      }
    </section>`;
}

export function openPresetMulliganModal(deck) {
  if (!deck) return;
  const modal = document.getElementById("preset-mulligan-modal");
  const body = document.getElementById("preset-mulligan-modal-body");
  if (!modal || !body) return;

  const kickerEl = document.getElementById("preset-mulligan-kicker");
  if (kickerEl) kickerEl.textContent = `${deck.name || "Mazo Recomendado"} · Mano Inicial`;

  const titleEl = document.getElementById("preset-mulligan-title");
  if (titleEl) titleEl.textContent = "Mulligan Recomendado";

  const firstList = Array.isArray(deck.mulliganFirst) ? deck.mulliganFirst : [];
  const secondList = Array.isArray(deck.mulliganSecond) ? deck.mulliganSecond : [];
  const notes = String(deck.mulligan || "").trim();

  body.innerHTML = `
    ${
      notes
        ? `<div class="preset-mulligan-notes-box">
             <strong>Criterio general de Mulligan</strong>
             <p>${escapeHtml(notes)}</p>
           </div>`
        : ""
    }
    <div class="preset-mulligan-columns">
      ${renderMulliganModalColumnHtml("first", "Cartas para partir primero", "1°", firstList)}
      ${renderMulliganModalColumnHtml("second", "Cartas para partir segundo", "2°", secondList)}
    </div>`;

  modal.classList.remove("hidden");
}

function renderPresetGuideHtml(deck, rules) {
  const tier = String(deck.tier || "A");
  const tierCls = tier.toLowerCase().replace(/[^a-z0-9]/g, "") || "a";
  const isTrial = String(deck.presetType || "").toLowerCase() === "trial";
  const dlCode = String(deck.decklogCode || "").trim();
  const dlRegion = String(deck.decklogRegion || "en").trim().toLowerCase() === "jp" ? "jp" : "en";
  const dlUrl = dlCode
    ? `https://${dlRegion === "jp" ? "decklog" : "decklog-en"}.bushiroad.com/view/${encodeURIComponent(dlCode)}`
    : "";

  const mulliganFirst = Array.isArray(deck.mulliganFirst) ? deck.mulliganFirst : [];
  const mulliganSecond = Array.isArray(deck.mulliganSecond) ? deck.mulliganSecond : [];
  const mulliganNotes = String(deck.mulligan || "").trim();
  const hasMulliganInfo = mulliganFirst.length > 0 || mulliganSecond.length > 0 || Boolean(mulliganNotes);

  const replacementOptions = Array.isArray(deck.replacementOptions) ? deck.replacementOptions : [];
  const replacementNotes = String(deck.upgrades || "").trim();
  const hasReplacements = replacementOptions.length > 0 || Boolean(replacementNotes);

  const blocks = [];
  if (String(deck.summary || "").trim()) {
    blocks.push(`
      <div class="preset-guide-block">
        <h4>Objetivo / Resumen</h4>
        <p>${escapeHtml(deck.summary)}</p>
      </div>`);
  }
  if (hasMulliganInfo) {
    const previewThumbs = [...mulliganFirst, ...mulliganSecond]
      .filter((c, idx, arr) => arr.findIndex((x) => Number(x.productId) === Number(c.productId)) === idx)
      .slice(0, 5);
    blocks.push(`
      <div class="preset-guide-block preset-mulligan-guide-block">
        <div class="preset-mulligan-block-head">
          <h4>Mulligan Recomendado</h4>
          <div class="preset-mulligan-badge-pair">
            <span class="preset-turn-pill is-first">1° Primero: ${mulliganFirst.length}</span>
            <span class="preset-turn-pill is-second">2° Segundo: ${mulliganSecond.length}</span>
          </div>
        </div>
        ${
          previewThumbs.length
            ? `<div class="preset-mulligan-mini-strip">
                ${previewThumbs
                  .map((c) =>
                    c.imageUrl
                      ? `<img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" title="${escapeHtml(c.name)}" />`
                      : `<span class="attr-chip">${escapeHtml(c.cardNumber || c.name)}</span>`
                  )
                  .join("")}
              </div>`
            : ""
        }
        ${mulliganNotes ? `<p>${escapeHtml(mulliganNotes)}</p>` : ""}
        <div class="preset-mulligan-block-actions">
          <button id="preview-open-mulligan-modal-btn" class="tonal-btn compact-action-btn" type="button">
            Ver cartas de Mulligan Recomendado
          </button>
        </div>
      </div>`);
  }
  if (String(deck.gameplan || "").trim()) {
    blocks.push(`
      <div class="preset-guide-block ${blocks.length === 2 ? "is-wide-block" : ""}">
        <h4>Gameplan</h4>
        <p>${escapeHtml(deck.gameplan)}</p>
      </div>`);
  }

  const replacementsSectionHtml = hasReplacements
    ? `
      <section class="preset-replacements-section">
        <div class="preset-replacements-head">
          <h4>Opciones de Reemplazo (Techs)</h4>
          <span class="chip-count">${replacementOptions.length} ${replacementOptions.length === 1 ? "carta sugerida" : "cartas sugeridas"}</span>
        </div>
        ${
          replacementNotes
            ? `<p class="preset-replacements-general-note">${escapeHtml(replacementNotes)}</p>`
            : ""
        }
        ${
          replacementOptions.length
            ? `<div class="preset-replacements-grid">
                ${replacementOptions
                  .map((item) => {
                    const pid = Number(item.productId);
                    const owned = Number(item.ownedQuantity || 0);
                    const note = String(item.note || "").trim();
                    const typeChip = item.bloomLevel || item.cardType || "";
                    return `
                      <article class="preset-replacement-card">
                        <div class="preset-replacement-card-top">
                          ${
                            item.imageUrl
                              ? `<img class="preset-replacement-thumb" data-preview-zoom="${pid}" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
                              : `<div class="preset-pick-thumb-fallback">?</div>`
                          }
                          <div class="preset-replacement-meta">
                            <strong class="preset-replacement-name" data-preview-zoom="${pid}">${escapeHtml(item.name)}</strong>
                            <div class="preset-replacement-chips">
                              <span>${escapeHtml(item.cardNumber || `#${pid}`)}</span>
                              ${item.rarity ? `<span class="attr-chip">${escapeHtml(item.rarity)}</span>` : ""}
                              ${item.color ? `<span class="attr-chip">${escapeHtml(item.color)}</span>` : ""}
                              ${typeChip ? `<span class="attr-chip">${escapeHtml(typeChip)}</span>` : ""}
                            </div>
                            <div class="preset-replacement-price-owned">
                              <strong>${fmtMoney(item.marketPrice)}</strong>
                              <span class="preview-owned-pill ${owned > 0 ? "is-owned" : ""}">
                                ${owned > 0 ? `Tienes ${owned}` : "0 en colección"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <p class="preset-replacement-note">${escapeHtml(
                          note || "Opción tech recomendada para adaptar el mazo al meta."
                        )}</p>
                      </article>`;
                  })
                  .join("")}
              </div>`
            : ""
        }
      </section>`
    : "";

  return `
    <div class="preset-guide-head">
      <div class="preset-badge-row">
        <span class="tier-badge tier-${tierCls}">Tier ${escapeHtml(tier)}</span>
        <span class="preset-type-badge ${isTrial ? "is-trial" : "is-recommended"}">${escapeHtml(getPresetTypeLabel(deck.presetType))}</span>
        ${deck.difficulty ? `<span class="attr-chip">${escapeHtml(deck.difficulty)}</span>` : ""}
        ${deck.playstyle ? `<span class="attr-chip">${escapeHtml(deck.playstyle)}</span>` : ""}
        ${
          dlCode
            ? `<a class="attr-chip preset-decklog-link" href="${escapeHtml(dlUrl)}" target="_blank" rel="noopener noreferrer">Deck Log: ${escapeHtml(dlCode)} ↗</a>`
            : ""
        }
      </div>
      <div class="preset-guide-price">
        <span class="muted-text">Precio estimado de armado</span>
        <strong>${fmtMoney(rules.totalCostUsd)}</strong>
      </div>
    </div>
    ${
      blocks.length
        ? `<div class="preset-guide-sections">${blocks.join("")}</div>`
        : !hasReplacements
          ? `<p class="muted-text" style="margin:6px 0 0;">Sin notas estratégicas registradas todavía.</p>`
          : ""
    }
    ${replacementsSectionHtml}`;
}

export function renderPreviewCardTile(card, showOwnership, isOshi) {
  const owned = Number(card.ownedQuantity || 0);
  const req = isOshi ? 1 : Number(card.quantity || 1);
  const ok = owned >= req;
  return `
    <div class="preview-card-tile" title="${escapeHtml(card.name)} (${escapeHtml(card.cardNumber || "S/N")})">
      ${
        card.imageUrl
          ? `<img data-preview-zoom="${card.productId}" src="${escapeHtml(card.imageUrl)}" alt="${escapeHtml(card.name)}" loading="lazy" />`
          : `<div class="art-fallback">${escapeHtml(card.name)}</div>`
      }
      ${
        showOwnership
          ? `<span class="preview-owned-badge ${ok ? "owned-ok" : "owned-short"}">${ok ? "✓ " : ""}${owned}/${req}</span>`
          : ""
      }
      <button class="preview-zoom-btn" data-preview-zoom="${card.productId}" type="button" title="Ver detalle de carta">🔍</button>
      ${isOshi ? "" : `<span class="preview-qty-box">${req}</span>`}
    </div>`;
}

export function closePreviewMenus() {
  document.getElementById("preview-more-menu")?.classList.add("hidden");
  document.getElementById("preview-more-btn")?.setAttribute("aria-expanded", "false");
}

export function renderDeckPreview(deck) {
  if (!deck) return;
  closePreviewMenus();
  const rules = evaluateDeckRules(deck);
  const isPreset = state.previewDeckMode === "preset";
  const context = isPreset ? coverageContext(state.kpis) : null;
  const coverage = isPreset ? coverageForPreset(deck, context) : null;
  const canManagePresets = hasPermission("decks:manage_presets");
  const missingUnique = rules.missingCards.length;
  const missingCopies = rules.missingCards.reduce((sum, m) => sum + Number(m.missingQty || 0), 0);

  const backBtn = document.getElementById("close-deck-preview");
  if (backBtn) {
    backBtn.textContent = isPreset ? "← Trial & Recomendados" : "← Mis Mazos";
  }

  document.getElementById("preview-edit-btn")?.classList.toggle("hidden", isPreset);
  document.getElementById("preview-duplicate-btn")?.classList.toggle("hidden", isPreset);
  document.getElementById("preview-delete-btn")?.classList.toggle("hidden", isPreset);
  document.getElementById("preview-use-base-btn")?.classList.toggle("hidden", !isPreset);
  document
    .getElementById("preview-edit-preset-btn")
    ?.classList.toggle("hidden", !(isPreset && canManagePresets));
  document
    .getElementById("preview-delete-preset-btn")
    ?.classList.toggle("hidden", !(isPreset && canManagePresets));
  document
    .getElementById("preview-more-divider")
    ?.classList.toggle("hidden", isPreset && !canManagePresets);

  const titleEl = document.getElementById("preview-deck-title");
  if (titleEl) titleEl.textContent = deck.name || "Mazo";

  document.getElementById("preview-en-warnings").innerHTML = renderEnWarnings(rules.enRestrictions);
  const pillEl = document.getElementById("preview-deck-legality-pill");
  if (pillEl) {
    pillEl.className = `deck-legality-pill ${rules.isLegal ? "legal-ok" : "legal-wip"}`;
    pillEl.textContent = rules.isLegal
      ? "✓ Completo (1 · 50 · 20)"
      : `${rules.hasOshi ? 1 : 0}/1 Oshi · ${rules.mainCount}/50 Main · ${rules.cheerCount}/20 Cheer`;
  }

  const ruleMeta = document.getElementById("preview-rule-meta");
  if (ruleMeta) {
    if (isPreset) {
      ruleMeta.textContent = `Precio de armado: ${fmtMoney(rules.totalCostUsd)}`;
    } else {
      ruleMeta.textContent = `Cobertura: ${rules.coveragePct.toFixed(0)}% · Valor: ${fmtMoney(rules.totalCostUsd)} · Faltan: ${fmtMoney(rules.missingCostUsd)}`;
    }
  }

  const guideEl = document.getElementById("preview-preset-guide");
  const notesEl = document.getElementById("preview-deck-notes");
  if (isPreset) {
    if (notesEl) notesEl.classList.add("hidden");
    if (guideEl) {
      guideEl.innerHTML = renderPresetZoneCoverage(deck, context) + renderPresetGuideHtml(deck, rules);
      guideEl.classList.remove("hidden");

      document
        .getElementById("preview-open-mulligan-modal-btn")
        ?.addEventListener("click", () => openPresetMulliganModal(state.previewDeck));

      guideEl.querySelectorAll("[data-preview-zoom]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          actions.openCardModal?.(Number(el.getAttribute("data-preview-zoom")));
        });
      });

      const mulliganModal = document.getElementById("preset-mulligan-modal");
      if (mulliganModal && !mulliganModal.classList.contains("hidden")) {
        openPresetMulliganModal(deck);
      }
    }
  } else {
    document.getElementById("preset-mulligan-modal")?.classList.add("hidden");
    if (guideEl) {
      guideEl.classList.add("hidden");
      guideEl.innerHTML = "";
    }
    if (notesEl) {
      const desc = String(deck.description || "").trim();
      notesEl.textContent = desc;
      notesEl.classList.toggle("hidden", !desc);
    }
  }

  // 4-Card Analytics Band (Bloom Level, Color Main Deck, Cheer Ratio, Types & Totals)
  const analyticsHost = document.getElementById("preview-analytics-band");
  if (analyticsHost) {
    const bloomBars = [
      { label: "Debut", count: rules.bloomCounts.Debut },
      { label: "1st", count: rules.bloomCounts["1st"] + rules.bloomCounts.Buzz },
      { label: "2nd", count: rules.bloomCounts["2nd"] },
      { label: "Spot", count: rules.bloomCounts.Spot },
    ];
    const maxBloom = Math.max(1, ...bloomBars.map((b) => b.count));

    const holomemTotal = rules.typeCounts.Holomem + rules.typeCounts["Buzz Holomem"];
    const buzzTotal = rules.typeCounts["Buzz Holomem"];
    const supportTotal = rules.typeCounts.Support;
    const limitedTotal = rules.typeCounts.LIMITED;
    const cheerTotal = rules.typeCounts.Cheer;

    analyticsHost.innerHTML = `
      <section class="vchart-box">
        <div class="vchart-head">
          <h4 class="vchart-title">Bloom Level · Main</h4>
          <span class="vchart-subbadge">${holomemTotal} Holomem</span>
        </div>
        <div class="vchart-surface">
          <div class="vchart-cols">
            ${bloomBars
              .map((b) => {
                const pct = b.count > 0 ? Math.max(8, Math.round((b.count / maxBloom) * 100)) : 0;
                return `
                  <div class="vchart-col">
                    <span class="vchart-pill ${b.count > 0 ? "has-val" : ""}">${b.count}</span>
                    <div class="vchart-bar-wrap">
                      <div class="vchart-bar" style="height:${pct}%"></div>
                    </div>
                    <span class="vchart-label">${escapeHtml(b.label)}</span>
                  </div>`;
              })
              .join("")}
          </div>
        </div>
      </section>

      ${renderMainColorVerticalChartHtml(rules)}

      ${renderCheerRatioChartHtml(rules, { variant: "preview" })}

      <section class="preview-type-panel">
        <div class="preview-type-band">
          <div class="preview-type-list">
            <div class="preview-type-accent"><span>Holomem</span><strong>${holomemTotal}</strong></div>
            <div class="preview-type-sub"><span>└ Buzz holomem</span><strong>${buzzTotal}</strong></div>
            <div class="preview-type-accent"><span>Support</span><strong>${supportTotal}</strong></div>
            <div class="preview-type-sub"><span>└ LIMITED</span><strong>${limitedTotal}</strong></div>
          </div>
          <div class="preview-type-big">${rules.mainCount} / 50</div>
        </div>
        <hr style="border:none;border-top:1px solid var(--md-sys-color-outline-variant);margin:2px 0;" />
        <div class="preview-type-band">
          <div class="preview-type-list">
            <div class="preview-type-accent"><span>Cheer</span><strong>${cheerTotal}</strong></div>
          </div>
          <div class="preview-type-big">${rules.cheerCount} / 20</div>
        </div>
        <div class="preview-collector-row ${isPreset ? "hidden" : ""}">
          <span>Tienes <strong>${rules.ownedCopies}/${rules.totalRequiredCopies}</strong> copias (${rules.coveragePct.toFixed(0)}%)</span>
        </div>
      </section>`;
  }

  const wishlistCtaHost = document.getElementById("preview-wishlist-cta");
  if (wishlistCtaHost) {
    const verified = !isPreset || (coverage.required && coverage.owned === rules.ownedCopies && coverage.required === rules.totalRequiredCopies);
    wishlistCtaHost.innerHTML = `
      <div class="deck-wishlist-cta-banner ${missingUnique === 0 ? "is-complete" : ""}">
        <div class="deck-wishlist-cta-copy">
          ${
            !verified ? "<strong>Consulta la receta por impresión exacta.</strong>" : missingUnique > 0
              ? `<strong>Tienes ${rules.ownedCopies} / ${rules.totalRequiredCopies} cartas</strong>
                 <span class="muted-text">Te faltan <strong>${missingCopies}</strong> ${missingCopies === 1 ? "copia" : "copias"} (${missingUnique} ${missingUnique === 1 ? "carta distinta" : "cartas distintas"}) para completar este mazo.</span>`
              : `<strong>✓ ¡Ya tienes todas las cartas de este mazo!</strong>
                 <span class="muted-text">Cobertura al 100% (${rules.ownedCopies}/${rules.totalRequiredCopies} copias en tu colección).</span>`
          }
        </div>
        <button id="preview-add-missing-wishlist-btn" class="deck-wishlist-cta-btn ${missingUnique === 0 ? "is-complete" : ""}" type="button" ${missingUnique === 0 ? "disabled" : ""}>
          ${
            !verified ? "Agregar faltantes a mi Wishlist" : missingUnique > 0
              ? `${wishHeartSvg(true)}<span>Agregar ${missingUnique} ${missingUnique === 1 ? "carta faltante" : "cartas faltantes"} a mi Wishlist</span>`
              : `<span>✓ Mazo completo en colección</span>`
          }
        </button>
      </div>`;

    document.getElementById("preview-add-missing-wishlist-btn")?.addEventListener("click", () => {
      actions.addMissingCardsToWishlistForDeck?.(state.previewDeck, "preview-add-missing-wishlist-btn");
    });
  }

  // Visual Card Sheet (Oshi, Main Deck, Cheer Deck)
  const sheetHost = document.getElementById("preview-deck-sheet");
  if (!sheetHost) return;
  const showOwnership = Boolean(state.deckBuilder.previewShowOwnership) && (!isPreset || Boolean(coverage.required));
  const toggleEl = document.getElementById("preview-ownership-toggle");
  if (toggleEl) { toggleEl.checked = showOwnership; toggleEl.disabled = isPreset && !coverage.required; }

  const mainCardsOrdered = [];
  for (const c of (deck.cards || []).filter((x) => (x.zone || "main") !== "cheer")) {
    mainCardsOrdered.push(c);
  }
  mainCardsOrdered.sort((a, b) => {
    const ra = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(a)] || 9;
    const rb = MAIN_GROUP_ORDER_RANK[getDeckGroupCategory(b)] || 9;
    if (ra !== rb) return ra - rb;
    return String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
      String(a.name || "").localeCompare(String(b.name || ""));
  });

  const cheerCardsOrdered = (deck.cards || [])
    .filter((x) => x.zone === "cheer")
    .slice()
    .sort(
      (a, b) =>
        String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
        String(a.name || "").localeCompare(String(b.name || ""))
    );

  sheetHost.innerHTML = `
    <section class="preview-section-block">
      <h3 class="preview-section-title">
        <span>Oshi</span>
        <span class="edition-abbr">${rules.hasOshi ? "1 / 1" : "0 / 1"}</span>
      </h3>
      ${
        deck.oshiCard
          ? `<div class="preview-cards-grid">${renderPreviewCardTile(deck.oshiCard, showOwnership, true)}</div>`
          : `<p class="muted-text" style="margin:0;">Este mazo aún no tiene una carta Oshi asignada.</p>`
      }
    </section>

    <section class="preview-section-block">
      <h3 class="preview-section-title">
        <span>Main Deck</span>
        <span class="edition-abbr">${rules.mainCount} / 50</span>
      </h3>
      ${
        mainCardsOrdered.length
          ? `<div class="preview-cards-grid">${mainCardsOrdered.map((c) => renderPreviewCardTile(c, showOwnership, false)).join("")}</div>`
          : `<p class="muted-text" style="margin:0;">Sin cartas en el Main Deck todavía.</p>`
      }
    </section>

    <section class="preview-section-block">
      <h3 class="preview-section-title">
        <span>Cheer Deck</span>
        <span class="edition-abbr">${rules.cheerCount} / 20</span>
      </h3>
      ${
        cheerCardsOrdered.length
          ? `<div class="preview-cards-grid">${cheerCardsOrdered.map((c) => renderPreviewCardTile(c, showOwnership, false)).join("")}</div>`
          : `<p class="muted-text" style="margin:0;">Sin cartas en el Cheer Deck todavía.</p>`
      }
    </section>`;

  sheetHost.querySelectorAll("[data-preview-zoom]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      actions.openCardModal?.(Number(el.getAttribute("data-preview-zoom")));
    });
  });
}

export function bindDeckPreviewEvents() {
  if (previewEventsBound) return;
  previewEventsBound = true;
  document.getElementById("deck-preview-view")?.addEventListener("keydown", event => {
    if (event.key !== "Escape" || state.previewDeckMode !== "preset" ||
        document.querySelector('dialog[open], .modal-backdrop:not(.hidden), #preview-more-menu:not(.hidden)')) return;
    event.preventDefault();
    event.stopPropagation();
    closeDeckPreview();
  });

  const closeMulliganModal = () => {
    document.getElementById("preset-mulligan-modal")?.classList.add("hidden");
  };

  document.getElementById("preset-mulligan-close")?.addEventListener("click", closeMulliganModal);
  document.getElementById("preset-mulligan-done-btn")?.addEventListener("click", closeMulliganModal);
  document.getElementById("preset-mulligan-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "preset-mulligan-modal") closeMulliganModal();
  });

  document.getElementById("preset-mulligan-modal-body")?.addEventListener("click", (e) => {
    const zoomBtn = e.target.closest("[data-mulligan-card-zoom]");
    if (!zoomBtn) return;
    actions.openCardModal?.(Number(zoomBtn.getAttribute("data-mulligan-card-zoom")));
  });

  document.getElementById("preview-more-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const btn = document.getElementById("preview-more-btn");
    const menu = document.getElementById("preview-more-menu");
    if (!btn || !menu) return;
    const willOpen = menu.classList.contains("hidden");
    closePreviewMenus();
    if (willOpen) {
      menu.classList.remove("hidden");
      btn.setAttribute("aria-expanded", "true");
    }
  });

  document.getElementById("preview-more-menu")?.addEventListener("click", (e) => {
    if (e.target.closest(".deck-more-item")) closePreviewMenus();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#preview-more-wrap")) {
      closePreviewMenus();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const moreOpen = !document.getElementById("preview-more-menu")?.classList.contains("hidden");
    if (!moreOpen) return;
    closePreviewMenus();
    document.getElementById("preview-more-btn")?.focus();
  });

  document.getElementById("preview-export-pdf-btn")?.addEventListener("click", () => {
    if (state.previewDeck) actions.openDeckPdfModal?.(state.previewDeck);
  });

  document.getElementById("preview-compare-btn")?.addEventListener("click", () => {
    if (state.previewDeck) {
      actions.openDeckComparePicker?.(state.previewDeck, state.previewDeckMode || "user", "compare-view");
    }
  });

  document.getElementById("preview-simulate-btn")?.addEventListener("click", () => {
    if (state.previewDeck) {
      actions.openSimulatorWithDeck?.(state.previewDeck, state.previewDeckMode || "user");
    }
  });
}
