import {doc,FieldPath,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import type {ReadingPatchCheck} from './readingPatchClient';
import {groupListeningExplanationReview,planListeningExplanationReview,type ListeningExplanationBatch,type ListeningExplanationItem,type ListeningExplanationMeta} from './listeningExplanationReview';

function owner(expected?:string){
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(expected&&user.uid!==expected))throw Error('Sign in again as the verified owner.');
 return user.uid;
}
type Read=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
async function getPlan(testId:string,items:ListeningExplanationItem[],read:Read){
 const metaRef=doc(db,'tests',testId),keyRef=doc(db,'test_keys',testId);
 const [m,k]=await Promise.all([read(metaRef),read(keyRef)]);
 if(!m.exists()||!k.exists())throw Error('Published test or private key document is missing.');
 const meta=m.data() as ListeningExplanationMeta;
 const ids=[...new Set(items.map(i=>i.sectionId))];
 const parts=new Map(await Promise.all(ids.map(async id=>{
  const p=await read(doc(metaRef,'sections',id));
  if(!p.exists())throw Error('Exact Listening part '+id+' is missing.');
  return [id,p.data()] as const;
 })));
 const plan=await planListeningExplanationReview(items,meta,parts as Parameters<typeof planListeningExplanationReview>[2],k.data());
 return {meta,metaRef,keyRef,plan};
}
export async function reviewListeningExplanations(batch:ListeningExplanationBatch,checkedIds?:string[]):Promise<ReadingPatchCheck[]>{
 const uid=owner(),groups=groupListeningExplanationReview(batch);
 if(checkedIds&&(checkedIds.length!==groups.size||new Set(checkedIds).size!==groups.size||checkedIds.some(id=>!groups.has(id))))throw Error('Every test in this exact explanation file must pass a dry run first.');
 const results:ReadingPatchCheck[]=[];
 for(const [testId,items] of groups){
  owner(uid);
  try{
   const title=checkedIds?await runTransaction(db,async tx=>{
    owner(uid);
    const {meta,metaRef,keyRef,plan}=await getPlan(testId,items,ref=>tx.get(ref));
    const updatedAt=Math.max(Date.now(),meta.updatedAt!+1);
    owner(uid);
    for(const e of plan)tx.update(keyRef,new FieldPath('keys',String(e.questionNumber),'explanationHtml'),e.html);
    tx.update(keyRef,{updatedAt});
    tx.update(metaRef,{updatedAt});
    return meta.title;
   }):(await getPlan(testId,items,getDocFromServer)).meta.title;
   results.push({testId,title:title||testId,editCount:items.length,ready:true,message:checkedIds?'Applied':'Ready'});
  }catch(e){results.push({testId,title:testId,editCount:items.length,ready:false,message:e instanceof Error?e.message:'Not changed.'});}
 }
 owner(uid);if(checkedIds&&results.some(r=>r.ready))firestoreAdapter.clearRoleCache();
 return results;
}
