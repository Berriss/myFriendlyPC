import { escapeHtml } from "../../core/formatters.js";
import { groupCollectionImpressions, paginateCollectionGroups, rarityLabel, countLabel } from "./export-rules.js";
import { priceWidth } from "./export-prices.js";

function captionAmount(card, prices) {
  const quantity = `<strong>×${card.copies}</strong>`;
  if (!prices) return quantity;
  const label = prices.labels.get(Number(card.productId)) ?? "Sin precio";
  const size = priceWidth(label, card.copies);
  return `<div class="collection-pdf-sale ${size}">${quantity}<b data-sale-id="${Number(card.productId)}">${escapeHtml(label)}</b></div>`;
}

export function renderCollectionPdf(items, order, { preview = false, prices = null } = {}) {
  const pages = paginateCollectionGroups(groupCollectionImpressions(items, order));
  const copies = items.reduce((sum, item) => sum + item.copies, 0);
  return pages.map((sections, index) => `<article class="collection-pdf-page">
    <header><strong>Colección${prices ? ` · ${escapeHtml(prices.currency)} por copia` : ""}</strong><span>${countLabel(items.length, "impresión", "impresiones")} · ${countLabel(copies, "copia", "copias")} · ${index + 1}/${pages.length}</span></header>
    ${sections.map((section, sectionIndex) => `<section>${sections[sectionIndex - 1]?.title !== section.title ? `<h2>${escapeHtml(section.title)}${section.continued ? " · continúa" : ""}</h2>` : ""}${section.subtitle ? `<h3>${escapeHtml(section.subtitle)}</h3>` : ""}<div class="collection-pdf-grid">${section.cards.map(card =>
      `<figure${preview ? ` data-preview-product="${Number(card.productId)}"` : ""}><img src="${escapeHtml(/^https?:\/\//i.test(card.imageUrl || "") ? card.imageUrl : "")}" alt="" ${preview ? 'loading="lazy"' : ""}><figcaption><div class="collection-pdf-meta"${prices && String(card.cardNumber || "").length > 12 ? ' data-long-code' : ""}><span class="collection-pdf-code">${escapeHtml(card.cardNumber || "Sin código")}</span><span class="collection-pdf-rarity"${card.rarity?.trim() ? "" : " data-missing-rarity"}>(${escapeHtml(rarityLabel(card))})</span></div>${captionAmount(card, prices)}</figcaption></figure>`
    ).join("")}</div></section>`).join("")}
  </article>`).join("");
}

async function awaitPrintImages(root) {
  const images = Array.from(root.querySelectorAll("img"));
  let timeout;
  try {
    await Promise.race([
      Promise.all(images.map(async image => {
        if (!image.getAttribute("src")) throw new Error("Hay impresiones sin imagen disponible.");
        await image.decode();
        if (!image.naturalWidth) throw new Error("No se pudo cargar una imagen.");
      })),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("La carga de imágenes no terminó.")), 45000);
      }),
    ]);
  } catch (error) {
    throw new Error("No se pudieron preparar todas las imágenes del PDF. Reintenta. " + error.message);
  } finally {
    clearTimeout(timeout);
  }
}

let printInProgress = false;

export async function printCollectionPdf(items, order, verify, prices = null) {
  if (printInProgress) throw new Error("Ya hay un PDF en preparación o impresión.");
  printInProgress = true;
  const root = document.getElementById("collection-pdf-print-root");
  root.innerHTML = renderCollectionPdf(items, order, { prices });
  const cleanup = () => {
    printInProgress = false;
    window.removeEventListener("afterprint", cleanup);
    document.body.classList.remove("printing-collection");
    root.replaceChildren();
  };
  try {
    await awaitPrintImages(root);
    await verify();
    window.addEventListener("afterprint", cleanup, { once: true });
    document.body.classList.add("printing-collection");
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
