import {doc,FieldPath,getDocFromServer,runTransaction,type DocumentData,type DocumentReference,type DocumentSnapshot} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {roleForIdentity} from './access';
import {cleanLayout} from './importer';
import {contentHash} from './importIdentity';
import {firestoreAdapter} from './firestoreAdapter';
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
  const plan=planReadingEdits(edits,meta,parts,keys,readingPatchHtmlPolicy);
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
