import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';
import {listeningExplanationMax,parseListeningExplanationReview,type ListeningExplanationBatch} from '../services/listeningExplanationReview';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

export function ListeningExplanationReview({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [batch,setBatch]=useState<ListeningExplanationBatch|null>(null),[checked,setChecked]=useState<ReadingPatchCheck[]>([]),[applied,setApplied]=useState<ReadingPatchCheck[]|null>(null);
 const [confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef(false);
 async function execute(run:()=>Promise<void>){
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{await run()}catch(e){setError(e instanceof Error?e.message:'Listening explanation review did not complete.')}
  finally{pending.current=false;setBusy(false)}
 }
 const setFile=(file?:File)=>{
  if(pending.current)return;
  setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);setError('');
  if(file)void execute(async()=>{if(file.size>listeningExplanationMax)throw Error('Split this Listening explanation file.');setBatch(parseListeningExplanationReview(await file.text()));});
 };
 return <details>
  <summary>{tr("Add or correct reviewed Listening explanations")}</summary>
  <p>{tr("Adds plain-text explanations to empty fields or replaces existing explanations with a verified old HTML hash. The exact saved answer, part, question layout, answer control and transcript must still match. Nothing in the test or marking is rewritten.")}</p>
  <label>{tr("Listening explanation review JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';setFile(file)}}/></label>
  {busy&&<p role="status">{tr("Checking Listening explanations…")}</p>}
  {error&&<p role="alert">{error}</p>}
  {batch&&<>
   <details><summary>{tr("Read ")}{batch.items.length}{tr(" exact explanations")}</summary><ol>{batch.items.map(i=><li key={i.testId+'/'+i.questionNumber}><strong>{i.testId} / {i.sectionId} / Q{i.questionNumber}</strong><p>{tr("Verified current answer: ")}{i.expectedAnswer}</p><p>{i.explanationText}</p><small>{i.evidence}</small></li>)}</ol></details>
   {!applied&&<button className="studio-secondary" type="button" disabled={busy} onClick={()=>void execute(async()=>{
    setChecked([]);setConfirmed(false);
    const {reviewListeningExplanations}=await import('../services/listeningExplanationReviewClient');
    setChecked(await reviewListeningExplanations(batch));
   })}>{tr("Dry run Listening explanations")}</button>}
   {!!checked.length&&checked.every(r=>r.ready)&&!applied&&<>
    <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed these exact explanations.")}</label>
    <button className="studio-primary" type="button" disabled={busy||!confirmed} onClick={()=>void execute(async()=>{
     const {reviewListeningExplanations}=await import('../services/listeningExplanationReviewClient');
     const result=await reviewListeningExplanations(batch,checked.map(r=>r.testId));setApplied(result);setConfirmed(false);
     if(result.some(r=>r.ready))await onApplied?.();
    })}>{tr("Apply reviewed Listening explanations")}</button>
   </>}
   {(applied||checked).length>0&&<div role="status">
    {applied&&<p>{applied.filter(r=>r.ready).reduce((n,r)=>n+r.editCount,0)}{tr(" explanations saved. Failed tests were not changed.")}</p>}
    <ul>{(applied||checked).map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul>
   </div>}
  </>}
 </details>;
}
