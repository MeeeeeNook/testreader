import {auth} from '../firebase';
import {roleForIdentity} from './access';
import {requestJson} from './apiRequest';
import {verifyListeningUploadTargets} from './listeningAudioAssignmentsClient';
import {preflightListeningClipFiles,validateListeningClipUploadTicket,type PickedListeningClip} from './listeningClipUpload';
import type {ListeningAudioManifest} from './listeningAudioAssignments';

function owner(expected?:string){
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(expected&&expected!==user.uid))throw Error('Verified owner access is required.');
 return user.uid;
}
const clipHash=async (file:File)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
function clipDuration(file:File,signal:AbortSignal){
 return new Promise<number>((resolve,reject)=>{
  if(signal.aborted){reject(Error('Clip verification canceled.'));return;}
  const url=URL.createObjectURL(file),media=new Audio();
  const end=(error?:Error,duration=0)=>{
   clearTimeout(timer);signal.removeEventListener('abort',abort);
   media.onloadedmetadata=null;media.onerror=null;media.removeAttribute('src');media.load();URL.revokeObjectURL(url);
   if(error)reject(error);else resolve(duration);
  };
  const timer=setTimeout(()=>end(Error('Could not load local MP3 metadata: '+file.name)),12000);
  const abort=()=>end(Error('Clip verification canceled.'));
  signal.addEventListener('abort',abort,{once:true});
  media.onloadedmetadata=()=>end(undefined,media.duration);
  media.onerror=()=>end(Error('The local recording could not be decoded: '+file.name));
  media.preload='metadata';media.src=url;
 });
}
export type ListeningUploadReview={manifest:ListeningAudioManifest;files:readonly File[];verified:PickedListeningClip[];uid:string};
export async function inspectListeningUploads(manifest:ListeningAudioManifest,files:readonly File[],signal:AbortSignal):Promise<ListeningUploadReview>{
 const uid=owner();
 const verified=await preflightListeningClipFiles(manifest,files,signal,{hash:clipHash,duration:clipDuration});
 owner(uid);await verifyListeningUploadTargets(manifest,signal);owner(uid);
 return {manifest,files:[...files],verified,uid};
}
export async function sendListeningUploads(review:ListeningUploadReview,signal:AbortSignal,progress?:(done:number,total:number)=>void){
 owner(review.uid);
 // Re-verify entire batch before the first storage ticket. No Firestore writes occur here.
 const checked=await inspectListeningUploads(review.manifest,review.files,signal);
 owner(review.uid);
 let completed=0;
 progress?.(completed,checked.verified.length);
 for(const row of checked.verified){
  owner(review.uid);if(signal.aborted)throw Error('Uploads canceled. Run verification again and retry; identical files are reused.');
  const fetcher:typeof fetch=(input,init)=>fetch(input,{...init,signal:AbortSignal.any([signal,init?.signal||signal])});
  const raw=await requestJson<Parameters<typeof validateListeningClipUploadTicket>[1]>('/api/admin/media/prepare',{sha256:row.sha256,size:row.file.size,contentType:'audio/mpeg'},()=>auth.currentUser,fetcher);
  owner(review.uid);if(signal.aborted)throw Error('Uploads canceled. No test assignments changed.');
  const ticket=validateListeningClipUploadTicket(row,raw);
  if(!ticket.exists){
   // Short-lived signed URL is never shown, saved or logged; use the existing scoped upload ticket.
   let response:Response;
   try{response=await fetch(ticket.url,{method:'PUT',headers:ticket.headers,body:row.file,credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(150000)])});}
   catch{throw Error('The upload could not finish for '+row.file.name+'. Retry with the same file; previously stored clips are reused.');}
   if(!response.ok)throw Error('Storage rejected '+row.file.name+' (HTTP '+response.status+'). No assignments changed.');
  }
  progress?.(++completed,checked.verified.length);
 }
 owner(review.uid);return completed;
}
