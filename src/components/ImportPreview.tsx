import {useUiLanguage as useUiLocale} from "../services/i18n";
import {Modal} from './Modal';
import {Select} from "./Select";
import {ImportContents} from "./ImportContents";
import {FolderPicker} from "./FolderPicker";
import {FolderForm} from "./FolderManager";
import {folderLocation,foldersForSkill,type LibraryFolder} from "../services/folders";
import React,{useState,useEffect,useRef} from 'react';
import type {ImportPlan,ImportCandidate} from '../services/importPreview';
import {auditTest} from '../services/testAudit';
import {ListeningMediaEditor} from './ListeningMediaEditor';
import {audioMime} from '../services/listening';
import {createId} from '../services/ids';
function previewIssues(test:ImportCandidate['test']){
 const issues=auditTest(test);
 for(const [i,p] of test.parts.entries()){
  if(!p.questions.length)issues.push('Part '+(i+1)+': no questions detected.');
  if(p.questions.some(q=>q.missing))issues.push('Part '+(i+1)+': some questions could not be recovered.');
  if(/(?:diagram|image) not cached\s*\(/i.test([p.passageHtml,p.questionHtml].join(' ')))issues.push('Part '+(i+1)+': an image could not be recovered.');
 }
 return issues;
}
const ready=(candidate:ImportCandidate)=>!candidate.match&&!previewIssues(candidate.test).length;

export function ImportPreview({plan,folders=[],tests=[],onSaveFolders,onCancel,onConfirm,onSwitchSkill}:{plan:ImportPlan;folders?:LibraryFolder[];tests?:import('../types').TestMeta[];onSaveFolders?:(folders:LibraryFolder[])=>Promise<void>;existingIds?:Set<string>;onCancel:()=>void;onSwitchSkill?:()=>void;onConfirm:(items:ImportCandidate[])=>void}) {
 const {ui:tr}=useUiLocale();
 const dialog=useRef<HTMLDialogElement>(null);
 const [showSkillPrompt,setShowSkillPrompt]=useState(!!plan.mismatchedCandidates?.length);
 useEffect(()=>{const el=dialog.current;if(!el)return;if(typeof el.showModal==='function')el.showModal();else el.setAttribute('open','');},[showSkillPrompt]);

 const [selected,setSelected]=useState(()=>new Set(plan.candidates.flatMap((candidate,i)=>ready(candidate)?[i]:[])));
 const [titles,setTitles]=useState<Record<number,string>>({});
 const [edits,setEdits]=useState<Record<number,import('../types').EditableTest>>({});
 const [audioBusy,setAudioBusy]=useState(false);
 const [panel,setPanel]=useState<'content'|'audio'|'settings'>('content');
 const [targets,setTargets]=useState<Record<number,string>>(()=>Object.fromEntries(plan.candidates.flatMap((c,i)=>c.test.folderId?[[i,c.test.folderId]]:[])));
 const [folder,setFolder]=useState<string|null>(null);const [status,setStatus]=useState<'draft'|'published'>('draft');
 const [showNewFolder,setShowNewFolder]=useState(false);
 const [current,setCurrent]=useState(0);const [query,setQuery]=useState('');
 const duplicates=plan.candidates.filter(c=>c.match).length;
 const visible=plan.candidates.map((c,index)=>({...c,index})).filter(c=>`${c.test.title} ${c.name}`.toLowerCase().includes(query.toLowerCase()));
 const batchSkill=plan.skill||plan.candidates[0]?.test.skill||'reading';
 const scopedFolders=foldersForSkill(folders,tests,batchSkill);
 const validFolder=scopedFolders.some(f=>f.id===folder)?folder! : '';
 const folderChosen=folder===''||Boolean(validFolder);
 const targetFolder=(index:number)=>{const id=targets[index]||'';return scopedFolders.find(f=>f.id===id||f.aliases?.includes(id))?.id||''};
 const candidate=plan.candidates[current];
 const item=candidate?{...candidate,test:edits[current]||candidate.test}:undefined;
 const issues=item?previewIssues(item.test):[];
 const readyVisible=visible.filter(c=>ready({...c,test:edits[c.index]||c.test}));
 if(showSkillPrompt&&plan.mismatchedCandidates?.length){const detected=plan.mismatchedCandidates[0].test.skill,from=plan.skill==='listening'?'Listening':'Reading',to=detected==='listening'?'Listening':'Reading';return <Modal className="import-skill-prompt" label={tr("Switch upload skill")} onClose={onCancel}><h2>{to}{tr(" tests detected")}</h2><p>{tr("You selected Upload ")}{from}{tr(", but ")}{plan.mismatchedCandidates.length}{tr(" tests in these files are ")}{to}{tr(" tests. Switch to Upload ")}{to}?</p><p>{tr("Your ZIP files and recordings are already loaded. You do not need to select or unpack them again.")}</p>{plan.candidates.length>0&&<p>{tr("Switching will include only the ")}{to}{tr(" tests. The ")}{plan.candidates.length} {from}{tr(" tests can be imported in a separate batch.")}</p>}<div className="studio-actions"><button className="studio-secondary" onClick={onCancel}>{tr("Cancel import")}</button>{plan.candidates.length>0&&<button className="studio-secondary" onClick={()=>setShowSkillPrompt(false)}>{tr("Keep ")}{from}{tr(" tests")}</button>}<button className="studio-primary" disabled={!onSwitchSkill} onClick={onSwitchSkill}>{tr("Switch to ")}{to}</button></div></Modal>}
 return <div className="import-preview-backdrop"><dialog ref={dialog} onCancel={e=>{e.preventDefault();onCancel();}} aria-label={tr("Import preview")} className="import-preview">
 <header><div><span className="studio-eyebrow">{tr("LOCAL PREVIEW · NO TESTS IMPORTED YET")}</span><h2>{plan.skill==='listening'?tr("Listening import"):plan.skill==='reading'?tr("Reading import"):tr("Import preview")}</h2><p>{plan.candidates.length}{tr(" tests · ")}{plan.images.length}{tr(" images · ")}{(plan.recordings||[]).length}{tr(" audio files · ")}{duplicates}{tr(" content matches · ")}{plan.errors.length}{tr(" file errors")}</p></div><button onClick={onCancel} className="studio-secondary">{tr("Cancel import")}</button></header>
 {showNewFolder&&<FolderForm folders={folders} skill={batchSkill} parent={validFolder||null} onCancel={()=>setShowNewFolder(false)} onSave={async next=>{if(!onSaveFolders)throw new Error("Folder saving unavailable.");await onSaveFolders(next);const created=next.find(f=>!folders.some(old=>old.id===f.id));if(created)setFolder(created.id);}}/>}
 <section className="import-batch-settings" aria-label={tr("Batch destination")}><div className="import-preview-options"><FolderPicker folders={scopedFolders} value={validFolder} onChange={setFolder} label={tr("Batch destination")}/><button type="button" className="studio-secondary" disabled={!selected.size||!folderChosen} onClick={()=>setTargets(prev=>({...prev,...Object.fromEntries([...selected].map(i=>[i,validFolder]))}))}>{tr("Apply to ")}{selected.size}{tr(" selected")}</button>{onSaveFolders&&<button className="studio-secondary" onClick={()=>setShowNewFolder(true)}>{tr("New folder")}</button>}<label>{tr("Status after import")}<Select value={status} onChange={e=>setStatus(e.target.value as typeof status)}><option value="draft">{tr("Draft")}</option><option value="published">{tr("Published")}</option></Select></label></div><p className="studio-small">{tr("Picking a batch folder does not change test destinations. Use Apply to selected, or set a destination for a single test in its settings.")}</p></section>
 <details className="import-help"><summary>{tr("Upload information")}{duplicates?' · '+duplicates+tr(" content matches"):''}{plan.skill==='listening'?tr(" · MP3 96 kbps · 3 compressions / 3 uploads"):''}</summary>
 {plan.skill==='listening'&&<p className="studio-callout">{tr("Before upload, recordings are compressed on your device to mono MP3 at 96 kbps. Smaller originals are kept. Up to 3 recordings compress and 3 files upload at once. Each file has its own progress indicator. You can select tests from multiple archives and assign their destination folders before confirmation. Encoder: ")}<a href="https://lame.sourceforge.net/" target="_blank" rel="noreferrer">LAME</a> / lamejs (LGPL).</p>}
 {duplicates>0&&<p className="studio-callout">{tr("Some tests have matching content. Their names are shown below. Matching tests are not selected automatically. Check a matching test only if you want a separate copy.")}</p>}
 </details>
 {plan.errors.length>0&&<details className="import-errors"><summary>{tr("File errors (")}{plan.errors.length})</summary><ul>{plan.errors.map((e,i)=><li key={i}>{e}</li>)}</ul></details>}
 <div className="import-preview-body"><aside><input aria-label={tr("Search preview")} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Search test or file name…")}/><div className="import-selection"><button type="button" onClick={()=>setSelected(prev=>new Set([...prev,...readyVisible.map(c=>c.index)]))} disabled={!readyVisible.length}>{tr("Select ready results")}</button><button onClick={()=>setSelected(new Set())}>{tr("Clear selection")}</button><span>{selected.size}{tr(" selected")}</span></div>
 <div className="import-candidate-list">{visible.map(({test,name,index})=><div key={index} className={index===current?'active':''}><input type="checkbox" aria-label={`Import ${test.title}`} checked={selected.has(index)} onChange={e=>setSelected(prev=>{const next=new Set(prev);e.target.checked?next.add(index):next.delete(index);return next;})}/><button onClick={()=>{setCurrent(index);setPanel('content')}}><strong>{titles[index]??test.title}</strong><small>{test.parts.length} {test.skill==='listening'?tr("parts"):tr("passages")} · {test.parts.reduce((n,p)=>n+p.questions.length,0)}{tr(" questions")}</small><small>{name}</small>{plan.candidates[index].match&&<small className="import-match">{tr("Same content as: ")}{plan.candidates[index].match!.title} ({plan.candidates[index].match!.folder})</small>}{previewIssues(edits[index]||test).length>0&&<small className="import-match">{tr("Needs review")}</small>}</button></div>)}</div></aside>
 <main>{item?<><div className="import-test-heading"><strong>{titles[current]??item.test.title}</strong><small title={item.name}>{item.name}</small></div><nav className="import-panel-tabs" aria-label={tr("Import preview panels")}>{(['content',...(item.test.skill==='listening'?['audio']:[]),'settings'] as const).map(value=><button key={value} type="button" className={panel===value?'active':''} aria-pressed={panel===value} onClick={()=>setPanel(value as typeof panel)}>{value==='content'?(item.test.skill==='listening'?tr("Questions & transcript"):tr("Passage & questions")):value==='audio'?tr("Audio & part assignments"):tr("Test settings")}</button>)}</nav><div className="import-settings-panel" hidden={panel!=='settings'}><FolderPicker folders={scopedFolders} value={targetFolder(current)} onChange={id=>setTargets(prev=>({...prev,[current]:id}))} label={tr("Destination for this test")}/><label>{tr("Test title")}<input aria-label={tr("Preview test title")} value={titles[current]??item.test.title} onChange={e=>setTitles({...titles,[current]:e.target.value})}/></label><p>{folderLocation(targetFolder(current),folders)||tr("Unfiled")} · {item.test.skill} · {item.test.duration}{tr(" min")}</p>
 {issues.length>0&&<details><summary>{tr("Needs review (")}{issues.length})</summary><ul>{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>}
 <label>{tr("Skill")}<Select aria-label={tr("Import skill")} value={item.test.skill} onChange={e=>setEdits({...edits,[current]:{...item.test,skill:e.target.value as 'reading'|'listening',duration:e.target.value==='listening'?40:60}})}><option value="reading">{tr("Reading")}</option><option value="listening">{tr("Listening")}</option></Select></label></div><div className="import-audio-panel" hidden={panel!=='audio'}>{item.test.skill==='listening'&&<ListeningMediaEditor test={item.test} onChange={test=>{plan.candidates[current].test=test;setEdits(prev=>({...prev,[current]:test}));}} onBusyChange={setAudioBusy} onUpload={async file=>{const blob=new Blob([file],{type:audioMime(file.name)}),url=URL.createObjectURL(blob);(plan.recordings||=[]).push({name:file.name,url,blob});return {id:createId(),name:file.name,url,size:file.size};}}/>}</div><div className="import-content-panel" hidden={panel!=='content'}><ImportContents key={current} test={item.test}/></div></>:<p>{tr("No valid tests found. Review the errors or choose another file.")}</p>}</main></div>
 <footer><span>{tr("Only checked tests are imported as new copies. Drafts stay private until published; existing tests are not overwritten.")}</span><button className="studio-primary" disabled={audioBusy||!selected.size||[...selected].some(i=>!(titles[i]??plan.candidates[i].test.title).trim())} onClick={()=>onConfirm(plan.candidates.flatMap((original,i)=>{const c=edits[i]?{...original,test:edits[i]}:original;return selected.has(i)?[{...c,test:{...c.test,title:(titles[i]??c.test.title).trim(),folderId:targetFolder(i)||null,folderPath:folderLocation(targetFolder(i),folders),parts:c.test.parts.length===1&&titles[i]!==undefined?c.test.parts.map(p=>({...p,title:titles[i].trim()})):c.test.parts,status,access:'free' as const}}]:[]}))}>{tr("Confirm import ")}{selected.size} {selected.size===1?tr("test"):tr("tests")}{tr(" as ")}{status==='draft'?'draft':'published'}</button></footer>
 </dialog></div>;
}

