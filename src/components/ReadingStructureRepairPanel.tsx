import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useRef,useState} from 'react';
import {loadReadingStructure,STRUCTURE_MAX_BYTES,type ReadingStructureCase} from '../services/readingStructure';
import {readingVol8T8TitlePacket} from '../services/readingVol8T8Titles';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

export function ReadingStructureRepairPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
 const [cases,setCases]=useState<ReadingStructureCase[]>([]),[checked,setChecked]=useState<ReadingPatchCheck[]>([]),[result,setResult]=useState<ReadingPatchCheck[]>([]);
 const [busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 const [titleChecked,setTitleChecked]=useState(false),[titleApplied,setTitleApplied]=useState(false);
 const pending=useRef(false);
 const run=async(action:()=>Promise<void>)=>{
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{await action();}catch(e){setError(e instanceof Error?e.message:'The restore did not complete.');}
  finally{pending.current=false;setBusy(false);}
 };
 return <details>
  <summary>{tr("Restore reviewed missing Reading questions")}</summary>
  <p>{tr("This separate review restores specific existing tests. Dry run validates the exact source revision, question controls, private keys and catalog counts without saving. It does not import new tests.")}</p>
  <details><summary>{tr("Correct two Reading Vol 8 Test 8 passage names")}</summary>
   <p>{tr("Catalog and passage names only. No changes to questions, private keys, or attempts.")}</p>
   <ul>{readingVol8T8TitlePacket.changes.map(c=><li key={c.sectionId}><del>{c.before}</del> → {c.after}</li>)}</ul>
   {!titleApplied&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(async()=>{
    setTitleChecked(false);const {reviewReadingVol8T8Titles}=await import('../services/readingPatchClient');await reviewReadingVol8T8Titles(false);setTitleChecked(true);
   })}>{tr("Dry run exact title repair")}</button>}
   {titleChecked&&!titleApplied&&<button type="button" className="studio-primary" disabled={busy} onClick={()=>void run(async()=>{
    setTitleChecked(false);const {reviewReadingVol8T8Titles}=await import('../services/readingPatchClient');await reviewReadingVol8T8Titles(true);setTitleApplied(true);await onApplied?.();
   })}>{tr("Apply only the two reviewed titles")}</button>}
   {titleApplied&&<p role="status">{tr("Updated both passage titles.")}</p>}
  </details>
  <label>{tr("Structural review JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{
    const file=e.currentTarget.files?.[0];e.currentTarget.value='';
    setCases([]);setChecked([]);setResult([]);setConfirmed(false);setError('');
    if(file)void run(async()=>{
      if(file.size>STRUCTURE_MAX_BYTES)throw Error('Split the structural review into smaller files.');
      setCases(await loadReadingStructure(await file.text()));
    });
  }}/></label>
  {error&&<p role="alert">{error}</p>}
  {busy&&<p role="status">{tr("Checking or saving the structural review…")}</p>}
  {!!cases.length&&<>
   <details><summary>{cases.reduce((n,c)=>n+c.questionNumbers.length,0)}{tr(" reviewed question restorations")}</summary>
    <ul>{cases.map(c=><li key={c.testId}>{c.testId} / {c.sectionId} · Q{c.questionNumbers.join(', ')}<ul>{c.evidence.map((e,i)=><li key={i}>{e}</li>)}</ul></li>)}</ul>
   </details>
   <button type="button" className="studio-secondary" disabled={busy||!!result.length} onClick={()=>void run(async()=>{
    setChecked([]);setConfirmed(false);
    const {previewReadingStructure}=await import('../services/readingPatchClient');setChecked(await previewReadingStructure(cases));
   })}>{tr("Dry run structural review")}</button>
   {!!checked.length&&!result.length&&<ul>{checked.map(e=><li key={e.testId}>{e.title}: {e.message}</li>)}</ul>}
   {!!checked.length&&!result.length&&checked.every(e=>e.ready)&&<>
    <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed this restore file and want to apply it to the current live tests.")}</label>
    <button type="button" className="studio-primary" disabled={!confirmed||busy} onClick={()=>void run(async()=>{
      const {applyReadingStructure}=await import('../services/readingPatchClient');const written=await applyReadingStructure(cases,checked.map(e=>e.testId));
      setResult(written);setConfirmed(false);if(written.some(e=>e.ready))await onApplied?.();
    })}>{tr("Apply reviewed restorations")}</button>
   </>}
   {!!result.length&&<div role="status"><p>{result.filter(e=>e.ready).length}{tr(" of ")}{result.length}{tr(" tests updated.")}</p><ul>{result.map(e=><li key={e.testId}>{e.title}: {e.message}</li>)}</ul></div>}
  </>}
 </details>;
}
