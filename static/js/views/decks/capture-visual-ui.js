import { escapeHtml } from "../../core/formatters.js";
import { detectOfficialCaptureSlots } from "./capture-rules.js";
import {
  proposedArtRect,
  describeVisualCrop,
  compareVisualCandidates,
  VISUAL_LIMITS,
  validateVisualImageFile,
} from "./capture-visual-rules.js";

const $=id=>document.getElementById(id);
const MAX_REFERENCES=8;
let referenceCanvas=null;
let referenceSourceId=null;
let referenceSlots=[];
let references=[];
let queryRows=[];
let query=null;
let queryId=null;
let queryRect=null;
let operation=0;
let getQueryRow=null;

// Digest is an in-memory same-file guard only. It is never displayed, saved or transmitted.
export async function captureSourceId(file){
  const digest=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}

function setStatus(message){$("capture-visual-status").textContent=message;}
function options(rows){
  return '<option value="">Elige recorte</option>'+rows.map(row=>
    `<option value="${row.id}">${escapeHtml(row.zone)} · Recorte ${row.id}</option>`).join("");
}
function renderCanvas(target,source,rect){
  if(!source){target.width=target.height=1;return;}
  const scale=Math.min(1,720/source.width);
  target.width=Math.round(source.width*scale);target.height=Math.round(source.height*scale);
  const ctx=target.getContext("2d");
  ctx.drawImage(source,0,0,target.width,target.height);
  if(rect){
    ctx.strokeStyle="#fbbf24";ctx.lineWidth=3;
    ctx.strokeRect(rect.x*scale,rect.y*scale,rect.w*scale,rect.h*scale);
  }
}
function selectedReference(){
  return referenceSlots.find(row=>row.id===Number($("capture-ref-row").value));
}
function renderReferenceList(){
  $("capture-ref-list").textContent=references.length
    ? references.map(ref=>`${ref.label} (${ref.region.toUpperCase()}, recorte ${ref.row})`).join(" · ")
    : "Sin referencias manuales.";
  $("capture-ref-count").textContent=`${references.length}/${MAX_REFERENCES} referencias en memoria`;
}
function updateButtons(){
  const opted=$("capture-visual-enabled").checked;
  $("capture-ref-add").disabled=!opted||!referenceCanvas||!selectedReference()||
    !$("capture-ref-art-only").checked||!$("capture-ref-label").value.trim()||references.length>=MAX_REFERENCES;
  $("capture-visual-compare-btn").disabled=!opted||!query||!queryId||!queryRect||
    !$("capture-query-art-only").checked||!references.some(ref=>ref.sourceId!==queryId);
}
function clearQuery(){
  queryRect=null;
  $("capture-query-art-only").checked=false;
  renderCanvas($("capture-query-art"),$("capture-visual-enabled").checked?query:null,null);
  $("capture-visual-result").replaceChildren();
  delete $("capture-visual-result").dataset.status;
  updateButtons();
}
export function updateRealCaptureQuery(source,sourceId,rows,getRow){
  getQueryRow=getRow;
  const changed=queryId!==sourceId||query!==source;
  query=source;queryId=sourceId;
  queryRows=rows.filter(row=>row.rect);
  const previous=$("capture-query-row").value;
  $("capture-query-row").innerHTML=options(queryRows);
  if(!changed&&queryRows.some(row=>String(row.id)===previous))$("capture-query-row").value=previous;
  else clearQuery();
  updateButtons();
}
function resetVisualState(){
  ++operation;
  referenceCanvas=null;referenceSourceId=null;referenceSlots=[];references=[];
  $("capture-ref-file").value="";$("capture-ref-row").innerHTML=options([]);
  $("capture-ref-region").value="en";$("capture-ref-label").value="";
  $("capture-ref-art-only").checked=false;renderCanvas($("capture-ref-preview"),null);
  $("capture-query-row").value="";
  renderReferenceList();clearQuery();setStatus("");
}
export function resetRealCaptureComparison(){
  $("capture-visual-enabled").checked=false;
  $("capture-visual-panel").classList.add("hidden");
  resetVisualState();
  query=null;queryId=null;queryRows=[];queryRect=null;
  $("capture-query-row").innerHTML=options([]);
  renderCanvas($("capture-query-art"),null);
  updateButtons();
}

export function bindRealCaptureComparison(){
  $("capture-visual-enabled").addEventListener("change",event=>{
    $("capture-visual-panel").classList.toggle("hidden",!event.target.checked);
    if(!event.target.checked)resetVisualState();
    else {renderReferenceList();renderCanvas($("capture-query-art"),query,null);updateButtons();}
  });
  $("capture-ref-file").addEventListener("change",async event=>{
    const file=event.target.files?.[0];const token=++operation;
    referenceCanvas=null;referenceSourceId=null;referenceSlots=[];
    $("capture-ref-row").innerHTML=options([]);$("capture-ref-art-only").checked=false;
    $("capture-ref-label").value="";renderCanvas($("capture-ref-preview"),null);updateButtons();
    if(!file)return;
    const check=validateVisualImageFile(file);
    if(!check.ok){setStatus(check.message);return;}
    try{
      const id=await captureSourceId(file);
      const bitmap=await createImageBitmap(file);
      if(token!==operation){bitmap.close();return;}
      if(bitmap.width>6000||bitmap.height>6000||bitmap.width*bitmap.height>16000000){
        bitmap.close();throw Error("La captura supera el tamaño admitido.");
      }
      referenceCanvas=document.createElement("canvas");
      referenceCanvas.width=bitmap.width;referenceCanvas.height=bitmap.height;
      const ctx=referenceCanvas.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(bitmap,0,0);bitmap.close();
      referenceSourceId=id;
      referenceSlots=detectOfficialCaptureSlots(ctx.getImageData(0,0,referenceCanvas.width,referenceCanvas.height))
        .map((rect,index)=>({id:index+1,zone:rect.zone,rect}));
      $("capture-ref-row").innerHTML=options(referenceSlots);
      renderCanvas($("capture-ref-preview"),referenceCanvas);
      setStatus(referenceSlots.length?`${referenceSlots.length} recortes en la referencia. Selecciona uno y etiqueta manualmente.`:"No se reconoció la cuadrícula de referencia.");
    }catch(err){if(token===operation)setStatus(err.message);}
    finally{if(token===operation)updateButtons();}
  });
  $("capture-ref-row").addEventListener("change",()=>{
    const row=selectedReference();
    $("capture-ref-art-only").checked=false;$("capture-ref-label").value="";
    renderCanvas($("capture-ref-preview"),referenceCanvas,row?proposedArtRect(row.rect):null);
    updateButtons();
  });
  $("capture-ref-label").addEventListener("input",updateButtons);
  $("capture-ref-art-only").addEventListener("change",updateButtons);
  $("capture-ref-add").addEventListener("click",()=>{
    const row=selectedReference(),label=$("capture-ref-label").value.trim();
    if($("capture-ref-add").disabled||!row||!label)return;
    if(references.some(ref=>ref.sourceId===referenceSourceId&&ref.row===row.id)){
      setStatus("Ese recorte ya está etiquetado. No se duplica.");return;
    }
    references.push({sourceId:referenceSourceId,row:row.id,zone:row.zone,region:$("capture-ref-region").value,
      label,descriptor:describeVisualCrop(referenceCanvas,proposedArtRect(row.rect))});
    $("capture-ref-art-only").checked=false;$("capture-ref-label").value="";
    $("capture-visual-result").replaceChildren();delete $("capture-visual-result").dataset.status;
    renderReferenceList();updateButtons();setStatus("Referencia añadida en memoria. No se ha elegido ninguna impresión.");
  });
  $("capture-ref-clear").addEventListener("click",()=>{resetVisualState();});
  $("capture-query-row").addEventListener("change",()=>{
    const row=getQueryRow?.(Number($("capture-query-row").value));
    queryRect=row?.rect?proposedArtRect(row.rect):null;
    $("capture-query-art-only").checked=false;$("capture-visual-result").replaceChildren();delete $("capture-visual-result").dataset.status;
    renderCanvas($("capture-query-art"),query,queryRect);updateButtons();
    if(references.length&&!references.some(ref=>ref.sourceId!==queryId))setStatus("Elige una captura distinta de las referencias.");
  });
  $("capture-query-art-only").addEventListener("change",updateButtons);
  $("capture-visual-compare-btn").addEventListener("click",()=>{
    if($("capture-visual-compare-btn").disabled)return;
    const row=getQueryRow?.(Number($("capture-query-row").value));
    if (!row) return;
    const result=compareVisualCandidates(describeVisualCrop(query,queryRect),references,queryId,row.zone);
    const best=result.ranked[0];
    const text=result.status==="candidate"?`Posible identidad según etiqueta manual: ${best.label}`
      :result.status==="ambiguous"?"Coincidencia ambigua. Conserva la revisión manual."
      :result.status==="unknown"?"Sin coincidencia visual suficientemente fiable."
      :"No hay referencias de otra captura.";
    const output=$("capture-visual-result");
    output.dataset.status=result.status;
    output.innerHTML=`<strong>${escapeHtml(text)}</strong><p class="muted-text">Impresión, equivalencia de región y cantidad siguen sin verificar.</p>
      <ul>${result.ranked.map(ref=>`<li>${escapeHtml(ref.label)} (${ref.region.toUpperCase()}, recorte ${ref.referenceRow}) · Color ${ref.colorDistance.toFixed(3)} · Estructura ${ref.structure.toFixed(3)} · Distancia ${ref.score.toFixed(3)}</li>`).join("")}</ul>
      <p class="muted-text">Criterios fijos: color ≤ ${VISUAL_LIMITS.maxColorDistance}, estructura ≥ ${VISUAL_LIMITS.minStructure}, margen ≥ ${VISUAL_LIMITS.minScoreMargin}. Margen: ${result.margin===null||result.margin===undefined?"sin segundo candidato":result.margin.toFixed(3)}.</p>`;
    // No write to review rows or the draft occurs here.
  });
  resetRealCaptureComparison();
}
