import { apiFetch, showSnackbar } from "../../core/api.js";
import { escapeHtml } from "../../core/formatters.js";
import { classifyCaptureArt, captureZone, buildCaptureDraft, decodeFixtureQuantity,
  FIXTURE_SLOTS, FIXTURE_WIDTH, FIXTURE_HEIGHT, detectOfficialCaptureSlots,
  normalizeGlyph, readCaptureQuantity, isValidCaptureQuantity,
  nextMissingCaptureQuantity } from "./capture-rules.js";

import { bindRealCaptureComparison, resetRealCaptureComparison, captureSourceId,
  updateRealCaptureQuery } from "./capture-visual-ui.js";
import {
  validateVisualImageFile,
  proposedArtRect,
  proposedAltArtRect,
  describeVisualCrop,
  prepareCaptureArtIndex,
  matchCropAgainstArtIndex,
  rerankMatchWithDeckContext,
  decodeBase64Descriptor,
} from "./capture-visual-rules.js";
import {
  encodeDescriptor16x8ToBase64,
  loadLearnedDescriptors,
  saveLearnedDescriptors,
  submitCaptureFeedbackBatch,
} from "./capture-feedback.js";

const $ = id => document.getElementById(id);
const labels = { oshi: "Oshi", main: "Principal", cheer: "Cheer" };
const statuses = {
  suggestion: "Una impresión candidata", "ambiguous-print": "Mismo arte · varias impresiones",
  "ambiguous-art": "Varios artes posibles", "no-equivalence": "Arte JP · equivalencia EN sin verificar",
  unknown: "Sin referencia visual verificada", manual: "Revisión manual",
};
const MAX_FILE_BYTES = 20 * 1024 * 1024;
let source = null;
let sourceDigest = null;
let rows = [];
let point = null;
let session = 0;
let nextId = 0;
let quantityTemplates = null;
let lastQuantityRowId = null;
let artIndexPromise = null;
let artIndexEntries = null;
let cardNamesPromise = null;
let cardNamesByNumber = new Map();
let cardColorsByNumber = new Map();

const CONFIDENCE_LABELS = {
  high: "Segura",
  medium: "Revisar",
  unknown: "Sin sugerencia",
};

async function loadCardNamesMap() {
  if (cardNamesByNumber.size > 0) return cardNamesByNumber;
  if (!cardNamesPromise) {
    cardNamesPromise = (async () => {
      const first = await apiFetch("/api/cards?item_category=card&per_page=250&page=1");
      const all = [...(first.items || [])];
      const totalPages = Math.max(1, Number(first.totalPages || 1));
      if (totalPages > 1) {
        const rest = [];
        for (let p = 2; p <= totalPages; p++) {
          rest.push(apiFetch(`/api/cards?item_category=card&per_page=250&page=${p}`));
        }
        const pages = await Promise.all(rest);
        for (const pg of pages) if (Array.isArray(pg?.items)) all.push(...pg.items);
      }
      const map = new Map();
      const colorMap = new Map();
      for (const c of all) {
        if (c?.cardNumber && !map.has(c.cardNumber)) {
          map.set(c.cardNumber, String(c.name || "").replace(/\s*\([^)]*\)\s*$/, "").trim());
        }
        if (c?.cardNumber && c.color && !colorMap.has(c.cardNumber)) {
          colorMap.set(c.cardNumber, String(c.color).trim());
        }
      }
      cardNamesByNumber = map;
      cardColorsByNumber = colorMap;
      return map;
    })().catch(() => {
      cardNamesPromise = null;
      return new Map();
    });
  }
  return cardNamesPromise;
}

function getCardDisplayName(cardNumber) {
  if (!cardNumber) return "";
  return cardNamesByNumber.get(cardNumber) || "";
}

function drawRowThumbnails() {
  if (!source) return;
  document.querySelectorAll("canvas[data-thumb-row]").forEach(canvas => {
    const row = rows.find(r => r.id === Number(canvas.dataset.thumbRow));
    if (!row?.rect) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, row.rect.x, row.rect.y, row.rect.w, row.rect.h, 0, 0, canvas.width, canvas.height);
  });
}

async function loadCaptureArtIndex() {
  if (artIndexEntries) return artIndexEntries;
  if (!artIndexPromise) {
    artIndexPromise = fetch("/data/capture_art_index.json")
      .then(async res => {
        if (!res.ok) throw Error(`No se pudo cargar /data/capture_art_index.json (HTTP ${res.status}).`);
        const raw = await res.json();
        const prepared = prepareCaptureArtIndex(raw);
        artIndexEntries = prepared;
        return prepared;
      })
      .catch(err => {
        artIndexPromise = null;
        throw err;
      });
  }
  return artIndexPromise;
}

function updateHighConfidenceButton() {
  const btn = $("capture-confirm-high-btn");
  if (!btn) return;
  const eligible = rows.filter(
    row =>
      !row.excluded &&
      !row.confirmed &&
      row.region === "en" &&
      row.artMatch?.confidence === "high" &&
      row.artMatch.candidates?.[0]?.cardNumber
  );
  btn.disabled = eligible.length === 0;
  btn.textContent = `Confirmar seguras (${eligible.length})`;
}

function renderArtSuggestionsHtml(row) {
  const m = row.artMatch;
  if (!m) return "";
  const label = CONFIDENCE_LABELS[m.confidence] || CONFIDENCE_LABELS.unknown;
  const badgeClass =
    m.confidence === "high"
      ? "decklog-pill is-ok"
      : m.confidence === "medium"
        ? "decklog-pill is-warn"
        : "decklog-stat-pill";
  if (!m.candidates?.length || m.confidence === "unknown") {
    return `<div class="capture-art-suggestions"><span class="${badgeClass}">${escapeHtml(label)}</span></div>`;
  }
  const chips = m.candidates
    .map((c, idx) => {
      const name = getCardDisplayName(c.cardNumber);
      const code = escapeHtml(c.cardNumber || `#${c.bestProductId}`);
      const zTag = c.suggestedZone && c.suggestedZone !== row.zone ? ` · ${labels[c.suggestedZone] || c.suggestedZone}` : "";
      const titleText = name ? `${escapeHtml(name)} (${code})` : code;
      return `<button type="button" class="outlined-btn capture-art-chip" data-field="pick-art-suggestion" data-card-number="${escapeHtml(c.cardNumber)}" data-product-id="${Number(c.bestProductId)}" data-suggested-zone="${escapeHtml(c.suggestedZone || row.zone)}">${idx + 1}. ${titleText}${escapeHtml(zTag)}</button>`;
    })
    .join(" ");
  return `<div class="capture-art-suggestions">${m.confidence === "high" ? "" : `<span class="${badgeClass}">${escapeHtml(label)}</span> `}${chips}</div>`;
}

async function applyCardNumberSelection(row, cardNumber, { preferredProductId = null, suggestedZone = null, autoConfirmEn = false } = {}) {
  const code = String(cardNumber || "").trim();
  if (!code) return 0;
  if (suggestedZone && ["oshi", "main", "cheer"].includes(suggestedZone)) {
    row.zone = suggestedZone;
  }
  row.code = code;
  row.query = code;
  row.equivalenceConfirmed = false;
  const op = session;
  const res = await apiFetch(`/api/cards?q=${encodeURIComponent(code)}&per_page=40`);
  if (op !== session) return 0;
  row.choices = (res.items || []).filter(
    card =>
      card.cardNumber?.toUpperCase() === code.toUpperCase() &&
      captureZone(card) === row.zone &&
      card.itemCategory !== "sealed"
  );
  if (row.choices.length === 1) {
    row.card = row.choices[0];
  } else if (preferredProductId && autoConfirmEn) {
    row.card = row.choices.find(c => Number(c.productId) === Number(preferredProductId)) || null;
  } else {
    row.card = null;
  }
  // Never auto-confirm JP->EN equivalence or ambiguous printings without explicit review.
  row.confirmed = Boolean(autoConfirmEn && row.region === "en" && row.card && isValidCaptureQuantity(row.quantity));
  return row.choices.length;
}

async function runCatalogArtSuggestions({ quiet = false } = {}) {
  if (!source || !rows.some(r => r.rect)) return { highCount: 0, reviewCount: 0 };
  const btn = $("capture-suggest-catalog");
  if (btn) { btn.disabled = true; btn.textContent = "Sugiriendo…"; }
  const op = session;
  try {
    const [officialEntries, learnedRaw] = await Promise.all([
      loadCaptureArtIndex(),
      loadLearnedDescriptors(),
      loadCardNamesMap(),
    ]);
    if (op !== session) return { highCount: 0, reviewCount: 0 };
    const learnedEntries = [];
    for (const item of learnedRaw || []) {
      try {
        learnedEntries.push({
          productId: 0,
          cardNumber: String(item.cardNumber || ""),
          cardType: item.zone === "oshi" ? "Oshi Holomem" : item.zone === "cheer" ? "Cheer" : "Holomem",
          rarity: "",
          editionAbbr: "LOCAL",
          zone: item.zone || "main",
          artGroup: 0,
          descriptor: decodeBase64Descriptor(item.descriptor16x8),
        });
      } catch {
        // Ignore malformed local descriptor entries.
      }
    }
    const entries = learnedEntries.length ? [...officialEntries, ...learnedEntries] : officialEntries;
    let highCount = 0;
    let reviewCount = 0;
    const rawMatches = [];
    for (const row of rows) {
      if (!row.rect) continue;
      const descriptor = describeVisualCrop(source, proposedArtRect(row.rect));
      row.descriptor16x8 = encodeDescriptor16x8ToBase64(descriptor);
      const isFallback = row.zoneSource === "fallback";
      const altDescriptor = isFallback ? describeVisualCrop(source, proposedAltArtRect(row.rect)) : null;
      row.artMatch = matchCropAgainstArtIndex(descriptor, entries, {
        zone: isFallback ? null : row.zone,
        allowFallbackRetry: isFallback,
        altQueryDescriptor: altDescriptor,
        topK: 3,
      });
      rawMatches.push(row);
    }

    // Contextual re-ranking: once an Oshi (or predominant color) is detected with high confidence,
    // break ties in medium/unknown Top-3 candidates favoring matching deck color.
    const contextColors = new Set();
    const highOshi = rawMatches.find(r => {
      const top = r.artMatch?.candidates?.[0];
      return r.artMatch?.confidence === "high" && (r.zone === "oshi" || top?.suggestedZone === "oshi");
    });
    if (highOshi) {
      const c = cardColorsByNumber.get(highOshi.artMatch.candidates[0].cardNumber);
      if (c) c.split(/[;,/|]+/).forEach(tok => { const v = tok.trim().toLowerCase(); if (v) contextColors.add(v); });
    }
    if (!contextColors.size) {
      const colorCounts = new Map();
      for (const r of rawMatches) {
        if (r.artMatch?.confidence !== "high") continue;
        const c = cardColorsByNumber.get(r.artMatch.candidates[0]?.cardNumber);
        if (!c) continue;
        for (const tok of c.split(/[;,/|]+/)) {
          const v = tok.trim().toLowerCase();
          if (v && v !== "colorless") colorCounts.set(v, (colorCounts.get(v) || 0) + 1);
        }
      }
      const dominant = [...colorCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (dominant) contextColors.add(dominant[0]);
    }
    for (const row of rawMatches) {
      if (row.artMatch?.confidence !== "high" && contextColors.size) {
        row.artMatch = rerankMatchWithDeckContext(row.artMatch, contextColors, cardColorsByNumber);
      }
      if (row.artMatch?.confidence === "high") highCount++;
      else reviewCount++;
    }
    renderRows();
    status(`Listo: ${highCount} cartas seguras · ${reviewCount} por revisar`);
    return { highCount, reviewCount };
  } catch (err) {
    if (!quiet && op === session) status(err.message);
    return { highCount: 0, reviewCount: rows.length };
  } finally {
    if (btn) {
      btn.disabled = !source || !rows.some(r => r.rect);
      btn.textContent = "Sugerir cartas desde catálogo";
    }
  }
}

function status(message) {
  const el = $("capture-status");
  if (el) el.textContent = message;
  const bar = $("capture-status-bar");
  if (bar) bar.classList.toggle("hidden", !message && !rows.length);
}
function region() { return $("capture-region").value; }
function newRow(zone, classification, quantity = null) {
  return { id: ++nextId, region: region(), zone, classification,
    quantity, quantityManual: false, code: "", query: "", card: null, choices: [], confirmed: false, excluded: false,
    equivalenceConfirmed: false };
}

function drawPreview(rect = null) {
  const canvas = $("capture-preview");
  if (!source) { canvas.width = canvas.height = 1; return; }
  const scale = Math.min(1, 960 / source.width);
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (rect) {
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 3;
    ctx.strokeRect(rect.x * scale, rect.y * scale, rect.w * scale, rect.h * scale);
  }
}

function sample(x,y) {
  const ctx = source.getContext("2d", { willReadFrequently: true });
  return [...ctx.getImageData(Math.max(0,Math.min(source.width-1,Math.round(x))),
    Math.max(0,Math.min(source.height-1,Math.round(y))),1,1).data].slice(0,3);
}

function sampleArt(rect) {
  return Array.from({ length:36 }, (_,i) => sample(
    rect.x+(i%6+.5)*rect.w/6, rect.y+(Math.floor(i/6)+.5)*rect.h/6
  ));
}

function sampleQuantity(slot, sx, sy) {
  const bits = [];
  for (let digit=0;digit<2;digit++) for(let j=0;j<15;j++) {
    const rgb = sample((slot.x+114+digit*16+(j%3)*4+2)*sx,
      (slot.y+15+Math.floor(j/3)*4+2)*sy);
    bits.push(Number(rgb.reduce((a,b)=>a+b,0)/3 < 110));
  }
  return decodeFixtureQuantity(bits);
}

function reviewSummary() {
  const included = rows.filter(row => !row.excluded);
  const pending = included.filter(row => !row.confirmed || !row.card || !isValidCaptureQuantity(row.quantity) ||
    (row.region === "jp" && !row.equivalenceConfirmed));
  const totals = Object.fromEntries(Object.keys(labels).map(zone =>
    [zone,included.filter(row=>row.confirmed && row.card && row.zone===zone).reduce((n,row)=>n+(row.quantity||0),0)]));
  $("capture-review-summary").textContent = rows.length
    ? `${included.length} incluidas · ${pending.length} pendientes · Oshi ${totals.oshi}/1 · Main ${totals.main}/50 · Cheer ${totals.cheer}/20`
    : "";
  $("capture-open-studio").disabled = !included.length || pending.length > 0;
  const unread = included.filter(row => !isValidCaptureQuantity(row.quantity)).length;
  $("capture-quantity-navigation").classList.toggle("hidden", !rows.length || unread === 0);
  $("capture-quantity-summary").textContent = unread === 0
    ? "Cantidades completas."
    : `${unread} ${unread === 1 ? "cantidad pendiente" : "cantidades pendientes"}`;
  $("capture-next-quantity").disabled = unread === 0;
  const bar = $("capture-status-bar");
  if (bar) bar.classList.toggle("hidden", !rows.length && !$("capture-status")?.textContent);
  updateHighConfidenceButton();
}

function renderRows() {
  $("capture-rows").innerHTML = rows.map(row => {
    const candidates = row.classification.candidates || [];
    const missingQuantity = !isValidCaptureQuantity(row.quantity);
    const hint = candidates.map(ref => `${ref.code} ${ref.printing} · ${ref.artKey}`).join(" / ");
    const description = row.classification.bestDistance === undefined ? "" : ` · distancia color ${row.classification.bestDistance.toFixed(3)}`;
    const topArt = row.artMatch?.candidates?.[0] || null;
    const isHigh = row.artMatch?.confidence === "high" && topArt;
    const displayName = row.card?.name
      || (isHigh ? getCardDisplayName(topArt.cardNumber) : "")
      || (row.code ? getCardDisplayName(row.code) : "")
      || `Carta #${row.id}`;
    const displayCode = row.card?.cardNumber || (isHigh ? topArt.cardNumber : row.code) || "";
    const badgeHtml = isHigh
      ? `<span class="decklog-pill is-ok">Segura</span>`
      : row.artMatch?.confidence === "medium"
        ? `<span class="decklog-pill is-warn">Revisar</span>`
        : row.artMatch?.confidence === "unknown"
          ? `<span class="decklog-stat-pill">Sin sugerencia</span>`
          : "";
    const thumbHtml = row.rect
      ? `<canvas class="capture-row-thumb" data-thumb-row="${row.id}" width="56" height="78" aria-label="Recorte ${row.id}"></canvas>`
      : `<div class="capture-row-thumb" aria-hidden="true"></div>`;
    const hasChoices = row.choices.length > 0;
    const openSearchByDefault = Boolean(!isHigh && !row.card && !row.artMatch?.candidates?.length);
    return `<section class="capture-row-card ${row.excluded ? "is-excluded" : ""} ${!row.excluded && missingQuantity ? "capture-quantity-pending" : ""}" data-capture-row="${row.id}">
      ${thumbHtml}
      <div class="capture-row-body">
        <div class="capture-row-head">
          <div class="capture-row-title-wrap">
            <span class="capture-row-title">${escapeHtml(displayName)}</span>
            ${displayCode ? `<span class="capture-row-code">${escapeHtml(displayCode)}</span>` : ""}
            ${badgeHtml}
          </div>
          <div class="capture-row-actions">
            <label class="capture-check" style="font-size:0.78rem;"><input type="checkbox" data-field="confirmed" ${row.confirmed ? "checked" : ""}> Revisada</label>
            <label class="capture-check" style="font-size:0.78rem;"><input type="checkbox" data-field="excluded" ${row.excluded ? "checked" : ""}> Excluir</label>
          </div>
        </div>
        <div class="capture-row-controls">
          <select class="capture-zone-inline" data-field="zone" aria-label="Zona">
            ${Object.entries(labels).map(([value, text]) => `<option value="${value}" ${value === row.zone ? "selected" : ""}>${text}</option>`).join("")}
          </select>
          <label class="capture-qty-inline">× <input data-field="quantity" type="number" min="1" max="99" step="1" inputmode="numeric" aria-describedby="capture-quantity-info-${row.id} capture-quantity-help" value="${row.quantity ?? ""}" placeholder="?"></label>
          ${missingQuantity || row.quantityManual ? '<button type="button" class="outlined-btn capture-mini-btn capture-quantity-continue" data-field="quantity-continue">OK →</button>' : ""}
          ${row.rect ? `<button type="button" class="text-btn capture-mini-btn" data-field="locate">Ver</button>` : ""}
        </div>
        ${isHigh ? "" : renderArtSuggestionsHtml(row)}
        ${isHigh && topArt ? `<div class="capture-art-suggestions"><button type="button" class="outlined-btn capture-art-chip" data-field="pick-art-suggestion" data-card-number="${escapeHtml(topArt.cardNumber)}" data-product-id="${Number(topArt.bestProductId)}" data-suggested-zone="${escapeHtml(topArt.suggestedZone || row.zone)}">Elegir ${escapeHtml(topArt.cardNumber)}${topArt.suggestedZone && topArt.suggestedZone !== row.zone ? ` · ${escapeHtml(labels[topArt.suggestedZone] || topArt.suggestedZone)}` : ""}</button></div>` : ""}
        ${hasChoices ? `<label style="font-size:0.78rem;">Impresión <select data-field="product" style="max-width:100%;"><option value="">Elegir impresión</option>${row.choices.map(card => `<option value="${Number(card.productId)}" ${row.card?.productId === card.productId ? "selected" : ""}>${escapeHtml(card.name)} · ${escapeHtml(card.rarity || "")} · ${escapeHtml(card.editionAbbr || card.editionName || "")} · #${Number(card.productId)}</option>`).join("")}</select></label>` : ""}
        ${row.region === "jp" ? `<label class="capture-check" style="font-size:0.78rem;"><input type="checkbox" data-field="equivalence" ${row.equivalenceConfirmed ? "checked" : ""}> Confirmo equivalencia EN verificada.</label>` : ""}
        <details class="capture-row-manual-search" ${openSearchByDefault ? "open" : ""}>
          <summary>Buscar manualmente</summary>
          <div class="capture-review-fields" style="margin-top:6px;">
            <label>Código <input data-field="code" value="${escapeHtml(row.code)}" placeholder="Ej. hBP02-077"></label>
            <label>Nombre <input data-field="query" value="${escapeHtml(row.query)}" placeholder="Ej. Retro PC"></label>
            <button type="button" class="tonal-btn capture-mini-btn" data-field="search">Buscar</button>
          </div>
          <p class="muted-text" id="capture-quantity-info-${row.id}" style="font-size:0.74rem;margin:4px 0 0;">${escapeHtml(row.quantityInfo || (missingQuantity ? "Cantidad sin leer; introduce el valor." : ""))}</p>
          ${hint ? `<p class="muted-text" style="font-size:0.74rem;margin:2px 0 0;">${escapeHtml(statuses[row.classification.status])}${description} · ${escapeHtml(hint)}</p>` : ""}
        </details>
        <p data-capture-row-status role="status" class="muted-text" style="font-size:0.76rem;margin:0;"></p>
      </div>
    </section>`;
  }).join("");
  drawRowThumbnails();
  reviewSummary();
  updateRealCaptureQuery(source, sourceDigest, rows, id => rows.find(row => row.id === id));
}

async function lookupCandidates(row, ids, operation) {
  // Use exact numeric endpoints for the synthetic candidate list; never resolve a code by base rarity.
  const found = await Promise.all(ids.map(id => apiFetch(`/api/cards/${id}`).catch(()=>null)));
  if (operation !== session) return false;
  row.choices = found.filter(card=>card && captureZone(card)===row.zone && card.itemCategory!=="sealed");
  return true;
}

async function analyzeFixture() {
  if (!source) return;
  const operation = ++session;
  $("capture-analyze").disabled = true;
  status("Analizando cuadrícula sintética…");
  try {
    const response = await fetch("/data/capture_pilot_refs.json");
    if (!response.ok) throw Error("No se pudo leer la referencia de prueba.");
    const pack = await response.json();
    if (pack.schema !== "hocg-capture-synthetic-v1") throw Error("Referencia no compatible.");
    if (operation !== session) return;
    const sx = source.width / FIXTURE_WIDTH, sy = source.height / FIXTURE_HEIGHT;
    const next = [];
    for (const slot of FIXTURE_SLOTS) {
      const rect = {x:slot.x*sx,y:slot.y*sy,w:108*sx,h:108*sy};
      const classification = classifyCaptureArt(sampleArt(rect), pack.references, region(), slot.zone);
      const row = newRow(slot.zone, classification, sampleQuantity(slot,sx,sy));
      row.rect=rect;
      const ids = [...new Set(classification.candidates.map(ref=>ref.productId).filter(Boolean))];
      if (!await lookupCandidates(row,ids,operation)) return;
      next.push(row);
    }
    if (operation !== session) return;
    rows = next;
    lastQuantityRowId = null;
    renderRows();
    status("Prueba sintética analizada. Revisa cantidades e impresiones; las filas no se confirman automáticamente.");
  } catch (err) {
    if (operation === session) status(err.message);
  } finally {
    if (operation === session) $("capture-analyze").disabled = !source;
  }
}

function makeQuantityTemplates() {
  const canvas=document.createElement("canvas");canvas.width=140;canvas.height=90;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const templates=[];
  // Local system font glyphs. No screenshot or official asset is used as training material.
  for(const font of ["bold 58px Arial", "bold 58px sans-serif", "bold 58px Roboto"]){
    for(let quantity=1;quantity<=99;quantity++){
      ctx.fillStyle="#000";ctx.fillRect(0,0,140,90);
      ctx.font=font;ctx.fillStyle="#fff";ctx.textBaseline="middle";ctx.fillText(String(quantity),8,45);
      const data=ctx.getImageData(0,0,140,90).data;
      const mask=Array.from({length:90},(_,y)=>Array.from({length:140},(_,x)=>Number(data[(y*140+x)*4]>155)));
      const descriptor=normalizeGlyph(mask);
      if(descriptor)templates.push({quantity,descriptor});
    }
  }
  return templates;
}

function detectOfficialLayout({ autoSuggest = true } = {}) {
  if(!source)return false;
  ++session;
  const image=source.getContext("2d",{willReadFrequently:true}).getImageData(0,0,source.width,source.height);
  const slots=detectOfficialCaptureSlots(image);
  if(!slots.length){
    rows = [];
    renderRows();
    $("capture-preview-details")?.classList.remove("hidden");
    status("No se reconoció una cuadrícula automática. Abre «Ver imagen original / recorte manual» para marcar cartas.");
    return false;
  }
  quantityTemplates ||= makeQuantityTemplates();
  lastQuantityRowId = null;
  rows=slots.map(rect=>{
    const read = rect.zone === "oshi"
      ? { quantity: 1, distance: 0 }
      : readCaptureQuantity(image, rect, quantityTemplates, {
          allowTopRightFallback: rect.zoneSource === "fallback",
        });
    const row=newRow(rect.zone,{status:"unknown",candidates:[]},read?.quantity??null);
    row.rect=rect;
    row.zoneSource = rect.zoneSource || "official";
    row.quantityInfo=rect.zone==="oshi"?"Cantidad 1 por regla Oshi; verifica."
      :read?`Cantidad propuesta por lectura local: ${read.quantity} (distancia ${read.distance.toFixed(3)}). Verifica.`
      :"Cantidad sin lectura fiable; ingrésala manualmente.";
    return row;
  });
  renderRows();
  const suggestBtn = $("capture-suggest-catalog");
  if (suggestBtn) suggestBtn.disabled = !rows.some(r => r.rect);
  if (autoSuggest) {
    status("Analizando tu captura…");
  } else {
    status(`${rows.length} recortes detectados.`);
  }
  return true;
}

async function loadCapture(file) {
  resetCaptureRows();
  if (!file) return;
  const fileCheck = validateVisualImageFile(file, MAX_FILE_BYTES);
  if (!fileCheck.ok) {
    status(fileCheck.message); return;
  }
  const operation = ++session;
  status("Analizando tu captura…");
  try {
    const digest = await captureSourceId(file).catch(() => null);
    const bitmap = await createImageBitmap(file);
    if (operation !== session) { bitmap.close(); return; }
    if (bitmap.width > 6000 || bitmap.height > 6000 || bitmap.width*bitmap.height > 16000000) {
      bitmap.close(); throw Error("La captura supera el tamaño admitido (16 megapíxeles).");
    }
    source = document.createElement("canvas");
    source.width = bitmap.width; source.height = bitmap.height;
    sourceDigest = digest;
    source.getContext("2d").drawImage(bitmap,0,0); bitmap.close();
    drawPreview();
    updateRealCaptureQuery(source, sourceDigest, rows, id => rows.find(row => row.id === id));
    $("capture-analyze").disabled = false;
    $("capture-detect").disabled = false;
    $("capture-crop-hint").classList.remove("hidden");
    $("capture-preview-details")?.classList.remove("hidden");
    const detected = detectOfficialLayout({ autoSuggest: true });
    if (detected) {
      await runCatalogArtSuggestions({ quiet: true });
    }
  } catch(err) { if(operation===session) status(err.message); }
}

function resetCaptureRows() {
  ++session;
  source=null; sourceDigest=null; rows=[]; point=null; nextId=0; lastQuantityRowId=null;
  $("capture-analyze").disabled=true;
  $("capture-detect").disabled=true;
  const suggestBtn = $("capture-suggest-catalog");
  if (suggestBtn) suggestBtn.disabled = true;
  const confirmHighBtn = $("capture-confirm-high-btn");
  if (confirmHighBtn) { confirmHighBtn.disabled = true; confirmHighBtn.textContent = "Confirmar seguras (0)"; }
  $("capture-crop-hint").classList.add("hidden");
  $("capture-preview-details")?.classList.add("hidden");
  drawPreview(); renderRows();
}

export function resetCaptureImport() {
  resetRealCaptureComparison();
  resetCaptureRows();
  $("capture-file").value="";
  $("capture-code").value="";
  $("capture-region").value="en";
  $("capture-zone").value="main";
  status("");
  syncCodeOption();
}

function syncCodeOption() {
  const code=$("capture-code").value.trim();
  const valid=/^[A-Za-z0-9]{3,20}$/.test(code);
  const cloud=window.HololiveCloudBackend;
  const guest=cloud?.isCloudMode() && (!cloud.getCurrentUser() || cloud.getCurrentUser().isAnonymous);
  $("capture-use-code").disabled=!valid || region()!=="en" || guest;
  $("capture-code-help").textContent=region()==="jp"
    ? "JP: consulta local existente en el editor de recomendados (Admin). La importación directa de Mis Mazos solo admite EN; no se convierte automáticamente."
    : guest ? "La consulta EN directa requiere iniciar sesión. También puedes usar Lista / JSON."
    : "Reutiliza el importador EN existente; la consulta requiere un clic adicional.";
  const link=$("capture-jp-link");
  link.classList.toggle("hidden",region()!=="jp" || !valid);
  link.href=valid && region()==="jp" ? `https://decklog.bushiroad.com/view/${encodeURIComponent(code)}` : "#";
}

function commitQuantity(row, input) {
  const quantity = input.value === "" ? null : Number(input.value);
  const valid = isValidCaptureQuantity(quantity);
  if (!valid || quantity !== row.quantity) {
    row.quantity = valid ? quantity : null;
    row.quantityManual = true;
    row.confirmed = false;
    input.closest("[data-capture-row]").querySelector('[data-field="confirmed"]').checked = false;
    row.quantityInfo = valid
      ? `Cantidad ingresada manualmente: ${quantity}. Falta revisar o confirmar la impresión.`
      : "Cantidad pendiente. Ingresa un entero entre 1 y 99.";
    $(`capture-quantity-info-${row.id}`).textContent = row.quantityInfo;
  }
  input.setAttribute("aria-invalid", String(!valid));
  input.closest("[data-capture-row]").classList.toggle("capture-quantity-pending", !valid && !row.excluded);
  reviewSummary();
  return valid;
}

function focusNextQuantity(afterId = lastQuantityRowId) {
  const row = nextMissingCaptureQuantity(rows, afterId);
  if (!row) {
    $("capture-quantity-summary").focus();
    return;
  }
  const input = document.querySelector(`[data-capture-row="${row.id}"] [data-field="quantity"]`);
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: "center" });
}

function registerAndAdvance(input) {
  const row = rows.find(r => r.id === Number(input.closest("[data-capture-row]").dataset.captureRow));
  if (!row) return;
  if (commitQuantity(row, input)) focusNextQuantity(row.id);
  else input.focus();
}

export function bindCaptureImportEvents({openDraft, useDeckLogCode}) {
  bindRealCaptureComparison();
  $("capture-file").addEventListener("change",event=>loadCapture(event.target.files?.[0]));
  const dropzone = $("capture-dropzone");
  if (dropzone) {
    ["dragenter", "dragover"].forEach(evtName => {
      dropzone.addEventListener(evtName, e => {
        e.preventDefault();
        dropzone.classList.add("is-drag-over");
      });
    });
    ["dragleave", "drop"].forEach(evtName => {
      dropzone.addEventListener(evtName, e => {
        e.preventDefault();
        dropzone.classList.remove("is-drag-over");
      });
    });
    dropzone.addEventListener("drop", e => {
      const file = e.dataTransfer?.files?.[0];
      if (file) loadCapture(file);
    });
  }
  document.addEventListener("paste", e => {
    const modal = $("deck-import-modal");
    const pane = $("deck-import-pane-capture");
    if (!modal || modal.classList.contains("hidden") || !pane || pane.classList.contains("hidden")) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find(it => it.kind === "file" && it.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (file) {
      e.preventDefault();
      loadCapture(file);
    }
  });
  $("capture-region").addEventListener("change",()=>{
    // Changing the region invalidates earlier decisions rather than silently relabeling.
    ++session; rows=[]; point=null; nextId=0; lastQuantityRowId=null; renderRows(); drawPreview();
    $("capture-analyze").disabled=!source;
    $("capture-detect").disabled=!source;
    status(source ? "Región cambiada. Pulsa «↻ Volver a analizar»." : ""); syncCodeOption();
  });
  $("capture-code").addEventListener("input",syncCodeOption);
  window.addEventListener("hocg-decklog-session",resetCaptureImport);
  $("capture-use-code").addEventListener("click",()=>useDeckLogCode($("capture-code").value.trim()));
  $("capture-analyze").addEventListener("click",analyzeFixture);
  $("capture-detect").addEventListener("click", async () => {
    if (detectOfficialLayout({ autoSuggest: true })) {
      await runCatalogArtSuggestions({ quiet: true });
    }
  });
  $("capture-suggest-catalog")?.addEventListener("click", () => runCatalogArtSuggestions({ quiet: false }));
  $("capture-confirm-high-btn")?.addEventListener("click", async () => {
    const targets = rows.filter(
      row =>
        !row.excluded &&
        !row.confirmed &&
        row.region === "en" &&
        row.artMatch?.confidence === "high" &&
        row.artMatch.candidates?.[0]?.cardNumber
    );
    if (!targets.length) return;
    const btn = $("capture-confirm-high-btn");
    btn.disabled = true;
    try {
      for (const row of targets) {
        const top = row.artMatch.candidates[0];
        await applyCardNumberSelection(row, top.cardNumber, {
          preferredProductId: top.bestProductId,
          suggestedZone: top.suggestedZone || null,
          autoConfirmEn: true,
        });
      }
      renderRows();
      status(`Aplicadas ${targets.length} cartas seguras (EN). Revisa y abre el borrador en Studio.`);
    } catch (err) {
      status(err.message);
    } finally {
      updateHighConfidenceButton();
    }
  });
  $("capture-add-manual").addEventListener("click",()=>{
    rows.push(newRow($("capture-zone").value,{status:"manual",candidates:[]})); renderRows();
  });
  $("capture-preview").addEventListener("click",event=>{
    if(!source) return;
    const bounds=event.currentTarget.getBoundingClientRect();
    const cursor={x:(event.clientX-bounds.left)*source.width/bounds.width,
      y:(event.clientY-bounds.top)*source.height/bounds.height};
    if(!point){point=cursor;status("Marca la esquina opuesta del arte.");return;}
    const rect={x:Math.min(point.x,cursor.x),y:Math.min(point.y,cursor.y),
      w:Math.abs(point.x-cursor.x),h:Math.abs(point.y-cursor.y)};
    point=null;
    if(rect.w<10||rect.h<10){status("El recorte es demasiado pequeño.");return;}
    drawPreview(rect);
    // A real screenshot has no approved visual reference. Keep it pending.
    const row=newRow($("capture-zone").value,{status:"unknown",candidates:[]});
    row.rect=rect;rows.push(row);
    renderRows();status("Recorte marcado. Lee por separado el código y la cantidad y verifica la impresión.");
  });
  $("capture-rows").addEventListener("change",event=>{
    const row=rows.find(r=>r.id===Number(event.target.closest("[data-capture-row]")?.dataset.captureRow));
    if(!row)return;
    const field=event.target.dataset.field;
    if (field === "quantity") {
      commitQuantity(row, event.target);
      return;
    }
    if(field==="confirmed") row.confirmed=event.target.checked;
    else if(field==="excluded") {
      row.excluded=event.target.checked;
      event.target.closest("[data-capture-row]").classList.toggle("capture-quantity-pending",
        !row.excluded && !isValidCaptureQuantity(row.quantity));
    }
    else {
      row.confirmed=false;
      event.target.closest("[data-capture-row]").querySelector('[data-field="confirmed"]').checked=false;
      if(field==="code")row.code=event.target.value.trim();
      if(field==="query")row.query=event.target.value.trim();
      if(field==="zone"){row.zone=event.target.value;row.card=null;row.choices=[];row.classification={status:"manual",candidates:[]};row.equivalenceConfirmed=false;renderRows();}
      if(field==="product"){row.card=row.choices.find(c=>Number(c.productId)===Number(event.target.value))||null;row.equivalenceConfirmed=false;renderRows();}
      if(field==="equivalence")row.equivalenceConfirmed=event.target.checked;
    }
    reviewSummary();
  });
  $("capture-rows").addEventListener("click",async event=>{
    const advance = event.target.closest('[data-field="quantity-continue"]');
    if (advance) {
      registerAndAdvance(advance.closest("[data-capture-row]").querySelector('[data-field="quantity"]'));
      return;
    }
    const locate=event.target.closest('[data-field="locate"]');
    if(locate){
      const row=rows.find(r=>r.id===Number(locate.closest("[data-capture-row]").dataset.captureRow));
      if(source && row?.rect){drawPreview(row.rect);$("capture-preview").scrollIntoView({block:"center"});}
      return;
    }
    const artPick = event.target.closest('[data-field="pick-art-suggestion"]');
    if (artPick) {
      const host = artPick.closest("[data-capture-row]");
      const row = rows.find(r => r.id === Number(host.dataset.captureRow));
      if (!row) return;
      artPick.disabled = true;
      try {
        const count = await applyCardNumberSelection(row, artPick.dataset.cardNumber, {
          preferredProductId: Number(artPick.dataset.productId) || null,
          suggestedZone: artPick.dataset.suggestedZone || null,
          autoConfirmEn: false,
        });
        renderRows();
        const statusEl = document.querySelector(`[data-capture-row="${row.id}"] [data-capture-row-status]`);
        if (statusEl) {
          statusEl.textContent = count === 1
            ? `Impresión única cargada para ${artPick.dataset.cardNumber}. Marca «Fila revisada» para confirmar.`
            : `${count} impresiones encontradas para ${artPick.dataset.cardNumber}. Elige la rareza/edición correcta.`;
        }
      } catch (err) {
        const statusEl = host.querySelector("[data-capture-row-status]");
        if (statusEl) statusEl.textContent = err.message;
      } finally {
        artPick.disabled = false;
      }
      return;
    }
    const btn=event.target.closest('[data-field="search"]');
    if(!btn)return;
    const host=btn.closest("[data-capture-row]");
    const row=rows.find(r=>r.id===Number(host.dataset.captureRow));
    const code=host.querySelector('[data-field="code"]').value.trim();
    const query=host.querySelector('[data-field="query"]').value.trim();
    if(!code&&!query)return (host.querySelector("[data-capture-row-status]").textContent="Escribe un nombre o código.");
    row.code=code; row.query=query; row.confirmed=false;row.card=null;row.equivalenceConfirmed=false;
    host.querySelector('[data-field="confirmed"]').checked=false;
    reviewSummary();
    btn.disabled=true;
    const operation=session;
    try {
      const result=await apiFetch(`/api/cards?q=${encodeURIComponent(code||query)}&per_page=250`);
      if(operation!==session)return;
      const term=query.toLowerCase();
      row.choices=(result.items||[]).filter(card=>{
        const matches=code ? card.cardNumber?.toUpperCase()===code.toUpperCase()
          : card.cardNumber?.toLowerCase()===term || card.name?.toLowerCase().includes(term);
        return matches && captureZone(card)===row.zone && card.itemCategory!=="sealed";
      });
      renderRows();
      document.querySelector(`[data-capture-row="${row.id}"] [data-capture-row-status]`).textContent=`${row.choices.length} impresiones encontradas. Selecciona explícitamente una si la reconoces.`;
    }catch(err){if(operation===session)host.querySelector("[data-capture-row-status]").textContent=err.message;}
    finally{btn.disabled=false;}
  });
  $("capture-next-quantity").addEventListener("click", () => focusNextQuantity());
  $("capture-rows").addEventListener("focusin", event => {
    if (event.target.dataset.field === "quantity") {
      lastQuantityRowId = Number(event.target.closest("[data-capture-row]").dataset.captureRow);
    }
  });
  $("capture-rows").addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.dataset.field === "quantity") {
      event.preventDefault();
      registerAndAdvance(event.target);
    }
  });
  $("capture-open-studio").addEventListener("click",async()=>{
    try{
      const draft=buildCaptureDraft(rows);
      // Persist local LRU learning + optional fire-and-forget anonymized feedback
      // strictly for rows that had doubt (medium/unknown) or manual correction.
      const feedbackCandidates = [];
      for (const row of rows) {
        if (row.excluded || !row.confirmed || !row.card?.cardNumber || !row.descriptor16x8) continue;
        const wasDoubtful = row.artMatch?.confidence !== "high";
        const topCode = row.artMatch?.candidates?.[0]?.cardNumber || "";
        const wasCorrected = Boolean(topCode && topCode !== row.card.cardNumber);
        if (wasDoubtful || wasCorrected) {
          feedbackCandidates.push({
            descriptor16x8: row.descriptor16x8,
            cardNumber: row.card.cardNumber,
            zone: row.zone,
            region: row.region,
            pass: row.zoneSource === "fallback" ? "pass2" : "pass1",
          });
        }
      }
      if (feedbackCandidates.length) {
        saveLearnedDescriptors(feedbackCandidates);
        if ($("capture-contribute-feedback")?.checked) {
          submitCaptureFeedbackBatch(feedbackCandidates);
        }
      }
      $("capture-open-studio").disabled=true;
      await openDraft(draft);
      resetCaptureImport();
    }catch(err){status(err.message);showSnackbar(err.message);reviewSummary();}
  });
  // Drop the local pixels and reviewed rows whenever the import modal closes.
  new MutationObserver(() => {
    if ($("deck-import-modal").classList.contains("hidden")) resetCaptureImport();
  }).observe($("deck-import-modal"), {attributes:true, attributeFilter:["class"]});
  resetCaptureImport();
}
