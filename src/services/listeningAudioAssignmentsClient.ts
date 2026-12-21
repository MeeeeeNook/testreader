import {doc,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {planListeningAudioAssignment,type ListeningAudioCheck,type ListeningAudioManifest,type ListeningAudioPart,type ListeningAudioRow} from './listeningAudioAssignments';

type Reader=(r:DocumentReference)=>Promise<DocumentSnapshot>;
function owner(expected?:string){
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(expected&&expected!==user.uid))throw Error('Verified owner access is required.');
 return user.uid;
}

function checkPublicClip(part:ListeningAudioPart,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  if(signal.aborted){reject(Error('Audio review was canceled.'));return;}
  const media=new Audio();
  const finish=(error?:Error)=>{
   clearTimeout(timer);signal.removeEventListener('abort',cancel);media.onloadedmetadata=null;media.onerror=null;
   media.removeAttribute('src');media.load();if(error)reject(error);else resolve();
  };
  const cancel=()=>finish(Error('Audio review was canceled.'));
  const timer=setTimeout(()=>finish(Error('Timing out reading metadata from '+part.clip.name+'.')),12000);
  signal.addEventListener('abort',cancel,{once:true});media.preload='metadata';media.crossOrigin='anonymous';
  media.onloadedmetadata=()=>{
   const reviewedLength=part.end-part.start;
   if(!Number.isFinite(media.duration)||Math.abs(media.duration-reviewedLength)>1.5)finish(Error(part.clip.name+' duration differs from the offline cut.'));
   else finish();
  };
  media.onerror=()=>finish(Error(part.clip.name+' is not playable at its public URL.'));
  media.src=part.clip.url;
 });
}
async function readPlan(row:ListeningAudioRow,read:Reader){
 const ref=doc(db,'tests',row.testId),snap=await read(ref);
 const refs=new Map(row.parts.map(p=>[p.sectionId,doc(ref,'sections',p.sectionId)]));
 const sections=new Map(await Promise.all([...refs].map(async ([id,partRef])=>[id,(await read(partRef)).data()] as const)));
 const plan=planListeningAudioAssignment(row,snap.id,snap.data(),sections);
 return {ref,refs,plan};
}
export async function verifyListeningUploadTargets(manifest:ListeningAudioManifest,signal:AbortSignal){
 const uid=owner();
 for(const row of manifest.tests){
  if(signal.aborted)throw Error('Audio review was canceled.');
  owner(uid);await readPlan(row,getDocFromServer);
 }
 owner(uid);if(signal.aborted)throw Error('Audio review was canceled.');
}
export async function reviewListeningAudioAssignments(manifest:ListeningAudioManifest,signal:AbortSignal,reviewed?:ListeningAudioCheck[],progress?:(done:number,total:number)=>void){
 const uid=owner();
 const byId=new Map(manifest.tests.map(t=>[t.testId,t]));
 const approved=reviewed?.filter(r=>r.ready);
 if(approved&&(!approved.length||new Set(approved.map(r=>r.testId)).size!==approved.length||approved.some(r=>!byId.has(r.testId))))throw Error('Run a successful dry run of this exact file first.');
 const tests=approved?approved.map(r=>byId.get(r.testId)!):manifest.tests;
 const results:ListeningAudioCheck[]=[],rollback:Array<ReturnType<typeof planListeningAudioAssignment>['rollback']&{updatedAt:number}>=[];
 progress?.(0,tests.length);
 // Four metadata requests max; no media bytes are moved or uploaded by this tool.
 for(const row of tests){
  if(signal.aborted)break;
  try{
   owner(uid);
   const before=await readPlan(row,getDocFromServer);
   await Promise.all(row.parts.map(part=>checkPublicClip(part,signal)));
   owner(uid);if(signal.aborted)break;
   if(approved){
    const saved=await runTransaction(db,async tx=>{
     owner(uid);const {ref,refs,plan}=await readPlan(row,target=>tx.get(target));owner(uid);
     if(signal.aborted)throw Error('Audio review was canceled.');
     const updatedAt=Math.max(Date.now(),row.baselineUpdatedAt+1);
     for(const {sectionId,...audioOnly} of plan.updates)tx.update(refs.get(sectionId)!,audioOnly);
     tx.update(ref,{audioFiles:plan.audioFiles,updatedAt});
     return {...plan.rollback,updatedAt};
    });
    rollback.push(saved);
   }
   results.push({testId:row.testId,title:before.plan.title,ready:true,message:approved?'Four exact clips assigned; original retained.':'Four exact sections and clip durations verified.'});
  }catch(error){
   if(signal.aborted)break;
   results.push({testId:row.testId,title:row.testId,ready:false,message:error instanceof Error?error.message:'Audio was not changed.'});
  }
  progress?.(results.length,tests.length);
 }
 if(rollback.length)firestoreAdapter.clearRoleCache();
 return {results,rollback,complete:!signal.aborted&&results.length===tests.length};
}
