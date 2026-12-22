import {useUiLanguage as useUiLocale} from "../services/i18n";
import {AdminDiagramBatchPanel} from './AdminDiagramBatchPanel';
import {ReadingStructureRepairPanel} from './ReadingStructureRepairPanel';
import {ReadingCoherentOwner} from './ReadingCoherentOwner';
import {useRef,useState} from 'react';
import {READING_PATCH_MAX_BYTES,parseReadingPatch,type ReadingBatch} from '../services/readingPatch';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

function context(before:string,after:string){
  let start=0,end=0;
  while(start<before.length&&start<after.length&&before[start]===after[start]) start++;
  while(end<before.length-start&&end<after.length-start&&before[before.length-end-1]===after[after.length-end-1]) end++;
  const excerpt=(s:string)=>{
    const a=Math.max(0,start-40),b=Math.min(s.length,s.length-end+40);
    return (a?'…':'')+s.slice(a,Math.min(b,a+360))+(b<s.length||b>a+360?'…':'');
  };
  return [excerpt(before),excerpt(after)];
}

export function ReadingRepairPanel({onApplied}:{onApplied?:()=>Promise<void>}) {
 const {ui:tr}=useUiLocale();
  const [batch,setBatch]=useState<ReadingBatch|null>(null),[checked,setChecked]=useState<ReadingPatchCheck[]>([]),[written,setWritten]=useState<ReadingPatchCheck[]>([]);
  const [busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
  const [progress,setProgress]=useState('');
  const pending=useRef(false);
  const process=async(action:()=>Promise<void>)=>{
    if(pending.current)return;pending.current=true;setBusy(true);setError('');setProgress('');
    try{await action();}catch(e){setError(e instanceof Error?e.message:'Reading repair did not complete.');}
    finally{pending.current=false;setBusy(false);}
  };
  return <details className="studio-panel">
    <summary>{tr("Apply reviewed Reading repairs")}</summary>
    <p>{tr("Choose a private IELTS Reading review JSON. Dry run compares it to the live test without saving. This tool changes existing text and answer-key fields only. No tests are imported or copied.")}</p>
    <label>{tr("Reading review JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
      const file=event.currentTarget.files?.[0];event.currentTarget.value='';
      setBatch(null);setChecked([]);setWritten([]);setConfirmed(false);if(!file)return;
      void process(async()=>{if(file.size>READING_PATCH_MAX_BYTES)throw Error('This review file is too large. Split it by test.');setBatch(parseReadingPatch(await file.text()));});
    }}/></label>
    {error&&<p role="alert">{error}</p>}
    {busy&&progress&&<p role="status">{progress}</p>}
    {batch&&<>
      <p>{batch.edits.length}{tr(" reviewed field changes.")}</p>
      <details><summary>{tr("Review the changes and evidence")}</summary><ol>{batch.edits.map((edit,i)=>{
        const [before,after]=context(edit.before??'',edit.after);
        return <li key={i}><strong>{edit.testId} / {edit.sectionId}{edit.questionNumber?' / Q'+edit.questionNumber:edit.slotId?' / '+edit.slotId:''} / {edit.field}</strong><br/>{tr("Before: ")}<code>{before||tr("(empty)")}</code><br/>{tr("After: ")}<code>{after||tr("(empty)")}</code><br/>{tr("Evidence: ")}{edit.evidence}</li>;
      })}</ol></details>
      <button type="button" className="studio-secondary" disabled={busy||!!written.length} onClick={()=>void process(async()=>{
        setChecked([]);setConfirmed(false);setWritten([]);const {previewReadingPatch}=await import('../services/readingPatchClient');setChecked(await previewReadingPatch(batch,(done,total)=>setProgress('Checked '+done+' of '+total+' tests.')));
      })}>{tr("Dry run")}</button>
      {!!checked.length&&!written.length&&<ul>{checked.map(row=><li key={row.testId}>{row.title} ({row.editCount}): {row.message}</li>)}</ul>}
      {!!checked.length&&!written.length&&checked.every(row=>row.ready)&&<>
        <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed this exact patch and want to save these changes to the live tests.")}</label>
        <button type="button" className="studio-primary" disabled={busy||!confirmed} onClick={()=>void process(async()=>{
          const {applyReadingPatch}=await import('../services/readingPatchClient');
          const result=await applyReadingPatch(batch,checked.map(row=>row.testId),(done,total)=>setProgress('Processed '+done+' of '+total+' tests.'));setWritten(result);setConfirmed(false);
          if(result.some(row=>row.ready)) await onApplied?.();
        })}>{tr("Apply reviewed changes")}</button>
      </>}
      {!!written.length&&<div role="status"><p>{written.filter(row=>row.ready).length}{tr(" of ")}{written.length}{tr(" tests updated. Each test was checked again just before saving.")}</p><ul>{written.map(row=><li key={row.testId}>{row.title}: {row.message}</li>)}</ul></div>}
    </>}
    <ReadingStructureRepairPanel onApplied={onApplied}/>
    <ReadingCoherentOwner onApplied={onApplied}/>
    <AdminDiagramBatchPanel onApplied={onApplied}/>
  </details>;
}
