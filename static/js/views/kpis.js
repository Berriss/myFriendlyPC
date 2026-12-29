import { actions } from "../core/actions.js";
import { apiFetch } from "../core/api.js";
import { updateCurrencyUI } from "../core/currency.js";
import { fmtClp, fmtMoney, fmtUsd } from "../core/formatters.js";
import {
  isCollectionValueHidden,
  MASKED_AMOUNT,
  MASKED_AMOUNT_SHORT,
} from "../core/privacy.js";
import { state } from "../core/state.js";
import {
  formatSellableCutoffShort,
  getSellableCutoffUsd,
  syncValuationSwitchControls,
} from "../core/valuation.js";

let hasRateResyncedKpis = false;

export async function loadKpis() {
  try {
    const prevRate = Number(state.exchangeRate?.rateClpPerUsd || 0);
    let kpis = await apiFetch(`/api/kpis?min_unit_price_usd=${getSellableCutoffUsd().toFixed(4)}`);
    const nextRate = Number(kpis?.exchangeRate?.rateClpPerUsd || 0);
    if (
      nextRate > 0 &&
      state.valuation?.cutoffCurrency === "CLP" &&
      !hasRateResyncedKpis &&
      Math.abs(nextRate - prevRate) > 0.01
    ) {
      state.exchangeRate = kpis.exchangeRate;
      hasRateResyncedKpis = true;
      kpis = await apiFetch(`/api/kpis?min_unit_price_usd=${getSellableCutoffUsd().toFixed(4)}`);
    }
    state.kpis = kpis;
    if (state.activeView === "decks") actions.refreshLocalPresetCoverage?.();
    renderKpis(kpis);
    if (state.activeView === "collection") {
      actions.renderCollectionBalance?.(kpis, state.editions);
    }
  } catch (err) {
    console.error("Error loading KPIs:", err);
  }
}

export function renderKpis(k) {
  if (k.exchangeRate && k.exchangeRate.rateClpPerUsd) {
    state.exchangeRate = k.exchangeRate;
    updateCurrencyUI();
  }

  const isClp = state.currency === "CLP";
  const hideValue = isCollectionValueHidden();
  const isSellable = state.valuation?.mode === "sellable";
  const cutoffShort = formatSellableCutoffShort();
  syncValuationSwitchControls();

  const totalValueUsd = Number(k.collectionMarketValueUsd || 0);
  const sellableValueUsd = Number(k.sellableMarketValueUsd || 0);
  const sellableCopies = Number(k.sellableTotalCopies || 0);
  const sellableUnique = Number(k.sellableUniqueCards || 0);
  const primaryValueUsd = isSellable ? sellableValueUsd : totalValueUsd;

  document.getElementById("kpi-value-title").textContent = isSellable
    ? isClp
      ? "Valor Vendible (CLP)"
      : "Valor Vendible (USD)"
    : isClp
      ? "Valor de Colección (CLP)"
      : "Valor de Colección (USD)";

  const marketValueEl = document.getElementById("kpi-market-value");
  marketValueEl.textContent = hideValue
    ? MASKED_AMOUNT
    : fmtMoney(primaryValueUsd);
  marketValueEl.classList.toggle("value-masked", hideValue);

  document.getElementById("kpi-value-equiv").textContent = hideValue
    ? isClp
      ? `≈ ${MASKED_AMOUNT} USD`
      : `≈ ${MASKED_AMOUNT} CLP`
    : isClp
      ? `≈ ${fmtUsd(primaryValueUsd)} USD (Tasa $${Math.round(state.exchangeRate.rateClpPerUsd).toLocaleString("es-CL")})`
      : `≈ ${fmtClp(primaryValueUsd)}`;

  const sellableSubEl = document.getElementById("kpi-sellable-sub");
  if (sellableSubEl) {
    sellableSubEl.textContent = isSellable
      ? `${sellableCopies.toLocaleString()} ${sellableCopies === 1 ? "copia vendible" : "copias vendibles"} (${sellableUnique.toLocaleString()} distintas) · corte ≥ ${cutoffShort}`
      : `Vendible (≥ ${cutoffShort}): ${hideValue ? MASKED_AMOUNT_SHORT : fmtMoney(sellableValueUsd)} · ${sellableCopies.toLocaleString()} copias`;
  }

  const netSign = k.netGainUsd >= 0 ? "+" : "-";
  const netAbs = Math.abs(k.netGainUsd);
  document.getElementById("kpi-value-sub").textContent = isSellable
    ? `Total bruto: ${hideValue ? MASKED_AMOUNT_SHORT : fmtMoney(totalValueUsd)}`
    : hideValue
      ? `Costo: ${MASKED_AMOUNT_SHORT} · Neto: ${MASKED_AMOUNT_SHORT}`
      : `Costo: ${fmtMoney(k.collectionCostBasisUsd)} · Neto: ${netSign}${fmtMoney(netAbs)}`;

  const sellableChip = document.getElementById("collection-scope-sellable-btn");
  if (sellableChip) {
    const countSuffix = sellableUnique > 0 ? ` (${sellableUnique.toLocaleString()})` : "";
    sellableChip.textContent = `Vendibles ≥ ${cutoffShort}${countSuffix}`;
  }

  const uniqueEl = document.getElementById("kpi-unique-owned");
  if (uniqueEl) uniqueEl.textContent = k.ownedUniqueCards.toLocaleString();
  const setsBadgeEl = document.getElementById("kpi-sets-owned-badge");
  if (setsBadgeEl && state.editions.length) {
    const setsWithCards = state.editions.filter((ed) => ed.ownedTotalCopies > 0).length;
    setsBadgeEl.textContent = `${setsWithCards} / ${state.editions.length} sets`;
  } else if (setsBadgeEl) {
    setsBadgeEl.textContent = `${k.totalEditions} sets`;
  }

  document.getElementById("kpi-total-copies").textContent = k.ownedTotalCopies.toLocaleString();
  document.getElementById("kpi-copies-sub").textContent =
    `${k.ownedFoilCopies} rareza Foil · ${k.ownedNormalCopies} Base (C/U/OC)`;
  document.getElementById("kpi-fav-wish-badge").textContent =
    `${k.favoritesCount} fav · ${k.wishlistCount} wish`;

  const chipFavCount = document.getElementById("chip-fav-count");
  if (chipFavCount) {
    chipFavCount.textContent = String(k.favoritesCount);
    chipFavCount.classList.toggle("hidden", k.favoritesCount <= 0);
  }
  const chipWishCount = document.getElementById("chip-wish-count");
  if (chipWishCount) {
    chipWishCount.textContent = String(k.wishlistCount);
    chipWishCount.classList.toggle("hidden", k.wishlistCount <= 0);
  }

  const wPdfBtn = document.getElementById("open-wishlist-pdf-btn");
  if (wPdfBtn) {
    wPdfBtn.textContent = k.wishlistCount > 0 ? `📄 Wishlist PDF (${k.wishlistCount})` : "📄 Wishlist PDF";
  }

  const badgeText = k.wishlistCount > 99 ? "99+" : String(k.wishlistCount);
  ["rail-wish-badge", "bottom-wish-badge"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = badgeText;
    el.classList.toggle("hidden", k.wishlistCount <= 0);
  });

  const summaryLineEl = document.getElementById("global-kpi-summary-line");
  if (summaryLineEl) {
    const copiesText = `${k.ownedTotalCopies.toLocaleString()} ${k.ownedTotalCopies === 1 ? "copia" : "copias"}`;
    const formatSummaryMoney = (valUsd) => (isClp ? fmtMoney(valUsd) : `${fmtMoney(valUsd)} USD`);
    if (hideValue) {
      summaryLineEl.textContent = `${copiesText} · Valor oculto`;
    } else if (isSellable) {
      summaryLineEl.textContent = `${copiesText} · Vendible ${formatSummaryMoney(sellableValueUsd)}`;
    } else {
      summaryLineEl.textContent = `${copiesText} · ${formatSummaryMoney(totalValueUsd)}`;
    }
  }
  const summaryBadgeEl = document.getElementById("global-kpi-summary-badge");
  if (summaryBadgeEl) {
    summaryBadgeEl.textContent = `${k.wishlistCount} wish`;
    summaryBadgeEl.classList.toggle("hidden", k.wishlistCount <= 0);
  }

  document.getElementById("kpi-editions-badge").textContent = `${k.totalEditions} sets`;
  document.getElementById("kpi-high-rarity").textContent = k.highRarityOwnedCopies.toLocaleString();

  const topEl = document.getElementById("kpi-top-card");
  if (k.topOwnedCard) {
    topEl.textContent = `Top: ${k.topOwnedCard.name} (${fmtMoney(k.topOwnedCard.marketPrice)})`;
    topEl.title = `${k.topOwnedCard.name} [${k.topOwnedCard.rarity}]`;
  } else {
    topEl.textContent = "Agrega cartas para ver tu carta top";
  }
}
