import { actions } from "./actions.js";
import { showSnackbar } from "./api.js";
import { escapeHtml } from "./formatters.js";
import { state } from "./state.js";

export const DEFAULT_SELLABLE_CUTOFF_VALUE = 5000;
export const DEFAULT_SELLABLE_CUTOFF_CURRENCY = "CLP";

const CUTOFF_PRESETS = {
  CLP: [
    { value: 3000, label: "$3.000" },
    { value: 5000, label: "$5.000 (Por defecto)" },
    { value: 10000, label: "$10.000" },
    { value: 20000, label: "$20.000" },
  ],
  USD: [
    { value: 3, label: "$3" },
    { value: 5, label: "$5" },
    { value: 10, label: "$10" },
    { value: 20, label: "$20" },
  ],
};

let modalDraftCurrency = DEFAULT_SELLABLE_CUTOFF_CURRENCY;

function getSafeRateClpPerUsd() {
  return Math.max(1, Number(state.exchangeRate?.rateClpPerUsd || 1007.79));
}

/** Return the active sellable unit-price threshold converted to USD. */
export function getSellableCutoffUsd() {
  const value = Math.max(0, Number(state.valuation?.cutoffValue ?? DEFAULT_SELLABLE_CUTOFF_VALUE));
  if (state.valuation?.cutoffCurrency === "USD") {
    return value;
  }
  return value / getSafeRateClpPerUsd();
}

/** Return the active sellable unit-price threshold converted to CLP. */
export function getSellableCutoffClp() {
  const value = Math.max(0, Number(state.valuation?.cutoffValue ?? DEFAULT_SELLABLE_CUTOFF_VALUE));
  if (state.valuation?.cutoffCurrency === "CLP") {
    return value;
  }
  return value * getSafeRateClpPerUsd();
}

/** Format compact threshold amount in the active app currency (e.g. $5.000 or $4.96). */
export function formatSellableCutoffShort(currency = state.currency) {
  if (currency === "CLP") {
    return "$" + Math.round(getSellableCutoffClp()).toLocaleString("es-CL");
  }
  return "$" + getSellableCutoffUsd().toFixed(2);
}

/** Format threshold amount with currency code suffix (e.g. $5.000 CLP or $4.96 USD). */
export function formatSellableCutoffFull(currency = state.currency) {
  if (currency === "CLP") {
    return `${formatSellableCutoffShort("CLP")} CLP`;
  }
  return `${formatSellableCutoffShort("USD")} USD`;
}

/** Sync Total | Vendible switch states and cutoff button labels across KPI and Collection cards. */
export function syncValuationSwitchControls() {
  const mode = state.valuation?.mode === "sellable" ? "sellable" : "total";
  document.querySelectorAll("[data-valuation-mode]").forEach((btn) => {
    const isActive = btn.getAttribute("data-valuation-mode") === mode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });

  const shortLabel = `≥ ${formatSellableCutoffShort()} ⚙`;
  document.querySelectorAll("[data-open-cutoff-modal].valuation-cutoff-btn").forEach((btn) => {
    btn.textContent = shortLabel;
  });
}

/** Switch valuation mode between "total" and "sellable" and notify active views. */
export function setValuationMode(nextMode) {
  const normalized = nextMode === "sellable" ? "sellable" : "total";
  if (state.valuation.mode === normalized) return;
  state.valuation.mode = normalized;
  localStorage.setItem("hocg-valuation-mode", normalized);
  syncValuationSwitchControls();
  actions.onValuationUpdated?.({ reloadData: false });
}

/** Persist a new minimum unit-price cutoff and reload valuation data across views. */
export function setSellableCutoff(value, currency) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return false;
  const normCurr = currency === "USD" ? "USD" : "CLP";
  const roundedVal = normCurr === "CLP" ? Math.round(num) : Math.round(num * 100) / 100;

  state.valuation.cutoffValue = roundedVal;
  state.valuation.cutoffCurrency = normCurr;
  localStorage.setItem("hocg-sellable-cutoff-value", String(roundedVal));
  localStorage.setItem("hocg-sellable-cutoff-currency", normCurr);
  syncValuationSwitchControls();
  actions.onValuationUpdated?.({ reloadData: true });
  return true;
}

function renderModalCurrencyAndPresets() {
  const isClp = modalDraftCurrency === "CLP";
  document.getElementById("cutoff-curr-clp")?.classList.toggle("active", isClp);
  document.getElementById("cutoff-curr-usd")?.classList.toggle("active", !isClp);
  document.getElementById("cutoff-curr-clp")?.setAttribute("aria-pressed", isClp ? "true" : "false");
  document.getElementById("cutoff-curr-usd")?.setAttribute("aria-pressed", !isClp ? "true" : "false");

  const labelEl = document.getElementById("sellable-cutoff-input-label");
  if (labelEl) {
    labelEl.textContent = isClp ? "Monto mínimo por carta (CLP)" : "Monto mínimo por carta (USD)";
  }

  const inputEl = document.getElementById("sellable-cutoff-input");
  if (inputEl) {
    inputEl.step = isClp ? "100" : "0.25";
    inputEl.placeholder = isClp ? "5000" : "5.00";
  }

  const currentVal = Number(inputEl?.value ?? NaN);
  const presets = CUTOFF_PRESETS[modalDraftCurrency] || CUTOFF_PRESETS.CLP;
  const presetsHost = document.getElementById("sellable-cutoff-presets");
  if (presetsHost) {
    presetsHost.innerHTML = presets
      .map((preset) => {
        const isActive = Number.isFinite(currentVal) && Math.abs(currentVal - preset.value) < 0.005;
        return `<button class="cutoff-preset-btn ${isActive ? "active" : ""}" data-cutoff-preset="${preset.value}" type="button">${escapeHtml(preset.label)}</button>`;
      })
      .join("");
  }
}

function updateModalEquivalencePreview() {
  const previewEl = document.getElementById("sellable-cutoff-preview");
  const inputEl = document.getElementById("sellable-cutoff-input");
  if (!previewEl || !inputEl) return;

  const val = Number(inputEl.value);
  if (!Number.isFinite(val) || val < 0) {
    previewEl.textContent = "Ingresa un monto válido igual o mayor a 0.";
    return;
  }

  const rate = getSafeRateClpPerUsd();
  if (modalDraftCurrency === "CLP") {
    const equivUsd = val / rate;
    previewEl.textContent = `Equivale a ≈ $${equivUsd.toFixed(2)} USD con tasa actual (1 USD = $${Math.round(rate).toLocaleString("es-CL")} CLP)`;
  } else {
    const equivClp = Math.round(val * rate);
    previewEl.textContent = `Equivale a ≈ $${equivClp.toLocaleString("es-CL")} CLP con tasa actual (1 USD = $${Math.round(rate).toLocaleString("es-CL")} CLP)`;
  }
}

export function openSellableCutoffModal() {
  const modal = document.getElementById("sellable-cutoff-modal");
  if (!modal) return;
  modalDraftCurrency = state.valuation?.cutoffCurrency === "USD" ? "USD" : "CLP";
  const inputEl = document.getElementById("sellable-cutoff-input");
  if (inputEl) {
    const val = Number(state.valuation?.cutoffValue ?? DEFAULT_SELLABLE_CUTOFF_VALUE);
    inputEl.value = modalDraftCurrency === "CLP" ? String(Math.round(val)) : val.toFixed(2);
  }
  renderModalCurrencyAndPresets();
  updateModalEquivalencePreview();
  modal.classList.remove("hidden");
  inputEl?.focus();
}

export function closeSellableCutoffModal() {
  document.getElementById("sellable-cutoff-modal")?.classList.add("hidden");
}

function switchDraftCurrency(nextCurr) {
  const normCurr = nextCurr === "USD" ? "USD" : "CLP";
  if (modalDraftCurrency === normCurr) return;
  const inputEl = document.getElementById("sellable-cutoff-input");
  const current = Number(inputEl?.value ?? NaN);
  const rate = getSafeRateClpPerUsd();
  modalDraftCurrency = normCurr;

  if (inputEl && Number.isFinite(current) && current >= 0) {
    if (normCurr === "USD") {
      inputEl.value = (current / rate).toFixed(2);
    } else {
      inputEl.value = String(Math.round(current * rate));
    }
  }
  renderModalCurrencyAndPresets();
  updateModalEquivalencePreview();
}

export function bindValuationEvents() {
  document.addEventListener("click", (e) => {
    const modeBtn = e.target.closest("[data-valuation-mode]");
    if (modeBtn) {
      setValuationMode(modeBtn.getAttribute("data-valuation-mode"));
      return;
    }
    const openCutoffBtn = e.target.closest("[data-open-cutoff-modal]");
    if (openCutoffBtn) {
      openSellableCutoffModal();
      return;
    }
    const presetBtn = e.target.closest("#sellable-cutoff-presets [data-cutoff-preset]");
    if (presetBtn) {
      const val = Number(presetBtn.getAttribute("data-cutoff-preset"));
      const inputEl = document.getElementById("sellable-cutoff-input");
      if (inputEl && Number.isFinite(val)) {
        inputEl.value = modalDraftCurrency === "CLP" ? String(Math.round(val)) : val.toFixed(2);
        renderModalCurrencyAndPresets();
        updateModalEquivalencePreview();
      }
    }
  });

  document.getElementById("sellable-cutoff-modal-close")?.addEventListener("click", closeSellableCutoffModal);
  document.getElementById("sellable-cutoff-cancel-btn")?.addEventListener("click", closeSellableCutoffModal);
  document.getElementById("sellable-cutoff-modal")?.addEventListener("click", (e) => {
    if (e.target.id === "sellable-cutoff-modal") closeSellableCutoffModal();
  });

  document.getElementById("cutoff-curr-clp")?.addEventListener("click", () => switchDraftCurrency("CLP"));
  document.getElementById("cutoff-curr-usd")?.addEventListener("click", () => switchDraftCurrency("USD"));

  document.getElementById("sellable-cutoff-input")?.addEventListener("input", () => {
    renderModalCurrencyAndPresets();
    updateModalEquivalencePreview();
  });

  document.getElementById("sellable-cutoff-reset-btn")?.addEventListener("click", () => {
    modalDraftCurrency = DEFAULT_SELLABLE_CUTOFF_CURRENCY;
    const inputEl = document.getElementById("sellable-cutoff-input");
    if (inputEl) inputEl.value = String(DEFAULT_SELLABLE_CUTOFF_VALUE);
    renderModalCurrencyAndPresets();
    updateModalEquivalencePreview();
    setSellableCutoff(DEFAULT_SELLABLE_CUTOFF_VALUE, DEFAULT_SELLABLE_CUTOFF_CURRENCY);
    closeSellableCutoffModal();
    showSnackbar("Corte restaurado a $5.000 CLP");
  });

  document.getElementById("sellable-cutoff-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const inputEl = document.getElementById("sellable-cutoff-input");
    const val = Number(inputEl?.value);
    if (!Number.isFinite(val) || val < 0) {
      showSnackbar("Ingresa un corte mínimo válido mayor o igual a 0");
      return;
    }
    setSellableCutoff(val, modalDraftCurrency);
    closeSellableCutoffModal();
    showSnackbar(`Corte de vendibles actualizado a ${formatSellableCutoffFull()}`);
  });
}
