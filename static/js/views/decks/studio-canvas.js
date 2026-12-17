import { renderEnWarnings } from "./en-restrictions-ui.js";
import { actions } from "../../core/actions.js";
import { escapeHtml, fmtMoney, formatEffectTextHtml, wishHeartSvg } from "../../core/formatters.js";
import { state } from "../../core/state.js";
import {
  renderCheerRatioChartHtml,
  renderMainColorHorizontalCardHtml,
  renderMiniCheerRatioHtml,
} from "./charts.js";
import {
  canQuickFillMax4,
  evaluateDeckRules,
  getDeckCardNumberCount,
  getQuickFillMax4Delta,
  groupDeckCards,
  groupStudioMainCards,
  isLimitedSupportCard,
  isUnlimitedCopyCard,
} from "./rules.js";
import { canRedoDeck, canUndoDeck } from "./studio-history.js";

/**
 * Sync enabled/disabled state for all Undo and Redo buttons across desktop and mobile bars.
 */
export function updateDeckHistoryButtons() {
  const undoDisabled = !canUndoDeck();
  const redoDisabled = !canRedoDeck();
  const undoBtn = document.getElementById("deck-undo-btn");
  const redoBtn = document.getElementById("deck-redo-btn");
  const mobileUndoBtn = document.getElementById("deck-mobile-undo-btn");
  if (undoBtn) undoBtn.disabled = undoDisabled;
  if (redoBtn) redoBtn.disabled = redoDisabled;
  if (mobileUndoBtn) mobileUndoBtn.disabled = undoDisabled;
}

function attachCardInteractions(container, byKey, callbacks) {
  const {
    onAdjustCard,
    onRemoveCard,
    onAttachDeckDrag,
    isDesktopPointer,
  } = callbacks;

  container.querySelectorAll("[data-panel-qty]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.getAttribute("data-panel-key");
      const delta = Number(btn.getAttribute("data-panel-qty"));
      const target = byKey.get(key);
      if (target) onAdjustCard?.(target, delta);
    });
  });

  container.querySelectorAll("[data-panel-max4]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.getAttribute("data-panel-max4");
      const target = byKey.get(key);
      if (target) onAdjustCard?.(target, 4, { clampToMax: true });
    });
  });

  container.querySelectorAll("[data-panel-zoom]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      actions.openCardModal?.(Number(el.getAttribute("data-panel-zoom")));
    });
  });

  container.querySelectorAll("[data-panel-quick-add]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      const key = el.getAttribute("data-panel-quick-add");
      const target = byKey.get(key);
      if (!target) return;
      if (!isDesktopPointer?.()) {
        actions.openCardModal?.(Number(target.productId));
        return;
      }
      e.stopPropagation();
      const bulk = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
      if (bulk && target.zone === "cheer") {
        onAdjustCard?.(target, 5);
      } else if (bulk && canQuickFillMax4(target)) {
        onAdjustCard?.(target, 4, { clampToMax: true });
      } else {
        onAdjustCard?.(target, 1);
      }
    });
  });

  container.querySelectorAll("[data-deck-card-key]").forEach((cardEl) => {
    const itemKey = cardEl.getAttribute("data-deck-card-key");
    const target = byKey.get(itemKey);
    if (!target) return;
    const zone = target.zone === "cheer" ? "cheer" : "main";
    onAttachDeckDrag?.(cardEl, target, { zone, itemKey });

    if (isDesktopPointer?.()) {
      cardEl.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          onRemoveCard?.(target);
        } else {
          onAdjustCard?.(target, -1);
        }
      });
    }
  });
}

function renderOshiSlotHtml(deck, oshi) {
  if (deck.oshiProductId && oshi) {
    const oOwned = Number(oshi.ownedQuantity || 0);
    const hasLife = oshi.life !== null && oshi.life !== undefined && oshi.life !== "";
    return `
      <div class="deck-oshi-filled" data-deck-oshi-pid="${oshi.productId}">
        <div class="deck-oshi-art-hero" title="Haz clic para ver detalle y colección">
          ${
            oshi.imageUrl
              ? `<img class="deck-oshi-hero-img" src="${escapeHtml(oshi.imageUrl)}" alt="${escapeHtml(oshi.name)}" />`
              : `<div class="deck-oshi-hero-img art-fallback">Oshi</div>`
          }
          <button class="deck-oshi-zoom-btn" id="oshi-slot-zoom-btn" type="button" title="Ver detalle y colección" aria-label="Ver detalle de ${escapeHtml(oshi.name)}">🔍</button>
        </div>
        <div class="deck-oshi-identity">
          <div class="deck-oshi-title-row">
            <div class="deck-oshi-name" title="${escapeHtml(oshi.name)}">${escapeHtml(oshi.name)}</div>
            ${hasLife ? `<span class="deck-oshi-life-pill">LIFE ${escapeHtml(oshi.life)}</span>` : ""}
          </div>
          <div class="deck-list-meta">
            <span>${escapeHtml(oshi.cardNumber || "S/N")} · ${escapeHtml(oshi.color || "—")}</span>
            <span class="owned-tag ${oOwned >= 1 ? "owned-ok" : "owned-short"}">Tienes ${oOwned}/1</span>
          </div>
        </div>
        <div class="deck-oshi-actions">
          <button class="tonal-btn deck-oshi-change-btn" id="oshi-slot-change-btn" type="button">↻ Cambiar Oshi</button>
          <button class="outlined-btn danger deck-oshi-remove-btn" id="oshi-slot-remove-btn" type="button">Quitar</button>
        </div>
        <div class="deck-oshi-skills-box">
          <div class="deck-oshi-skills-title">Oshi Skills</div>
          <div class="deck-oshi-skills-body">${
            oshi.effectText
              ? formatEffectTextHtml(oshi.effectText)
              : `<span class="muted-text">Sin habilidades Oshi registradas.</span>`
          }</div>
        </div>
      </div>`;
  }

  return `
    <div class="deck-oshi-empty-card">
      <div class="deck-oshi-empty-icon" aria-hidden="true">★</div>
      <div class="deck-oshi-empty-copy">
        <strong>Sin Oshi seleccionada</strong>
        <p class="muted-text" style="font-size:0.78rem;margin:4px 0 0;">Elige o arrastra 1 carta Oshi Holomem para definir tu estrategia.</p>
      </div>
      <button class="filled-btn" id="oshi-slot-pick-btn" type="button">★ Elegir Oshi</button>
    </div>`;
}

function renderDeckPanelListRow(deck, rules, item) {
  const zone = item.zone === "cheer" ? "cheer" : "main";
  const unlimited = isUnlimitedCopyCard(item);
  const sameNumCount = unlimited ? item.quantity : getDeckCardNumberCount(deck, item.cardNumber, item.productId, "main");
  const zoneFull = zone === "cheer" ? rules.cheerCount >= 20 : rules.mainCount >= 50;
  const disablePlus = (!unlimited && sameNumCount >= 4) || zoneFull;
  const showMax4 = canQuickFillMax4(item);
  const max4Delta = showMax4 ? getQuickFillMax4Delta(deck, item) : 0;
  const owned = Number(item.ownedQuantity || 0);
  const ok = owned >= item.quantity;
  const isLimited = isLimitedSupportCard(item);
  const itemKey = `${item.productId}:${zone}`;

  return `
    <div class="deck-list-item" data-deck-card-key="${escapeHtml(itemKey)}">
      ${
        item.imageUrl
          ? `<img class="deck-list-thumb" data-panel-quick-add="${escapeHtml(itemKey)}" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
          : `<div class="deck-list-thumb" data-panel-quick-add="${escapeHtml(itemKey)}"></div>`
      }
      <div class="deck-list-info" data-panel-quick-add="${escapeHtml(itemKey)}">
        <div class="deck-list-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
        <div class="deck-list-meta">
          <span>${escapeHtml(item.cardNumber || "S/N")} · ${escapeHtml(item.rarity || "")}</span>
          ${isLimited ? `<span class="deck-limited-inline">LIMITED</span>` : ""}
          <span class="owned-tag ${ok ? "owned-ok" : "owned-short"}">${owned}/${item.quantity}</span>
          ${item.marketPrice ? `<span>${fmtMoney(item.marketPrice * item.quantity)}</span>` : ""}
        </div>
      </div>
      <div class="stepper-controls">
        <button class="deck-list-zoom-btn" data-panel-zoom="${item.productId}" type="button" title="Ver detalle y colección" aria-label="Ver detalle de ${escapeHtml(item.name)}">🔍</button>
        <button class="step-btn" data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="-1" type="button" aria-label="Quitar copia">−</button>
        <span class="step-qty">${unlimited ? item.quantity : `${item.quantity}/4`}</span>
        <button class="step-btn plus" data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="1" type="button" aria-label="Sumar copia" ${disablePlus ? "disabled" : ""}>+</button>
        ${
          zone === "cheer"
            ? `<button class="deck-quick-cheer-btn is-panel" data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="5" type="button" title="Añadir hasta 5 Cheers" ${zoneFull ? "disabled" : ""}>+5</button>`
            : showMax4 && max4Delta > 0
              ? `<button class="deck-quick-max4-btn is-panel" data-panel-max4="${escapeHtml(itemKey)}" type="button" title="Completar hasta 4 copias">×4</button>`
              : ""
        }
      </div>
    </div>`;
}

function renderDeckPanelVisualTile(deck, rules, item) {
  const zone = item.zone === "cheer" ? "cheer" : "main";
  const unlimited = isUnlimitedCopyCard(item);
  const sameNumCount = unlimited ? item.quantity : getDeckCardNumberCount(deck, item.cardNumber, item.productId, "main");
  const zoneFull = zone === "cheer" ? rules.cheerCount >= 20 : rules.mainCount >= 50;
  const disablePlus = (!unlimited && sameNumCount >= 4) || zoneFull;
  const showMax4 = canQuickFillMax4(item);
  const max4Delta = showMax4 ? getQuickFillMax4Delta(deck, item) : 0;
  const owned = Number(item.ownedQuantity || 0);
  const ok = owned >= item.quantity;
  const isLimited = isLimitedSupportCard(item);
  const itemKey = `${item.productId}:${zone}`;

  return `
    <div class="deck-visual-tile" data-deck-card-key="${escapeHtml(itemKey)}" title="${escapeHtml(item.name)} (${escapeHtml(item.cardNumber)}) — Clic izq: +1 · Clic der: −1">
      <div class="deck-visual-art" data-panel-quick-add="${escapeHtml(itemKey)}">
        ${
          item.imageUrl
            ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
            : `<div class="art-fallback">${escapeHtml(item.name)}</div>`
        }
        ${isLimited ? `<span class="deck-visual-limited">LIM</span>` : ""}
        <button class="deck-visual-zoom" data-panel-zoom="${item.productId}" type="button" title="Ver detalle y colección" aria-label="Ver detalle de ${escapeHtml(item.name)}">🔍</button>
        <span class="deck-visual-owned ${ok ? "owned-ok" : "owned-short"}" title="Tienes ${owned} de ${item.quantity}">${ok ? `✓ ${owned}/${item.quantity}` : `${owned}/${item.quantity}`}</span>
        <span class="deck-visual-qty">${item.quantity}</span>
      </div>
      <div class="deck-visual-bar">
        <button data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="-1" type="button" aria-label="Quitar copia">−</button>
        <button data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="1" type="button" aria-label="Sumar copia" ${disablePlus ? "disabled" : ""}>+</button>
        ${
          zone === "cheer"
            ? `<button class="deck-visual-bulk-btn" data-panel-key="${escapeHtml(itemKey)}" data-panel-qty="5" type="button" title="Añadir hasta 5 Cheers" ${zoneFull ? "disabled" : ""}>+5</button>`
            : showMax4
              ? `<button class="deck-visual-bulk-btn" data-panel-max4="${escapeHtml(itemKey)}" type="button" title="Completar hasta 4 copias" ${max4Delta <= 0 ? "disabled" : ""}>×4</button>`
              : ""
        }
      </div>
    </div>`;
}

/**
 * Render the entire left Deck Canvas: Oshi zone, metrics/legality/Wishlist CTA, Main Deck zone and Cheer Deck zone.
 */
export function renderDeckCanvas(deck, callbacks = {}) {
  if (!deck) return;
  const rules = evaluateDeckRules(deck);
  const {
    onSelectOshiZone,
    onRemoveOshi,
    onJumpZone,
    onAttachDeckDrag,
    isDesktopPointer,
  } = callbacks;

  updateDeckHistoryButtons();

  // Existing-deck actions visibility (desktop & mobile overflow menu)
  const isSaved = Boolean(deck.id);
  document.getElementById("delete-deck-btn")?.classList.toggle("hidden", !isSaved);
  document.getElementById("duplicate-deck-btn")?.classList.toggle("hidden", !isSaved);
  document.getElementById("mobile-menu-delete-btn")?.classList.toggle("hidden", !isSaved);
  document.getElementById("mobile-menu-duplicate-btn")?.classList.toggle("hidden", !isSaved);

  // Zone tab badges & mobile counters
  const zOshi = document.getElementById("zone-count-oshi");
  const zMain = document.getElementById("zone-count-main");
  const zCheer = document.getElementById("zone-count-cheer");
  const mobileCount = document.getElementById("mobile-deck-count");
  if (zOshi) zOshi.textContent = `${rules.hasOshi ? 1 : 0}/1`;
  if (zMain) zMain.textContent = `${rules.mainCount}/50`;
  if (zCheer) zCheer.textContent = `${rules.cheerCount}/20`;
  if (mobileCount) mobileCount.textContent = `${rules.totalCount}/71`;

  // Zone section header pills
  const zoneOshiBadge = document.getElementById("deck-zone-oshi-count");
  const zoneMainBadge = document.getElementById("deck-zone-main-count");
  const zoneCheerBadge = document.getElementById("deck-zone-cheer-count");
  if (zoneOshiBadge) {
    zoneOshiBadge.textContent = `${rules.hasOshi ? 1 : 0} / 1`;
    zoneOshiBadge.classList.toggle("is-complete", rules.hasOshi);
  }
  if (zoneMainBadge) {
    zoneMainBadge.textContent = `${rules.mainCount} / 50`;
    zoneMainBadge.classList.toggle("is-complete", rules.mainCount === 50);
    zoneMainBadge.classList.toggle("is-over", rules.mainCount > 50);
  }
  if (zoneCheerBadge) {
    zoneCheerBadge.textContent = `${rules.cheerCount} / 20`;
    zoneCheerBadge.classList.toggle("is-complete", rules.cheerCount === 20);
    zoneCheerBadge.classList.toggle("is-over", rules.cheerCount > 20);
  }

  // Mobile sticky live status bar
  const mOshi = document.getElementById("mobile-status-oshi");
  const mMain = document.getElementById("mobile-status-main");
  const mCheer = document.getElementById("mobile-status-cheer");
  const mBar = document.getElementById("mobile-status-progress-bar");
  if (mOshi) {
    mOshi.textContent = `★ ${rules.hasOshi ? 1 : 0}/1`;
    mOshi.classList.toggle("is-complete", rules.hasOshi);
  }
  if (mMain) {
    mMain.textContent = `Main ${rules.mainCount}/50`;
    mMain.classList.toggle("is-complete", rules.mainCount === 50);
    mMain.classList.toggle("is-over", rules.mainCount > 50);
  }
  if (mCheer) {
    mCheer.textContent = `Cheer ${rules.cheerCount}/20`;
    mCheer.classList.toggle("is-complete", rules.cheerCount === 20);
    mCheer.classList.toggle("is-over", rules.cheerCount > 20);
  }
  if (mBar) {
    mBar.style.width = `${Math.min(100, (rules.totalCount / 71) * 100)}%`;
    mBar.classList.toggle("is-complete", rules.isLegal);
    mBar.classList.toggle("is-over", rules.violations.length > 0);
  }

  // Desktop / canvas progress bars
  const mainLabel = document.getElementById("deck-main-progress-label");
  const mainBar = document.getElementById("deck-main-progress-bar");
  const cheerLabel = document.getElementById("deck-cheer-progress-label");
  const cheerBar = document.getElementById("deck-cheer-progress-bar");
  if (mainLabel) mainLabel.textContent = `${rules.mainCount} / 50`;
  if (mainBar) {
    mainBar.style.width = `${Math.min(100, (rules.mainCount / 50) * 100)}%`;
    mainBar.classList.toggle("is-complete", rules.mainCount === 50);
    mainBar.classList.toggle("is-over", rules.mainCount > 50);
  }
  if (cheerLabel) cheerLabel.textContent = `${rules.cheerCount} / 20`;
  if (cheerBar) {
    cheerBar.style.width = `${Math.min(100, (rules.cheerCount / 20) * 100)}%`;
    cheerBar.classList.toggle("is-complete", rules.cheerCount === 20);
    cheerBar.classList.toggle("is-over", rules.cheerCount > 20);
  }

  document.getElementById("studio-en-warnings").innerHTML = renderEnWarnings(rules.enRestrictions);

  // Legality box
  const statusEl = document.getElementById("deck-legality-status");
  const hintsEl = document.getElementById("deck-validation-hints");
  if (statusEl) {
    statusEl.classList.remove("is-legal", "is-wip", "is-invalid");
    if (rules.violations.length > 0) {
      statusEl.classList.add("is-invalid");
      statusEl.textContent = "Revisar reglas del mazo";
    } else if (rules.isLegal) {
      statusEl.classList.add("is-legal");
      statusEl.textContent = "✓ Estructura completa (1 Oshi · 50 Main · 20 Cheer)";
    } else {
      statusEl.classList.add("is-wip");
      statusEl.textContent = "En construcción (Estándar: 1 Oshi · 50 Main · 20 Cheer)";
    }
  }
  if (hintsEl) {
    const messages = [...rules.violations, ...rules.hints];
    hintsEl.innerHTML = messages.map((m) => `<li>${escapeHtml(m)}</li>`).join("");
  }

  // Collector stats & Wishlist CTA
  const covEl = document.getElementById("deck-coverage-val");
  const totEl = document.getElementById("deck-cost-total");
  const misEl = document.getElementById("deck-cost-missing");
  const wishBtn = document.getElementById("deck-add-missing-wishlist-btn");
  if (covEl) covEl.textContent = `${rules.coveragePct.toFixed(0)}%`;
  if (totEl) totEl.textContent = fmtMoney(rules.totalCostUsd);
  if (misEl) misEl.textContent = fmtMoney(rules.missingCostUsd);
  if (wishBtn) {
    const missingUnique = rules.missingCards.length;
    const missingCopies = rules.missingCards.reduce((sum, m) => sum + Number(m.missingQty || 0), 0);
    wishBtn.disabled = missingUnique === 0;
    wishBtn.classList.toggle("is-complete", missingUnique === 0);
    wishBtn.innerHTML =
      missingUnique > 0
        ? `${wishHeartSvg(true)}<span>Agregar ${missingUnique} ${missingUnique === 1 ? "carta faltante" : "cartas faltantes"} (${missingCopies} ${missingCopies === 1 ? "copia" : "copias"}) a mi Wishlist</span>`
        : `<span>✓ Ya tienes todas las cartas del mazo</span>`;
  }

  // Oshi Holomem Zone
  const oshiSlot = document.getElementById("deck-oshi-slot");
  const oshi = deck.oshiCard;
  if (oshiSlot) {
    oshiSlot.innerHTML = renderOshiSlotHtml(deck, oshi);
    if (deck.oshiProductId && oshi) {
      const filledEl = oshiSlot.querySelector(".deck-oshi-filled");
      oshiSlot.querySelector(".deck-oshi-art-hero")?.addEventListener("click", (e) => {
        if (e.target.closest("#oshi-slot-zoom-btn")) return;
        actions.openCardModal?.(oshi.productId);
      });
      document.getElementById("oshi-slot-zoom-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        actions.openCardModal?.(oshi.productId);
      });
      document.getElementById("oshi-slot-change-btn")?.addEventListener("click", () => {
        onSelectOshiZone?.();
      });
      document.getElementById("oshi-slot-remove-btn")?.addEventListener("click", () => {
        onRemoveOshi?.();
      });
      if (filledEl) {
        onAttachDeckDrag?.(filledEl, oshi, {
          zone: "oshi",
          itemKey: `${oshi.productId}:oshi`,
        });
        if (isDesktopPointer?.()) {
          filledEl.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            onRemoveOshi?.();
          });
        }
      }
    } else {
      document.getElementById("oshi-slot-pick-btn")?.addEventListener("click", () => {
        onSelectOshiZone?.();
      });
    }
  }

  // Mini curve pills
  const curveEl = document.getElementById("deck-mini-curve");
  if (curveEl) {
    const pills = [
      `Debut: ${rules.bloomCounts.Debut}`,
      `1st: ${rules.bloomCounts["1st"]}`,
      `Buzz: ${rules.bloomCounts.Buzz}`,
      `2nd: ${rules.bloomCounts["2nd"]}`,
      `Spot: ${rules.bloomCounts.Spot}`,
      `Support: ${rules.typeCounts.Support}${rules.typeCounts.LIMITED ? ` (${rules.typeCounts.LIMITED} LIM)` : ""}`,
      `Cheer: ${rules.typeCounts.Cheer}`,
    ];
    curveEl.innerHTML = pills.map((p) => `<span class="mini-curve-pill">${escapeHtml(p)}</span>`).join("");
  }

  // Live Cheer ratio strip
  const miniCheerEl = document.getElementById("deck-mini-cheer-ratio");
  if (miniCheerEl) {
    const cheerHtml = renderMiniCheerRatioHtml(rules);
    miniCheerEl.innerHTML = cheerHtml;
    miniCheerEl.classList.toggle("hidden", !cheerHtml);
  }

  // Canvas view toolbar state
  const summaryLabel = document.getElementById("deck-cards-summary-label");
  if (summaryLabel) {
    summaryLabel.textContent = `Main ${rules.mainCount}/50 · Cheer ${rules.cheerCount}/20`;
  }
  const viewListBtn = document.getElementById("deck-view-list");
  const viewVisualBtn = document.getElementById("deck-view-visual");
  const isVisual = state.deckBuilder.deckViewMode !== "list";
  viewListBtn?.classList.toggle("active", !isVisual);
  viewVisualBtn?.classList.toggle("active", isVisual);

  const byKey = new Map((deck.cards || []).map((c) => [`${c.productId}:${c.zone || "main"}`, c]));

  // Main Deck Zone (unified Holomem + Support / Support · LIMITED)
  const mainHost = document.getElementById("deck-cards-list");
  if (mainHost) {
    const mainCards = (deck.cards || []).filter((c) => (c.zone || "main") !== "cheer");
    const mainGroups = groupStudioMainCards(mainCards);
    if (!mainGroups.length) {
      mainHost.innerHTML = `
        <div class="deck-zone-empty">
          <p class="muted-text" style="margin:0;">Arrastra cartas aquí o usa el buscador para armar tu Main Deck (50 cartas).</p>
          <button id="deck-empty-main-browse-btn" class="tonal-btn" type="button">+ Explorar Main Deck</button>
        </div>`;
      document.getElementById("deck-empty-main-browse-btn")?.addEventListener("click", () => {
        onJumpZone?.("main");
      });
    } else {
      mainHost.innerHTML = mainGroups
        .map((g) => {
          const bodyHtml = isVisual
            ? `<div class="deck-visual-grid">${g.items.map((item) => renderDeckPanelVisualTile(deck, rules, item)).join("")}</div>`
            : `<div class="deck-list-grid">${g.items.map((item) => renderDeckPanelListRow(deck, rules, item)).join("")}</div>`;
          return `
            <div class="deck-group-section">
              <div class="deck-group-header">
                <span>${escapeHtml(g.label)}</span>
                <span>${g.count}</span>
              </div>
              ${bodyHtml}
            </div>`;
        })
        .join("");
      attachCardInteractions(mainHost, byKey, callbacks);
    }
  }

  // Zone 3: Cheer Deck
  const cheerHost = document.getElementById("deck-cheer-cards-list");
  if (cheerHost) {
    const cheerCards = (deck.cards || [])
      .filter((c) => c.zone === "cheer")
      .slice()
      .sort((a, b) => {
        return String(a.cardNumber || "").localeCompare(String(b.cardNumber || "")) ||
          String(a.name || "").localeCompare(String(b.name || ""));
      });
    if (!cheerCards.length) {
      cheerHost.innerHTML = `
        <div class="deck-zone-empty is-cheer">
          <p class="muted-text" style="margin:0;">Sin cartas Cheer todavía. Arrastra Cheers aquí o usa la pestaña Cheer Deck (20 cartas).</p>
          <button id="deck-empty-cheer-browse-btn" class="tonal-btn" type="button">+ Explorar Cheer Deck</button>
        </div>`;
      document.getElementById("deck-empty-cheer-browse-btn")?.addEventListener("click", () => {
        onJumpZone?.("cheer");
      });
    } else {
      cheerHost.innerHTML = isVisual
        ? `<div class="deck-visual-grid is-cheer-grid">${cheerCards.map((item) => renderDeckPanelVisualTile(deck, rules, item)).join("")}</div>`
        : `<div class="deck-list-grid">${cheerCards.map((item) => renderDeckPanelListRow(deck, rules, item)).join("")}</div>`;
      attachCardInteractions(cheerHost, byKey, callbacks);
    }
  }
}

/**
 * Render the Deck Stats & Visual Sheet modal body.
 */
export function renderDeckStatsModalContent(deck, { onAdjustCard } = {}) {
  const content = document.getElementById("deck-stats-content");
  if (!deck || !content) return;
  const rules = evaluateDeckRules(deck);

  const bloomEntries = [
    ["Debut", rules.bloomCounts.Debut],
    ["1st", rules.bloomCounts["1st"]],
    ["Buzz (1st)", rules.bloomCounts.Buzz],
    ["2nd", rules.bloomCounts["2nd"]],
    ["Spot", rules.bloomCounts.Spot],
  ];
  const maxBloom = Math.max(1, ...bloomEntries.map(([, v]) => v));

  const allCards = [];
  if (deck.oshiProductId && deck.oshiCard) allCards.push(deck.oshiCard);
  for (const group of groupDeckCards(deck.cards)) {
    allCards.push(...group.items);
  }
  const byKey = new Map((deck.cards || []).map((c) => [`${c.productId}:${c.zone || "main"}`, c]));

  content.innerHTML = `
    <div class="deck-legality-status ${rules.violations.length ? "is-invalid" : rules.isLegal ? "is-legal" : "is-wip"}" style="margin-bottom:14px;">
      <strong>${escapeHtml(document.getElementById("deck-name-input")?.value.trim() || deck.name || "Mazo sin título")}</strong>
      — ${rules.isLegal ? "Regla Estándar Completa (1 Oshi · 50 Main · 20 Cheer)" : `Estado: ${rules.hasOshi ? 1 : 0}/1 Oshi · ${rules.mainCount}/50 Main · ${rules.cheerCount}/20 Cheer`}
    </div>
    ${
      rules.violations.length || rules.hints.length
        ? `<ul class="deck-validation-hints" style="margin-bottom:14px;">${[...rules.violations, ...rules.hints].map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
        : ""
    }
    ${renderEnWarnings(rules.enRestrictions)}
    <div class="deck-stats-charts">
      <section class="deck-stats-card">
        <div class="deck-stats-card-head">
          <h4 style="margin:0;">Curva de Bloom Level · Main</h4>
          <span class="deck-stats-subbadge">${rules.typeCounts.Holomem + rules.typeCounts["Buzz Holomem"]} Holomem</span>
        </div>
        ${bloomEntries
          .map(
            ([label, val]) => `
          <div class="bar-chart-row">
            <span>${escapeHtml(label)}</span>
            <div class="bar-chart-track"><div class="bar-chart-fill" style="width:${(val / maxBloom) * 100}%"></div></div>
            <strong style="text-align:right;">${val}</strong>
          </div>`
          )
          .join("")}
      </section>

      ${renderMainColorHorizontalCardHtml(rules)}

      ${renderCheerRatioChartHtml(rules, { variant: "modal" })}

      <section class="deck-stats-card">
        <div class="deck-stats-card-head">
          <h4 style="margin:0;">Tipos &amp; Colección</h4>
          <span class="deck-stats-subbadge">${rules.totalCount}/71</span>
        </div>
        <div class="card-sub-meta"><span>Holomem</span><strong>${rules.typeCounts.Holomem}</strong></div>
        <div class="card-sub-meta"><span>Buzz Holomem</span><strong>${rules.typeCounts["Buzz Holomem"]}</strong></div>
        <div class="card-sub-meta"><span>Support (LIMITED: ${rules.typeCounts.LIMITED})</span><strong>${rules.typeCounts.Support}</strong></div>
        <div class="card-sub-meta"><span>Cheer Deck</span><strong>${rules.typeCounts.Cheer}</strong></div>
        <hr style="border:none;border-top:1px solid var(--md-sys-color-outline-variant);margin:4px 0;" />
        <div class="card-sub-meta"><span>Cobertura</span><strong>${rules.ownedCopies}/${rules.totalRequiredCopies} (${rules.coveragePct.toFixed(0)}%)</strong></div>
        <div class="card-sub-meta"><span>Valor total / Te falta</span><strong>${fmtMoney(rules.totalCostUsd)} / ${fmtMoney(rules.missingCostUsd)}</strong></div>
      </section>
    </div>

    <h3 style="margin:8px 0 10px;">Vista Visual del Mazo (${rules.totalCount} cartas)</h3>
    <div class="stats-visual-sheet">
      ${
        allCards.length
          ? allCards
              .map((item) => {
                const zone = item.zone || "main";
                if (zone === "oshi") {
                  return `
                    <div class="deck-visual-tile" title="${escapeHtml(item.name)}">
                      ${item.imageUrl ? `<img data-stats-zoom="${item.productId}" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />` : ""}
                      <span class="deck-visual-qty">★ Oshi</span>
                    </div>`;
                }
                const unlimited = isUnlimitedCopyCard(item);
                const sameNumCount = unlimited ? item.quantity : getDeckCardNumberCount(deck, item.cardNumber, item.productId, "main");
                const zoneFull = zone === "cheer" ? rules.cheerCount >= 20 : rules.mainCount >= 50;
                const disablePlus = (!unlimited && sameNumCount >= 4) || zoneFull;
                const key = `${item.productId}:${zone}`;
                return `
                  <div class="deck-visual-tile" title="${escapeHtml(item.name)}">
                    ${item.imageUrl ? `<img data-stats-zoom="${item.productId}" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />` : ""}
                    <span class="deck-visual-qty">×${item.quantity}</span>
                    <div class="deck-visual-bar">
                      <button data-stats-key="${escapeHtml(key)}" data-stats-qty="-1" type="button">−</button>
                      <button data-stats-key="${escapeHtml(key)}" data-stats-qty="1" type="button" ${disablePlus ? "disabled" : ""}>+</button>
                    </div>
                  </div>`;
              })
              .join("")
          : `<p class="muted-text">Aún no hay cartas en el mazo.</p>`
      }
    </div>`;

  content.querySelectorAll("[data-stats-qty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-stats-key");
      const delta = Number(btn.getAttribute("data-stats-qty"));
      const target = byKey.get(key);
      if (target) onAdjustCard?.(target, delta);
    });
  });

  content.querySelectorAll("[data-stats-zoom]").forEach((img) => {
    img.addEventListener("click", () => actions.openCardModal?.(Number(img.getAttribute("data-stats-zoom"))));
  });
}
