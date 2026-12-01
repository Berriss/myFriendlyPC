import { actions } from "../../core/actions.js";
import { apiFetch, showSnackbar } from "../../core/api.js";
import { MAIN_GROUP_ORDER_RANK } from "../../core/constants.js";
import { escapeHtml, fmtMoney, getDeckGroupCategory, wishHeartSvg } from "../../core/formatters.js";
import { hasPermission } from "../../core/roles.js";
import { state } from "../../core/state.js";
import { renderCheerRatioChartHtml, renderMainColorVerticalChartHtml } from "./charts.js";
import { getPresetTypeLabel } from "./presets-rules.js";
import { evaluateDeckRules } from "./rules.js";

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

export async function openDeckPresetPreview(presetId) {
  try {
    const detail = await apiFetch(`/api/deck-presets/${encodeURIComponent(presetId)}`);
    state.previewDeck = detail;
    state.previewDeckMode = "preset";
    actions.setDeckSubView?.("preview");
    renderDeckPreview(detail);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    showSnackbar(`Error cargando mazo recomendado: ${err.message}`);
  }
}

export function closeDeckPreview() {
  state.previewDeck = null;
  state.previewDeckMode = "user";
  actions.setDeckSubView?.("gallery");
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

export function renderDeckPreview(deck) {
  if (!deck) return;
  const rules = evaluateDeckRules(deck);
  const isPreset = state.previewDeckMode === "preset";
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

  const titleEl = document.getElementById("preview-deck-title");
  if (titleEl) titleEl.textContent = deck.name || "Mazo";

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
      ruleMeta.textContent = `Tienes: ${rules.ownedCopies}/${rules.totalRequiredCopies} cartas (te faltan ${missingCopies}) · Precio de armado: ${fmtMoney(rules.totalCostUsd)}`;
    } else {
      ruleMeta.textContent = `Cobertura: ${rules.coveragePct.toFixed(0)}% · Valor: ${fmtMoney(rules.totalCostUsd)} · Faltan: ${fmtMoney(rules.missingCostUsd)}`;
    }
  }

  const guideEl = document.getElementById("preview-preset-guide");
  const notesEl = document.getElementById("preview-deck-notes");
  if (isPreset) {
    if (notesEl) notesEl.classList.add("hidden");
    if (guideEl) {
      const tier = String(deck.tier || "A");
      const tierCls = tier.toLowerCase().replace(/[^a-z0-9]/g, "") || "a";
      const isTrial = String(deck.presetType || "").toLowerCase() === "trial";
      const dlCode = String(deck.decklogCode || "").trim();
      const dlRegion = String(deck.decklogRegion || "en").trim().toLowerCase() === "jp" ? "jp" : "en";
      const dlUrl = dlCode
        ? `https://${dlRegion === "jp" ? "decklog" : "decklog-en"}.bushiroad.com/view/${encodeURIComponent(dlCode)}`
        : "";
      const guideSections = [
        ["Objetivo / Resumen", deck.summary],
        ["Mulligan ideal", deck.mulligan],
        ["Gameplan", deck.gameplan],
        ["Mejoras sugeridas (Upgrades)", deck.upgrades],
      ].filter(([, body]) => String(body || "").trim() !== "");

      guideEl.innerHTML = `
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
          guideSections.length
            ? `<div class="preset-guide-sections">
                ${guideSections
                  .map(
                    ([label, content]) => `
                      <div class="preset-guide-block">
                        <h4>${escapeHtml(label)}</h4>
                        <p>${escapeHtml(content)}</p>
                      </div>`
                  )
                  .join("")}
              </div>`
            : `<p class="muted-text" style="margin:6px 0 0;">Sin notas estratégicas registradas todavía.</p>`
        }`;
      guideEl.classList.remove("hidden");
    }
  } else {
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
        <div class="preview-collector-row">
          <span>Tienes <strong>${rules.ownedCopies}/${rules.totalRequiredCopies}</strong> copias (${rules.coveragePct.toFixed(0)}%)</span>
        </div>
      </section>`;
  }

  const wishlistCtaHost = document.getElementById("preview-wishlist-cta");
  if (wishlistCtaHost) {
    wishlistCtaHost.innerHTML = `
      <div class="deck-wishlist-cta-banner ${missingUnique === 0 ? "is-complete" : ""}">
        <div class="deck-wishlist-cta-copy">
          ${
            missingUnique > 0
              ? `<strong>Tienes ${rules.ownedCopies} / ${rules.totalRequiredCopies} cartas</strong>
                 <span class="muted-text">Te faltan <strong>${missingCopies}</strong> ${missingCopies === 1 ? "copia" : "copias"} (${missingUnique} ${missingUnique === 1 ? "carta distinta" : "cartas distintas"}) para completar este mazo.</span>`
              : `<strong>✓ ¡Ya tienes todas las cartas de este mazo!</strong>
                 <span class="muted-text">Cobertura al 100% (${rules.ownedCopies}/${rules.totalRequiredCopies} copias en tu colección).</span>`
          }
        </div>
        <button id="preview-add-missing-wishlist-btn" class="deck-wishlist-cta-btn ${missingUnique === 0 ? "is-complete" : ""}" type="button" ${missingUnique === 0 ? "disabled" : ""}>
          ${
            missingUnique > 0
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
  const showOwnership = Boolean(state.deckBuilder.previewShowOwnership);
  const toggleEl = document.getElementById("preview-ownership-toggle");
  if (toggleEl) toggleEl.checked = showOwnership;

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
