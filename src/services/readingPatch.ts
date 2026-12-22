/* An owner-review file, never fetched from a server or imported as new tests. */
import {isExactVol4T2OptionEdit} from './readingVol4T2Option';
export const READING_PATCH_MAX_BYTES = 18 * 1024 * 1024;
const keyFields = ['answer','explanationHtml','referenceQuote'] as const;
const bodyFields = ['passageHtml','questionHtml'] as const;
type KeyField = typeof keyFields[number];
type BodyField = typeof bodyFields[number];
export type ReadingEdit = {testId:string;sectionId:string;baselineUpdatedAt:number;before:string|null;after:string;evidence:string}
  & ({field:KeyField;questionNumber:number;slotId?:never}|{field:BodyField;questionNumber?:never;slotId?:never}|{field:'slotLabel';slotId:string;questionNumber?:never}|{field:'vol4t2q38Option';slotId:'s11';questionNumber?:never});
export type ReadingBatch = {format:'ielts-reading-review';version:1;edits:ReadingEdit[]};
const isRow = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const validId = (v:unknown):v is string => typeof v==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);

export function parseReadingPatch(input:string): ReadingBatch {
  const data:unknown=JSON.parse(input.replace(/^\uFEFF/,''));
  if(!isRow(data)||data.format!=='ielts-reading-review'||data.version!==1||!Array.isArray(data.edits)||!data.edits.length||data.edits.length>500) throw Error('Expected IELTS Reading audit v1 JSON with 1–500 edits.');
  const seen=new Set<string>();
  const rows=data.edits;
  const edits=rows.map((row: unknown,index):ReadingEdit=>{
    const fail=()=>{throw Error('Invalid or unsupported change at edit '+(index+1)+'.');};
    if(!isRow(row)) return fail();
    const {testId,sectionId,baselineUpdatedAt,before,after,evidence,field,questionNumber,slotId}=row;
    if(!validId(testId)||!validId(sectionId)||typeof baselineUpdatedAt!=='number'||!Number.isSafeInteger(baselineUpdatedAt)||baselineUpdatedAt<1||
        !(typeof before==='string'||before===null)||typeof after!=='string'||after.length>500000||
        typeof evidence!=='string'||!evidence.trim()||evidence.length>5000) return fail();
    const keyEdit=(keyFields as readonly unknown[]).includes(field);
    if(keyEdit ? !(slotId===undefined&&typeof questionNumber==='number'&&Number.isInteger(questionNumber)&&questionNumber>=1&&questionNumber<=200&&after.length<12000) :
        field==='vol4t2q38Option' ? !(rows.length===1&&isExactVol4T2OptionEdit(row)) :
        field==='slotLabel' ? !(validId(slotId)&&questionNumber===undefined&&typeof before==='string'&&after.length<=1000&&!/[<>]/.test(after)) :
        !((bodyFields as readonly unknown[]).includes(field)&&slotId===undefined&&questionNumber===undefined&&typeof before==='string')) return fail();
    if(before===after || (keyEdit && (before??'')===after)) return fail();
    const editKey=[testId,sectionId,questionNumber,slotId,field].join(':');
    if(seen.has(editKey)) throw Error('A patch may edit each field only once.');
    seen.add(editKey);
    return {testId,sectionId,baselineUpdatedAt,before,after,evidence,field,...(keyEdit?{questionNumber}:(field==='slotLabel'||field==='vol4t2q38Option')?{slotId}:{})} as ReadingEdit;
  });
  return {format:'ielts-reading-review',version:1,edits};
}
export function groupReadingEdits(batch:ReadingBatch):Map<string,ReadingEdit[]> {
  const byTest=new Map<string,ReadingEdit[]>();
  for(const edit of batch.edits){
    const list=byTest.get(edit.testId)??[];
    if(list.length && list[0].baselineUpdatedAt!==edit.baselineUpdatedAt) throw Error('Conflicting base versions for '+edit.testId+'.');
    if(list.length>=100)throw Error('A review may change at most 100 fields per test.');
    list.push(edit);byTest.set(edit.testId,list);
  }
  if(byTest.size>100)throw Error('A review may include at most 100 tests.');
  return byTest;
}

export type SourcePart={id:string; index?:number; title:string; passageHtml:string; questionHtml:string; questions:{number:number;kind:string;missing?:boolean}[];slots:Record<string,any>;[key:string]:unknown};
export type SourceMeta={id:string; skill:string; deletedAt?:unknown; updatedAt:number; sectionSummaries:{id:string}[]; [key:string]:unknown};
export type SourceKeys={testId?:string;keys?:Record<string,Record<string,unknown>>; [key:string]:unknown};
export type Planned={parts:SourcePart[]; keyRows:Record<string,Record<string,unknown>>; sectionChanges:Map<string,Partial<Pick<SourcePart,BodyField>>>; changedKeys:Map<string,Partial<Record<KeyField,string>>>;slotChanges:{sectionId:string;slotId:string;label:string}[];optionChanges:{sectionId:string;slotId:string;options:{value:string;label:string}[]}[]};
type HtmlPolicy={safeExplanation:(html:string)=>string;isTextOnly:(before:string,after:string)=>boolean};

/** Build exact field changes from a coherent live snapshot; same function in preview and transaction. */
export function planReadingEdits(
  edits:ReadingEdit[],meta:SourceMeta,parts:SourcePart[],privateKeys:SourceKeys,html:HtmlPolicy
):Planned {
  if(meta.skill!=='reading'||meta.deletedAt||privateKeys.testId!==meta.id) throw Error('Only an existing, non-deleted Reading test with matching private keys can be edited.');
  if(!Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length!==parts.length||new Set(parts.map(p=>p.id)).size!==parts.length||
    meta.sectionSummaries.some(s=>!parts.some(p=>p.id===s.id))) throw Error('Live section inventory is incomplete.');
  const nextParts=parts.map(part=>({...part})).sort((a,b)=>(a.index??0)-(b.index??0));
  const keyRows={...privateKeys.keys};
  const changedKeys:Planned['changedKeys']=new Map();
  const sectionChanges=new Map<string,Partial<Pick<SourcePart,BodyField>>>();
  const slotChanges:Planned['slotChanges']=[];
  for(const edit of edits){
    if(edit.field==='vol4t2q38Option')throw Error('Use the exact verified Q38 option repair planner.');
    if(edit.testId!==meta.id||edit.baselineUpdatedAt!==meta.updatedAt) throw Error('The test changed after review. Export a fresh copy before retrying.');
    const section=nextParts.find(p=>p.id===edit.sectionId);
    if(!section) throw Error('The reviewed section no longer exists.');
    if(edit.field==='passageHtml'||edit.field==='questionHtml'){
      const field=edit.field;
      if(section[field]!==edit.before) throw Error('The reviewed section text changed after review.');
      if(!html.isTextOnly(section[field],edit.after)) throw Error('Text repairs must keep document structure, controls, images and attributes unchanged.');
      section[field]=edit.after;
      sectionChanges.set(section.id,{...sectionChanges.get(section.id),[field]:edit.after});
    }else if(edit.field==='slotLabel'){
      const slot=section.slots?.[edit.slotId];
      if(!slot||slot.label!==edit.before) throw Error('The reviewed slot label changed after review.');
      section.slots={...section.slots,[edit.slotId]:{...slot,label:edit.after}};
      slotChanges.push({sectionId:section.id,slotId:edit.slotId,label:edit.after});
    }else{
      const n=String(edit.questionNumber), matches=nextParts.flatMap(p=>p.questions.filter(q=>q.number===edit.questionNumber).map(q=>({id:p.id,q})));
      if(matches.length!==1||matches[0].id!==section.id||matches[0].q.missing) throw Error('Question number is missing, duplicated or attached to another section.');
      const old=privateKeys.keys?.[n]??{};
      if(old.missing===true) throw Error('A missing question cannot be fixed by a key-only patch.');
      const field=edit.field;
      if((old[field]??'')!==(edit.before??'')) throw Error('The reviewed private key field changed after review.');
      const value=field==='explanationHtml'?html.safeExplanation(edit.after):edit.after;
      if(value!==edit.after) throw Error('Explanation HTML is not in the supported safe format.');
      keyRows[n]={...keyRows[n],[field]:value};
      changedKeys.set(n,{...changedKeys.get(n),[field]:value});
    }
  }
  return {parts:nextParts,keyRows,sectionChanges,changedKeys,slotChanges,optionChanges:[]};
}
