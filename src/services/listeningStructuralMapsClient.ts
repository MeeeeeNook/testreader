import {doc,FieldPath,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {groupStructuralMaps,planStructuralMaps,type StructuralMapsPacket,type StructuralMapCase} from './listeningStructuralMaps';
type Reader=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
export type StructuralMapResult={testId:string;title:string;ready:boolean;message:string};
function owner(expected?:string){
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(expected&&expected!==user.uid))throw Error('Verified owner access is required.');
 return user.uid;
}
async function readPlan(cases:StructuralMapCase[],revision:number,testId:string,read:Reader){
 const target=doc(db,'tests',testId),keyRef=doc(db,'test_keys',testId);
 const refs=new Map(cases.map(c=>[c.sectionId,doc(target,'sections',c.sectionId)]));
 const [meta,keys,sections]=await Promise.all([read(target),read(keyRef),Promise.all([...refs].map(async([id,ref])=>[id,(await read(ref)).data()] as const))]);
 if(meta.id!==testId||keys.id!==testId)throw Error('Exact test identity no longer matches.');
 const plan=await planStructuralMaps(cases,revision,testId,meta.data(),new Map(sections),keys.data());
 return {target,keyRef,refs,plan};
}
export async function reviewStructuralMaps(packet:StructuralMapsPacket,verified?:StructuralMapResult[]){
 const uid=owner(),groups=groupStructuralMaps(packet),results:StructuralMapResult[]=[];
 const ids=verified?.filter(r=>r.ready).map(r=>r.testId);
 if(ids&&(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!groups.has(id))))throw Error('Dry run the exact reviewed packet before applying it.');
 for(const [testId,cases] of groups){
  if(ids&&!ids.includes(testId))continue;
  const revision=packet.revisions[testId];
  try{
   owner(uid);
   const title=verified?await runTransaction(db,async tx=>{
    owner(uid);const {target,keyRef,refs,plan}=await readPlan(cases,revision,testId,ref=>tx.get(ref));owner(uid);
    const updatedAt=Math.max(Date.now(),revision+1);
    for(const [id,questionHtml] of plan.patches)tx.update(refs.get(id)!,{questionHtml});
    for(const change of plan.keyChanges)tx.update(keyRef,new FieldPath('keys',String(change.number),change.field),change.after);
    if(plan.keyChanges.length)tx.update(keyRef,{updatedAt});
    tx.update(target,{updatedAt});
    return plan.title;
   }):(await readPlan(cases,revision,testId,getDocFromServer)).plan.title;
   results.push({testId,title,ready:true,message:verified?'Reviewed map and companion repairs saved together.':'Exact questions, slots, keys and PNGs verified.'});
  }catch(error){results.push({testId,title:testId,ready:false,message:error instanceof Error?error.message:'Not changed.'});}
 }
 if(verified&&results.some(r=>r.ready))firestoreAdapter.clearRoleCache();
 return results;
}
