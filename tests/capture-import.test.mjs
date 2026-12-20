import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyCaptureArt, decodeFixtureQuantity, DIGITS, buildCaptureDraft,
  detectOfficialCaptureSlots, normalizeGlyph, compareQuantityGlyph, extractQuantityMask, readCaptureQuantity,
  readTopRightQuantity, isValidCaptureQuantity, nextMissingCaptureQuantity } from "../static/js/views/decks/capture-rules.js";
const refs=JSON.parse(fs.readFileSync(new URL("../static/data/capture_pilot_refs.json",import.meta.url))).references;
const reference=(region,code)=>refs.find(r=>r.region===region&&r.code===code);
test("synthetic visual matching distinguishes printing ambiguity and region",()=>{
  for(const code of ["hBP02-077","hBP01-108"]){
    const ref=reference("en",code);
    const result=classifyCaptureArt(ref.rgb,refs,"en","main");
    assert.equal(result.status,"ambiguous-print");
    assert.equal(result.candidates.length,2);
  }
  const nodoka=refs.find(r=>r.region==="en"&&r.code==="hSD01-016");
  assert.equal(classifyCaptureArt(nodoka.rgb,refs,"en","main").status,"suggestion");
  for(const ref of refs.filter(r=>r.region==="jp")){
    const result=classifyCaptureArt(ref.rgb,refs,"jp",ref.zone);
    assert.equal(result.status,"no-equivalence");
    assert(result.candidates.every(c=>c.productId===null));
  }
  assert.equal(classifyCaptureArt(Array.from({length:36},()=>[0,0,0]),refs,"en","main").status,"unknown");
});
test("quantity is decoded independently and uncertain glyphs abstain",()=>{
  for(const n of [1,3,4,14,20,99]){
    const bits=[...String(n).padStart(2,"0")].flatMap(d=>[...DIGITS[Number(d)]].map(Number));
    assert.equal(decodeFixtureQuantity(bits),n);
  }
  assert.equal(decodeFixtureQuantity(Array(30).fill(0)),null);
  const one=normalizeGlyph([[0,1,0],[0,1,0],[0,1,0],[0,1,0],[0,1,0]]);
  const two=normalizeGlyph([[1,1,1],[0,0,1],[1,1,1]]);
  assert.equal(compareQuantityGlyph(one,[{quantity:1,descriptor:one},{quantity:2,descriptor:two}]).quantity,1);
  assert.equal(compareQuantityGlyph(one,[{quantity:1,descriptor:one},{quantity:2,descriptor:one}]),null);
});
test("review blocks unconfirmed identity, ambiguous JP, mismatching code and wrong zone",()=>{
  const card={productId:657684,cardType:"Support",cardNumber:"hBP02-077",itemCategory:"card"};
  const row={region:"en",zone:"main",quantity:4,confirmed:true,card,code:"hBP02-077"};
  assert.throws(()=>buildCaptureDraft([{...row,confirmed:false}]));
  assert.throws(()=>buildCaptureDraft([{...row,region:"jp"}]));
  assert.throws(()=>buildCaptureDraft([{...row,code:"hSD01-016"}]));
  assert.throws(()=>buildCaptureDraft([{...row,zone:"cheer"}]));
  assert.throws(()=>buildCaptureDraft([{...row,quantity:0}]));
  const draft=buildCaptureDraft([row,{...row,quantity:2},{excluded:true}]);
  assert.equal(draft.cards.length,1);
  assert.equal(draft.cards[0].quantity,6);
  assert.equal(draft.oshiCard,null);
});
test("unknown screenshot geometry fails closed",()=>{
  assert.deepEqual(detectOfficialCaptureSlots({width:120,height:120,data:new Uint8ClampedArray(120*120*4).fill(255)}),[]);
});

test("short pale stripe inside Oshi keeps the three zones detectable",()=>{
  const width=600,height=436;
  const image={width,height,data:new Uint8ClampedArray(width*height*4).fill(255)};
  function paint(x,y,w,h,color){
    for(let iy=y;iy<y+h;iy++)for(let ix=x;ix<x+w;ix++){
      image.data.set(color,(iy*width+ix)*4);
    }
  }
  const card=[100,130,150,255],navy=[15,25,65,255],white=[255,255,255,255];
  paint(0,138,width,3,navy);
  paint(0,323,width,3,navy);
  paint(12,48,60,85,card);
  paint(12,145,60,85,card);
  paint(77,145,60,85,card);
  paint(12,332,60,85,card);
  paint(12,70,60,4,white);
  paint(12,98,60,1,white);
  assert.deepEqual(detectOfficialCaptureSlots(image).map(({zone,x,y,w,h})=>[zone,x,y,w,h]),[
    ["oshi",12,48,60,85],["main",12,145,60,85],["main",77,145,60,85],["cheer",12,332,60,85]
  ]);
  paint(12,70,60,38,white);
  assert.deepEqual(detectOfficialCaptureSlots(image),[]);
});

test("an unread shifted badge is recovered only from consistent black borders",()=>{
  const width=130,height=200;
  const image={width,height,data:new Uint8ClampedArray(width*height*4).fill(255)};
  const rect={x:10,y:20,w:100,h:160};
  const paint=(x,y,w,h,value)=>{
    for(let iy=y;iy<y+h;iy++)for(let ix=x;ix<x+w;ix++){
      image.data.set([value,value,value,255],(iy*width+ix)*4);
    }
  };
  const descriptor=normalizeGlyph(Array.from({length:15},()=>[1,1,1]));
  const templates=[{quantity:1,descriptor}];
  paint(80,132,30,24,0);
  paint(92,136,3,15,255);
  assert.equal(extractQuantityMask(image,rect),null);
  assert.equal(readCaptureQuantity(image,rect,templates)?.quantity,1);
  assert.equal(readCaptureQuantity(image,rect,[...templates,{quantity:7,descriptor}]),null);
  // A stray dark edge of the next card does not define the badge bottom.
  paint(70,172,40,4,0);
  assert.equal(readCaptureQuantity(image,rect,templates)?.quantity,1);
  // Two horizontal stripes without continuous side borders are insufficient.
  paint(80,136,30,15,255);
  assert.equal(readCaptureQuantity(image,rect,templates),null);
});

test("second color criterion distinguishes identical light hashes but leaves near-ties unresolved",()=>{
  const first=reference("en","hSD01-016");
  const shifted={...first,artKey:"different mock",productId:123,rgb:first.rgb.map(px=>px.map(v=>v-20))};
  const result=classifyCaptureArt(first.rgb,[first,shifted],"en","main");
  assert.equal(result.status,"suggestion");
  assert.equal(result.candidates[0].productId,first.productId);
  const tie={...shifted,rgb:first.rgb.map(px=>px.map(v=>v-2))};
  assert.equal(classifyCaptureArt(first.rgb,[first,tie],"en","main").status,"ambiguous-art");
});

test("manual review finds the next unresolved quantity, skips exclusions and wraps",()=>{
  const rows=[
    {id:1,quantity:1},{id:11,quantity:null},{id:16,quantity:null},
    {id:17,quantity:null},{id:18,quantity:null,excluded:true}
  ];
  assert.equal(nextMissingCaptureQuantity(rows)?.id,11);
  rows[1].quantity=2;
  assert.equal(nextMissingCaptureQuantity(rows,11)?.id,16);
  rows[2].quantity=1;
  assert.equal(nextMissingCaptureQuantity(rows,16)?.id,17);
  assert.equal(nextMissingCaptureQuantity(rows,17)?.id,17);
  rows[3].quantity=20;
  assert.equal(nextMissingCaptureQuantity(rows,17),null);
  assert.deepEqual([2,1,20,0,2.5,100,null].map(isValidCaptureQuantity),[true,true,true,false,false,false,false]);
});
test("ambiguous artificial glyph abstains instead of choosing 2 or 3",()=>{
  const ambiguous=[...DIGITS[0]+"111001111000111"].map(Number);
  assert.equal(decodeFixtureQuantity(ambiguous),null);
});
function paintRect(data,width,x0,y0,w,h,[r,g,b]){
  for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){
    const i=(y*width+x)*4;
    data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=255;
  }
}
test("Pass 2 fallback detects card grids on dark/blue backgrounds without dividers",()=>{
  const width=600,height=420,data=new Uint8ClampedArray(width*height*4);
  paintRect(data,width,0,0,width,height,[40,88,120]);
  for(const y of [20,160,290])for(const x of [20,120,220,320,420]){
    paintRect(data,width,x,y,80,115,[230,220,190]);
  }
  const slots=detectOfficialCaptureSlots({width,height,data});
  assert.equal(slots.length,15);
  assert(slots.every(s=>s.zone==="main"));
});
test("Pass 2 fallback detects low-resolution (~500px wide) light-background grids and rejects posters",()=>{
  const width=500,height=520,data=new Uint8ClampedArray(width*height*4);
  paintRect(data,width,0,0,width,height,[248,248,248]);
  for(const y of [25,190,355])for(const x of [20,112,204,296,388]){
    paintRect(data,width,x,y,86,128,[120,160,210]);
  }
  assert.equal(detectOfficialCaptureSlots({width,height,data}).length,15);

  // Poster-like single large card + wide header banner must fail closed.
  const pw=960,ph=540,pdata=new Uint8ClampedArray(pw*ph*4);
  paintRect(pdata,pw,0,0,pw,ph,[248,248,248]);
  paintRect(pdata,pw,60,40,840,70,[40,70,120]);
  paintRect(pdata,pw,80,140,220,340,[140,100,180]);
  assert.deepEqual(detectOfficialCaptureSlots({width:pw,height:ph,data:pdata}),[]);
});
function drawPixelPattern(data,width,ox,oy,rows,scale=2,[r,g,b]=[255,255,255]){
  for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++){
    if(rows[y][x]==="1")paintRect(data,width,ox+x*scale,oy+y*scale,scale,scale,[r,g,b]);
  }
}
test("top-right xN reader extracts x4, x8, x20 on dark background and abstains on ambiguity",()=>{
  const mkTemplate=q=>{
    const rows=String(q).split("").map(d=>DIGITS[Number(d)]);
    const mask=[];
    for(let y=0;y<5;y++){
      const line=[];
      for(let d=0;d<rows.length;d++){
        if(d>0)line.push(0);
        for(let x=0;x<3;x++)line.push(Number(rows[d][y*3+x]));
      }
      mask.push(line);
    }
    return {quantity:q,descriptor:normalizeGlyph(mask)};
  };
  const templates=[1,4,8,20].map(mkTemplate);
  const xGlyph=["101","010","010","010","101"];
  const mkCard=numStr=>{
    const width=140,height=200,data=new Uint8ClampedArray(width*height*4);
    paintRect(data,width,0,0,width,height,[180,180,180]);
    // Dark top-right badge backing
    paintRect(data,width,72,6,64,34,[20,25,35]);
    drawPixelPattern(data,width,80,16,xGlyph,2);
    let cx=90;
    for(const ch of numStr){
      const d=DIGITS[Number(ch)];
      const rows=[d.slice(0,3),d.slice(3,6),d.slice(6,9),d.slice(9,12),d.slice(12,15)];
      drawPixelPattern(data,width,cx,16,rows,2);
      cx+=8;
    }
    return {width,height,data};
  };
  const rect={x:0,y:0,w:140,h:200};
  assert.equal(readTopRightQuantity(mkCard("4"),rect,templates)?.quantity,4);
  assert.equal(readTopRightQuantity(mkCard("8"),rect,templates)?.quantity,8);
  assert.equal(readTopRightQuantity(mkCard("20"),rect,templates)?.quantity,20);
  // Ambiguous duplicate descriptor must abstain (return null)
  const dupTemplates=[...templates,{quantity:9,descriptor:templates.find(t=>t.quantity===8).descriptor}];
  assert.equal(readTopRightQuantity(mkCard("8"),rect,dupTemplates),null);
  // Plain card without dark top-right badge must abstain
  const plain={width:140,height:200,data:new Uint8ClampedArray(140*200*4).fill(220)};
  assert.equal(readTopRightQuantity(plain,rect,templates),null);
});
