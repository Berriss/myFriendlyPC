import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { captureReviewReason, captureReviewGroups, nextPendingCaptureRow, captureAutomaticIdentity,
  captureDeckLogPrinting, applyCapturePrinting, applyCaptureBatch, undoCaptureBatch } from "../static/js/views/decks/capture-review-rules.js";
const index = JSON.parse(fs.readFileSync(new URL("../static/data/decklog_en_index.json", import.meta.url)));
const catalog = JSON.parse(fs.readFileSync(new URL("../static/data/cards_cleaned.json", import.meta.url)));
const card = catalog.find(c => c.productId === 645755);
const row = overrides => ({region:"en", zone:"main", quantity:4, code:"", card:null, choices:[],
  confirmed:false, excluded:false, artMatch:{confidence:"high", candidates:[{cardNumber:"hBP01-094",suggestedZone:"main"}]}, ...overrides});

test("acceptance confirms only complete valid rows and requires JP equivalence", () => {
  const a=row(),b=row({quantity:null}),c=row({zone:"cheer"}),d=row({region:"jp"});
  for(const r of [a,b,c,d]) applyCapturePrinting(r,card,[card],[r]);
  assert.equal(a.confirmed,true);
  assert.equal(b.confirmed,false);
  assert.match(captureReviewReason(b,[b]),/cantidad/);
  assert.match(captureReviewReason(c,[c]),/sección/);
  assert.match(captureReviewReason(d,[d]),/equivalencia/);
  assert.deepEqual(captureReviewGroups([a,b,{...c,excluded:true}]),{pending:[b],ready:[a],excluded:[{...c,excluded:true}]});
});

test("identity-only high candidates do not confirm ambiguous Kronii variants; verified consensus uses Deck Log", () => {
  for(const mode of [false,true]) assert.equal(captureDeckLogPrinting("hBP01-094","main",index,catalog,mode).card,undefined);
  assert.equal(captureDeckLogPrinting("hBP01-010","main",index,catalog,false).card,undefined);
  assert.equal(captureDeckLogPrinting("hBP01-010","main",index,catalog,true).card.productId,645594);
  assert.equal(captureDeckLogPrinting("hBP01-028","main",index,catalog,false).card.productId,645630);
  const absent = catalog.filter(c=>c.productId!==645594);
  assert.equal(captureDeckLogPrinting("hBP01-010","main",index,absent,true).card,undefined);
  for(const override of [{manualIdentity:true},{excluded:true},{region:"jp"},{card},{zone:"oshi"},{artMatch:{confidence:"medium"}}]){
    assert.equal(captureAutomaticIdentity(row(override)),null);
  }
});

test("Iroha changes SR to R directly, preserving quantity and validating section", () => {
  const choices = catalog.filter(c => c.cardNumber === "hBP06-026");
  const sr = choices.find(c => c.rarity === "SR"), rare = choices.find(c => c.rarity === "R");
  const a = row({quantity:2, code:"hBP06-026"});
  applyCapturePrinting(a,sr,choices,[a]);
  assert.equal(a.confirmed,true);
  assert.equal(a.card.productId,699320);
  applyCapturePrinting(a,rare,choices,[a]);
  assert.equal(a.card.productId,699319);
  assert.equal(a.quantity,2);
  assert.equal(a.confirmed,true);
  a.quantity=null;
  applyCapturePrinting(a,sr,choices,[a]);
  assert.equal(a.confirmed,false);
  assert.match(captureReviewReason(a,[a]),/cantidad/);
});

test("next pending follows capture order, wraps, and skips ready and excluded rows", () => {
  const first = row({id:10}), ready = row({id:2}), excluded = row({id:30,excluded:true}), last = row({id:4});
  const rows = [first,ready,excluded,last];
  applyCapturePrinting(ready,card,[card],rows);
  assert.equal(nextPendingCaptureRow(rows,first.id),last);
  assert.equal(nextPendingCaptureRow(rows,last.id),first);
  assert.equal(nextPendingCaptureRow(rows,ready.id),last);
  assert.equal(nextPendingCaptureRow(rows,excluded.id),last);
  applyCapturePrinting(first,card,[card],rows);
  assert.equal(nextPendingCaptureRow(rows,last.id),last);
  applyCapturePrinting(last,card,[card],rows);
  assert.equal(nextPendingCaptureRow(rows,last.id),null);
  assert.deepEqual(rows.map(r=>r.id),[10,2,30,4]);
});

test("batch leaves incomplete rows pending and undo protects edits made afterwards",()=>{
  const a=row(),b=row({quantity:null}),c=row({excluded:true});
  const batch=applyCaptureBatch([{row:a,card,choices:[card]},{row:b,card,choices:[card]}],[a,b,c]);
  assert.equal(a.confirmed,true);
  assert.equal(b.confirmed,false);
  assert.equal(c.card,null);
  a.quantity=2;a.editVersion++;
  assert.equal(undoCaptureBatch(batch,[a,b,c]),1);
  assert.equal(a.card,card);
  assert.equal(a.quantity,2);
  assert.equal(b.card,null);
  assert.equal(b.quantity,null);
});
