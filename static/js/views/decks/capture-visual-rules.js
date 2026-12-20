// Experimental, fixed thresholds declared before the three-image evaluation.
// The comparison proposes a manually labelled identity, never an impression.
export const VISUAL_LIMITS = Object.freeze({
  width: 16,
  height: 8,
  maxColorDistance: .11,
  minStructure: .70,
  minScoreMargin: .045,
  shift: 1,
});

export const SUPPORTED_VISUAL_MIME_TYPES = Object.freeze(["image/png", "image/jpeg"]);

export function isSupportedVisualMimeType(mimeType) {
  return SUPPORTED_VISUAL_MIME_TYPES.includes(String(mimeType || "").trim().toLowerCase());
}

export function validateVisualImageFile(file, maxBytes = 20 * 1024 * 1024) {
  if (!file) return { ok: false, message: "Selecciona una captura PNG o JPEG local." };
  if (!isSupportedVisualMimeType(file.type)) {
    return {
      ok: false,
      message: `Tipo de archivo no soportado (${file.type || "desconocido"}). Usa una captura PNG o JPEG local.`,
    };
  }
  if (typeof file.size === "number" && file.size > maxBytes) {
    return { ok: false, message: "La captura supera el límite de 20 MB." };
  }
  return { ok: true };
}

// Central artwork band proposed for these support-card layouts. A reviewer must
// visually confirm that the frame contains no text, rarity or quantity overlay.
export function proposedArtRect(card) {
  return {
    x: card.x + card.w * .12,
    y: card.y + card.h * .18,
    w: card.w * .76,
    h: card.h * .25,
  };
}

// Slightly lower fallback band used only on Pass-2 grids when the primary band
// returns "unknown" (helps dodge upper-band PROXY watermarks).
export function proposedAltArtRect(card) {
  return {
    x: card.x + card.w * .12,
    y: card.y + card.h * .26,
    w: card.w * .76,
    h: card.h * .25,
  };
}

export function describeVisualCrop(canvas, rect) {
  const {width,height}=VISUAL_LIMITS;
  const scratch=document.createElement("canvas");
  scratch.width=width; scratch.height=height;
  const context=scratch.getContext("2d",{willReadFrequently:true});
  context.drawImage(canvas,rect.x,rect.y,rect.w,rect.h,0,0,width,height);
  const pixels=context.getImageData(0,0,width,height).data;
  const rgb=new Float32Array(width*height*3);
  for(let i=0,j=0;i<pixels.length;i+=4,j+=3){
    rgb[j]=pixels[i]/255;rgb[j+1]=pixels[i+1]/255;rgb[j+2]=pixels[i+2]/255;
  }
  // The scratch crop is never exported or persisted.
  scratch.width=scratch.height=1;
  return rgb;
}

function luminance(rgb,index){
  return .299*rgb[index]+.587*rgb[index+1]+.114*rgb[index+2];
}

function measureShift(a,b,dx,dy){
  const {width,height}=VISUAL_LIMITS;
  let color=0,count=0,sumA=0,sumB=0,sumAA=0,sumBB=0,sumAB=0;
  // Correlate horizontal and vertical luma differences on overlapping interior pixels.
  const gradient=(ga,gb)=>{
    sumA+=ga;sumB+=gb;sumAA+=ga*ga;sumBB+=gb*gb;sumAB+=ga*gb;
  };
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=(y*width+x)*3,j=((y+dy)*width+x+dx)*3;
    // Shifted gradients must remain fully inside both descriptors.
    if(x+dx<1||x+dx>=width-1||y+dy<1||y+dy>=height-1)continue;
    color+=Math.abs(a[i]-b[j])+Math.abs(a[i+1]-b[j+1])+Math.abs(a[i+2]-b[j+2]);
    count++;
    gradient(luminance(a,i+3)-luminance(a,i-3),luminance(b,j+3)-luminance(b,j-3));
    gradient(luminance(a,i+3*width)-luminance(a,i-3*width),
      luminance(b,j+3*width)-luminance(b,j-3*width));
  }
  const n=2*count;
  const den=Math.sqrt((sumAA-sumA*sumA/n)*(sumBB-sumB*sumB/n));
  const structure=den>1e-8?Math.max(-1,Math.min(1,(sumAB-sumA*sumB/n)/den)):0;
  const colorDistance=color/(count*3);
  return {colorDistance,structure,score:.65*colorDistance+.35*(1-structure)/2};
}

export function compareVisualDescriptors(a,b){
  const size=VISUAL_LIMITS.width*VISUAL_LIMITS.height*3;
  if(a?.length!==size||b?.length!==size)throw Error("Descriptor visual inválido.");
  const shifts=[];
  for(let dy=-VISUAL_LIMITS.shift;dy<=VISUAL_LIMITS.shift;dy++){
    for(let dx=-VISUAL_LIMITS.shift;dx<=VISUAL_LIMITS.shift;dx++){
      shifts.push({...measureShift(a,b,dx,dy),dx,dy});
    }
  }
  return shifts.sort((x,y)=>x.score-y.score)[0];
}

export function compareVisualCandidates(query, references, querySourceId, queryZone = null){
  if(!querySourceId)throw Error("Identificador temporal de captura no disponible.");
  // Exclude same-file references even if the same PNG or JPEG was renamed.
  const eligible=references.filter(ref=>ref.sourceId!==querySourceId && (!queryZone || ref.zone===queryZone));
  const ranked=eligible.map(ref=>({
    label:ref.label,region:ref.region,referenceRow:ref.row,
    ...compareVisualDescriptors(query,ref.descriptor),
  })).sort((a,b)=>a.score-b.score);
  const best=ranked[0];
  if(!best)return {status:"no-reference",ranked};
  const threshold=best.colorDistance<=VISUAL_LIMITS.maxColorDistance&&best.structure>=VISUAL_LIMITS.minStructure;
  const margin=ranked[1]?ranked[1].score-best.score:null;
  if(!threshold)return {status:"unknown",ranked,margin};
  if(margin!==null&&margin<VISUAL_LIMITS.minScoreMargin)return {status:"ambiguous",ranked,margin};
  return {status:"candidate",ranked,margin};
}

export function decodeBase64Descriptor(b64) {
  if (typeof b64 !== "string" || !b64.length) {
    throw Error("Descriptor base64 inválido.");
  }
  const expected = VISUAL_LIMITS.width * VISUAL_LIMITS.height * 3;
  let bytes;
  if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
    bytes = Buffer.from(b64, "base64");
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }
  if (bytes.length !== expected) {
    throw Error(`Tamaño de descriptor inesperado: ${bytes.length} bytes.`);
  }
  const rgb = new Float32Array(expected);
  for (let i = 0; i < expected; i++) rgb[i] = bytes[i] / 255;
  return rgb;
}

export function prepareCaptureArtIndex(rawIndex) {
  if (!rawIndex || rawIndex.schema !== "hocg-capture-art-index" || !Array.isArray(rawIndex.entries)) {
    throw Error("Índice visual del catálogo no válido.");
  }
  return rawIndex.entries.map(entry => ({
    productId: Number(entry.productId),
    cardNumber: String(entry.cardNumber || ""),
    cardType: String(entry.cardType || ""),
    rarity: String(entry.rarity || ""),
    editionAbbr: String(entry.editionAbbr || ""),
    zone: String(entry.zone || "main"),
    artGroup: Number(entry.artGroup ?? 0),
    descriptor: entry.descriptor instanceof Float32Array
      ? entry.descriptor
      : decodeBase64Descriptor(entry.d),
  }));
}

export function matchCropAgainstArtIndex(
  queryDescriptor,
  preparedEntries,
  { zone = null, topK = 3, prefilterLimit = 40, allowFallbackRetry = false, altQueryDescriptor = null } = {}
) {
  const size = VISUAL_LIMITS.width * VISUAL_LIMITS.height * 3;
  if (queryDescriptor?.length !== size) throw Error("Descriptor visual inválido.");
  const pool = Array.isArray(preparedEntries)
    ? (zone ? preparedEntries.filter(entry => entry.zone === zone) : preparedEntries)
    : [];
  if (!pool.length) return { confidence: "unknown", candidates: [], margin: null };

  // Fast unshifted (dx=0, dy=0) prefilter across the pool in ~1-2 ms.
  const prefiltered = pool
    .map(entry => ({ entry, rough: measureShift(queryDescriptor, entry.descriptor, 0, 0).score }))
    .sort((a, b) => a.rough - b.rough)
    .slice(0, Math.min(pool.length, Math.max(topK * 4, prefilterLimit)));

  // Full 9-shift comparison only on the top prefiltered entries.
  const detailed = prefiltered
    .map(({ entry }) => ({ entry, ...compareVisualDescriptors(queryDescriptor, entry.descriptor) }))
    .sort((a, b) => a.score - b.score);

  // Deduplicate by cardNumber so one card's reprints/alt arts don't fill Top-3.
  const byCardNumber = new Map();
  for (const item of detailed) {
    const key = item.entry.cardNumber || `pid:${item.entry.productId}`;
    const existing = byCardNumber.get(key);
    if (!existing) {
      byCardNumber.set(key, {
        cardNumber: item.entry.cardNumber,
        cardType: item.entry.cardType,
        zone: item.entry.zone,
        suggestedZone: item.entry.zone,
        bestProductId: item.entry.productId,
        bestRarity: item.entry.rarity,
        bestEditionAbbr: item.entry.editionAbbr,
        productIds: [item.entry.productId],
        colorDistance: item.colorDistance,
        structure: item.structure,
        score: item.score,
      });
    } else if (!existing.productIds.includes(item.entry.productId)) {
      existing.productIds.push(item.entry.productId);
    }
  }

  const candidates = [...byCardNumber.values()].sort((a, b) => a.score - b.score).slice(0, topK);
  const best = candidates[0];
  if (!best) return { confidence: "unknown", candidates: [], margin: null };
  const margin = candidates[1] ? candidates[1].score - best.score : null;

  let confidence = "unknown";
  if (
    best.colorDistance <= VISUAL_LIMITS.maxColorDistance &&
    best.structure >= VISUAL_LIMITS.minStructure &&
    (margin === null || margin >= VISUAL_LIMITS.minScoreMargin)
  ) {
    confidence = "high";
  } else if (best.colorDistance <= 0.16 && best.structure >= 0.55) {
    confidence = "medium";
  } else if (allowFallbackRetry && best.colorDistance <= 0.21 && best.structure >= 0.45) {
    // Bounded fallback retry for watermarked/cropped Pass-2 grids: always "medium" for manual review.
    confidence = "medium";
  } else if (allowFallbackRetry && altQueryDescriptor) {
    const altRes = matchCropAgainstArtIndex(altQueryDescriptor, preparedEntries, {
      zone,
      topK,
      prefilterLimit,
      allowFallbackRetry: false,
      altQueryDescriptor: null,
    });
    if (altRes.confidence !== "unknown") {
      // Lower-band retry recovery is always labeled "medium" for manual review, never "high".
      return { ...altRes, confidence: "medium", usedAltBand: true };
    }
  }
  return { confidence, candidates, margin };
}

export const CONTEXT_COLOR_BONUS = 0.025;

// Small tie-break bonus for medium/unknown Top-3 candidates that share color with the
// detected Oshi / predominant deck color. Never invents a match from zero similarity.
export function rerankMatchWithDeckContext(match, contextColors, colorsByCardNumber) {
  if (!match || match.confidence === "high" || !Array.isArray(match.candidates) || match.candidates.length < 2) {
    return match;
  }
  const targetColors = contextColors instanceof Set
    ? contextColors
    : new Set(Array.isArray(contextColors) ? contextColors.map(c => String(c || "").trim().toLowerCase()).filter(Boolean) : []);
  if (!targetColors.size || !colorsByCardNumber) return match;

  const getColors = cardNumber => {
    const raw = colorsByCardNumber instanceof Map
      ? colorsByCardNumber.get(cardNumber)
      : colorsByCardNumber[cardNumber];
    if (!raw) return [];
    return String(raw)
      .split(/[;,/|]+/)
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
  };

  const reranked = match.candidates
    .map(cand => {
      const sharesColor = getColors(cand.cardNumber).some(c => targetColors.has(c));
      const bonus = sharesColor && cand.structure >= 0.35 ? CONTEXT_COLOR_BONUS : 0;
      return {
        ...cand,
        contextBonus: bonus,
        adjustedScore: cand.score - bonus,
      };
    })
    .sort((a, b) => a.adjustedScore - b.adjustedScore);

  return {
    ...match,
    candidates: reranked,
    contextReranked: reranked.some(c => c.contextBonus > 0),
  };
}
