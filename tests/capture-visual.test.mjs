import test from "node:test";
import assert from "node:assert/strict";
import {
  VISUAL_LIMITS,
  SUPPORTED_VISUAL_MIME_TYPES,
  isSupportedVisualMimeType,
  validateVisualImageFile,
  proposedArtRect,
  compareVisualCandidates,
  compareVisualDescriptors,
  prepareCaptureArtIndex,
  matchCropAgainstArtIndex,
  rerankMatchWithDeckContext,
} from "../static/js/views/decks/capture-visual-rules.js";
import {
  MAX_LOCAL_LEARNED,
  encodeDescriptor16x8ToBase64,
  buildCaptureFeedbackPayload,
  pruneLruEntries,
} from "../static/js/views/decks/capture-feedback.js";

function pattern(seed) {
  const sample=new Float32Array(VISUAL_LIMITS.width*VISUAL_LIMITS.height*3);
  let state=seed;
  for(let i=0;i<sample.length;i++){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    sample[i]=.15+.7*(state>>>16)/65535;
  }
  return sample;
}
const ref=(label,seed,sourceId="source-one",zone="main")=>({label,sourceId,zone,region:"en",row:1,descriptor:pattern(seed)});

test("the proposed artwork band excludes the lower quantity and upper heading",()=>{
  assert.deepEqual(proposedArtRect({x:10,y:20,w:100,h:160}),{x:22,y:48.8,w:76,h:40});
});
test("visual candidate distinguishes a separately captured synthetic pattern",()=>{
  const a=ref("alpha",4),b=ref("beta",123);
  const q=Float32Array.from(pattern(4),v=>v+.02);
  const result=compareVisualCandidates(q,[a,b],"source-two","main");
  assert.equal(result.status,"candidate");
  assert.equal(result.ranked[0].label,"alpha");
  assert(result.ranked[0].structure>.99);
  assert(result.ranked[0].colorDistance<.021);
});
test("same-file, wrong zone, tie and unfamiliar pattern abstain",()=>{
  const a=ref("alpha",4);
  assert.equal(compareVisualCandidates(pattern(4),[a],"source-one","main").status,"no-reference");
  assert.equal(compareVisualCandidates(pattern(4),[a],"source-two","cheer").status,"no-reference");
  assert.equal(compareVisualCandidates(pattern(4),[a,ref("another manual label",4)],"source-two","main").status,"ambiguous");
  assert.equal(compareVisualCandidates(pattern(99),[a,ref("beta",123)],"source-two","main").status,"unknown");
  assert.throws(()=>compareVisualCandidates(pattern(4),[a],null));
});
test("flat crops fail structurally even if their average color matches",()=>{
  const flat=Float32Array.from(pattern(4),()=>.5);
  assert.equal(compareVisualDescriptors(flat,flat).structure,0);
  assert.equal(compareVisualCandidates(flat,[{...ref("alpha",4),descriptor:flat}],"source-two","main").status,"unknown");
});
test("visual comparator accepts PNG and JPEG and rejects unsupported types or oversized files",()=>{
  assert.deepEqual([...SUPPORTED_VISUAL_MIME_TYPES],["image/png","image/jpeg"]);
  assert.equal(isSupportedVisualMimeType("image/png"),true);
  assert.equal(isSupportedVisualMimeType("image/jpeg"),true);
  assert.equal(isSupportedVisualMimeType("image/webp"),false);
  assert.equal(isSupportedVisualMimeType("image/gif"),false);

  assert.equal(validateVisualImageFile({type:"image/png",size:1024}).ok,true);
  assert.equal(validateVisualImageFile({type:"image/jpeg",size:2048}).ok,true);

  const webp=validateVisualImageFile({type:"image/webp",size:1024});
  assert.equal(webp.ok,false);
  assert.match(webp.message,/no soportado/i);
  assert.match(webp.message,/PNG o JPEG/i);

  const missing=validateVisualImageFile(null);
  assert.equal(missing.ok,false);

  const tooBig=validateVisualImageFile({type:"image/jpeg",size:21*1024*1024});
  assert.equal(tooBig.ok,false);
  assert.match(tooBig.message,/20 MB/i);
});
test("JPEG reference blocks same-file comparison and abstains on ties",()=>{
  const jpegRef={...ref("jpeg-alpha",7,"jpeg-sha-same","main"),region:"jp"};
  const sameFile=compareVisualCandidates(pattern(7),[jpegRef],"jpeg-sha-same","main");
  assert.equal(sameFile.status,"no-reference");

  const validOther=compareVisualCandidates(pattern(7),[jpegRef],"png-sha-other","main");
  assert.equal(validOther.status,"candidate");
  assert.equal(validOther.ranked[0].label,"jpeg-alpha");

  const tie=compareVisualCandidates(
    pattern(7),
    [jpegRef,{...ref("jpeg-beta",7,"jpeg-sha-second","main"),region:"jp"}],
    "png-sha-other",
    "main"
  );
  assert.equal(tie.status,"ambiguous");
});
function toBase64Descriptor(floats) {
  const bytes = Buffer.alloc(floats.length);
  for (let i = 0; i < floats.length; i++) bytes[i] = Math.max(0, Math.min(255, Math.round(floats[i] * 255)));
  return bytes.toString("base64");
}
test("catalog art index matcher deduplicates by cardNumber, returns Top-3, and classifies confidence",()=>{
  const rawIndex = {
    schema: "hocg-capture-art-index",
    schemaVersion: "1.0.0",
    entries: [
      { productId: 1, cardNumber: "hBP01-010", cardType: "Holomem", rarity: "C", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(10)) },
      { productId: 2, cardNumber: "hBP01-010", cardType: "Holomem", rarity: "S", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(10)) },
      { productId: 3, cardNumber: "hBP01-011", cardType: "Holomem", rarity: "C", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(20)) },
      { productId: 4, cardNumber: "hBP01-012", cardType: "Holomem", rarity: "U", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(30)) },
      { productId: 5, cardNumber: "hBP01-013", cardType: "Holomem", rarity: "R", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(40)) },
      { productId: 6, cardNumber: "hBP01-001", cardType: "Oshi Holomem", rarity: "OSR", editionAbbr: "BP01E", zone: "oshi", artGroup: 0, d: toBase64Descriptor(pattern(10)) },
    ],
  };
  const prepared = prepareCaptureArtIndex(rawIndex);
  assert.equal(prepared.length, 6);

  // Exact match (slightly shifted brightness) -> high confidence, Top-3 distinct cardNumbers, hBP01-010 grouped
  const highQuery = Float32Array.from(pattern(10), v => v + 0.015);
  const highRes = matchCropAgainstArtIndex(highQuery, prepared, { zone: "main", topK: 3 });
  assert.equal(highRes.confidence, "high");
  assert.equal(highRes.candidates.length, 3);
  assert.equal(highRes.candidates[0].cardNumber, "hBP01-010");
  assert.deepEqual(highRes.candidates[0].productIds.sort(), [1, 2]);
  assert.equal(new Set(highRes.candidates.map(c => c.cardNumber)).size, 3);

  // Stronger color shift -> medium confidence
  const medQuery = Float32Array.from(pattern(20), v => Math.min(1, v + 0.13));
  const medRes = matchCropAgainstArtIndex(medQuery, prepared, { zone: "main", topK: 3 });
  assert.equal(medRes.confidence, "medium");
  assert.equal(medRes.candidates[0].cardNumber, "hBP01-011");

  // Unrelated pattern -> unknown abstention
  const unkRes = matchCropAgainstArtIndex(pattern(999), prepared, { zone: "main", topK: 3 });
  assert.equal(unkRes.confidence, "unknown");

  // Zone filter keeps Oshi separated from Main when Pass 1 confirmed the zone
  const oshiRes = matchCropAgainstArtIndex(pattern(10), prepared, { zone: "oshi", topK: 3 });
  assert.equal(oshiRes.candidates.length, 1);
  assert.equal(oshiRes.candidates[0].cardNumber, "hBP01-001");
  assert.equal(oshiRes.candidates[0].suggestedZone, "oshi");
});
test("multi-zone fallback search discovers Oshi and Cheer slots labeled as main and suggests their real zone",()=>{
  const rawIndex = {
    schema: "hocg-capture-art-index",
    schemaVersion: "1.0.0",
    entries: [
      { productId: 10, cardNumber: "hBP01-001", cardType: "Oshi Holomem", rarity: "OSR", editionAbbr: "BP01E", zone: "oshi", artGroup: 0, d: toBase64Descriptor(pattern(55)) },
      { productId: 20, cardNumber: "hBP01-020", cardType: "Holomem", rarity: "C", editionAbbr: "BP01E", zone: "main", artGroup: 0, d: toBase64Descriptor(pattern(66)) },
      { productId: 30, cardNumber: "hY04-001", cardType: "Cheer", rarity: "C", editionAbbr: "HY04", zone: "cheer", artGroup: 0, d: toBase64Descriptor(pattern(77)) },
    ],
  };
  const prepared = prepareCaptureArtIndex(rawIndex);

  // Without zone filter (Pass 2 fallback), Oshi and Cheer match cleanly with suggestedZone
  const oshiHit = matchCropAgainstArtIndex(pattern(55), prepared, { zone: null, allowFallbackRetry: true, topK: 3 });
  assert.equal(oshiHit.confidence, "high");
  assert.equal(oshiHit.candidates[0].cardNumber, "hBP01-001");
  assert.equal(oshiHit.candidates[0].suggestedZone, "oshi");

  const cheerHit = matchCropAgainstArtIndex(pattern(77), prepared, { zone: null, allowFallbackRetry: true, topK: 3 });
  assert.equal(cheerHit.confidence, "high");
  assert.equal(cheerHit.candidates[0].cardNumber, "hY04-001");
  assert.equal(cheerHit.candidates[0].suggestedZone, "cheer");

  // Alt-band retry recovers an unknown primary crop strictly as "medium" (never "high")
  const altRecovered = matchCropAgainstArtIndex(pattern(999), prepared, {
    zone: null,
    allowFallbackRetry: true,
    altQueryDescriptor: pattern(66),
    topK: 3,
  });
  assert.equal(altRecovered.confidence, "medium");
  assert.equal(altRecovered.usedAltBand, true);
  assert.equal(altRecovered.candidates[0].cardNumber, "hBP01-020");
});
test("contextual re-ranking breaks ties toward deck color on medium rows without affecting high or zero-similarity",()=>{
  const colors = new Map([["hBP01-010", "Blue"], ["hBP01-020", "Red"], ["hBP01-030", "Blue"]]);
  const medMatch = {
    confidence: "medium",
    candidates: [
      { cardNumber: "hBP01-020", score: 0.140, structure: 0.60 },
      { cardNumber: "hBP01-010", score: 0.155, structure: 0.58 },
    ],
  };
  const reranked = rerankMatchWithDeckContext(medMatch, ["blue"], colors);
  assert.equal(reranked.contextReranked, true);
  assert.equal(reranked.candidates[0].cardNumber, "hBP01-010");

  // High confidence rows remain untouched
  const highMatch = { ...medMatch, confidence: "high" };
  assert.deepEqual(rerankMatchWithDeckContext(highMatch, ["blue"], colors), highMatch);

  // Zero-similarity candidate gets no bonus
  const lowSim = {
    confidence: "unknown",
    candidates: [
      { cardNumber: "hBP01-020", score: 0.30, structure: 0.10 },
      { cardNumber: "hBP01-030", score: 0.31, structure: 0.10 },
    ],
  };
  const unchanged = rerankMatchWithDeckContext(lowSim, ["blue"], colors);
  assert.equal(unchanged.contextReranked, false);
  assert.equal(unchanged.candidates[0].cardNumber, "hBP01-020");
});
test("capture-feedback builds strict non-PII 8-field payload and caps local LRU store",()=>{
  const b64 = encodeDescriptor16x8ToBase64(pattern(11));
  const payload = buildCaptureFeedbackPayload(
    {
      descriptor16x8: b64,
      cardNumber: "hBP01-108",
      zone: "main",
      region: "en",
      pass: "pass2",
      dayKey: "2026-12-20",
      email: "should-be-dropped@example.com",
    },
    new Date("2026-12-20T18:00:00Z")
  );
  assert.deepEqual(Object.keys(payload).sort(), [
    "cardNumber",
    "createdAt",
    "dayKey",
    "descriptor16x8",
    "pass",
    "region",
    "status",
    "zone",
  ]);
  assert.equal(payload.status, "pending");
  assert.equal(buildCaptureFeedbackPayload({ descriptor16x8: "https://bad.url", cardNumber: "hBP01-108", zone: "main", region: "en", pass: "pass1", dayKey: "2026-12-20" }), null);
  assert.equal(buildCaptureFeedbackPayload({ descriptor16x8: b64, cardNumber: "hBP01-108", zone: "invalid", region: "en", pass: "pass1", dayKey: "2026-12-20" }), null);

  const many = Array.from({ length: MAX_LOCAL_LEARNED + 15 }, (_, i) => ({ key: `k${i}`, updatedAt: i }));
  const pruned = pruneLruEntries(many, MAX_LOCAL_LEARNED);
  assert.equal(pruned.length, MAX_LOCAL_LEARNED);
  assert.equal(pruned[0].key, `k${MAX_LOCAL_LEARNED + 14}`);
});
