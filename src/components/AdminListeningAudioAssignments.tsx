import {useUiLanguage as useUiLocale} from "../services/i18n";
import {ListeningClipUploadPanel} from './ListeningClipUploadPanel';
import {useEffect,useRef,useState} from 'react';
import {listeningAudioManifestLimit,parseListeningAudioManifest,type ListeningAudioManifest} from '../services/listeningAudioAssignments';
import type {reviewListeningAudioAssignments} from '../services/listeningAudioAssignmentsClient';
type Outcome=Awaited<ReturnType<typeof reviewListeningAudioAssignments>>;
export function AdminListeningAudioAssignments({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [manifest,load]=useState<ListeningAudioManifest|null>(null),[outcome,setOutcome]=useState<Outcome|null>(null),[applied,setApplied]=useState(false),[progress,setProgress]=useState('');
 const [busy,setBusy]=useState(false),[uploadBusy,setUploadBusy]=useState(false),[error,setError]=useState(''),[reviewed,setReviewed]=useState(false),[confirm,setConfirm]=useState(false);
 const controller=useRef<AbortController|null>(null),manifestVersion=useRef(0);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function run(action:(signal:AbortSignal)=>Promise<void>){
  if(controller.current||uploadBusy)return;
  const current=new AbortController();controller.current=current;setBusy(true);setError('');
  try{await action(current.signal);}catch(e){if(!current.signal.aborted)setError(e instanceof Error?e.message:'Audio review could not finish.');}
  finally{controller.current=null;setBusy(false);setProgress('');}
 }
 const ready=outcome?.results.filter(result=>result.ready).length||0;
 const track=(done:number,total:number)=>setProgress(done+' / '+total+' tests checked.');
 return <details className="studio-panel">
  <summary>{tr("Assign verified four-part Listening clips")}</summary>
  <p>{tr("Select a reviewed manifest for an original recording already shared across all four parts. The four replacement MP3s must already be uploaded. Keep the original recording; do not use this tool for missing or mismatched source recordings.")}</p>
  <label className="studio-field">{tr("Listening audio clip manifest JSON ")}<input type="file" accept=".json,application/json" disabled={busy||uploadBusy} onChange={e=>{
   if(controller.current||uploadBusy)return;
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';manifestVersion.current++;load(null);setApplied(false);setOutcome(null);setReviewed(false);setConfirm(false);setError('');
   if(file)void run(async signal=>{
    if(file.size>listeningAudioManifestLimit)throw Error('The review file is too large.');
    const found=parseListeningAudioManifest(await file.text());if(!signal.aborted)load(found);
   });
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {progress&&<p role="status">{progress}</p>}
  {manifest&&<><p>{manifest.tests.length}{tr(" tested source recordings listed.")}</p>
   <ListeningClipUploadPanel key={manifestVersion.current} manifest={manifest} disabled={busy||applied} onBusy={setUploadBusy} onUploaded={()=>{setOutcome(null);setReviewed(false);setConfirm(false);}}/>
   <details><summary>{tr("Review exact cuts, clips and evidence")}</summary><ol>{manifest.tests.map(row=><li key={row.testId}>
    <strong>{row.testId}</strong><ul>{row.parts.map((p,i)=><li key={p.sectionId}>{tr("Part ")}{i+1}: {p.expectedTitle}, {p.start}–{p.end} s · <a href={p.clip.url} target="_blank" rel="noopener noreferrer">{p.clip.name}</a> · {p.evidence}</li>)}</ul>
   </li>)}</ol></details>
   {!applied&&<button type="button" className="studio-secondary" disabled={busy||uploadBusy} onClick={()=>void run(async signal=>{
    setOutcome(null);setReviewed(false);setConfirm(false);const {reviewListeningAudioAssignments}=await import('../services/listeningAudioAssignmentsClient');
    setOutcome(await reviewListeningAudioAssignments(manifest,signal,undefined,track));
   })}>{tr("Dry run Listening clip assignments")}</button>}
   {busy&&!reviewed&&<button type="button" className="studio-secondary" onClick={()=>controller.current?.abort()}>{tr("Cancel dry run")}</button>}
   {outcome&&<><p role="status">{applied?outcome.rollback.length+tr(" tests updated."):ready+tr(" of ")+outcome.results.length+tr(" tests ready.")}{!outcome.complete?tr(" The run did not finish."):''}</p>
    <ul>{outcome.results.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul>
   </>}
   {!!outcome?.complete&&!!ready&&!applied&&<>
    <label><input type="checkbox" disabled={busy||uploadBusy} checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>{tr(" I reviewed the original source ranges and confirmed the four clips match the exact questions.")}</label>
    <label><input type="checkbox" disabled={busy||uploadBusy||!reviewed} checked={confirm&&reviewed} onChange={e=>setConfirm(e.target.checked)}/>{tr(" Apply only the verified four-part assignments to the live tests.")}</label>
    <button type="button" className="studio-primary" disabled={busy||uploadBusy||!reviewed||!confirm} onClick={()=>void run(async signal=>{
     const {reviewListeningAudioAssignments}=await import('../services/listeningAudioAssignmentsClient');
     const result=await reviewListeningAudioAssignments(manifest,signal,outcome.results,track);setOutcome(result);setApplied(true);setConfirm(false);setReviewed(false);
     if(result.rollback.length)await onApplied?.();
    })}>{tr("Apply ")}{ready}{tr(" verified Listening assignments")}</button>
   </>}
   {!!outcome?.rollback.length&&<button type="button" className="studio-secondary" onClick={()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'ielts-listening-clip-assignment-rollback',version:1,tests:outcome.rollback},null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='IELTS_Listening_Clips_Rollback.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
   }}>{tr("Download rollback record")}</button>}
  </>}
 </details>;
}
