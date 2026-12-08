import { actions } from "../core/actions.js";
import { apiFetch, showSnackbar } from "../core/api.js";
import {
  escapeHtml,
  fmtClp,
  fmtMoney,
  fmtUsd,
  formatEffectTextHtml,
  getRarityTierLabel,
  isCardFoil,
  wishHeartSvg,
} from "../core/formatters.js";
import { state } from "../core/state.js";
import { quickAdjustCard, updateCardWishlist } from "./card-ui.js";

function closeCardModal() {
  document.getElementById("card-modal-backdrop")?.classList.add("hidden");
  const deckBar = document.getElementById("modal-deck-studio-bar");
  if (deckBar) {
    deckBar.classList.add("hidden");
    deckBar.innerHTML = "";
  }
}

export async function openCardModal(productId) {
  const backdrop = document.getElementById("card-modal-backdrop");
  const body = document.getElementById("modal-body-content");
  const deckBar = document.getElementById("modal-deck-studio-bar");
  if (deckBar) {
    deckBar.classList.add("hidden");
    deckBar.innerHTML = "";
  }
  backdrop.classList.remove("hidden");
  body.innerHTML = `<p class="muted-text">Cargando información de la carta...</p>`;

  try {
    const c = await apiFetch(`/api/cards/${productId}`);
    document.getElementById("modal-card-title").textContent = c.name;
    document.getElementById("modal-card-meta").textContent =
      `${c.editionName} · ${c.cardNumber || "Sin código"} · ${c.rarityName || c.rarity || "Producto"}`;

    const attrs = [
      ["Tipo", c.cardType],
      ["Subtipo", c.subtype],
      ["Color", c.color],
      ["Bloom Level", c.bloomLevel],
      ["HP", c.hp],
      ["Life", c.life],
      ["Baton Pass", c.batonPass],
      ["Tags", c.tags],
    ]
      .filter(([, val]) => val !== null && val !== undefined && val !== "")
      .map(([k, val]) => `<span class="attr-chip"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(val)}</span>`)
      .join("");

    const sanitizedBadge = c.sanitizedFlag
      ? `<span class="edition-abbr" title="Saneado de comas/HTML/typos en el barrido">✓ Texto saneado TCGCSV</span>`
      : "";
    const rarityTierBadge = `<span class="attr-chip">${isCardFoil(c) ? "✦ " : ""}${escapeHtml(getRarityTierLabel(c))}</span>`;
    const effectiveMarket = c.marketPrice ?? c.foilMarketPrice;

    body.innerHTML = `
      <div class="modal-grid">
        <div>
          ${
            c.imageUrl
              ? `<img class="modal-art" src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.name)}" />`
              : `<div class="art-fallback">Sin imagen</div>`
          }
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px;font-size:0.84rem;">
            <div><strong>Market Price (${escapeHtml(state.currency)}):</strong> ${fmtMoney(effectiveMarket)}</div>
            <div><strong>Equivalencia:</strong> ${fmtUsd(effectiveMarket)} USD / ${fmtClp(effectiveMarket)}</div>
            <div><strong>Low / Mid / High:</strong> ${fmtMoney(c.lowPrice)} / ${fmtMoney(c.midPrice)} / ${fmtMoney(c.highPrice)}</div>
            <div><strong>Acabado de rareza:</strong> ${escapeHtml(getRarityTierLabel(c))}</div>
            ${
              c.url
                ? `<a class="outlined-btn" style="margin-top:6px;text-decoration:none;" href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">Ver en TCGplayer ↗</a>`
                : ""
            }
          </div>
        </div>

        <div>
          <div class="card-attr-chips" style="margin-bottom:10px;">${rarityTierBadge} ${attrs} ${sanitizedBadge}</div>

          ${
            c.effectText
              ? `<div>
                  <strong>Efectos &amp; Reglas</strong>
                  <div class="effect-box">${formatEffectTextHtml(c.effectText)}</div>
                  ${
                    c.rawDescription && c.rawDescription !== c.effectText
                      ? `<details style="font-size:0.8rem;margin-bottom:8px;">
                           <summary style="cursor:pointer;color:var(--md-sys-color-primary);">Ver texto crudo original de TCGplayer</summary>
                           <div class="audit-box" style="margin-top:6px;">${escapeHtml(c.rawDescription)}</div>
                         </details>`
                      : ""
                  }
                 </div>`
              : `<p class="muted-text">Sin descripción de efecto registrada.</p>`
          }

          <div class="modal-quick-actions">
            <div id="modal-wish-control" class="modal-wish-control"></div>
            <button id="modal-fav-toggle-btn" class="fav-toggle-btn modal-action-pill ${c.isFavorite ? "is-favorited" : ""}" type="button" aria-pressed="${c.isFavorite ? "true" : "false"}">
              <span>★</span>
              <span>${c.isFavorite ? "En Favoritas" : "Agregar a Favoritas"}</span>
            </button>
            <button id="modal-trade-shortcut-btn" class="tonal-btn modal-action-pill" type="button">
              ⇄ Registrar en Trading
            </button>
          </div>

          <form id="modal-collection-form" class="collection-form-box">
            <strong style="display:block;margin-bottom:10px;">Guardar en Mi Colección</strong>
            <div class="form-grid-3">
              <div class="field-group">
                <label for="m-qty-total">Cantidad en Colección</label>
                <input id="m-qty-total" type="number" min="0" value="${c.totalOwned}" />
              </div>
              <div class="field-group">
                <label for="m-purchase-price">Compra c/u (USD)</label>
                <input id="m-purchase-price" type="number" min="0" step="0.01" value="${c.purchasePrice ?? ""}" placeholder="Opcional" />
              </div>
              <div class="field-group">
                <label for="m-condition">Condición</label>
                <select id="m-condition">
                  ${["NM", "LP", "MP", "HP", "DMG"]
                    .map((cond) => `<option value="${cond}" ${c.condition === cond ? "selected" : ""}>${cond}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="field-group">
                <label for="m-language">Idioma</label>
                <select id="m-language">
                  ${["EN", "JP"]
                    .map((lang) => `<option value="${lang}" ${c.language === lang ? "selected" : ""}>${lang}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="field-group ${c.isWishlist ? "" : "hidden"}" id="m-wish-target-group">
                <label for="m-wish-target">Meta Wishlist</label>
                <input id="m-wish-target" type="number" min="1" max="99" value="${Math.max(1, Math.min(99, Number(c.wishlistTargetQty || 1)))}" />
              </div>
            </div>
            <div class="field-group" style="margin-top:10px;">
              <label for="m-notes">Notas personales</label>
              <textarea id="m-notes" rows="2" placeholder="Carpeta, intercambio, pull de caja...">${escapeHtml(c.notes)}</textarea>
            </div>
            <div class="action-row end">
              <button class="filled-btn" type="submit">Guardar cambios</button>
            </div>
          </form>
        </div>
      </div>`;

    let modalIsWishlist = Boolean(c.isWishlist);
    let modalWishTarget = Math.max(1, Math.min(99, Number(c.wishlistTargetQty || 1)));
    let modalWishBusy = false;
    let modalIsFavorite = Boolean(c.isFavorite);

    const modalWishControl = document.getElementById("modal-wish-control");
    const modalFavBtn = document.getElementById("modal-fav-toggle-btn");
    const modalTradeBtn = document.getElementById("modal-trade-shortcut-btn");
    const wishTargetGroup = document.getElementById("m-wish-target-group");
    const wishTargetInput = document.getElementById("m-wish-target");

    async function applyModalWishUpdate(nextIsWishlist, nextTarget) {
      if (modalWishBusy) return;
      modalWishBusy = true;
      renderModalWishControl();
      try {
        const updated = await updateCardWishlist(productId, {
          isWishlist: nextIsWishlist,
          wishlistTargetQty: nextTarget,
        });
        if (updated) {
          modalIsWishlist = Boolean(updated.isWishlist);
          modalWishTarget = Math.max(1, Math.min(99, Number(updated.wishlistTargetQty || 1)));
          wishTargetGroup?.classList.toggle("hidden", !modalIsWishlist);
          if (wishTargetInput) wishTargetInput.value = String(modalWishTarget);
        }
      } finally {
        modalWishBusy = false;
        renderModalWishControl();
      }
    }

    function renderModalWishControl() {
      if (!modalWishControl) return;
      if (!modalIsWishlist) {
        modalWishControl.innerHTML = `
          <button id="modal-wish-add-btn" class="wish-toggle-btn modal-action-pill" type="button" ${modalWishBusy ? "disabled" : ""} title="Agregar a Wishlist">
            ${wishHeartSvg(false)}
            <span>+ Wishlist</span>
          </button>`;
        document.getElementById("modal-wish-add-btn")?.addEventListener("click", () => {
          applyModalWishUpdate(true, 1);
        });
        return;
      }

      const isRemoveStep = modalWishTarget <= 1;
      const decLabel = isRemoveStep ? "Quitar de Wishlist" : "Restar de Wishlist";
      modalWishControl.innerHTML = `
        <div class="modal-wish-stepper modal-action-pill" aria-label="Cantidad en Wishlist">
          <span class="modal-wish-label">${wishHeartSvg(true)}<span>Wishlist</span></span>
          <div class="stepper-controls">
            <button id="modal-wish-dec-btn" class="step-btn ${isRemoveStep ? "is-remove-step" : ""}" type="button" ${modalWishBusy ? "disabled" : ""} title="${decLabel}" aria-label="${decLabel}">−</button>
            <span class="step-qty" id="modal-wish-qty-val">×${modalWishTarget}</span>
            <button id="modal-wish-inc-btn" class="step-btn plus" type="button" ${modalWishBusy || modalWishTarget >= 99 ? "disabled" : ""} aria-label="Sumar a Wishlist">+</button>
          </div>
        </div>`;

      document.getElementById("modal-wish-dec-btn")?.addEventListener("click", () => {
        if (modalWishTarget <= 1) {
          applyModalWishUpdate(false, 1);
        } else {
          applyModalWishUpdate(true, modalWishTarget - 1);
        }
      });
      document.getElementById("modal-wish-inc-btn")?.addEventListener("click", () => {
        applyModalWishUpdate(true, Math.min(99, modalWishTarget + 1));
      });
    }

    function renderModalDeckStudioBar() {
      const studioBar = document.getElementById("modal-deck-studio-bar");
      if (!studioBar) return;
      const deckState = actions.getEditingDeckCardState?.(c);
      if (!deckState || !deckState.active) {
        studioBar.classList.add("hidden");
        studioBar.innerHTML = "";
        return;
      }

      studioBar.classList.remove("hidden");
      if (deckState.isOshi) {
        const zonePill = `Oshi ${deckState.zoneCount}/1`;
        studioBar.innerHTML = `
          <div class="modal-deck-studio-info">
            <span class="modal-deck-studio-title">En este mazo</span>
            <span class="modal-deck-zone-pill">${escapeHtml(zonePill)}</span>
          </div>
          <div class="modal-deck-studio-controls">
            ${
              deckState.isSelectedOshi
                ? `<button id="modal-deck-oshi-remove-btn" class="outlined-btn danger modal-deck-oshi-btn" type="button">✓ Oshi actual (Quitar)</button>`
                : `<button id="modal-deck-oshi-select-btn" class="filled-btn modal-deck-oshi-btn" type="button">★ Elegir como Oshi</button>`
            }
          </div>`;
        document.getElementById("modal-deck-oshi-select-btn")?.addEventListener("click", () => {
          actions.selectOshiForDeck?.(c);
          renderModalDeckStudioBar();
        });
        document.getElementById("modal-deck-oshi-remove-btn")?.addEventListener("click", () => {
          actions.adjustCardInEditingDeck?.(c, -1);
          renderModalDeckStudioBar();
        });
        return;
      }

      const zoneLabel = deckState.zone === "cheer" ? "Cheer" : "Main";
      const zonePill = `${zoneLabel} ${deckState.zoneCount}/${deckState.zoneMax}`;
      const qtyLabel = deckState.unlimited ? `${deckState.qty}` : `${deckState.qty}/4`;
      const quickBtnHtml =
        deckState.zone === "cheer"
          ? `<button id="modal-deck-quick-cheer-btn" class="tonal-btn modal-deck-quick-btn" type="button" ${deckState.canAddFiveCheer ? "" : "disabled"}>+5</button>`
          : deckState.canQuickMax4
            ? `<button id="modal-deck-quick-max4-btn" class="tonal-btn modal-deck-quick-btn" type="button" ${deckState.max4Delta > 0 ? "" : "disabled"}>×4</button>`
            : "";

      studioBar.innerHTML = `
        <div class="modal-deck-studio-info">
          <span class="modal-deck-studio-title">En este mazo</span>
          <span class="modal-deck-zone-pill">${escapeHtml(zonePill)}</span>
        </div>
        <div class="modal-deck-studio-controls">
          <div class="modal-deck-stepper" aria-label="Copias en este mazo">
            <button id="modal-deck-dec-btn" class="step-btn" type="button" ${deckState.qty <= 0 ? "disabled" : ""} aria-label="Quitar copia del mazo">−1</button>
            <span class="modal-deck-qty" id="modal-deck-qty-val">${escapeHtml(qtyLabel)}</span>
            <button id="modal-deck-inc-btn" class="step-btn plus" type="button" ${deckState.canAddOne ? "" : "disabled"} aria-label="Sumar copia al mazo">+1</button>
          </div>
          ${quickBtnHtml}
        </div>`;

      document.getElementById("modal-deck-dec-btn")?.addEventListener("click", () => {
        actions.adjustCardInEditingDeck?.(c, -1);
        renderModalDeckStudioBar();
      });
      document.getElementById("modal-deck-inc-btn")?.addEventListener("click", () => {
        actions.adjustCardInEditingDeck?.(c, 1);
        renderModalDeckStudioBar();
      });
      document.getElementById("modal-deck-quick-max4-btn")?.addEventListener("click", () => {
        actions.adjustCardInEditingDeck?.(c, 4, { clampToMax: true });
        renderModalDeckStudioBar();
      });
      document.getElementById("modal-deck-quick-cheer-btn")?.addEventListener("click", () => {
        actions.adjustCardInEditingDeck?.(c, 5);
        renderModalDeckStudioBar();
      });
    }

    renderModalWishControl();
    renderModalDeckStudioBar();

    wishTargetInput?.addEventListener("change", () => {
      const clamped = Math.max(1, Math.min(99, Number(wishTargetInput.value || 1)));
      wishTargetInput.value = String(clamped);
      modalWishTarget = clamped;
      renderModalWishControl();
    });

    modalTradeBtn?.addEventListener("click", () => {
      closeCardModal();
      const defaultType = c.totalOwned === 0 || modalIsWishlist ? "buy" : "sell";
      actions.openTradeEditor?.(null, defaultType, { ...c, isWishlist: modalIsWishlist });
    });

    modalFavBtn?.addEventListener("click", async () => {
      modalFavBtn.disabled = true;
      try {
        const updated = await quickAdjustCard(productId, { toggleFavorite: true });
        if (updated) {
          modalIsFavorite = Boolean(updated.isFavorite);
          modalFavBtn.classList.toggle("is-favorited", modalIsFavorite);
          modalFavBtn.setAttribute("aria-pressed", modalIsFavorite ? "true" : "false");
          modalFavBtn.innerHTML = `<span>★</span><span>${modalIsFavorite ? "En Favoritas" : "Agregar a Favoritas"}</span>`;
        }
      } finally {
        modalFavBtn.disabled = false;
      }
    });

    document.getElementById("modal-collection-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const priceRaw = document.getElementById("m-purchase-price").value.trim();
      const payload = {
        quantity: Number(document.getElementById("m-qty-total").value || 0),
        purchasePrice: priceRaw === "" ? null : Number(priceRaw),
        condition: document.getElementById("m-condition").value,
        language: document.getElementById("m-language").value,
        wishlistTargetQty: Math.max(
          1,
          Math.min(99, Number(document.getElementById("m-wish-target")?.value || modalWishTarget || 1))
        ),
        isFavorite: modalIsFavorite,
        isWishlist: modalIsWishlist,
        notes: document.getElementById("m-notes").value,
      };
      try {
        const savedCol = await apiFetch(`/api/collection/${productId}`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        closeCardModal();
        actions.syncEditingDeckOwnedCount?.(productId, savedCol?.totalOwned);
        const tasks = [actions.loadCards?.(), actions.loadKpis?.(), actions.loadEditions?.()];
        if (state.activeView === "collection") tasks.push(actions.loadCollectionCards?.());
        if (state.activeView === "wishlist") tasks.push(actions.loadWishlist?.());
        await Promise.all(tasks);
        showSnackbar(`Colección guardada para ${c.name}`);
      } catch (err) {
        showSnackbar(`Error al guardar: ${err.message}`);
      }
    });
  } catch (err) {
    body.innerHTML = `<p class="muted-text">No se pudo cargar la carta: ${escapeHtml(err.message)}</p>`;
  }
}

export function bindCardModalEvents() {
  document.getElementById("modal-close-btn")?.addEventListener("click", closeCardModal);
  document.getElementById("card-modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "card-modal-backdrop") {
      closeCardModal();
    }
  });
}
