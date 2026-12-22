import {useRef,useState} from 'react';
import {loadSkydivePacket,skydivePacketLimit} from '../services/skydiveListeningQa';
import type {SkydiveRow} from '../services/skydiveListeningQaClient';
export function SkydiveListeningQa({onApplied}:{onApplied?:()=>Promise<void>}){
 const active=useRef(false);
 const [file,setFile]=useState<{raw:string;packet:Awaited<ReturnType<typeof loadSkydivePacket>>}>();
 const [rows,setRows]=useState<SkydiveRow[]>([]),[busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[applied,setApplied]=useState(false),[error,setError]=useState('');
 async function run(fn:()=>Promise<void>){
  if(active.current)return;
  active.current=true;setBusy(true);setError('');
  try{await fn();}catch(e){setError(e instanceof Error?e.message:'Listening QA did not complete.');}
  finally{active.current=false;setBusy(false);}
 }
 const ready=rows.filter(r=>r.ready).length;
 return <details className="studio-panel">
  <summary>Apply fixed Listening QA corrections</summary>
  <p>Choose an approved Skydive, matching-label, matching-controls or transcript correction local JSON. It stays in this browser; only verified field changes are saved to the database after you approve them.</p>
  <label className="studio-field">Approved local Listening JSON <input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
   const current=e.currentTarget.files?.[0];e.currentTarget.value='';
   if(active.current)return;
   setFile(undefined);setRows([]);setChecked(false);setApplied(false);
   if(current)void run(async()=>{
    if(current.size>skydivePacketLimit)throw Error('Use the exact reviewed local file.');
    const raw=await current.text();
    setFile({raw,packet:await loadSkydivePacket(raw)});
   });
  }}/></label>
  {error&&<p role="alert">{error}</p>}{busy&&<p role="status">Checking exact Listening QA fields…</p>}
  {file&&<>
   <details><summary>Review exact affected tests and changes</summary><ul>{file.packet.tests.map(t=><li key={t.testId}>
    <code>{t.testId}</code><ul>{t.parts.flatMap(p=>p.changes.map(message=><li key={p.sectionId+message}>{p.sectionId}: {message}</li>))}</ul>
   </li>)}</ul></details>
   {!applied&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(async()=>{
    setRows([]);setChecked(false);
    const {runSkydiveQa}=await import('../services/skydiveListeningQaClient');
    setRows(await runSkydiveQa(file.raw));
   })}>Dry run exact packet</button>}
   {rows.length>0&&<div role="status"><p>{ready} of {rows.length} tests {applied?'updated':'matched; nothing was written'}. Conflicted tests stay unchanged.</p>
   <ul>{rows.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul></div>}
   {ready>0&&!applied&&<>
    <label><input type="checkbox" disabled={busy} checked={checked} onChange={e=>setChecked(e.target.checked)}/> I approve only these reviewed changes for the matching tests.</label>
    <button type="button" className="studio-primary" disabled={!checked||busy} onClick={()=>void run(async()=>{
     const {runSkydiveQa}=await import('../services/skydiveListeningQaClient');
     const result=await runSkydiveQa(file.raw,rows);
     setRows([...result,...rows.filter(r=>!r.ready)]);setApplied(true);setChecked(false);setFile(undefined);
     if(result.some(r=>r.ready))await onApplied?.();
    })}>Apply matching tests atomically</button>
   </>}
  </>}
  {!file&&applied&&<div role="status"><p>{ready} of {rows.length} tests updated. Conflicted tests stay unchanged.</p><ul>{rows.map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul></div>}
 </details>;
}
