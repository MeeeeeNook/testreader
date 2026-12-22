import {groupDiagramBatch,planDiagramBatch,type DiagramBatchSkill,type PreparedDiagramBatchItem} from './readingDiagramBatch';
import {planReadingStructure,type ReadingStructureCase} from './readingStructure';
import {doc,FieldPath,getDocFromServer,runTransaction,type DocumentData,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {cleanLayout} from './importer';
import {contentHash} from './importIdentity';
import {firestoreAdapter} from './firestoreAdapter';
import {planReadingVol4T2Option} from './readingVol4T2Option';
import {groupReadingEdits,planReadingEdits,type ReadingBatch,type ReadingEdit,type SourceMeta,type SourcePart} from './readingPatch';
import type {EditableTest} from '../types';

type Reader = (ref:DocumentReference)=>Promise<DocumentSnapshot>;
export type ReadingPatchCheck = {testId:string;title:string;editCount:number;ready:boolean;message:string};
function ownerUid() {
  const user=auth.currentUser;
  if(!user || roleForIdentity(user)!=='admin') throw Error('Sign in as the verified owner.');
  return user.uid;
}
function requireSameOwner(uid:string) { if(ownerUid()!==uid) throw Error('Account changed. Sign in and review again.'); }

function layoutSkeleton(html:string) {
  const template=document.createElement('template');
  template.innerHTML=html;
  if(template.content.querySelector('script,style,svg,math,iframe,object,embed,template,textarea,title,xmp,plaintext,noscript')) return null;
  const skeleton=(node:Node):unknown=>{
    if(node.nodeType===Node.TEXT_NODE) return '#text';
    if(node.nodeType!==Node.ELEMENT_NODE && node.nodeType!==Node.DOCUMENT_FRAGMENT_NODE) return ['#unchanged',node.nodeName,node.textContent];
    const e=node as Element;
    return [node.nodeName,node.nodeType===Node.ELEMENT_NODE?Array.from(e.attributes,a=>[a.name,a.value]):null,Array.from(node.childNodes,skeleton)];
  };
  return JSON.stringify(skeleton(template.content));
}
export const readingPatchHtmlPolicy={
  isTextOnly(before:string,after:string) {
    // Preserve literal tag/attribute bytes, not just browser-normalized trees.
    const tags=(s:string)=>JSON.stringify(s.match(/<[^>]*>/g)??[]);
    if(tags(before)!==tags(after)) return false;
    const expected=layoutSkeleton(before);
    return expected!==null&&expected===layoutSkeleton(after);
  },
  safeExplanation(value:string) {
    if((value.match(/<[^>]*>/g)??[]).some(tag=>!/^<\/?(?:p|br|strong|em|b|i|u|code|blockquote|ul|ol|li)>$/i.test(tag))) return '';
    return cleanLayout(value);
  },
};
function value(snap:DocumentSnapshot, label:string):DocumentData {
  if(!snap.exists()) throw Error(label+' does not exist.');
  return snap.data();
}

async function readPlan(testId:string,edits:ReadingEdit[],read:Reader) {
  const metaRef=doc(db,'tests',testId), keyRef=doc(db,'test_keys',testId);
  const meta=value(await read(metaRef),'Reading test') as SourceMeta;
  if(meta.id!==testId||meta.skill!=='reading'||meta.deletedAt||!Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length<1||meta.sectionSummaries.length>3||
      meta.sectionSummaries.some(p=>!p||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(p.id))) throw Error('Target is not an editable Reading test.');
  const sectionRefs=new Map(meta.sectionSummaries.map(s=>[s.id,doc(metaRef,'sections',s.id)]));
  if(sectionRefs.size!==meta.sectionSummaries.length)throw Error('The live collection has duplicate section IDs.');
  const [keys,parts]=await Promise.all([
    read(keyRef).then(s=>value(s,'Private answer key')),
    Promise.all([...sectionRefs.entries()].map(([id,ref])=>read(ref).then(s=>{
      const part=value(s,'Section '+id) as SourcePart;
      if(part.id!==id||!Array.isArray(part.questions))throw Error('Live section identity is inconsistent.');
      return part;
    }))),
  ]);
  const plan=edits.some(e=>e.field==='vol4t2q38Option')?await planReadingVol4T2Option(edits,meta,parts,keys):planReadingEdits(edits,meta,parts,keys,readingPatchHtmlPolicy);
  return {metaRef,keyRef,sectionRefs,meta,plan};
}

type Progress=(complete:number,total:number)=>void;
export async function previewReadingPatch(batch:ReadingBatch,progress?:Progress):Promise<ReadingPatchCheck[]> {
  const uid=ownerUid(),results:ReadingPatchCheck[]=[];
  const grouped=[...groupReadingEdits(batch)];
  progress?.(0,grouped.length);
  // A small bounded wave keeps the UI responsive without loading the whole bank.
  for(let start=0;start<grouped.length;start+=5){
    requireSameOwner(uid);
    const wave=await Promise.all(grouped.slice(start,start+5).map(async ([testId,edits])=>{
      try {
        const {meta}=await readPlan(testId,edits,getDocFromServer);
        return {testId,title:String(meta.title||testId),editCount:edits.length,ready:true,message:'Ready to apply'};
      }catch(error){return {testId,title:testId,editCount:edits.length,ready:false,message:error instanceof Error?error.message:'Could not verify the current data.'};}
    }));
    results.push(...wave);progress?.(results.length,grouped.length);
  }
  requireSameOwner(uid);return results;
}

export async function applyReadingPatch(batch:ReadingBatch,checkedTestIds:string[],progress?:Progress):Promise<ReadingPatchCheck[]> {
  const uid=ownerUid(), grouped=groupReadingEdits(batch), results:ReadingPatchCheck[]=[];
  if(checkedTestIds.length!==grouped.size||new Set(checkedTestIds).size!==grouped.size||checkedTestIds.some(id=>!grouped.has(id)))throw Error('All tests in this exact patch must pass dry run first.');
  progress?.(0,grouped.size);
  for(const [testId,edits] of grouped){
    try {
      requireSameOwner(uid);
      const title=await runTransaction(db,async tx=>{
        requireSameOwner(uid);
        const {metaRef,keyRef,sectionRefs,meta,plan}=await readPlan(testId,edits,ref=>tx.get(ref));
        const now=Math.max(Date.now(),meta.updatedAt+1);
        const updated={schemaVersion:1,skill:'reading',parts:plan.parts.map(part=>({...part,questions:part.questions.map(q=>{
          const key=plan.keyRows[String(q.number)]||{};
          return {...q,answer:String(key.answer??''),explanationHtml:String(key.explanationHtml??''),referenceQuote:String(key.referenceQuote??'')};
        })}))} as EditableTest;
        const hash=await contentHash(updated);
        requireSameOwner(uid);
        for(const [sectionId,fields] of plan.sectionChanges) tx.update(sectionRefs.get(sectionId)!,fields);
        for(const change of plan.slotChanges) tx.update(sectionRefs.get(change.sectionId)!,new FieldPath('slots',change.slotId,'label'),change.label);
        for(const change of plan.optionChanges) tx.update(sectionRefs.get(change.sectionId)!,new FieldPath('slots',change.slotId,'options'),change.options);
        for(const [number,fields] of plan.changedKeys) for(const [field,content] of Object.entries(fields))
          tx.update(keyRef,new FieldPath('keys',number,field),content);
        if(plan.changedKeys.size) tx.update(keyRef,{updatedAt:now});
        // No title/order/slot changes: existing catalog summaries/IDs stay intact.
        tx.update(metaRef,{updatedAt:now,contentHash:hash});
        return String(meta.title||testId);
      });
      firestoreAdapter.clearRoleCache();
      results.push({testId,title,editCount:edits.length,ready:true,message:'Applied'});
    }catch(error){results.push({testId,title:testId,editCount:edits.length,ready:false,message:error instanceof Error?error.message:'Not changed.'});}
    progress?.(results.length,grouped.size);
  }
  return results;
}

async function readStructure(c:ReadingStructureCase,read:Reader){
  const metaRef=doc(db,'tests',c.testId),keyRef=doc(db,'test_keys',c.testId);
  const meta=value(await read(metaRef),'Reading test') as SourceMeta;
  if(meta.id!==c.testId||meta.skill!=='reading'||meta.deletedAt||meta.updatedAt!==c.baselineUpdatedAt||
    !Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length<1||meta.sectionSummaries.length>3||
    meta.sectionSummaries.some(p=>!p||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(p.id))) throw Error('This Reading test changed or its live section catalog is invalid.');
  const sectionRefs=new Map(meta.sectionSummaries.map(s=>[s.id,doc(metaRef,'sections',s.id)]));
  if(sectionRefs.size!==meta.sectionSummaries.length||!sectionRefs.has(c.sectionId))throw Error('The live section IDs no longer match.');
  const [keys,parts]=await Promise.all([
    read(keyRef).then(s=>value(s,'Private answer key')),
    Promise.all([...sectionRefs.entries()].map(([id,ref])=>read(ref).then(s=>{
      const part=value(s,'Reading section') as SourcePart;
      if(part.id!==id||!Array.isArray(part.questions))throw Error('Live section identity is inconsistent.');
      return part;
    }))),
  ]);
  const plan=planReadingStructure(c,meta,parts,keys,readingPatchHtmlPolicy.safeExplanation);
  return {meta,metaRef,keyRef,sectionRef:sectionRefs.get(c.sectionId)!,keys,plan};
}
export async function previewReadingStructure(cases:ReadingStructureCase[]):Promise<ReadingPatchCheck[]>{
  const uid=ownerUid(),result:ReadingPatchCheck[]=[];
  for(const c of cases){
    requireSameOwner(uid);
    try{
      const {meta}=await readStructure(c,getDocFromServer);
      result.push({testId:c.testId,title:String(meta.title||c.testId),editCount:c.questionNumbers.length,ready:true,message:'Ready to restore'});
    }catch(error){result.push({testId:c.testId,title:c.testId,editCount:c.questionNumbers.length,ready:false,message:error instanceof Error?error.message:'Not verified.'});}
  }
  requireSameOwner(uid);return result;
}
export async function applyReadingStructure(cases:ReadingStructureCase[],checked:string[]):Promise<ReadingPatchCheck[]>{
  const uid=ownerUid(),result:ReadingPatchCheck[]=[];
  if(cases.length!==checked.length||new Set(checked).size!==cases.length||cases.some(c=>!checked.includes(c.testId)))throw Error('Every exact structural case must pass dry run first.');
  for(const c of cases){
    try{
      requireSameOwner(uid);
      const title=await runTransaction(db,async tx=>{
        requireSameOwner(uid);
        const {meta,metaRef,keyRef,sectionRef,keys,plan}=await readStructure(c,ref=>tx.get(ref));
        const now=Math.max(Date.now(),meta.updatedAt+1);
        const test={schemaVersion:1,skill:'reading',parts:plan.parts.map(part=>({...part,questions:part.questions.map(q=>{
          const key=plan.privateChanges.get(q.number)??keys.keys?.[String(q.number)]??{};
          return {...q,answer:String(key.answer??''),explanationHtml:String(key.explanationHtml??''),referenceQuote:String(key.referenceQuote??'')};
        })}))} as EditableTest;
        const hash=await contentHash(test);
        requireSameOwner(uid);
        tx.update(sectionRef,plan.sectionWrites);
        for(const [number,fields] of plan.privateChanges)for(const [field,content] of Object.entries(fields)){
          tx.update(keyRef,new FieldPath('keys',String(number),field),content);
        }
        tx.update(keyRef,{updatedAt:now});
        tx.update(metaRef,{...plan.metadata,updatedAt:now,contentHash:hash});
        return String(meta.title||c.testId);
      });
      firestoreAdapter.clearRoleCache();
      result.push({testId:c.testId,title,editCount:c.questionNumbers.length,ready:true,message:'Restored'});
    }catch(error){result.push({testId:c.testId,title:c.testId,editCount:c.questionNumbers.length,ready:false,message:error instanceof Error?error.message:'Not changed.'});}
  }
  return result;
}

async function readDiagramBatch(testId:string,items:PreparedDiagramBatchItem[],read:Reader,skill:DiagramBatchSkill){
 const metaRef=doc(db,'tests',testId);
 const meta=value(await read(metaRef),'Test') as SourceMeta;
 if(meta.id!==testId||meta.skill!==skill||meta.deletedAt||(skill==='listening'&&meta.status!=='published')||
   !Array.isArray(meta.sectionSummaries)||!meta.sectionSummaries.length||meta.sectionSummaries.length>(skill==='listening'?4:3)||
   meta.sectionSummaries.some(p=>!p||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(p.id)))throw Error('Target is not an editable test for this reviewed skill.');
 const sectionRefs=new Map(meta.sectionSummaries.map(section=>[section.id,doc(metaRef,'sections',section.id)]));
 if(sectionRefs.size!==meta.sectionSummaries.length)throw Error('Live section IDs are invalid.');
 const parts=await Promise.all([...sectionRefs].map(([id,ref])=>read(ref).then(s=>{
  const part=value(s,'Test section') as SourcePart;
  if(part.id!==id||!Array.isArray(part.questions)||typeof part.questionHtml!=='string'||typeof part.passageHtml!=='string')
    throw Error('Live section identity is inconsistent.');
  return part;
 })));
 const keyDoc=value(await read(doc(db,'test_keys',testId)),'Private answer key');
 if(keyDoc.testId!==testId||!keyDoc.keys||typeof keyDoc.keys!=='object'||Array.isArray(keyDoc.keys))
  throw Error('The private key document could not be verified.');
 return {meta,metaRef,sectionRefs,keyDoc,plan:planDiagramBatch(items,meta,parts,skill)};
}
export async function previewReviewedDiagrams(items:PreparedDiagramBatchItem[],skill:DiagramBatchSkill):Promise<ReadingPatchCheck[]>{
 const uid=ownerUid(),result:ReadingPatchCheck[]=[];
 for(const [testId,group] of groupDiagramBatch(items)){
  requireSameOwner(uid);
  try{
   const {meta}=await readDiagramBatch(testId,group,getDocFromServer,skill);
   result.push({testId,title:String(meta.title||testId),editCount:group.length,ready:true,message:'Ready to replace'});
  }catch(error){result.push({testId,title:testId,editCount:group.length,ready:false,message:error instanceof Error?error.message:'Not verified.'});}
 }
 requireSameOwner(uid);
 return result;
}
export async function applyReviewedDiagrams(items:PreparedDiagramBatchItem[],skill:DiagramBatchSkill,checked:string[]):Promise<ReadingPatchCheck[]>{
 const uid=ownerUid(), groups=groupDiagramBatch(items), result:ReadingPatchCheck[]=[];
 if(checked.length!==groups.size||new Set(checked).size!==groups.size||checked.some(id=>!groups.has(id)))throw Error('Every exact test in this batch must pass dry run.');
 for(const [testId,group] of groups){
  try{
   requireSameOwner(uid);
   const title=await runTransaction(db,async tx=>{
    requireSameOwner(uid);
    const {meta,metaRef,sectionRefs,keyDoc,plan}=await readDiagramBatch(testId,group,ref=>tx.get(ref),skill);
    const test={schemaVersion:1,skill,parts:plan.parts.map(part=>({...part,questions:part.questions.map(q=>{
     const key=keyDoc.keys[String(q.number)]||{};
     return {...q,answer:String(key.answer??''),explanationHtml:String(key.explanationHtml??''),referenceQuote:String(key.referenceQuote??'')};
    })}))} as EditableTest;
    const hash=await contentHash(test), now=Math.max(Date.now(),meta.updatedAt+1);
    requireSameOwner(uid);
    for(const [id,questionHtml] of plan.questionHtml) tx.update(sectionRefs.get(id)!,{questionHtml});
    tx.update(metaRef,{contentHash:hash,updatedAt:now});
    return String(meta.title||testId);
   });
   firestoreAdapter.clearRoleCache();
   result.push({testId,title,editCount:group.length,ready:true,message:'Replaced'});
  }catch(error){result.push({testId,title:testId,editCount:group.length,ready:false,message:error instanceof Error?error.message:'Not changed.'});}
 }
 return result;
}

export async function reviewReadingVol8T8Titles(apply:boolean){
 const uid=ownerUid();
 const {readingVol8T8TitlePacket,planReadingVol8T8Titles}=await import('./readingVol8T8Titles');
 const testId=readingVol8T8TitlePacket.testId, metaRef=doc(db,'tests',testId);
 const refs=readingVol8T8TitlePacket.changes.map(c=>doc(db,'tests',testId,'sections',c.sectionId));
 async function read(reader:Reader){
  const [meta,...sections]=await Promise.all([reader(metaRef),...refs.map(ref=>reader(ref))]);
  if(!meta.exists()||sections.some(d=>!d.exists()))throw Error('The reviewed test and both exact sections must exist.');
  return planReadingVol8T8Titles({...meta.data(),id:meta.id},new Map(sections.map(s=>[s.id,{...s.data(),id:s.id}])));
 }
 if(!apply){await read(getDocFromServer);requireSameOwner(uid);return;}
 await runTransaction(db,async tx=>{
  requireSameOwner(uid);const plan=await read(ref=>tx.get(ref));requireSameOwner(uid);
  plan.sectionUpdates.forEach(({title},i)=>tx.update(refs[i],{title}));
  tx.update(metaRef,{...plan.metadata,updatedAt:Math.max(Date.now(),readingVol8T8TitlePacket.updatedAt+1)});
 });
}
