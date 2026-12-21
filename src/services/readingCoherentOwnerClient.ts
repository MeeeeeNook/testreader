import {doc,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {contentHash} from './importIdentity';
import type {EditableTest} from '../types';
import {loadCoherentReading,planCoherentReading,type CoherentReadingTest} from './readingCoherentOwner';
type Read=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
export type CoherentReadingRow={testId:string;title:string;ready:boolean;message:string};
function owner(uid?:string){
 const u=auth.currentUser;
 if(!u||roleForIdentity(u)!=='admin'||(uid&&u.uid!==uid))throw Error('Sign in as the verified owner.');
 return u.uid;
}
async function readPlan(spec:CoherentReadingTest,read:Read){
 const meta=doc(db,'tests',spec.testId),keys=doc(db,'test_keys',spec.testId);
 const parts=new Map(spec.parts.map(p=>[p.sectionId,doc(meta,'sections',p.sectionId)]));
 const [m,k,...s]=await Promise.all([read(meta),read(keys),...Array.from(parts.values(),ref=>read(ref))]);
 if(m.id!==spec.testId||k.id!==spec.testId||!m.exists()||!k.exists()||s.some(x=>!x.exists()))throw Error('Exact three-part Reading data is unavailable.');
 const plan=await planCoherentReading(spec,m.data(),new Map(s.map(x=>[x.id,x.data()])),k.data());
 return {meta,keys,parts,plan};
}
export async function runCoherentReading(raw:string,reviewed?:CoherentReadingRow[]){
 const uid=owner(),packet=await loadCoherentReading(raw);
 const ids=reviewed?.filter(x=>x.ready).map(x=>x.testId);
 if(ids&&(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!packet.tests.some(t=>t.testId===id))))throw Error('Dry run this exact approved Reading file first.');
 const rows:CoherentReadingRow[]=[];
 for(const spec of packet.tests){
  if(ids&&!ids.includes(spec.testId))continue;
  try{
   owner(uid);
   if(reviewed)await runTransaction(db,async tx=>{
    owner(uid);const {meta,keys,parts,plan}=await readPlan(spec,ref=>tx.get(ref));
    const hash=await contentHash({schemaVersion:1,skill:'reading',parts:plan.parts} as EditableTest);owner(uid);
    const updatedAt=Math.max(Date.now(),spec.revision+1);
    for(const [id,values] of plan.sectionWrites)if(Object.keys(values).length)tx.update(parts.get(id)!, values);
    if(Object.keys(plan.privateWrites).length)tx.update(keys,{...plan.privateWrites,updatedAt});
    tx.update(meta,{sectionSummaries:plan.summaries,contentHash:hash,updatedAt});
   });else await readPlan(spec,getDocFromServer);
   rows.push({testId:spec.testId,title:spec.title,ready:true,message:reviewed?'All three matched sections saved together.':'Exact three parts and 40 keys matched.'});
  }catch(e){rows.push({testId:spec.testId,title:spec.title,ready:false,message:e instanceof Error?e.message:'No changes saved.'});}
 }
 if(reviewed&&rows.some(r=>r.ready))firestoreAdapter.clearRoleCache();
 return rows;
}
