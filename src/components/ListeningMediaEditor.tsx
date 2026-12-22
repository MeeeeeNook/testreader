import {useUiLanguage as useUiLocale} from "../services/i18n";
import {ListeningAudio,audioTime} from './ListeningAudio';
import React,{useEffect,useRef,useState} from 'react';
import {ArrowUp,ArrowDown,Headphones} from 'lucide-react';
import {Select} from './Select';
import type {EditableTest,ListeningRecording} from '../types';
import {recordingLibrary,audioExtension} from '../services/listening';
import {reviewExternalListeningAudio,type ExternalAudioReview} from '../services/externalListeningAudio';
import {createId} from '../services/ids';

export function ListeningMediaEditor({test,onChange,onUpload,onBusyChange}:{test:EditableTest;onChange:(test:EditableTest)=>void;onUpload:(file:File,onProgress?:(percent:number)=>void)=>Promise<ListeningRecording>;onBusyChange?:(busy:boolean)=>void}){
 const {ui:tr,vi}=useUiLocale();
 const [uploadStatus,setUploadStatus]=useState(''),[uploadPercent,setUploadPercent]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const files=recordingLibrary(test);
 const [externalOpen,setExternalOpen]=useState(false),[externalUrl,setExternalUrl]=useState(''),[externalName,setExternalName]=useState(''),[permission,setPermission]=useState(false);
 const [review,setReview]=useState<(ExternalAudioReview&{previewUrl:string})|null>(null);
 const activeCheck=useRef<AbortController|null>(null),preview=useRef('');
 const discardReview=()=>{if(preview.current)URL.revokeObjectURL(preview.current);preview.current='';setReview(null)};
 useEffect(()=>()=>{activeCheck.current?.abort();if(preview.current)URL.revokeObjectURL(preview.current)},[]);
 useEffect(()=>{activeCheck.current?.abort();discardReview();setExternalUrl('');setExternalName('');setPermission(false);setExternalOpen(false)},[test.id]);
 const checkExternal=async()=>{
  if(busy||!permission||!externalUrl.trim())return;
  discardReview();setError('');setBusy(true);onBusyChange?.(true);setUploadStatus('Checking external audio as a guest…');setUploadPercent(0);
  const controller=new AbortController();activeCheck.current=controller;
  try{
   const result=await reviewExternalListeningAudio(externalUrl,controller.signal);
   if(controller.signal.aborted)return;
   if(files.some(file=>file.url===result.url))throw Error('This recording is already in the library.');
   preview.current=URL.createObjectURL(result.blob);setReview({...result,previewUrl:preview.current});
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message)}
  finally{if(activeCheck.current===controller){activeCheck.current=null;setBusy(false);onBusyChange?.(false)}}
 };
 const addExternal=()=>{
  if(!review||!permission||busy||!externalName.trim())return;
  if(files.some(file=>file.url===review.url)){setError('This recording is already in the library.');return}
  onChange({...test,audioFiles:[...files,{id:createId(),name:externalName.trim(),url:review.url,size:review.blob.size}]});
  discardReview();setExternalUrl('');setExternalName('');setPermission(false);setExternalOpen(false);setError('');
 };
 const shared=test.parts.filter((part,i)=>i>0&&part.audio&&test.parts.slice(0,i).some(p=>p.audio===part.audio)&&!(part.audioStart&&part.audioStart>0));
 const upload=async(list:FileList|null,replace?:string)=>{
  if(!list?.length)return;setBusy(true);onBusyChange?.(true);setError('');setUploadPercent(0);
  try{
   const added:ListeningRecording[]=[];
   for(const file of Array.from(list)){if(!audioExtension.test(file.name)||file.size>150e6)throw Error('Choose audio files up to 150 MB each.');const {compressListeningAudio}=await import('../services/audioCompression');const optimized=await compressListeningAudio(file,file.name,(percent,label)=>{setUploadPercent(percent*.5);setUploadStatus(label+' '+Math.floor(percent)+'%')});setUploadStatus('Uploading '+optimized.name+' ('+(optimized.blob.size/1048576).toFixed(1)+' MB; original '+(file.size/1048576).toFixed(1)+' MB)');added.push(await onUpload(new File([optimized.blob],optimized.name,{type:optimized.blob.type}),percent=>setUploadPercent(50+percent*.5)))}
   const first=added[0];onChange({...test,audioFiles:replace?files.map(f=>f.id===replace?first:f):[...files,...added],parts:test.parts.map(p=>replace&&p.audio===files.find(f=>f.id===replace)?.url?{...p,audio:first.url,audioName:first.name,audioStart:0,audioEnd:0}:p)});
  }catch(e){setError((e as Error).message)}finally{setBusy(false);onBusyChange?.(false)}
 };
 return <section className="studio-panel listening-media-editor" aria-label={tr("Listening audio settings")}><div className="studio-heading-line"><h2><Headphones size={20}/>{tr(" Listening recordings")}</h2><label className="studio-secondary">{tr(busy?(activeCheck.current?"Checking audio…":"Uploading audio…"):"Add recordings")}<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm" multiple disabled={busy} onChange={e=>{void upload(e.target.files);e.target.value=''}}/></label></div><p>{files.length} {tr(files.length===1?"recording":"recordings")}{tr(" available. Assign each part below. Student playback follows the part order automatically; a shared full-test recording plays once.")}</p>
 {busy&&<div><p role="status">{tr(uploadStatus)}</p><progress aria-label={tr(activeCheck.current?"External audio validation":"Audio upload progress")} max={100} value={activeCheck.current?undefined:uploadPercent}/></div>}<p className="studio-small">{tr("Audio is compressed locally to mono MP3, 96 kbps. Smaller originals are kept. Encoder: ")}<a href="https://lame.sourceforge.net/" target="_blank" rel="noreferrer">LAME</a> / lamejs (LGPL).</p>
  <div className="studio-actions"><button type="button" className="studio-secondary" disabled={busy} aria-expanded={externalOpen} onClick={()=>{if(externalOpen)discardReview();setExternalOpen(!externalOpen);setError('')}}>{tr(externalOpen?"Close external audio":"Add external audio URL")}</button></div>
 {externalOpen&&<div className="studio-panel"><p>{tr("Use a stable, direct public HTTPS audio file that permits cross-origin downloads. Links requiring sign-in or redirects cannot be preloaded before the timer.")}</p>
 <label>{tr("External audio URL")}<input type="url" value={externalUrl} disabled={busy} placeholder="https://audio.example.com/part1.mp3" onChange={e=>{discardReview();setExternalUrl(e.target.value);setError('')}}/></label>
 <label>{tr("Recording name")}<input value={externalName} disabled={busy} onChange={e=>setExternalName(e.target.value)}/></label>
 <label><input type="checkbox" checked={permission} disabled={busy} onChange={e=>{discardReview();setPermission(e.target.checked)}}/> {tr("I have permission to use this audio on the site.")}</label>
 <div className="studio-actions"><button type="button" className="studio-secondary" disabled={busy||!permission||!externalUrl.trim()} onClick={()=>void checkExternal()}>{tr("Validate and preview")}</button>
 {busy&&activeCheck.current&&<button type="button" className="quiet-button" onClick={()=>activeCheck.current?.abort()}>{tr("Cancel check")}</button>}</div>
 {review&&<div role="status"><p>{tr("Validated")} · {audioTime(review.duration)} · {(review.blob.size/1048576).toFixed(1)} MB. {tr("Preview before adding.")}</p><audio controls src={review.previewUrl} preload="metadata"/><div className="studio-actions"><button type="button" className="studio-secondary" disabled={busy||!permission||!externalName.trim()} onClick={addExternal}>{tr("Add validated recording")}</button></div><p className="studio-small">{tr("Only the URL is stored. Assign it to the relevant parts below and save your changes. External availability may change.")}</p></div>}</div>}
 {error&&<p role="alert" className="studio-callout">{tr(error)}</p>}
 <div className="listening-recording-list">{files.map(file=><article key={file.id}><label>{tr("Recording name")}<input value={file.name} disabled={busy} onChange={e=>onChange({...test,audioFiles:files.map(f=>f.id===file.id?{...f,name:e.target.value}:f),parts:test.parts.map(p=>p.audio===file.url?{...p,audioName:e.target.value}:p)})}/></label><ListeningAudio src={file.url} exam={false}/><div className="studio-actions"><label className="quiet-button">{tr("Replace file")}<input type="file" accept="audio/*" disabled={busy} onChange={e=>{void upload(e.target.files,file.id);e.target.value=''}}/></label><button className="quiet-button" disabled={busy} onClick={()=>onChange({...test,parts:test.parts.map(p=>({...p,audio:file.url,audioName:file.name,audioStart:0,audioEnd:0}))})}>{tr("Use for all parts")}</button><button className="quiet-button studio-danger" disabled={busy} onClick={()=>onChange({...test,audioFiles:files.filter(f=>f.id!==file.id),parts:test.parts.map(p=>p.audio===file.url?{...p,audio:'',audioName:'',audioStart:0,audioEnd:0}:p)})}>{tr("Remove")}</button></div></article>)}</div>
 {shared.length>0&&<div role="alert" className="studio-callout"><strong>{tr("Add part dividers for the shared recording.")}</strong><p>{tr("Set the start timestamp of each later part below (for example 08:35). Students can then jump straight to that part. Part 1 can start at 00:00; later timestamps must increase.")}</p></div>}
 <div className="listening-assignments">{test.parts.map((part,index)=><div className="listening-assignment" key={part.id}><div><strong>{tr("Part ")+(part.position||index+1)}</strong><small>{tr("Questions ")}{part.questions[0]?.number}–{part.questions.at(-1)?.number}</small></div><label>{tr("Recording")}<Select aria-label={vi?`Bản ghi cho phần ${index+1}`:`Recording for part ${index+1}`} disabled={busy} value={part.audio||''} onChange={e=>{const file=files.find(f=>f.url===e.target.value);onChange({...test,parts:test.parts.map(p=>p.id===part.id?{...p,audio:file?.url||'',audioName:file?.name||'',audioStart:0,audioEnd:0}:p)})}}><option value="">{tr("No recording selected")}</option>{files.map(f=><option key={f.id} value={f.url}>{f.name}</option>)}</Select></label><TimestampInput key={part.id+':'+part.audio} label={vi?`Phần ${index+1} bắt đầu tại`:`Part ${index+1} starts at`} disabled={busy} value={part.audioStart||0} onChange={value=>onChange({...test,parts:test.parts.map(p=>p.id===part.id?{...p,audioStart:value}:p)})}/><label>{tr("End (0 = file end)")}<input type="number" disabled={busy} min="0" step="1" value={part.audioEnd||0} onChange={e=>onChange({...test,parts:test.parts.map(p=>p.id===part.id?{...p,audioEnd:Math.max(0,Number(e.target.value))}:p)})}/></label><div className="studio-actions"><button className="reader-icon" title={tr("Move part earlier")} aria-label={vi?`Chuyển phần ${index+1} lên trước`:`Move part ${index+1} earlier`} disabled={busy||index===0} onClick={()=>{const parts=[...test.parts];[parts[index-1],parts[index]]=[parts[index],parts[index-1]];onChange({...test,parts})}}><ArrowUp size={16}/></button><button className="reader-icon" title={tr("Move part later")} aria-label={vi?`Chuyển phần ${index+1} xuống sau`:`Move part ${index+1} later`} disabled={busy||index===test.parts.length-1} onClick={()=>{const parts=[...test.parts];[parts[index+1],parts[index]]=[parts[index],parts[index+1]];onChange({...test,parts})}}><ArrowDown size={16}/></button></div></div>)}</div>
 <p className="studio-small">{tr("For one recording per part, leave starts at 00:00. For a shared recording, add each part start; playback ends each part at the next divider automatically. An explicit end overrides that divider.")}</p></section>;
}

function TimestampInput({label,value,onChange,disabled}:{label:string;value:number;onChange:(value:number)=>void;disabled:boolean}){
 const {ui:tr}=useUiLocale();
 const [text,setText]=useState(audioTime(value)),[error,setError]=useState('');
 return <label>{label}<input aria-label={label} placeholder="mm:ss" value={text} disabled={disabled} onChange={e=>{setText(e.target.value);setError('')}} onBlur={()=>{const m=/^(\d+):([0-5]\d)$/.exec(text.trim()),seconds=m?Number(m[1])*60+Number(m[2]):/^\d+$/.test(text.trim())?Number(text):NaN;if(!Number.isFinite(seconds)){setError('Enter mm:ss, such as 08:35.');return}onChange(seconds);setText(audioTime(seconds))}}/>{error&&<small role="alert">{tr(error)}</small>}</label>;
}
