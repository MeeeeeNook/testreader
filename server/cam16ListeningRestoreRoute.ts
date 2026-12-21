import type {Express,Request,Response} from 'express';
import type {Firestore,DocumentSnapshot,DocumentReference} from 'firebase-admin/firestore';
import {AssessmentError} from './assessment';
import {cam16ListeningQuestions,cam16ListeningTestId,cam16ListeningPartId,questionHtmlDigest,planCam16ListeningRestore} from './cam16ListeningRestore';

type Read=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
export function registerCam16ListeningRestore(app:Express,authorize:(req:Request)=>Promise<{isAdmin:boolean;db:Firestore}>,fail:(res:Response,error:unknown)=>unknown){
 app.post('/api/admin/listening/cam16-test2-restore',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
   const {isAdmin,db}=await authorize(req);
   if(!isAdmin)throw new AssessmentError(403,'Administrator access required.');
   const body=req.body;
   const check=body?.mode==='check'&&Object.keys(body).join()==='mode';
   const apply=body?.mode==='apply'&&Object.keys(body).sort().join()==='baselineUpdatedAt,confirmed,mode'&&body.confirmed===true&&Number.isSafeInteger(body.baselineUpdatedAt)&&body.baselineUpdatedAt>0;
   if(!check&&!apply)throw new AssessmentError(400,'Dry run or explicitly confirm this exact Cambridge restoration.');
   const metaRef=db.doc('tests/'+cam16ListeningTestId),partRef=metaRef.collection('sections').doc(cam16ListeningPartId),keysRef=db.doc('test_keys/'+cam16ListeningTestId);
   async function readPlan(read:Read){
    const [m,p,k]=await Promise.all([read(metaRef),read(partRef),read(keysRef)]);
    if(!m.exists||!p.exists||!k.exists)throw new AssessmentError(404,'The exact Cambridge 16 Listening test or private key was not found.');
    const meta=m.data()!,part=p.data()!,keys=k.data()!;
    try{
     const digest=typeof part.questionHtml==='string'?questionHtmlDigest(part.questionHtml):'';
     return planCam16ListeningRestore(meta,part,keys,digest,apply?body.baselineUpdatedAt:undefined);
    }catch(e){throw new AssessmentError(409,e instanceof Error?e.message:'The exact Cambridge restoration could not be verified.');}
   }
   if(check){
    const verified=await readPlan(ref=>ref.get());
    return res.json({baselineUpdatedAt:verified.baselineUpdatedAt,prompts:cam16ListeningQuestions.map(({number,label,answer})=>({number,label,answer}))});
   }
   const updatedAt=await db.runTransaction(async tx=>{
    const plan=await readPlan(ref=>tx.get(ref));
    const updatedAt=Math.max(Date.now(),plan.baselineUpdatedAt+1);
    tx.update(partRef,plan.sectionWrites);
    tx.update(keysRef,{...plan.privateWrites,updatedAt});
    tx.update(metaRef,{...plan.metadata,updatedAt});
    return updatedAt;
   });
   return res.json({baselineUpdatedAt:updatedAt});
  }catch(e){return fail(res,e);}
 });
}
