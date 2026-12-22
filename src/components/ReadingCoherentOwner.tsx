import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';
import {loadCoherentReading,coherentReadingLimit} from '../services/readingCoherentOwner';
import type {CoherentReadingRow} from '../services/readingCoherentOwnerClient';
export function ReadingCoherentOwner({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const active=useRef(false);
 const [file,setFile]=useState<{raw:string;packet:Awaited<ReturnType<typeof loadCoherentReading>>}>();
 const [rows,setRows]=useState<CoherentReadingRow[]>([]),[busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[applied,setApplied]=useState(false),[error,setError]=useState('');
 async function run(fn:()=>Promise<void>){
  if(active.current)return;
  active.current=true;setBusy(true);setError('');
  try{await fn();}catch(e){setError(e instanceof Error?e.message:'Reading repair did not complete.');}
  finally{active.current=false;setBusy(false);}
 }
 const ready=rows.filter(r=>r.ready).length;
 return <details className="studio-panel">
  <summary>{tr("Restore two reviewed complete Reading tests")}</summary>
  <p>{tr("Choose the exact reviewed local JSON. It stays in this browser; only verified field changes are saved to the database after you approve them.")}</p>
  <label className="studio-field">{tr("Approved local Reading restore JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
   const current=e.currentTarget.files?.[0];e.currentTarget.value='';
   if(active.current)return;
   setFile(undefined);setRows([]);setChecked(false);setApplied(false);
   if(current)void run(async()=>{
    if(current.size>coherentReadingLimit)throw Error('Use the exact reviewed local file.');
    const raw=await current.text();
    setFile({raw,packet:await loadCoherentReading(raw)});
   });
  }}/></label>
  {error&&<p role="alert">{error}</p>}{busy&&<p role="status">{tr("Checking exact Reading restore fields…")}</p>}
  {file&&<>
   <details><summary>{tr("Review exact affected tests and changes")}</summary><ul>{file.packet.tests.map(t=><li key={t.testId}>
    <strong>{t.title}</strong><ul>{t.parts.map(p=><li key={p.sectionId}>{p.sectionId} · {p.source}</li>)}</ul>
   </li>)}</ul></details>
   {!applied&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(async()=>{
    setRows([]);setChecked(false);
    const {runCoherentReading}=await import('../services/readingCoherentOwnerClient');
    setRows(await runCoherentReading(file.raw));
   })}>{tr("Dry run exact packet")}</button>}
   {rows.length>0&&<div role="status"><p>{ready}{tr(" of ")}{rows.length}{tr(" tests ")}{applied?tr("updated"):tr("matched; nothing was written")}{tr(". Conflicted tests stay unchanged.")}</p>
   <ul>{rows.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul></div>}
   {ready>0&&!applied&&<>
    <label><input type="checkbox" disabled={busy} checked={checked} onChange={e=>setChecked(e.target.checked)}/>{tr(" I approve only these reviewed changes for the matching tests.")}</label>
    <button type="button" className="studio-primary" disabled={!checked||busy} onClick={()=>void run(async()=>{
     const {runCoherentReading}=await import('../services/readingCoherentOwnerClient');
     const result=await runCoherentReading(file.raw,rows);
     setRows([...result,...rows.filter(r=>!r.ready)]);setApplied(true);setChecked(false);setFile(undefined);
     if(result.some(r=>r.ready))await onApplied?.();
    })}>{tr("Apply matching tests atomically")}</button>
   </>}
  </>}
  {!file&&applied&&<div role="status"><p>{ready}{tr(" of ")}{rows.length}{tr(" tests updated. Conflicted tests stay unchanged.")}</p><ul>{rows.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul></div>}
 </details>;
}
