import test from "node:test";
import assert from "node:assert/strict";
import { filterMyDecks } from "../static/js/views/decks/gallery-rules.js";
import { filterAndSortDeckPresets, hasActivePresetFilters } from "../static/js/views/decks/presets-rules.js";

test("Mis Mazos searches deck name and Oshi without changing the original list", () => {
  const decks = [{ name: "Mío", oshiName: "Gigi Murin" }, { name: "Verde", oshiName: "Kazama Iroha" }];
  assert.deepEqual(filterMyDecks(decks, " mio "), [decks[0]]);
  assert.deepEqual(filterMyDecks(decks, "IROHA"), [decks[1]]);
  assert.deepEqual(filterMyDecks(decks, "none"), []);
  assert.deepEqual(filterMyDecks(decks, ""), decks);
  assert.equal(decks.length, 2);
});

test("Trial filters preserve multi-color, inclusive price, custom ranges and sort semantics", () => {
  const presets = [
    {name:"Trial",oshiName:"Iroha",colors:["Green"],tier:"Trial",presetType:"trial",estimatedCostUsd:50},
    {name:"Dual",oshiName:"Miko",colors:["Red","Green"],tier:"A",presetType:"recommended",estimatedCostUsd:120},
    {name:"Blue",oshiName:"Kronii",colors:["Blue"],tier:"S",presetType:"recommended",estimatedCostUsd:250}
  ];
  assert.deepEqual(filterAndSortDeckPresets(presets,{color:"Green",sort:"price_asc"}).map(p=>p.name),["Trial","Dual"]);
  assert.deepEqual(filterAndSortDeckPresets(presets,{priceRange:"50_120"}).map(p=>p.name),["Dual","Trial"]);
  assert.deepEqual(filterAndSortDeckPresets(presets,{minPrice:"120",maxPrice:"250",sort:"price_desc"}).map(p=>p.name),["Blue","Dual"]);
  assert.deepEqual(filterAndSortDeckPresets(presets,{q:"iroha",presetType:"trial"}).map(p=>p.name),["Trial"]);
  assert.equal(hasActivePresetFilters({}),false);
  assert.equal(hasActivePresetFilters({sort:"price_desc"}),true);
});
