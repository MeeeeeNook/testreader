import {useUiLanguage as useUiLocale} from "../services/i18n";
import {ListeningStructuralMapsPanel} from './ListeningStructuralMapsPanel';
import {SkydiveListeningQa} from './SkydiveListeningQa';
import {AdminListeningAudioAssignments} from './AdminListeningAudioAssignments';
import {useRef,useState} from 'react';
import {Cam16ListeningRestore} from './Cam16ListeningRestore';
import {ListeningExplanationReview} from './ListeningExplanationReview';
import {listeningRepairMax,parseListeningRepair,type ListeningBatch} from '../services/listeningRepair';
import type {ReadingPatchCheck} from '../services/readingPatchClient';

export function ListeningRepairPanel({onApplied}:{onApplied?:()=>Promise<void>}){
 const {ui:tr}=useUiLocale();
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
   <summary>{tr("Apply reviewed Listening repairs")}</summary>
   <p>{tr("Dry run checks this file against the current tests and writes nothing. Only the reviewed answer keys, short wording edits, and exact private transcript moves or verified standalone appends are supported. Audio, images, and answer controls are not changed by JSON reviews.")}</p>
   <Cam16ListeningRestore onApplied={onApplied}/>
   <ListeningExplanationReview onApplied={onApplied}/>
   <details>
    <summary>{tr("Draft a verified transcript append")}</summary>
    <p>{tr("Use the currently assigned recording SHA and elapsed seconds within that file. Draft and dry run do not save. Review the exact text before the ordinary Apply step below.")}</p>
    <form onSubmit={event=>{
     event.preventDefault();
     if(pending.current)return;
     const f=new FormData(event.currentTarget), value=(name:string)=>String(f.get(name)??'').trim();
     setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
     void execute(async()=>{
      const {draftListeningTranscriptAppend,reviewListeningRepair}=await import('../services/listeningRepairClient');
      const draft=await draftListeningTranscriptAppend({testId:value('test'),sectionId:value('part'),sha256:value('sha'),
       startSeconds:Number(value('start')),endSeconds:Number(value('end')),text:value('words'),evidence:value('evidence')});
      setBatch(draft);setChecked(await reviewListeningRepair(draft));
     });
    }}>
     <fieldset disabled={busy}>
      <label>{tr("Exact test ID ")}<input name="test" required maxLength={128}/></label>
      <label>{tr("Section ")}<select name="part"><option value="p0">{tr("Part 1 (p0)")}</option><option value="p1">{tr("Part 2 (p1)")}</option><option value="p2">{tr("Part 3 (p2)")}</option><option value="p3">{tr("Part 4 (p3)")}</option></select></label>
      <label>{tr("Recording SHA-256 ")}<input name="sha" required pattern="[a-f0-9]{64}" maxLength={64}/></label>
      <label>{tr("Recording start (seconds) ")}<input name="start" type="number" min="0" step="any" required/></label>
      <label>{tr("Recording end (seconds) ")}<input name="end" type="number" min="0" step="any" required/></label>
      <label>{tr("Verified spoken text (blank line separates paragraphs) ")}<textarea name="words" required maxLength={4000}/></label>
      <label>{tr("What was checked ")}<textarea name="evidence" required maxLength={3000}/></label>
      <button type="submit" className="studio-secondary">{tr("Stage draft and dry run")}</button>
     </fieldset>
    </form>
   </details>
   <details>
    <summary>{tr("Draft a question wording correction")}</summary>
    <p>{tr("Replace one exact phrase in the selected part’s question text. This does not edit answer labels, options, or keys. Nothing saves until Apply.")}</p>
    <form onSubmit={event=>{
     event.preventDefault();
     if(pending.current)return;
     const f=new FormData(event.currentTarget),value=(name:string)=>String(f.get(name)??'').trim();
     setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
     void execute(async()=>{
      const {draftListeningQuestionWording,reviewListeningRepair}=await import('../services/listeningRepairClient');
      const draft=await draftListeningQuestionWording({testId:value('test'),sectionId:value('part'),
       before:value('before'),after:value('after'),evidence:value('evidence')});
      setBatch(draft);setChecked(await reviewListeningRepair(draft));
     });
    }}>
     <fieldset disabled={busy}>
      <label>{tr("Exact test ID ")}<input name="test" required maxLength={128}/></label>
      <label>{tr("Section ")}<select name="part"><option value="p0">{tr("Part 1 (p0)")}</option><option value="p1">{tr("Part 2 (p1)")}</option><option value="p2">{tr("Part 3 (p2)")}</option><option value="p3">{tr("Part 4 (p3)")}</option></select></label>
      <label>{tr("Current wording ")}<input name="before" required maxLength={130}/></label>
      <label>{tr("Corrected wording ")}<input name="after" required maxLength={130}/></label>
      <label>{tr("What was checked ")}<textarea name="evidence" required maxLength={3000}/></label>
      <button type="submit" className="studio-secondary">{tr("Stage wording draft and dry run")}</button>
     </fieldset>
    </form>
   </details>
   <details>
    <summary>{tr("Draft one answer-option label correction")}</summary>
    <p>{tr("Correct one existing option label. Its value, order and stored correct choice stay unchanged. Nothing saves until Apply.")}</p>
    <form onSubmit={event=>{
     event.preventDefault();
     if(pending.current)return;
     const f=new FormData(event.currentTarget),value=(name:string)=>String(f.get(name)??'').trim();
     setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
     void execute(async()=>{
      const {draftListeningOptionLabel,reviewListeningRepair}=await import('../services/listeningRepairClient');
      const draft=await draftListeningOptionLabel({testId:value('test'),sectionId:value('part'),
       questionNumber:Number(value('question')),before:value('before'),after:value('after'),evidence:value('evidence')});
      setBatch(draft);setChecked(await reviewListeningRepair(draft));
     });
    }}>
     <fieldset disabled={busy}>
      <label>{tr("Exact test ID ")}<input name="test" required maxLength={128}/></label>
      <label>{tr("Section ")}<select name="part"><option value="p0">{tr("Part 1 (p0)")}</option><option value="p1">{tr("Part 2 (p1)")}</option><option value="p2">{tr("Part 3 (p2)")}</option><option value="p3">{tr("Part 4 (p3)")}</option></select></label>
      <label>{tr("Question number ")}<input name="question" type="number" min="1" max="100" required/></label>
      <label>{tr("Exact existing option label ")}<input name="before" required maxLength={500}/></label>
      <label>{tr("Corrected option label ")}<input name="after" required maxLength={500}/></label>
      <label>{tr("What was checked ")}<textarea name="evidence" required maxLength={3000}/></label>
      <button type="submit" className="studio-secondary">{tr("Stage option label draft and dry run")}</button>
     </fieldset>
    </form>
   </details>
   <details>
    <summary>{tr("Move misplaced sentence in Forecast Q3 Test 12")}</summary>
    <p>{tr("Move the Iron Age sentence from the start of Part 3 to its place in Part 2. The audio, questions and answers stay unchanged.")}</p>
    <button type="button" className="studio-secondary" disabled={busy} onClick={()=>void execute(async()=>{
     setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
     const {draftQ3Test12ListeningTranscriptMove,reviewListeningRepair}=await import('../services/listeningRepairClient');
     const draft=await draftQ3Test12ListeningTranscriptMove();
     setBatch(draft);setChecked(await reviewListeningRepair(draft));
    })}>{tr("Stage Test 12 transcript move and dry run")}</button>
   </details>
   <label>{tr("Reviewed Cambridge Vietnamese lines JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
    const file=event.currentTarget.files?.[0];event.currentTarget.value='';
    if(pending.current)return;
    setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
    if(file)void execute(async()=>{
     if(file.size>256000)throw Error('Vietnamese review JSON is too large.');
     const {draftCambridgeVietnameseRepair,reviewListeningRepair}=await import('../services/listeningRepairClient');
     const draft=await draftCambridgeVietnameseRepair(await file.text());
     setBatch(draft);setChecked(await reviewListeningRepair(draft));
    });
   }}/></label>
   <label>{tr("Listening review JSON ")}<input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
    const file=event.currentTarget.files?.[0];event.currentTarget.value='';
    if(pending.current)return;
    setBatch(null);setChecked([]);setApplied(null);setConfirmed(false);
    if(file)void execute(async()=>{if(file.size>listeningRepairMax)throw Error('Split this oversized review file by test.');setBatch(parseListeningRepair(await file.text()));});
   }}/></label>
   {busy&&<p role="status">{tr("Checking Listening review…")}</p>}
   {error&&<p role="alert">{error}</p>}
   {batch&&<>
     <details><summary>{tr("Review ")}{batch.edits.length}{tr(" field changes")}</summary><ol>{batch.edits.map((e,i)=><li key={i}>
      <strong>{e.testId} / {e.sectionId}{e.questionNumber?' / Q'+e.questionNumber:''} / {e.field==='passageHtml'?tr("private transcript"):e.field==='transcriptAppend'?tr("verified private transcript append"):e.field==='q3Test12TranscriptMove'?tr("verified private transcript move"):e.field}</strong>
      <p>{e.evidence}</p>{e.recording&&<p>{tr("Recording: ")}{e.recording.startSeconds}–{e.recording.endSeconds}{tr(" s · SHA-256 ")}<code>{e.recording.sha256}</code></p>}
      {e.translationEdits?<details><summary>{tr("Show ")}{e.translationEdits.length}{tr(" reviewed Vietnamese lines")}</summary><ol>{e.translationEdits.map(row=><li key={row.before}><code>{row.before}</code> → <code>{row.after}</code></li>)}</ol></details>:e.field==='answer'?<p><code>{e.before||tr("(empty)")}</code> → <code>{e.after}</code></p>:<details><summary>{tr("Show exact before and after")}</summary><pre style={{whiteSpace:'pre-wrap'}}>{e.before||tr("(empty)")}</pre><pre style={{whiteSpace:'pre-wrap'}}>{e.after||tr("(empty)")}</pre></details>}
     </li>)}</ol></details>
     {['transcriptAppend','q3Test12TranscriptMove','cambridgeVietnameseRepair','questionHtml','optionLabel','slotLabel'].includes(batch.edits[0]?.field)&&!applied&&<p role="status">{tr("Draft only. Nothing has been saved.")}</p>}
     {!applied&&<button className="studio-secondary" type="button" disabled={busy} onClick={()=>void execute(async()=>{
      setChecked([]);setConfirmed(false);
      const {reviewListeningRepair}=await import('../services/listeningRepairClient');setChecked(await reviewListeningRepair(batch));
     })}>{tr("Dry run Listening changes")}</button>}
     {!!checked.length&&checked.every(r=>r.ready)&&!applied&&<>
      <label><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" I reviewed these exact Listening changes.")}</label>
      <button className="studio-primary" type="button" disabled={busy||!confirmed} onClick={()=>void execute(async()=>{
       const {reviewListeningRepair}=await import('../services/listeningRepairClient');
       const result=await reviewListeningRepair(batch,checked.map(r=>r.testId));setApplied(result);setConfirmed(false);
       if(result.some(r=>r.ready))await onApplied?.();
      })}>{tr("Apply reviewed Listening changes")}</button>
     </>}
     {(applied||checked).length>0&&<div role="status">
      {applied&&<p>{applied.filter(r=>r.ready).length}{tr(" of ")}{applied.length}{tr(" tests updated. Failed tests were not changed.")}</p>}
      <ul>{(applied||checked).map(r=><li key={r.testId}>{r.title}: {r.message}</li>)}</ul>
     </div>}
   </>}
 </details><AdminListeningAudioAssignments onApplied={onApplied}/><ListeningStructuralMapsPanel onApplied={onApplied}/><SkydiveListeningQa onApplied={onApplied}/></>;
}
