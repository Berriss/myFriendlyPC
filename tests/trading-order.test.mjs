import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= {getItem:()=>null};
const { compareTradeOptions, tradeQuote, makeEditorItemFromCard } = await import("../static/js/views/trading/rules.js");

test("trade references preserve zero, foil and missing values",()=>{
  assert.equal(tradeQuote({marketPrice:0,foilMarketPrice:8}),0);
  assert.equal(tradeQuote({foilMarketPrice:8}),8);
  assert.equal(tradeQuote({}),null);
  const line=makeEditorItemFromCard({productId:7,foilMarketPrice:8,condition:"LP"});
  assert.deepEqual([line.unitMarketUsd,line.condition,line.unitCostUsd],[8,"LP",null]);
});

test("global trade sort breaks ties by code, name, then product, before page cuts",()=>{
  const cards=Array.from({length:51},(_,i)=>({productId:51-i,marketPrice:2,name:"A",cardNumber:"B"}));
  cards.push({productId:52,marketPrice:0},{productId:53,marketPrice:null},{productId:54,foilMarketPrice:9},
    {productId:55,marketPrice:2,cardNumber:"A",totalOwned:10},{productId:56,marketPrice:2,cardNumber:"B",name:"B"});
  for(const order of ["asc","desc","stock"]){
    const sorted=[...cards].sort((a,b)=>compareTradeOptions(a,b,order));
    assert.equal(sorted.at(-1).productId,53);
    assert.equal(sorted[0].productId,{asc:52,desc:54,stock:55}[order]);
    assert.deepEqual(sorted.filter(c=>c.marketPrice===2).map(c=>c.productId),[55,...Array.from({length:51},(_,i)=>i+1),56]);
  }
});
