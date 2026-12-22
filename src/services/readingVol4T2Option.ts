// One reviewed distractor from the exact owner export. No generic option editing.
import {structuralMapHash as sha} from './listeningStructuralMaps';
import type {ReadingEdit,SourceMeta,SourcePart,Planned,SourceKeys} from './readingPatch';
const id='test_d18357a9-ba48-4bae-827c-f91ccb242178',sectionId='p2',slotId='s11';
const revision=1792789077017;
const before='It allowed pterosaurs to glide rather than fly.',after='It increased the speed pterosaurs could reach in the air.';
const layoutSha='7bcce80771a01d9670c2353d0ab0200689d2cc4e83187caed3b8b73e6e3b9fc4';
const keySha='1c052b58ba903d1773f71ac1272eed6489842fbeefbc71d75d7e356847387afa';
export function isExactVol4T2OptionEdit(row:Record<string,unknown>){
 return Object.keys(row).sort().join(',')==='after,baselineUpdatedAt,before,evidence,field,sectionId,slotId,testId'&&
  row.field==='vol4t2q38Option'&&row.testId===id&&row.sectionId===sectionId&&row.slotId===slotId&&row.baselineUpdatedAt===revision&&
  row.before===before&&row.after===after&&typeof row.evidence==='string'&&!!row.evidence.trim()&&row.evidence.length<=5000;
}
function canonical(v:unknown):string{
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object'){const o=v as Record<string,unknown>;return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';}
 if(v===undefined)throw Error('Exact reviewed field is missing.');
 return JSON.stringify(v);
}
const tags=(html:string)=>Array.from(html.matchAll(/data-slot=['"]([^'"]+)['"]/g),m=>m[1]);
export async function planReadingVol4T2Option(edits:ReadingEdit[],meta:SourceMeta,parts:SourcePart[],privateKeys:SourceKeys):Promise<Planned>{
 if(edits.length!==1||!isExactVol4T2OptionEdit(edits[0])||meta.id!==id||meta.skill!=='reading'||meta.status!=='published'||meta.deletedAt||meta.updatedAt!==revision||
    privateKeys.testId!==id||!Array.isArray(meta.sectionSummaries)||JSON.stringify(meta.sectionSummaries.map(x=>x.id))!=='["p0","p1","p2"]'||
    parts.length!==3||JSON.stringify(parts.map(p=>p.id).sort())!=='["p0","p1","p2"]')throw Error('The exact reviewed Q38 test, revision or inventory changed.');
 const p=parts.find(part=>part.id===sectionId)!;
 const summary=meta.sectionSummaries.find(x=>x.id===sectionId) as {id:string;index?:number;title?:string};
 if(p.testId!==id||p.index!==2||summary?.index!==2||summary?.title!==p.title||p.title!=='How a prehistoric predator took to the skies'||
    typeof p.passageHtml!=='string'||typeof p.questionHtml!=='string'||!p.slots||!Array.isArray(p.questions)||
    await sha(canonical({passageHtml:p.passageHtml,questionHtml:p.questionHtml,slots:p.slots,questions:p.questions}))!==layoutSha)
  throw Error('Reviewed Q38 question, passage or control layout changed.');
 const slot=p.slots[slotId],qs=parts.flatMap(part=>part.questions.filter(q=>q.number===38).map(q=>({part,q})));
 const expected=['It was in an unexpected position.','It existed only in large species of pterosaurs.',before,before];
 if(slot?.id!==slotId||slot.type!=='radio'||JSON.stringify(slot.numbers)!=='[38]'||slot.label!=='What did Professor Wilkinson discover about a bone in pterosaurs called a pteroid?'||
   !Array.isArray(slot.options)||slot.options.length!==4||slot.options.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==expected[i])||
   Object.values(p.slots).filter((o:any)=>o.numbers?.includes(38)).length!==1||tags(p.questionHtml+'\n'+p.passageHtml).filter(x=>x===slotId).length!==1||
   qs.length!==1||qs[0].part!==p||qs[0].q.kind!=='multiple_choice_one'||qs[0].q.missing!==false)
  throw Error('Reviewed Q38 radio control or choices changed.');
 const key=privateKeys.keys?.['38'];
 if(!key||key.kind!=='multiple_choice_one'||key.answer!=='A'||key.missing===true||
    await sha(canonical({kind:key.kind,answer:key.answer,missing:key.missing===true,referenceQuote:key.referenceQuote??'',explanationHtml:key.explanationHtml??''}))!==keySha)
  throw Error('Reviewed Q38 correct answer, reference or explanation changed.');
 const options=slot.options.map((o:any)=>o.value==='D'?{...o,label:after}:o);
 // The projected full copy is used for contentHash by the existing client.
 // Only the one option array is written in the reviewed owner transaction.
 const nextParts=parts.map(part=>part.id===sectionId?{...part,slots:{...part.slots,[slotId]:{...slot,options}}}:{...part}).sort((a,b)=>(a.index??0)-(b.index??0));
 return {parts:nextParts,keyRows:{...privateKeys.keys},sectionChanges:new Map(),changedKeys:new Map(),slotChanges:[],optionChanges:[{sectionId,slotId,options}]};
}
