// Experimental local representation. These references describe synthetic color grids only.
export const FIXTURE_WIDTH = 720;
export const FIXTURE_HEIGHT = 720;
export const FIXTURE_SLOTS = [
  { zone: "oshi", x: 30, y: 65 },
  ...[30, 200, 370, 540].map(x => ({ zone: "main", x, y: 285 })),
  { zone: "cheer", x: 30, y: 505 },
];
export const DIGITS = [
  "111101101101111", "010110010010111", "111001111100111", "111001111001111",
  "101101111001001", "111100111001111", "111100111101111", "111001001001001",
  "111101111101111", "111101111001111",
];

const luminance = rgb => rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114;
function lightHash(rgb) {
  return rgb.flatMap((pixel, index) => index % 6 === 5 ? [] : [luminance(pixel) > luminance(rgb[index + 1])]);
}

function hashDistance(a, b) {
  return a.reduce((n, bit, index) => n + Number(bit !== b[index]), 0);
}

function colorDistance(a, b) {
  return a.reduce((total, pixel, i) => total + pixel.reduce((sum, v, channel) =>
    sum + Math.abs(v - b[i][channel]), 0), 0) / (a.length * 3 * 255);
}

export function classifyCaptureArt(rgb, references, region, zone) {
  if (!Array.isArray(rgb) || rgb.length !== 36) return { status: "unknown", candidates: [] };
  const hash = lightHash(rgb);
  const ranked = references.filter(ref => ref.region === region && ref.zone === zone)
    .map(ref => ({ ...ref, hashDistance: hashDistance(hash, lightHash(ref.rgb)),
      colorDistance: colorDistance(rgb, ref.rgb) }))
    .sort((a, b) => a.hashDistance - b.hashDistance);
  if (!ranked.length) return { status: "unknown", candidates: [] };
  const bestHash = ranked[0].hashDistance;
  const shortlisted = ranked.filter(ref => ref.hashDistance <= bestHash + 7)
    .sort((a, b) => a.colorDistance - b.colorDistance);
  const best = shortlisted[0];
  if (best.colorDistance > .09 || best.hashDistance > 12) {
    return { status: "unknown", candidates: [], bestDistance: best.colorDistance, bestHash };
  }
  const tied = shortlisted.filter(ref => ref.colorDistance <= best.colorDistance + .025);
  const groups = new Set(tied.map(ref => ref.artKey));
  const candidates = tied.map(({rgb: ignored, ...ref}) => ref);
  const status = groups.size > 1 ? "ambiguous-art"
    : tied.length > 1 ? "ambiguous-print"
    : tied[0].productId == null ? "no-equivalence" : "suggestion";
  return { status, candidates, bestDistance: best.colorDistance, bestHash };
}

export function decodeFixtureQuantity(bits) {
  if (bits.length !== 30) return null;
  const values = [bits.slice(0,15), bits.slice(15)].map(group => {
    const ranked = DIGITS.map((digit, value) => ({ value, distance: [...digit].reduce(
      (n, bit, i) => n + Number(Number(bit) !== group[i]), 0) }))
      .sort((a,b) => a.distance - b.distance);
    return ranked[0].distance <= 1 && ranked[0].distance < ranked[1].distance ? ranked[0].value : null;
  });
  if (values.some(v => v === null)) return null;
  const value = 10 * values[0] + values[1];
  return value >= 1 && value <= 99 ? value : null;
}

export function captureZone(card) {
  return card.cardType === "Oshi Holomem" ? "oshi" : card.cardType === "Cheer" ? "cheer" : "main";
}

export function isValidCaptureQuantity(quantity) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
}

export function nextMissingCaptureQuantity(rows, afterId = null) {
  const index = rows.findIndex(row => row.id === afterId);
  const ordered = [...rows.slice(index + 1), ...rows.slice(0, index + 1)];
  return ordered.find(row => !row.excluded && !isValidCaptureQuantity(row.quantity)) ?? null;
}

export function validateCaptureReview(rows) {
  const included = rows.filter(row => !row.excluded);
  if (!included.length) throw Error("Incluye al menos una fila revisada.");
  for (const row of included) {
    const validQuantity = isValidCaptureQuantity(row.quantity);
    if (!row.confirmed || !row.card || !validQuantity) throw Error("Confirma o excluye cada recorte, con cantidad y producto revisados.");
    if (captureZone(row.card) !== row.zone || row.card.itemCategory === "sealed") throw Error("El producto no corresponde a la zona.");
    if (row.code && row.card.cardNumber?.toUpperCase() !== row.code.toUpperCase()) throw Error("El código visible contradice el producto elegido.");
    if (row.region === "jp" && !row.equivalenceConfirmed) throw Error("Falta confirmar explícitamente una equivalencia EN para la impresión JP.");
    if (row.zone === "oshi" && row.quantity !== 1) throw Error("Oshi admite una sola copia.");
  }
  if (included.filter(row => row.zone === "oshi").length > 1) throw Error("Solo se admite una Oshi.");
  return included;
}

export function buildCaptureDraft(rows) {
  const included = validateCaptureReview(rows);
  const oshiCard = included.find(row => row.zone === "oshi")?.card ?? null;
  const cards = [];
  for (const {card, zone, quantity} of included) {
    if (zone === "oshi") continue;
    const existing = cards.find(entry => entry.zone === zone && entry.productId === Number(card.productId));
    if (existing) existing.quantity += quantity;
    else cards.push({
      productId: Number(card.productId), zone, quantity, ownedQuantity: card.totalOwned ?? 0,
      name: card.name, cardNumber: card.cardNumber, cardType: card.cardType, bloomLevel: card.bloomLevel,
      color: card.color, rarity: card.rarity, effectText: card.effectText, imageUrl: card.imageUrl,
      marketPrice: card.marketPrice ?? card.foilMarketPrice ?? null,
    });
  }
  return { name: "Borrador de captura", description: "", oshiCard, cards, unresolvedCodes: [] };
}

// Locate cards using only the whitespace and horizontal navy dividers of the supplied
// official layout. The algorithm does not inspect artwork for card identity.
function bands(values, predicate) {
  const result = [];
  let start = null;
  for (let i = 0; i <= values.length; i++) {
    if (i < values.length && predicate(values[i])) { if (start === null) start=i; }
    else if (start !== null) { result.push([start,i]); start=null; }
  }
  return result;
}

// A pale horizontal stripe can interrupt the single Oshi silhouette.
// Bridge only short gaps, leaving separate rows and the header independent.
function bridgeShortGaps(ranges, maxGap) {
  const joined = [];
  for (const [start, end] of ranges) {
    const previous = joined.at(-1);
    if (previous && start - previous[1] <= maxGap) previous[1] = end;
    else joined.push([start, end]);
  }
  return joined;
}

function estimateDominantBorderColor({ width, height, data }) {
  const bins = new Map();
  let bestKey = 0;
  let bestCount = 0;
  const addPixel = (x, y) => {
    const i = (y * width + x) * 4;
    const rq = (data[i] >> 4) * 16 + 8;
    const gq = (data[i + 1] >> 4) * 16 + 8;
    const bq = (data[i + 2] >> 4) * 16 + 8;
    const key = (rq << 16) | (gq << 8) | bq;
    const next = (bins.get(key) || 0) + 1;
    bins.set(key, next);
    if (next > bestCount) {
      bestCount = next;
      bestKey = key;
    }
  };
  for (let x = 0; x < width; x++) {
    addPixel(x, 0);
    if (height > 1) addPixel(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    addPixel(0, y);
    if (width > 1) addPixel(width - 1, y);
  }
  return [(bestKey >> 16) & 255, (bestKey >> 8) & 255, bestKey & 255];
}

// Background-agnostic Pass 2 fallback (invoked only when Pass 1 returns []).
// Segments foreground contrast against the dominant border color to locate
// card-aspect (~63/88) slots across dark/blue or low-resolution deck grids.
export function detectGridCaptureSlotsFallback(image) {
  const { width, height, data } = image;
  if (!width || !height || width < 120 || height < 120) return [];
  const [bgR, bgG, bgB] = estimateDominantBorderColor(image);
  const fgThreshold = 28;
  const isForeground = index => {
    const dist =
      (Math.abs(data[index] - bgR) +
        Math.abs(data[index + 1] - bgG) +
        Math.abs(data[index + 2] - bgB)) /
      3;
    return dist > fgThreshold;
  };

  const rowOccupied = new Uint32Array(height);
  for (let y = 0; y < height; y++) {
    let count = 0;
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (isForeground(rowOff + x * 4)) count++;
    }
    rowOccupied[y] = count;
  }

  const minBandHeight = Math.max(24, Math.round(height * 0.07));
  const maxBandHeight = Math.round(height * 0.55);
  const rowBands = bands(rowOccupied, n => n > width * 0.08).filter(
    ([a, b]) => b - a >= minBandHeight
  );
  if (rowBands.some(([a, b]) => b - a > maxBandHeight)) return [];

  const slots = [];
  let rowsWithCards = 0;
  for (const [y0, y1] of rowBands) {
    const bh = y1 - y0;
    const colOccupied = new Uint32Array(width);
    for (let y = y0; y < y1; y++) {
      const rowOff = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (isForeground(rowOff + x * 4)) colOccupied[x]++;
      }
    }
    const minSpanWidth = Math.max(16, Math.round(bh * 0.35));
    const rowSlots = [];
    for (const [x0, x1] of bands(colOccupied, n => n > bh * 0.25)) {
      const w = x1 - x0;
      if (w < minSpanWidth) continue;
      const aspect = w / bh;
      if (aspect < 0.55 || aspect > 0.85) continue;
      rowSlots.push({ zone: "main", zoneSource: "fallback", x: x0, y: y0, w, h: bh });
    }
    if (rowSlots.length > 0) {
      rowsWithCards++;
      slots.push(...rowSlots);
    }
  }
  return rowsWithCards >= 2 && slots.length >= 4 ? slots : [];
}

export function detectOfficialCaptureSlots(image) {
  const { width, height, data } = image;
  const xStart = Math.round(width*.02), xEnd = Math.round(width*.98);
  const navy = new Uint32Array(height), occupied = new Uint32Array(height);
  const isOccupied = index => Math.min(data[index], data[index+1], data[index+2]) < 215;
  for (let y=0;y<height;y++) for(let x=xStart;x<xEnd;x++) {
    const i=(y*width+x)*4;
    if(data[i]<65 && data[i+1]<85 && data[i+2]>data[i]+15) navy[y]++;
    if(isOccupied(i))occupied[y]++;
  }
  const dividers=bands(navy,n=>n>width*.76).filter(([a,b])=>a>height*.1&&b<height*.95);
  if(dividers.length===2) {
    const regions=[
      {zone:"oshi",top:Math.floor(height*.08),bottom:dividers[0][0]},
      {zone:"main",top:dividers[0][1],bottom:dividers[1][0]},
      {zone:"cheer",top:dividers[1][1],bottom:height-Math.max(10,Math.round(width*.0125))}
    ];
    const oshiBands=bridgeShortGaps(
      bands(occupied.slice(regions[0].top,regions[0].bottom),n=>n>width*.035),
      Math.round(width*.01))
      .filter(([a,b])=>b-a>width*.07);
    if(oshiBands.length===1) {
      const cardHeight=oshiBands[0][1]-oshiBands[0][0];
      const slots=[];
      for(const {zone,top,bottom} of regions){
        const rows=zone==="oshi"?oshiBands:bands(occupied.slice(top,bottom),n=>n>width*.035)
          .filter(([a,b])=>b-a>cardHeight*.55);
        for(const [start,end] of rows){
          const y=top+start;
          const h=Math.min(cardHeight, bottom-y);
          const cols=new Uint32Array(xEnd-xStart);
          for(let iy=y;iy<y+h;iy++)for(let x=xStart;x<xEnd;x++){
            if(isOccupied((iy*width+x)*4))cols[x-xStart]++;
          }
          const spans=bands(cols,n=>n>h*.12).filter(([a,b])=>b-a>cardHeight*.35);
          for(const [a,b] of spans){
            if(b-a>cardHeight*.9) continue;
            slots.push({zone,x:xStart+a,y,w:b-a,h});
          }
        }
      }
      if(slots.filter(s=>s.zone==="oshi").length===1) return slots;
    }
  }
  return detectGridCaptureSlotsFallback(image);
}

// Capture the white characters inside a black quantity badge, separately from the card.
function quantityBorderRuns(image,rect,topRatio) {
  const {width,height,data}=image;
  const right=Math.min(width,Math.round(rect.x+rect.w+rect.w*.025));
  const left=Math.max(0,Math.round(rect.x+rect.w*.57));
  const top=Math.max(0,Math.round(rect.y+rect.h*topRatio));
  const bottom=Math.min(height,Math.round(rect.y+rect.h+rect.h*.015));
  const black=(x,y)=>{const i=(y*width+x)*4;return Math.max(data[i],data[i+1],data[i+2])<55;};
  const runs=[];
  for(let y=top;y<bottom;y++){
    const line=Array.from({length:right-left},(_,i)=>black(left+i,y));
    const run=bands(line,Boolean).filter(([a,b])=>b-a>=rect.w*.19&&b>=right-left-rect.w*.10).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
    if(run)runs.push({y,left:left+run[0],right:left+run[1]});
  }
  return {runs,black};
}

function glyphInsideBadge(image,rect,first,last) {
  const {width,data}=image;
  const h=last.y-first.y+1;
  if(h<rect.h*.09||h>rect.h*.23)return null;
  const x0=Math.max(first.left,last.left),x1=Math.min(first.right,last.right);
  if(x1-x0<5)return null;
  const mask=[];
  for(let y=first.y+1;y<last.y;y++){
    const row=[];
    for(let x=x0+1;x<x1-1;x++){
      const i=(y*width+x)*4;
      row.push(Number(Math.min(data[i],data[i+1],data[i+2])>155));
    }
    mask.push(row);
  }
  return normalizeGlyph(mask);
}

export function extractQuantityMask(image,rect) {
  const {runs}=quantityBorderRuns(image,rect,.76);
  return runs.length?glyphInsideBadge(image,rect,runs[0],runs.at(-1)):null;
}

// Retry an unread quantity only when a single rectangular black badge can be
// isolated. Pale art can shift the estimated card top; an adjacent card can
// contribute unrelated black pixels below the badge.
function recoverQuantityMask(image,rect) {
  const {runs,black}=quantityBorderRuns(image,rect,.65);
  const tolerance=Math.max(1,Math.round(rect.w*.025));
  const aligned=(a,b)=>Math.abs(a.left-b.left)<=tolerance&&Math.abs(a.right-b.right)<=tolerance;
  const edges=[];
  for(const run of runs){
    const edge=edges.at(-1);
    if(edge&&run.y===edge.last.y+1&&aligned(edge.first,run))edge.last=run;
    else edges.push({first:run,last:run});
  }
  const candidates=[];
  for(const top of edges){
    if(top.last.y===top.first.y)continue;
    for(const bottom of edges){
      const first=top.first,last=bottom.last;
      if(bottom.first.y<=top.last.y||bottom.last.y===bottom.first.y||!aligned(first,last))continue;
      const height=last.y-first.y+1;
      if(height<rect.h*.09||height>rect.h*.23)continue;
      const inset=Math.max(1,Math.round(tolerance/2));
      const left=Math.max(first.left,last.left)+inset,right=Math.min(first.right,last.right)-1-inset;
      if(right<=left)continue;
      let sides=0;
      for(let y=first.y;y<=last.y;y++)sides+=Number(black(left,y)&&black(right,y));
      if(sides/height<.8)continue;
      const glyph=glyphInsideBadge(image,rect,first,last);
      if(glyph)candidates.push(glyph);
    }
  }
  return candidates.length===1?candidates[0]:null;
}

// Top-right "xN" white-on-dark badge reader for holoDelta / Google Docs Pass-2 grids.
// Ignores the leading "x" glyph and compares the remaining digits against local templates.
export function extractTopRightQuantityMask(image, rect) {
  const { width, height, data } = image;
  const x0 = Math.max(0, Math.floor(rect.x + rect.w * 0.50));
  const x1 = Math.min(width, Math.ceil(rect.x + rect.w * 0.99));
  const y0 = Math.max(0, Math.floor(rect.y + rect.h * 0.01));
  const y1 = Math.min(height, Math.ceil(rect.y + rect.h * 0.25));
  if (x1 - x0 < 10 || y1 - y0 < 8) return null;

  const boxW = x1 - x0;
  const boxH = y1 - y0;
  const isWhite = (x, y) => {
    const i = (y * width + x) * 4;
    return Math.min(data[i], data[i + 1], data[i + 2]) > 195;
  };
  const isDark = (x, y) => {
    const i = (y * width + x) * 4;
    return Math.max(data[i], data[i + 1], data[i + 2]) < 85;
  };

  // Require some dark contrast pixels (outline or pill) so bright card art alone isn't misread as "xN".
  let darkCount = 0;
  let whiteCount = 0;
  const colCounts = new Uint16Array(boxW);
  for (let y = 0; y < boxH; y++) {
    for (let x = 0; x < boxW; x++) {
      if (isDark(x0 + x, y0 + y)) darkCount++;
      if (isWhite(x0 + x, y0 + y)) {
        whiteCount++;
        colCounts[x]++;
      }
    }
  }
  const area = boxW * boxH;
  if (darkCount / area < 0.06 || whiteCount < 8 || whiteCount / area > 0.55) return null;

  // Group horizontal runs of white columns into glyphs (e.g. ["x", "4"] or ["x", "20"]).
  const colSpans = bands(colCounts, n => n >= 2).filter(([a, b]) => b - a >= 2);
  if (colSpans.length < 2) return null;
  // Drop the leading "x" glyph (first span on the left).
  const numStart = colSpans[1][0];
  const numEnd = colSpans.at(-1)[1];
  if (numEnd - numStart < 3) return null;

  const mask = [];
  for (let y = 0; y < boxH; y++) {
    const row = [];
    for (let x = numStart; x < numEnd; x++) {
      row.push(Number(isWhite(x0 + x, y0 + y)));
    }
    mask.push(row);
  }
  return normalizeGlyph(mask);
}

export function readTopRightQuantity(image, rect, templates) {
  return compareQuantityGlyph(extractTopRightQuantityMask(image, rect), templates);
}

export function readCaptureQuantity(image, rect, templates, { allowTopRightFallback = false } = {}) {
  const primary =
    compareQuantityGlyph(extractQuantityMask(image, rect), templates) ??
    compareQuantityGlyph(recoverQuantityMask(image, rect), templates);
  if (primary) return primary;
  return allowTopRightFallback ? readTopRightQuantity(image, rect, templates) : null;
}

export function normalizeGlyph(mask) {
  if(!mask.length||!mask[0]?.length)return null;
  const points=[];
  for(let y=0;y<mask.length;y++)for(let x=0;x<mask[y].length;x++)if(mask[y][x])points.push([x,y]);
  if(points.length<5)return null;
  const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0]));
  const minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
  const w=maxX-minX+1,h=maxY-minY+1;
  const values=[];
  for(let y=0;y<24;y++)for(let x=0;x<16;x++){
    values.push(mask[minY+Math.min(h-1,Math.floor((y+.5)*h/24))][minX+Math.min(w-1,Math.floor((x+.5)*w/16))]);
  }
  return {values,aspect:w/h};
}

export function compareQuantityGlyph(glyph,templates) {
  if(!glyph)return null;
  const ranked=templates.map(({quantity,descriptor})=>({quantity,distance:
    glyph.values.reduce((sum,value,i)=>sum+Math.abs(value-descriptor.values[i]),0)/384
    +Math.min(.3,Math.abs(glyph.aspect-descriptor.aspect)*.22)}))
    .sort((a,b)=>a.distance-b.distance);
  if(!ranked.length)return null;
  const best=ranked[0],alternative=ranked.find(t=>t.quantity!==best.quantity);
  if(best.distance>.25||alternative&&alternative.distance-best.distance<.025)return null;
  return best;
}
