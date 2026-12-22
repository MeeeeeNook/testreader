import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useEffect,useRef,useState} from 'react';
import {MAX_COVER_MANIFEST_BYTES,canonicalCoverUrl,makeCoverRollback,parseCoverManifest,type CoverCheck,type CoverManifest,type CoverRollbackEntry} from '../services/coverAssignment';
const PAGE=20;
function downloadRollback(rows:CoverRollbackEntry[]){
 const blob=new Blob([JSON.stringify(makeCoverRollback(rows),null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='IELTS_Cover_Assignment_Rollback.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function AdminCoverAssignmentPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [manifest,setManifest]=useState<CoverManifest|null>(null),[checked,setChecked]=useState<CoverCheck[]>([]),[completed,setCompleted]=useState<CoverCheck[]>([]);
 const [rollback,setRollback]=useState<CoverRollbackEntry[]>([]),[page,setPage]=useState(0),[busy,setBusy]=useState<'read'|'write'|null>(null);
 const [progress,setProgress]=useState<{done:number;total:number}|null>(null),[checkDone,setCheckDone]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 const active=useRef<AbortController|null>(null),pending=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;active.current?.abort();};},[]);
 const guard=async(kind:'read'|'write',action:()=>Promise<void>)=>{
  if(pending.current)return;
  pending.current=true;setBusy(kind);setProgress(null);setError('');
  try{await action();}catch(e){if(alive.current)setError(e instanceof Error?e.message:'Cover assignment did not complete.');}
  finally{pending.current=false;if(alive.current)setBusy(null);}
 };
 const track=(done:number,total:number)=>{if(alive.current)setProgress({done,total});};
 const ready=checked.filter(r=>r.ready).length;
 const selected=completed.length?completed:checked;
 const pages=Math.max(1,Math.ceil(selected.length/PAGE));
 const source=new Map(manifest?.entries.map(entry=>[entry.testId,entry])??[]);
 return <details className="studio-panel admin-cover-assignment">
  <summary>{tr("Assign approved covers to published tests")}</summary>
  <p>{tr("Choose the cover manifest after its image files have been deployed. Only published tests with blank covers can change; existing covers, drafts, archives and Trash are left as they are.")}</p>
  <label className="studio-field">{tr("Cover assignment JSON ")}<input type="file" accept=".json,application/json" disabled={Boolean(busy)} onChange={e=>{
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';
   setManifest(null);setChecked([]);setCheckDone(false);setConfirmed(false);setPage(0);setCompleted([]);setRollback([]);setError('');
   if(!file)return;
   void guard('read',async()=>{
    if(file.size>MAX_COVER_MANIFEST_BYTES)throw Error('File is larger than the allowed cover manifest.');
    const data=parseCoverManifest(await file.text());
    if(alive.current)setManifest(data);
   });
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {manifest&&<>
   <p>{manifest.entries.length}{tr(" reviewed cover assignments.")}</p>
   <button type="button" className="studio-secondary" disabled={Boolean(busy)||Boolean(completed.length)} onClick={()=>void guard('read',async()=>{
    setChecked([]);setCheckDone(false);setConfirmed(false);setPage(0);
    const controller=new AbortController();active.current=controller;
    try {
     const {previewCoverManifest}=await import('../services/coverAssignmentClient');
     const result=await previewCoverManifest(manifest,controller.signal,track);
     if(alive.current){setChecked(result);setCheckDone(!controller.signal.aborted&&result.length===manifest.entries.length);}
    }finally{active.current=null;}
   })}>{tr("Dry run cover assignment")}</button>
   {busy==='read'&&active.current&&<button type="button" className="studio-secondary" onClick={()=>active.current?.abort()}>{tr("Cancel dry run")}</button>}
   {busy&&progress&&<p role="status">{busy==='read'?tr("Checked"):tr("Processed")} {progress.done}{tr(" of ")}{progress.total}{tr(" tests.")}</p>}
   {!!checked.length&&!busy&&!completed.length&&<p role="status">{ready}{tr(" of ")}{manifest.entries.length}{tr(" images ready. ")}{checkDone?tr("Unverified tests are not included."):tr("This dry run was canceled or incomplete. Run it again before applying covers.")}</p>}
   {!!selected.length&&<>
    <ol start={page*PAGE+1}>
     {selected.slice(page*PAGE,(page+1)*PAGE).map(row=><li key={row.testId}><strong>{row.title}</strong>: {row.message}
      <div className="studio-small"><a href={canonicalCoverUrl(row.assetId)} target="_blank" rel="noopener noreferrer">{row.assetId}.webp</a>
       {' · '}{source.get(row.testId)?.license}{' · '}{source.get(row.testId)?.source}</div>
     </li>)}
    </ol>
    {pages>1&&<nav aria-label={tr("Cover review pages")}><button type="button" className="studio-secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>{tr("Previous")}</button>{' '}{tr("Page ")}{page+1}{tr(" of ")}{pages}{' '}
     <button type="button" className="studio-secondary" disabled={page+1>=pages} onClick={()=>setPage(p=>p+1)}>{tr("Next")}</button>
    </nav>}
   </>}
   {checkDone&&ready>0&&!completed.length&&<>
    <label className="studio-field"><span><input type="checkbox" disabled={Boolean(busy)} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I confirm assigning these ")}{ready}{tr(" verified covers to the live test library.")}</span></label>
    <button type="button" className="studio-primary" disabled={Boolean(busy)||!confirmed} onClick={()=>void guard('write',async()=>{
      const {applyVerifiedCovers}=await import('../services/coverAssignmentClient');
      const outcome=await applyVerifiedCovers(manifest,checked,track);
      if(alive.current){setCompleted(outcome.results);setRollback(outcome.rollback);setPage(0);setConfirmed(false);}
      if(alive.current&&outcome.rollback.length)await onApplied?.();
    })}>{tr("Assign ")}{ready}{tr(" verified ")}{ready===1?tr("cover"):tr("covers")}</button>
   </>}
   {!!completed.length&&<p role="status">{rollback.length}{tr(" of ")}{completed.length}{tr(" verified cover assignments saved. Any test that changed was left alone.")}</p>}
   {!!rollback.length&&<button type="button" className="studio-secondary" onClick={()=>downloadRollback(rollback)}>{tr("Download rollback manifest")}</button>}
  </>}
 </details>;
}
