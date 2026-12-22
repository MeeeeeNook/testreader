import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';

export function Cam16ListeningRestore({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [baseline,setBaseline]=useState<number>(),[reviewed,setReviewed]=useState(false),[applied,setApplied]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [prompts,setPrompts]=useState<{number:number;label:string;answer:string}[]>([]);
 const pending=useRef(false);
 async function run(apply:boolean){
  if(pending.current||apply&&(!reviewed||baseline===undefined))return;
  pending.current=true;setBusy(true);setError('');
  if(!apply){setReviewed(false);setBaseline(undefined);setPrompts([]);}
  try{
   const {restoreCam16ListeningControls}=await import('../services/listeningRepairClient');
   const result=await restoreCam16ListeningControls(apply?baseline:undefined);
   if(apply){setApplied(true);setBaseline(undefined);setReviewed(false);await onApplied?.();}
   else {setBaseline(result.baselineUpdatedAt);setPrompts(result.prompts||[]);}
  }catch(e){setReviewed(false);setBaseline(undefined);setError(e instanceof Error?e.message:'Could not restore this Listening part.');}
  finally{pending.current=false;setBusy(false);}
 }
 return <details>
  <summary>{tr("Restore Cambridge 16 Listening Test 2, Q16–18")}</summary>
  <p>{tr("Part 2 is missing three matching controls. This one-time repair restores only Q16–18, corrects the unrelated Minster Park heading, and leaves recordings, transcripts and the other question answers unchanged.")}</p>

  {!applied&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(false)}>{tr("Dry run Cambridge 16 restoration")}</button>}
  {baseline!==undefined&&!applied&&<>
   <p role="status">{tr("Exact original layout and private keys matched. No data changed.")}</p>
   <ul>{prompts.map(q=><li key={q.number}>{q.number}. {q.label} → {q.answer}</li>)}</ul>
   <label><input type="checkbox" checked={reviewed} disabled={busy} onChange={e=>setReviewed(e.target.checked)}/>{tr(" I reviewed this exact three-question restoration.")}</label>
   <button type="button" className="studio-primary" disabled={busy||!reviewed} onClick={()=>void run(true)}>{tr("Restore these three controls")}</button>
  </>}
  {busy&&<p role="status">{tr("Checking Cambridge 16 Listening Test 2…")}</p>}
  {error&&<p role="alert">{error}</p>}
  {applied&&<p role="status">{tr("Restored Q16–18 in Cambridge 16 Listening Test 2, Part 2.")}</p>}
 </details>;
}
