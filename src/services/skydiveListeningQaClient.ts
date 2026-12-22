import {doc,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {loadSkydivePacket,reviewSkydiveTest,type SkydiveTestSpec} from './skydiveListeningQa';
type Read=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
export type SkydiveRow={testId:string;title:string;ready:boolean;message:string};
function owner(uid?:string){
 const u=auth.currentUser;
 if(!u||roleForIdentity(u)!=='admin'||(uid&&u.uid!==uid))throw Error('Sign in as the verified owner.');
 return u.uid;
}
async function readPlan(spec:SkydiveTestSpec,read:Read){
 const meta=doc(db,'tests',spec.testId),keys=doc(db,'test_keys',spec.testId);
 const parts=new Map(spec.parts.map(p=>[p.sectionId,doc(meta,'sections',p.sectionId)]));
 const [m,k,...s]=await Promise.all([read(meta),read(keys),...Array.from(parts.values(),ref=>read(ref))]);
 if(m.id!==spec.testId||k.id!==spec.testId||!m.exists()||!k.exists()||s.some(x=>!x.exists()))throw Error('Exact test, section or key document is unavailable.');
 const plan=await reviewSkydiveTest(spec,m.data(),new Map(s.map(x=>[x.id,x.data()])),k.data());
 return {meta,keys,parts,plan};
}
export async function runSkydiveQa(raw:string,reviewed?:SkydiveRow[]){
 const uid=owner(), packet=await loadSkydivePacket(raw);
 const selected=reviewed?.filter(r=>r.ready).map(r=>r.testId);
 if(selected&&(!selected.length||new Set(selected).size!==selected.length||selected.some(id=>!packet.tests.some(x=>x.testId===id))))throw Error('Dry run this exact file before applying.');
 const rows:SkydiveRow[]=[];
 for(const spec of packet.tests){
  if(selected&&!selected.includes(spec.testId))continue;
  try{
   owner(uid);
   const title=reviewed?await runTransaction(db,async tx=>{
    owner(uid);const {meta,keys,parts,plan}=await readPlan(spec,ref=>tx.get(ref));owner(uid);
    const updatedAt=Math.max(Date.now(),spec.revision+1);
    for(const [id,writes] of Object.entries(plan.sections))tx.update(parts.get(id)!,writes);
    if(Object.keys(plan.privateWrites).length)tx.update(keys,{...plan.privateWrites,updatedAt});
    tx.update(meta,{updatedAt,...(plan.sectionSummaries?{sectionSummaries:plan.sectionSummaries}:{})});
    return plan.title;
   }):(await readPlan(spec,getDocFromServer)).plan.title;
   rows.push({testId:spec.testId,title,ready:true,message:reviewed?'Applied.':'Exact layout, recording, keys and revisions matched.'});
  }catch(e){rows.push({testId:spec.testId,title:spec.testId,ready:false,message:e instanceof Error?e.message:'Not changed.'});}
 }
 if(reviewed&&rows.some(r=>r.ready))firestoreAdapter.clearRoleCache();
 return rows;
}
