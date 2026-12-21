import {doc,getDocFromServer,runTransaction} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {canonicalCoverUrl,checkCoverRows,checkCoverTarget,type CoverCheck,type CoverEntry,type CoverManifest,type CoverRollbackEntry} from './coverAssignment';

function ownerUid(expected?:string){
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(expected&&expected!==user.uid))throw Error('Verified owner access is required.');
 return user.uid;
}
function verifyPublicCover(entry:CoverEntry,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  if(signal.aborted){reject(Error('Dry run canceled.'));return;}
  // Image load (no CORS with the Admin origin) proves the static asset decodes for students.
  // Do not use a successful HEAD/HTML fallback response as proof that an image exists.
  const image=new Image();
  let done=false;
  const finish=(error?:Error)=>{
   if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
   image.onload=null;image.onerror=null;
   if(error){image.removeAttribute('src');reject(error);}else resolve();
  };
  const abort=()=>finish(Error('Dry run canceled.'));
  const timer=setTimeout(()=>finish(Error('The approved image took too long to load.')),12000);
  signal.addEventListener('abort',abort,{once:true});
  image.onload=()=>image.naturalWidth>0&&image.naturalHeight>0?finish():finish(Error('The approved image could not be decoded.'));
  image.onerror=()=>finish(Error('The approved static image is not available or cannot be decoded.'));
  image.src=canonicalCoverUrl(entry.assetId);
 });
}
export async function previewCoverManifest(manifest:CoverManifest,signal:AbortSignal,progress?:(done:number,total:number)=>void) {
 const uid=ownerUid();
 return checkCoverRows(manifest.entries,async entry=>{
  ownerUid(uid);
  const snap=await getDocFromServer(doc(db,'tests',entry.testId));
  ownerUid(uid);
  const result=checkCoverTarget(entry,snap.id,snap.data());
  await verifyPublicCover(entry,signal);
  ownerUid(uid);
  return {testId:entry.testId,title:result.title,assetId:entry.assetId,ready:true,message:'Default cover; approved image loads'};
 },signal,progress);
}
export async function applyVerifiedCovers(manifest:CoverManifest,reviewed:CoverCheck[],progress?:(done:number,total:number)=>void) {
 const uid=ownerUid();
 const ready=reviewed.filter(r=>r.ready);
 const byTest=new Map(manifest.entries.map(e=>[e.testId,e]));
 if(!ready.length||new Set(ready.map(r=>r.testId)).size!==ready.length||ready.some(r=>byTest.get(r.testId)?.assetId!==r.assetId))
  throw Error('Dry run these exact cover assignments first.');
 const rollback:CoverRollbackEntry[]=[],results:CoverCheck[]=[];
 progress?.(0,ready.length);
 // Each write transaction rechecks the exact live document and writes only the cover URL.
 // Sequential writes keep conflicts, browser demand and failure recovery bounded.
 for(const r of ready){
  const row=byTest.get(r.testId)!;
  try {
   ownerUid(uid);
   const url=canonicalCoverUrl(row.assetId);
   const ref=doc(db,'tests',row.testId);
   const entry=await runTransaction(db,async tx=>{
    ownerUid(uid);
    const latest=await tx.get(ref);
    const state=checkCoverTarget(row,latest.id,latest.data());
    ownerUid(uid);
    tx.update(ref,{coverImage:url});
    return {testId:row.testId,revision:row.baselineUpdatedAt,previousCover:state.previousCover,assignedPath:new URL(url).pathname,assignedUrl:url};
   });
   rollback.push(entry);
   results.push({...r,message:'Cover assigned'});
  }catch(error){results.push({...r,ready:false,message:error instanceof Error?error.message:'Cover unchanged.'});}
  progress?.(results.length,ready.length);
 }
 if(rollback.length)firestoreAdapter.clearRoleCache();
 return {results,rollback};
}
