import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';
import {DIAGRAM_BATCH_MAX_BYTES,parseDiagramBatch,prepareDiagramBatch,type DiagramBatchSkill,type PreparedDiagramBatchItem} from '../services/readingDiagramBatch';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

export function AdminDiagramBatchPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [skill,setSkill]=useState<DiagramBatchSkill>('reading');
 const [items,setItems]=useState<PreparedDiagramBatchItem[]>([]),[checked,setChecked]=useState<ReadingPatchCheck[]>([]),[written,setWritten]=useState<ReadingPatchCheck[]>([]);
 const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef(false);
 const run=async(action:()=>Promise<void>)=>{
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'Reading diagram action failed.');}
  finally{pending.current=false;setBusy(false);}
 };
 const reset=()=>{setItems([]);setChecked([]);setWritten([]);setConfirmed(false);setError('');};
 const skillLabel=skill==='listening'?'Listening':'Reading';
 return <details className="studio-panel">
  <summary>{tr("Replace reviewed Reading or Listening diagrams in batch")}</summary>
  <p>{tr("Choose a reviewed diagram JSON with up to 10 PNGs (45 KiB each). Dry run checks the exact live notice and test version. It does not save anything.")}</p>
  <label className="studio-field">{tr("Diagram skill")}<select value={skill} disabled={busy} onChange={e=>{setSkill(e.target.value as DiagramBatchSkill);reset();}}>
    <option value="reading">{tr("Reading")}</option><option value="listening">{tr("Listening")}</option>
   </select>
  </label>
  <label className="studio-field">{skillLabel}{tr(" diagram review JSON")}<input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
    const file=event.currentTarget.files?.[0];event.currentTarget.value='';
    reset();
    if(file)void run(async()=>{
     if(file.size>DIAGRAM_BATCH_MAX_BYTES)throw Error('Choose JSON no larger than 3 MiB.');
     setItems(await prepareDiagramBatch(parseDiagramBatch(await file.text(),skill)));
    });
   }}/>
  </label>
  {error&&<p role="alert">{error}</p>}
  {busy&&<p role="status">{tr("Checking diagrams…")}</p>}
  {!!items.length&&<>
   <details><summary>{tr("Review ")}{items.length}{tr(" replacements and source notes")}</summary>
    <ol>{items.map(row=><li key={row.testId+':'+row.sectionId+':'+row.filename}>
     <strong>{row.testId} / {row.sectionId}</strong><br/>{tr("Before: ")}<code>Diagram not cached ({row.filename}).</code><br/>{tr("After: ")}<img src={row.src} alt={row.alt} loading="lazy" style={{maxWidth:240,maxHeight:165,display:'block'}}/>
     {row.alt}<br/>{tr("Evidence: ")}{row.evidence}
    </li>)}</ol>
   </details>
   <button type="button" className="studio-secondary" disabled={busy||!!written.length} onClick={()=>void run(async()=>{
    setChecked([]);setConfirmed(false);
    const {previewReviewedDiagrams}=await import('../services/readingPatchClient');
    setChecked(await previewReviewedDiagrams(items,skill));
   })}>{tr("Dry run diagrams")}</button>
   {!!checked.length&&!written.length&&<ul>{checked.map(row=><li key={row.testId}>{row.title} ({row.editCount}): {row.message}</li>)}</ul>}
   {!!checked.length&&!written.length&&checked.every(row=>row.ready)&&<>
    <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed these diagrams and want to replace these exact live notices.")}</label>
    <button type="button" className="studio-primary" disabled={busy||!confirmed} onClick={()=>void run(async()=>{
     const {applyReviewedDiagrams}=await import('../services/readingPatchClient');
     const result=await applyReviewedDiagrams(items,skill,checked.map(row=>row.testId));setWritten(result);setConfirmed(false);
     if(result.some(row=>row.ready))await onApplied?.();
    })}>{tr("Apply reviewed diagrams")}</button>
   </>}
   {!!written.length&&<div role="status"><p>{written.reduce((n,row)=>n+(row.ready?row.editCount:0),0)}{tr(" of ")}{items.length}{tr(" diagrams replaced. Each test was checked again at save.")}</p><ul>{written.map(row=><li key={row.testId}>{row.title}: {row.message}</li>)}</ul></div>}
  </>}
 </details>;
}
