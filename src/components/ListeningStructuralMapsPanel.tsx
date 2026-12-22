import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';
import {loadStructuralMapsPacket,structuralMapLimit,type StructuralMapsPacket} from '../services/listeningStructuralMaps';
import type {StructuralMapResult} from '../services/listeningStructuralMapsClient';
export function ListeningStructuralMapsPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [packet,setPacket]=useState<StructuralMapsPacket|null>(null),[rows,setRows]=useState<StructuralMapResult[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false),[done,setDone]=useState(false);
 const active=useRef(false);
 async function run(action:()=>Promise<void>){
  if(active.current)return;
  active.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'Map repair did not complete.');}
  finally{active.current=false;setBusy(false);}
 }
 const ready=rows.filter(row=>row.ready).length;
 return <details className="studio-panel">
  <summary>{tr("Apply the seven approved Listening map and question repairs")}</summary>
  <p>{tr("Accepts only the fixed reviewed packet. Each test’s diagram and any corrected wording or key changes are verified and saved together, never separately.")}</p>
  <label className="studio-field">{tr("Approved Listening maps JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
   if(active.current)return;
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';
   setPacket(null);setRows([]);setConfirmed(false);setDone(false);
   if(file)void run(async()=>{if(file.size>structuralMapLimit)throw Error('Use the exact reviewed packet.');setPacket(await loadStructuralMapsPacket(await file.text()));});
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {busy&&<p role="status">{tr("Checking the reviewed Listening maps…")}</p>}
  {packet&&<>
   <details><summary>{tr("Review exact maps and changes")}</summary><ol>{packet.cases.map(c=><li key={c.testId+'/'+c.sectionId}>
    <strong>{c.title}</strong> ({c.sectionId})<p>{c.evidence}</p>
    <img width={250} height="auto" src={c.src} alt={c.alt}/>
    {c.keys.filter(k=>k.before!==k.after).map(k=><p key={k.number+'/'+k.field}>Q{k.number} {k.field}: {k.before} → {k.after}</p>)}
   </li>)}</ol></details>
   {!done&&<button className="studio-secondary" type="button" disabled={busy} onClick={()=>void run(async()=>{
    setConfirmed(false);setRows([]);
    const {reviewStructuralMaps}=await import('../services/listeningStructuralMapsClient');
    setRows(await reviewStructuralMaps(packet));
   })}>{tr("Dry run the seven approved maps")}</button>}
   {rows.length>0&&<div role="status"><p>{done?ready+tr(" tests updated."):ready+tr(" of ")+rows.length+tr(" tests verified.")}{tr(" Conflicted tests are left unchanged.")}</p><ul>{rows.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul></div>}
   {!!ready&&!done&&<>
    <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed the exact maps and companion question or key changes.")}</label>
    <button type="button" className="studio-primary" disabled={busy||!confirmed} onClick={()=>void run(async()=>{
     const {reviewStructuralMaps}=await import('../services/listeningStructuralMapsClient');
     const applied=await reviewStructuralMaps(packet,rows);setRows([...applied,...rows.filter(r=>!r.ready)]);setDone(true);setConfirmed(false);
     if(applied.some(r=>r.ready))await onApplied?.();
    })}>{tr("Apply verified map repairs atomically")}</button>
   </>}
  </>}
 </details>;
}
