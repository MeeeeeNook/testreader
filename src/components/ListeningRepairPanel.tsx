import {ListeningStructuralMapsPanel} from './ListeningStructuralMapsPanel';
import {SkydiveListeningQa} from './SkydiveListeningQa';
import {AdminListeningAudioAssignments} from './AdminListeningAudioAssignments';
import {useRef,useState} from 'react';
import {Cam16ListeningRestore} from './Cam16ListeningRestore';
import {ListeningExplanationReview} from './ListeningExplanationReview';
import {listeningRepairMax,parseListeningRepair,type ListeningBatch} from '../services/listeningRepair';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

export function ListeningRepairPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const [batch,setBatch]=useState<ListeningBatch|null>(null),[checked,setChecked]=useState<ReadingPatchCheck[]>([]);
 const [applied,setApplied]=useState<ReadingPatchCheck[]|null>(null),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 const pending=useRef(false);
 async function execute(action:()=>Promise<void>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'Listening repair did not complete.');}
  finally{pending.current=false;setBusy(false);}
 }
 return <><details className="studio-panel">
   <summary>Apply reviewed Listening repairs</summary>
   <p>Dry run checks this file against the current tests and writes nothing. Only the reviewed answer keys, short wording edits, and exact private transcript moves are supported. Audio, images, and answer controls are not changed by JSON reviews.</p>
   <Cam16ListeningRestore onApplied={onApplied}/>
   <ListeningExplanationReview onApplied={onApplied}/>
   <label>Listening review JSON <input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
    const file=event.currentTarget.files?.[0];event.currentTarget.value='';
    if(pending.current)return;
    setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
    if(file)void execute(async()=>{if(file.size>listeningRepairMax)throw Error('Split this oversized review file by test.');setBatch(parseListeningRepair(await file.text()));});
   }}/></label>
   {busy&&<p role="status">Checking Listening review…</p>}
   {error&&<p role="alert">{error}</p>}
   {batch&&<>
     <details><summary>Review {batch.edits.length} field changes</summary><ol>{batch.edits.map((e,i)=><li key={i}>
      <strong>{e.testId} / {e.sectionId}{e.questionNumber?' / Q'+e.questionNumber:''} / {e.field==='passageHtml'?'private transcript':e.field}</strong>
      <p>{e.evidence}</p>
      {e.field==='answer'?<p><code>{e.before||'(empty)'}</code> → <code>{e.after}</code></p>:<details><summary>Show exact before and after</summary><pre style={{whiteSpace:'pre-wrap'}}>{e.before||'(empty)'}</pre><pre style={{whiteSpace:'pre-wrap'}}>{e.after||'(empty)'}</pre></details>}
     </li>)}</ol></details>
     {!applied&&<button className="studio-secondary" type="button" disabled={busy} onClick={()=>void execute(async()=>{
      setChecked([]);setConfirmed(false);
      const {reviewListeningRepair}=await import('../services/listeningRepairClient');setChecked(await reviewListeningRepair(batch));
     })}>Dry run Listening changes</button>}
     {!!checked.length&&checked.every(r=>r.ready)&&!applied&&<>
      <label><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed these exact Listening changes.</label>
      <button className="studio-primary" type="button" disabled={busy||!confirmed} onClick={()=>void execute(async()=>{
       const {reviewListeningRepair}=await import('../services/listeningRepairClient');
       const result=await reviewListeningRepair(batch,checked.map(r=>r.testId));setApplied(result);setConfirmed(false);
       if(result.some(r=>r.ready))await onApplied?.();
      })}>Apply reviewed Listening changes</button>
     </>}
     {(applied||checked).length>0&&<div role="status">
      {applied&&<p>{applied.filter(r=>r.ready).length} of {applied.length} tests updated. Failed tests were not changed.</p>}
      <ul>{(applied||checked).map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul>
     </div>}
   </>}
 </details><AdminListeningAudioAssignments onApplied={onApplied}/><ListeningStructuralMapsPanel onApplied={onApplied}/><SkydiveListeningQa onApplied={onApplied}/></>;
}
