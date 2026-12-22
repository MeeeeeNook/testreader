import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useEffect,useRef,useState} from 'react';
import type {ListeningAudioManifest} from '../services/listeningAudioAssignments';
import type {ListeningUploadReview} from '../services/listeningClipUploadClient';

export function ListeningClipUploadPanel({manifest,disabled,onUploaded,onBusy}:{manifest:ListeningAudioManifest;disabled:boolean;onUploaded:()=>void;onBusy:(busy:boolean)=>void}){
 const {ui:tr}=useUiLocale();
 const [files,setFiles]=useState<File[]>([]),[checked,setChecked]=useState<ListeningUploadReview|null>(null);
 const [semantic,setSemantic]=useState(false),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState<'check'|'upload'|null>(null);
 const [error,setError]=useState(''),[status,setStatus]=useState('');
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function run(kind:'check'|'upload',action:(s:AbortSignal)=>Promise<void>){
  if(active.current||disabled)return;
  onBusy(true);const actionController=new AbortController();active.current=actionController;setBusy(kind);setStatus('');setError('');
  try{await action(actionController.signal);}catch(e){setError(e instanceof Error?e.message:'Upload did not complete. No assignments were changed.');}
  finally{active.current=null;setBusy(null);onBusy(false);}
 }
 return <details className="studio-panel">
  <summary>{tr("Optional: upload the exact reviewed local MP3 clips")}</summary>
  <p>{tr("This uploads files to the approved media bucket only. It never updates a live test. Pick all of the manifest’s MP3s under their exact recorded names.")}</p>
  <label className="studio-field">{tr("Local reviewed MP3s ")}<input type="file" accept=".mp3,audio/mpeg" multiple disabled={disabled||!!busy} onChange={e=>{
   if(active.current)return;
   setFiles(Array.from(e.currentTarget.files||[]));e.currentTarget.value='';setChecked(null);setSemantic(false);setConfirmed(false);setError('');setStatus('');
  }}/></label>
  {files.length>0&&<p>{files.length}{tr(" local files selected.")}</p>}
  {error&&<p role="alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {!!files.length&&<button type="button" className="studio-secondary" disabled={disabled||!!busy} onClick={()=>void run('check',async signal=>{
   setChecked(null);setSemantic(false);setConfirmed(false);
   setStatus('Checking names, bytes, MP3 duration and exact published test revisions…');
   const {inspectListeningUploads}=await import('../services/listeningClipUploadClient');
   const review=await inspectListeningUploads(manifest,files,signal);
   setChecked(review);setStatus(review.verified.length+' exact MP3s and all target revisions verified. No files were uploaded.');
  })}>{tr("Verify local clips without uploading")}</button>}
  {!!busy&&<button type="button" className="studio-secondary" onClick={()=>active.current?.abort()}>{tr("Cancel ")}{busy==='upload'?tr("remaining uploads"):tr("verification")}</button>}
  {checked&&<>
   <label><input type="checkbox" checked={semantic} disabled={disabled||!!busy} onChange={e=>{setSemantic(e.target.checked);setConfirmed(false);}}/>{tr(" I listened to the exact source cuts and verified each matches the indicated part and questions.")}</label>
   <label><input type="checkbox" checked={confirmed} disabled={disabled||!!busy||!semantic} onChange={e=>setConfirmed(e.target.checked)}/>{tr(" Upload these exact MP3s to the public practice media bucket. Do not change any tests yet.")}</label>
   <button type="button" className="studio-primary" disabled={disabled||!!busy||!semantic||!confirmed} onClick={()=>void run('upload',async signal=>{
    const {sendListeningUploads}=await import('../services/listeningClipUploadClient');
    const count=await sendListeningUploads(checked,signal,(done,total)=>setStatus(done+' / '+total+' clips stored or reused.'));
    setStatus(count+' exact clips stored or reused. No live tests changed. Run the public clip dry run to review the separate assignment.');setConfirmed(false);onUploaded();
   })}>{tr("Upload verified MP3 clips")}</button>
  </>}
 </details>;
}
