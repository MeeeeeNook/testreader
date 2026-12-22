import {parseVietnameseReview,repairVietnameseEmphasis} from './cambridgeVietnameseRepair';
import {moveQ3Test12TranscriptSentence,q3Test12TranscriptMove} from './q3Test12TranscriptMove';
import {doc,FieldPath,getDocFromServer,runTransaction,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {firestoreAdapter} from './firestoreAdapter';
import {requestJson} from './apiRequest';
import {readingPatchHtmlPolicy,type ReadingPatchCheck} from './readingPatchClient';
import {draftQuestionWordingHtml,draftTranscriptAppendHtml,groupListeningRepairs,listeningOptionSnapshot,parseListeningRepair,planListeningRepairs,q3RecordingSnapshot,type ListeningBatch,type ListeningMeta,type ListeningEdit} from './listeningRepair';
type Reader=(ref:DocumentReference)=>Promise<DocumentSnapshot>;
function owner(uid?:string) {
 const user=auth.currentUser;
 if(!user||roleForIdentity(user)!=='admin'||(uid&&uid!==user.uid))throw Error('Sign in again as the verified owner.');
 return user.uid;
}
async function readPlan(testId:string,edits:ListeningEdit[],read:Reader){
 const metaRef=doc(db,'tests',testId),keyRef=doc(db,'test_keys',testId);
 const [m,k]=await Promise.all([read(metaRef),read(keyRef)]);
 if(!m.exists()||!k.exists())throw Error('Listening test or private key document is missing.');
 const meta=m.data() as ListeningMeta;
 const known=new Set(meta.sectionSummaries?.map(s=>s.id));
 if(edits.some(e=>!known.has(e.sectionId)))throw Error('Review part is no longer in the Listening catalogue.');
 const refs=new Map([...new Set(edits.map(e=>e.sectionId))].map(id=>[id,doc(metaRef,'sections',id)]));
 const parts=new Map(await Promise.all([...refs].map(async ([id,ref])=>{
  const p=await read(ref);
  if(!p.exists())throw Error('Listening part '+id+' is missing.');
  return [id,p.data()] as const;
 })));
 const keys=k.data();
 if(edits.some(e=>e.field==='q3Test12TranscriptMove'||e.field==='cambridgeVietnameseRepair')&&keys.testId!==testId)throw Error('The exact private key document has changed.');
 const plan=planListeningRepairs(edits,meta,parts as Parameters<typeof planListeningRepairs>[2],keys,readingPatchHtmlPolicy.isTextOnly);
 return {meta,metaRef,keyRef,refs,plan};
}
export async function reviewListeningRepair(batch:ListeningBatch,checkedIds?:string[]):Promise<ReadingPatchCheck[]> {
 const uid=owner(),grouped=groupListeningRepairs(batch);
 if(checkedIds&&(checkedIds.length!==grouped.size||new Set(checkedIds).size!==grouped.size||checkedIds.some(id=>!grouped.has(id))))throw Error('Every test in this exact file must pass its dry run first.');
 const result:ReadingPatchCheck[]=[];
 for(const [testId,edits] of grouped){
  owner(uid);
  try{
   const title=!checkedIds?(await readPlan(testId,edits,getDocFromServer)).meta.title:
    await runTransaction(db,async tx=>{
     owner(uid);
     const {meta,metaRef,keyRef,refs,plan}=await readPlan(testId,edits,ref=>tx.get(ref));
     const updatedAt=Math.max(Date.now(),meta.updatedAt+1);
     owner(uid);
     if('optionWrite' in plan&&plan.optionWrite){
      const {sectionId,slotId,options}=plan.optionWrite;
      tx.update(refs.get(sectionId)!,new FieldPath('slots',slotId,'options'),options);
     }
     if('slotLabelWrite' in plan&&plan.slotLabelWrite){
      const {sectionId,slotId,label}=plan.slotLabelWrite;
      tx.update(refs.get(sectionId)!,new FieldPath('slots',slotId,'label'),label);
     }
     for(const e of plan.publicEdits)tx.update(refs.get(e.sectionId)!,{questionHtml:e.after});
     for(const e of plan.privateEdits){
      const path=e.field==='answer'?new FieldPath('keys',String(e.questionNumber),'answer'):new FieldPath('transcripts',e.sectionId);
      tx.update(keyRef,path,e.after);
     }
     if(plan.privateEdits.length)tx.update(keyRef,{updatedAt});
     tx.update(metaRef,{updatedAt});
     return meta.title;
    });
   if(checkedIds)firestoreAdapter.clearRoleCache();
   result.push({testId,title:title||testId,editCount:edits.length,ready:true,message:checkedIds?'Applied':'Ready'});
  }catch(error){result.push({testId,title:testId,editCount:edits.length,ready:false,message:error instanceof Error?error.message:'Not changed.'});}
 }
 owner(uid);return result;
}

/** Match the existing admin session; the pinned restoration and private key values stay server-only. */
export async function restoreCam16ListeningControls(baselineUpdatedAt?:number) {
 const uid=owner();
 const result=await requestJson<{baselineUpdatedAt:number;prompts?:{number:number;label:string;answer:string}[]}>('/api/admin/listening/cam16-test2-restore',
  baselineUpdatedAt===undefined?{mode:'check'}:{mode:'apply',baselineUpdatedAt,confirmed:true},()=>auth.currentUser);
 owner(uid);
 if(baselineUpdatedAt!==undefined)firestoreAdapter.clearRoleCache();
 return result;
}

/** Read only the target into the owner-local draft; no write and no unrelated keys returned. */
export async function draftListeningTranscriptAppend(input:{testId:string;sectionId:string;sha256:string;startSeconds:number;endSeconds:number;text:string;evidence:string}){
 const uid=owner(),{testId,sectionId,sha256,startSeconds,endSeconds}=input;
 if(!/^[\w-]{1,128}$/.test(testId)||!/^p[0-3]$/.test(sectionId))throw Error('Enter the exact test ID and section ID (p0–p3).');
 const suffix=draftTranscriptAppendHtml(input.text);
 const [meta,keys]=await Promise.all([getDocFromServer(doc(db,'tests',testId)),getDocFromServer(doc(db,'test_keys',testId))]);
 owner(uid);
 const m=meta.data(),k=keys.data();
 if(m?.status!=='published'||m.skill!=='listening'||m.id!==testId||k?.testId!==testId||!m.sectionSummaries?.some((s:{id:string})=>s.id===sectionId))throw Error('Exact published Listening test or section not found.');
 const before=k.transcripts?.[sectionId];
 if(typeof before!=='string'||!before.trim())throw Error('Existing private transcript not found.');
 return parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[{
  testId,sectionId,baselineUpdatedAt:m.updatedAt,field:'transcriptAppend',before,after:before+suffix,
  recording:{sha256,startSeconds,endSeconds},evidence:input.evidence,
 }]}));
}

export async function draftListeningQuestionWording(input:{testId:string;sectionId:string;before:string;after:string;evidence:string}){
 const uid=owner(),{testId,sectionId}=input;
 if(!/^[\w-]{1,128}$/.test(testId)||!/^p[0-3]$/.test(sectionId))throw Error('Enter the exact test ID and section ID (p0–p3).');
 const root=doc(db,'tests',testId);
 const [meta,part]=await Promise.all([getDocFromServer(root),getDocFromServer(doc(root,'sections',sectionId))]);
 owner(uid);
 const m=meta.data(),p=part.data();
 if(m?.status!=='published'||m.skill!=='listening'||m.id!==testId||p?.id!==sectionId||p.testId!==testId||!m.sectionSummaries?.some((s:{id:string})=>s.id===sectionId)||typeof p.questionHtml!=='string')
  throw Error('Exact published Listening test or section not found.');
 const before=p.questionHtml,after=draftQuestionWordingHtml(before,input.before,input.after);
 if(!readingPatchHtmlPolicy.isTextOnly(before,after))throw Error('The correction would affect question layout or controls.');
 return parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[{
  testId,sectionId,baselineUpdatedAt:m.updatedAt,field:'questionHtml',before,after,evidence:input.evidence,
 }]}));
}

export async function draftListeningOptionLabel(input:{testId:string;sectionId:string;questionNumber:number;before:string;after:string;evidence:string}){
 const uid=owner(),{testId,sectionId,questionNumber,before,after,evidence}=input;
 if(!/^[\w-]{1,128}$/.test(testId)||!/^p[0-3]$/.test(sectionId)||!Number.isSafeInteger(questionNumber)||questionNumber<1||questionNumber>100)
  throw Error('Enter the exact test, part and question number.');
 const root=doc(db,'tests',testId);
 const [m,p,k]=await Promise.all([getDocFromServer(root),getDocFromServer(doc(root,'sections',sectionId)),getDocFromServer(doc(db,'test_keys',testId))]);
 owner(uid);
 const meta=m.data(),part=p.data(),keys=k.data();
 if(meta?.status!=='published'||meta.skill!=='listening'||meta.id!==testId||part?.id!==sectionId||part.testId!==testId||keys?.testId!==testId)
  throw Error('Exact published Listening test or section not found.');
 const candidates=Object.entries(part.slots??{}).filter(([,s])=> {
  const slot=s as {numbers?:number[]};return slot.numbers?.includes(questionNumber);
 });
 if(candidates.length!==1)throw Error('Expected exactly one answer control for this question.');
 const [slotId,control]=candidates[0];
 const slot=control as {type?:string;numbers:number[];options?:{value:string;label:string}[]};
 const options=slot.options;
 const group=slot.type==='multi'?slot.numbers.map(n=>[n,keys.keys?.[n]?.answer]):undefined;
 const key=keys.keys?.[questionNumber]?.answer;
 if(!Array.isArray(options)||typeof key!=='string')throw Error('Missing exact options or stored choice.');
 const batch=parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[{
  testId,sectionId,questionNumber,baselineUpdatedAt:meta.updatedAt,field:'optionLabel',before,after,evidence,
  option:{slotId,key,snapshot:listeningOptionSnapshot(options),...(group?{group}:{})},
 }]}));
 planListeningRepairs(batch.edits,meta as ListeningMeta,new Map([[sectionId,part as Parameters<typeof planListeningRepairs>[2] extends Map<string,infer T>?T:never]]),keys,readingPatchHtmlPolicy.isTextOnly);
 return batch;
}

export async function draftQ3Test12ListeningTranscriptMove(){
 const uid=owner(),{testId,to,from}=q3Test12TranscriptMove;
 const test=doc(db,'tests',testId);
 const [m,k,a,b]=await Promise.all([getDocFromServer(test),getDocFromServer(doc(db,'test_keys',testId)),
  getDocFromServer(doc(test,'sections',to)),getDocFromServer(doc(test,'sections',from))]);
 owner(uid);
 const meta=m.data(),keys=k.data(),part2=a.data(),part3=b.data();
 const before2=keys?.transcripts?.[to],before3=keys?.transcripts?.[from];
 if(meta?.id!==testId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||keys?.testId!==testId
  ||part2?.id!==to||part2.testId!==testId||part3?.id!==from||part3.testId!==testId
  ||typeof before2!=='string'||typeof before3!=='string')throw Error('The exact published Q3 Test 12 and both private transcripts are required.');
 const moved=moveQ3Test12TranscriptSentence(before2,before3);
 const evidence='The sentence is spoken in Part 2 around 07:30–07:47 after the line about daubing. Part 3 starts with Emma and Nick.';
 const common={testId,baselineUpdatedAt:meta.updatedAt,field:'q3Test12TranscriptMove',evidence};
 return parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[
  {...common,sectionId:to,before:before2,after:moved.part2,audioSnapshot:q3RecordingSnapshot(part2)},
  {...common,sectionId:from,before:before3,after:moved.part3,audioSnapshot:q3RecordingSnapshot(part3)},
 ]}));
}

export async function draftCambridgeVietnameseRepair(raw:string):Promise<ListeningBatch>{
 const uid=owner(),targets=parseVietnameseReview(raw);
 const edits=await Promise.all(targets.map(async ({testId,sectionId,edits:translationEdits})=>{
  const [m,k]=await Promise.all([getDocFromServer(doc(db,'tests',testId)),getDocFromServer(doc(db,'test_keys',testId))]);
  owner(uid);
  const meta=m.data(),keys=k.data(),before=keys?.transcripts?.[sectionId];
  if(meta?.id!==testId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||
    keys?.testId!==testId||typeof before!=='string')throw Error('The reviewed Cambridge Part 1 source is missing.');
  return {testId,sectionId,baselineUpdatedAt:meta.updatedAt,field:'cambridgeVietnameseRepair',translationEdits,before,
   after:repairVietnameseEmphasis(before,translationEdits),evidence:translationEdits.length+' corrupt Vietnamese lines; exact English and surrounding HTML retained.'};
 }));
 return parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits}));
}
