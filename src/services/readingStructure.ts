import {structuralMapHash} from './listeningStructuralMaps';
import {questionFamily} from './portal';
import type {SourceMeta,SourcePart} from './readingPatch';

type Obj=Record<string,unknown>;
type Delta<T>={before:T;after:T};
type Q=SourcePart['questions'][number];
type PrivateFix={kind:string;missing:false;answer:string;referenceQuote:string;explanationHtml:string};
type Summary={id:string;index:number;title:string;questions:number;kinds:string[]};
export type ReadingStructureCase={testId:string;sectionId:string;baselineUpdatedAt:number;questionNumbers:number[];evidence:string[];publicFields:{questionHtml:Delta<string>;passageHtml?:Delta<string>;slots:Delta<SourcePart['slots']>;questions:Delta<Q[]>};catalogFields:{sectionSummaries?:Delta<Summary[]>;questions?:Delta<number>};privateKeys:Record<string,Delta<Obj|null>>};
export const STRUCTURE_MAX_BYTES=600000;
const isObj=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
const id=(x:unknown)=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const int=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
const keysOnly=(x:unknown,keys:string[])=>isObj(x)&&Object.keys(x).every(k=>keys.includes(k));
const stable=(x:unknown):unknown=>Array.isArray(x)?x.map(stable):isObj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const same=(a:unknown,b:unknown)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const delta=(x:unknown):x is Delta<unknown>=>keysOnly(x,['before','after'])&&Object.hasOwn(x as Obj,'before')&&Object.hasOwn(x as Obj,'after');
const text=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max;
const plain=(x:unknown,max:number):x is string=>text(x,max)&&!/[<>]/.test(x);
const SLOT_ID=(n:number)=>'restored'+n;
const SLOT_HTML=(n:number)=>'<span data-slot="'+SLOT_ID(n)+'"></span>';
const blankRow='<p><span></span></p>\n';
const supportedKinds=['fill_blank','heading','matching_info','multiple_choice_one'];
const fail=(reason:string):never=>{throw Error(reason);};
function assertOk(condition:unknown,reason:string):asserts condition {if(!condition) fail(reason);}
export function parseReadingStructure(input:string):ReadingStructureCase[]{
 const d:unknown=JSON.parse(input.replace(/^\uFEFF/,''));
 assertOk(isObj(d)&&d.format==='ielts-reading-structural-staging'&&d.version===1&&Array.isArray(d.cases)&&d.cases.length>0&&d.cases.length<=10,'Expected 1–10 Reading structural review cases.');
 const seen=new Set<unknown>();
 for(const c of d.cases){
  assertOk(isObj(c)&&id(c.testId)&&id(c.sectionId)&&int(c.baselineUpdatedAt)&&!seen.has(c.testId),'Invalid or repeated test/section identity.');
  seen.add(c.testId);
  const ns=c.questionNumbers;
  assertOk(Array.isArray(ns)&&ns.length>0&&ns.length<=14&&ns.every((n,i)=>int(n)&&n<=80&&(i===0||n>ns[i-1])),'Reviewed question numbers must be unique, sorted and bounded.');
  assertOk(Array.isArray(c.evidence)&&c.evidence.length>0&&c.evidence.length<=10&&c.evidence.every(e=>text(e,2000)&&e.trim()),'Each structural case needs source evidence.');
  const p=c.publicFields,m=c.catalogFields,k=c.privateKeys;
  assertOk(isObj(p)&&keysOnly(p,['questionHtml','passageHtml','slots','questions'])&&isObj(m)&&keysOnly(m,['sectionSummaries','questions'])&&isObj(k)&&same(Object.keys(k).sort(),ns.map(String).sort()),'Unexpected field or private-key mapping.');
  for(const f of ['questionHtml','passageHtml'] as const){
   if(f==='passageHtml'&&!Object.hasOwn(p,f))continue;
   const e=p[f];
   assertOk(delta(e)&&text(e.before,100000)&&text(e.after,100000),'HTML before/after evidence is invalid.');
  }
  for(const f of ['slots','questions'] as const){
   const e=p[f];
   assertOk(delta(e)&&(f==='slots'?isObj(e.before)&&isObj(e.after):Array.isArray(e.before)&&Array.isArray(e.after)),'Missing structural before/after field.');
  }
  for(const e of [...Object.values(m),...Object.values(k)]) assertOk(delta(e),'Missing explicit before/after guard.');
 }
 return d.cases as ReadingStructureCase[];
}
// Approved local packet only. No exam text, choices or answers are shipped here.
const inlineFormat='ielts-reading-inline-owner-v1';
const inlineDigests=new Set([
 '325d68837bf25092d1dbf43b04797a8e052f1bbf578632dc023f297267a96e73',
 '995b6da2e3418d884809091997b1adf2da10af2987e8eb9eb7b6ab7581f90068',
]);
const additionalQ40Digest='e8290ce9631bde20c767dec5091ad049057dd951a0c1741cf538a365971a5f6a';
const additionalQ40Target='test_3d27c76a-4d98-4065-bdf8-39361ee084ed';
const approvedAdditionalQ40=new WeakSet<ReadingStructureCase>();
const approvedInline=new WeakSet<ReadingStructureCase>();
function freezePacket(value:unknown){
 if(value&&typeof value==='object'){
  for(const child of Object.values(value))freezePacket(child);
  Object.freeze(value);
 }
}
export async function loadReadingStructure(input:string):Promise<ReadingStructureCase[]>{
 assertOk(new TextEncoder().encode(input).length<=STRUCTURE_MAX_BYTES,'Reading review packet exceeds the size limit.');
 const packet=JSON.parse(input.replace(/^\uFEFF/,''));
 if(packet?.format!==inlineFormat)return parseReadingStructure(input);
 const digest=await structuralMapHash(input);
 assertOk(inlineDigests.has(digest)||digest===additionalQ40Digest,'Use the exact approved local inline Reading repair packet.');
 const cases=parseReadingStructure(JSON.stringify({...packet,format:'ielts-reading-structural-staging'}));
 for(const c of cases){freezePacket(c);approvedInline.add(c);if(digest===additionalQ40Digest)approvedAdditionalQ40.add(c);}
 return cases;
}
function validateMarkup(before:string,after:string,numbers:number[],htmlField:'passageHtml'|'questionHtml'){
 for(const n of numbers){
  const span=SLOT_HTML(n),notice='<p>'+n+'. Question text is missing from the saved file.</p>';
  if(htmlField==='questionHtml')before=before.replace(notice,'');
  const literal=new RegExp('\\{CAU_'+n+'(?:\\}|(?=[\\s<]))');
  if(literal.test(before))before=before.replace(literal,span);
  else {
   const block='<p>'+span+'</p>\n';
   if(after.includes(block))after=after.replace(block,'');
   else {
    const heading=new RegExp('<div><strong>Paragraph [A-Z] </strong>'+span+'</div>\\n');
    after=after.replace(heading,'');
   }
  }
 }
 if(before===after)return;
 assertOk(htmlField==='questionHtml','Unexpected added passage markup.');
 const next=numbers[numbers.length-1]+1, nextRange=new RegExp('in boxes '+(next+1)+'-(\\d+) on your answer sheet\\.');
 const range=nextRange.exec(before);
 if(range&&Number(range[1])>=next&&before.includes('(Questions '+next+'-'+range[1]+')')){
  before=before.replace(range[0],'in boxes '+next+'-'+range[1]+' on your answer sheet.');
 }
 if(before===after)return;
 for(let n=1;n<=numbers.length;n++){
  const oldBlanks=blankRow.repeat(n);
  if(before.includes(oldBlanks)&&before.replace(oldBlanks,'')===after)return;
 }
 fail('HTML contains edits beyond the reviewed missing controls.');
}
const summarySort=(a:SourcePart,b:SourcePart)=>(a.index??0)-(b.index??0);
const fieldNames=['kind','missing','answer','referenceQuote','explanationHtml'] as const;
function knownKey(raw:unknown){
 if(raw==null)return null;
 assertOk(isObj(raw),'Private key baseline is invalid.');
 return {kind:raw.kind,missing:raw.missing,answer:raw.answer??'',referenceQuote:raw.referenceQuote??'',explanationHtml:raw.explanationHtml??''};
}

export function planReadingStructure(c:ReadingStructureCase,meta:SourceMeta,sections:SourcePart[],keyDoc:{testId?:unknown;keys?:unknown},safeExplanation:(s:string)=>string){
 assertOk(meta.id===c.testId&&meta.skill==='reading'&&!meta.deletedAt&&meta.updatedAt===c.baselineUpdatedAt,'Test version changed; re-verify the reviewed change against a fresh owner export.');
 assertOk(Array.isArray(meta.sectionSummaries)&&meta.sectionSummaries.length===sections.length&&new Set(sections.map(x=>x.id)).size===sections.length&&meta.sectionSummaries.every(s=>sections.some(p=>p.id===s.id)),'Incomplete live section inventory.');
 assertOk(keyDoc.testId===c.testId&&isObj(keyDoc.keys),'Private key document is missing or belongs to another test.');
 const current=sections.find(p=>p.id===c.sectionId);assertOk(current,'Reviewed section no longer exists.');
 const {publicFields:p,questionNumbers:ns}=c;
 for(const field of ['questionHtml','passageHtml','slots','questions'] as const){
  const d=p[field];
  if(d)assertOk(same(current[field],d.before),'Live section no longer matches reviewed '+field+'.');
 }
 const additional=approvedAdditionalQ40.has(c);
 if(additional){
  // This editor-authored additional practice question has no original exam
  // claim. Preserve all existing question numbers and metadata, including
  // live thumbnails absent from owner content exports.
  const ids=['p0','p1','p2'],summaries=meta.sectionSummaries as Summary[];
  const allNumbers=sections.flatMap(s=>s.questions.map(q=>q.number)).sort((a,b)=>a-b);
  const keyNumbers=Object.keys(keyDoc.keys).sort((a,b)=>Number(a)-Number(b));
  const append='\n<p class="group-heading"><span><strong>Question 40 — Additional practice question</strong></span></p>\n<p>Write NO MORE THAN TWO WORDS from the passage for your answer.</p>\n<p><span><strong>40.</strong> Which type of analysis indicated that the region later became very dry? <span data-slot="restored40"></span></span></p>';
  assertOk(c.testId===additionalQ40Target&&c.sectionId==='p2'&&same(ns,[40])&&meta.questions===39&&same(allNumbers,Array.from({length:39},(_,i)=>i+1))&&same(keyNumbers,allNumbers.map(String))&&
    p.passageHtml?.before===current.passageHtml&&p.passageHtml?.after===current.passageHtml&&p.questionHtml.after===p.questionHtml.before+append&&same(Object.keys(c.catalogFields),['questions'])&&
    c.privateKeys['40'].before===null&&same(summaries.map(s=>s.id),ids)&&
    summaries.every((sm,i)=>{const part=sections.find(x=>x.id===ids[i]);return !!part&&part.index===i&&part.testId===c.testId&&sm.index===i&&sm.title===part.title&&sm.questions===13&&part.questions.length===13&&Array.isArray(sm.kinds);})&&
    current.title==='Irish Elk'&&summaries[2].kinds.includes('summary')&&current.passageHtml.includes('pollen analysis indicates the region then became very dry'),
    'The exact additional Q40 baseline or original 1–39 records changed.');
 }
 if(approvedInline.has(c))assertOk((meta as SourceMeta&{status?:string}).status==='published','The approved Reading target must still be published.');
 else validateMarkup(p.questionHtml.before,p.questionHtml.after,ns,'questionHtml');
 if(p.passageHtml)validateMarkup(p.passageHtml.before,p.passageHtml.after,ns,'passageHtml');
 const html=(p.passageHtml?.after??current.passageHtml)+p.questionHtml.after;
 const originalHtml=current.passageHtml+current.questionHtml;
 // Existing slot markers must remain byte-identical and in order after filtering new ones.
 const markers=(s:string)=>[...s.matchAll(/\bdata-slot="([a-zA-Z0-9_-]+)"/g)].map(m=>m[1]);
 const healed=new Set(ns.map(SLOT_ID)), allMarkers=markers(html);
 assertOk(same(allMarkers.filter(slot=>!healed.has(slot)),markers(originalHtml)),'Existing slot markers changed.');
 const slotAdds=Object.keys(p.slots.after).filter(k=>!(k in p.slots.before));
 assertOk(same(slotAdds.sort(),[...healed].sort())&&Object.keys(p.slots.before).every(k=>same(p.slots.before[k],p.slots.after[k])),'Existing controls changed or restored control IDs do not match.');
 const noOverlap=new Set(Object.values(p.slots.before).flatMap(s=>s.numbers));
 const old=p.questions.before, next=p.questions.after;
 const oldTargets=old.filter(q=>ns.includes(q.number));
 assertOk(oldTargets.every(q=>q.missing===true)&&oldTargets.length===new Set(oldTargets.map(q=>q.number)).size,'Only missing or nonexistent questions can be restored.');
 assertOk(next.length===old.length+ns.length-oldTargets.length&&next.every((q,i)=>int(q?.number)&&(i===0||q.number>next[i-1].number)),
  'The new question list has duplicates, missing records, or the wrong order.');
 assertOk(same(old.filter(q=>!ns.includes(q.number)),next.filter(q=>!ns.includes(q.number))),'An unrelated question was edited.');
 assertOk(sections.every(s=>s===current||s.questions.every(q=>!ns.includes(q.number))),'Restored number conflicts with another section.');
 const privateChanges=new Map<number,PrivateFix>();
 for(const n of ns){
  const q=next.find(q=>q.number===n),s=p.slots.after[SLOT_ID(n)],d=c.privateKeys[String(n)];
  assertOk(q&&keysOnly(q,['number','kind','missing'])&&q.missing===false&&supportedKinds.includes(q.kind),'An intended restored question is missing or invalid.');
  assertOk(!noOverlap.has(n)&&s&&keysOnly(s,['id','numbers','type','label','options'])&&s.id===SLOT_ID(n)&&same(s.numbers,[n])&&allMarkers.filter(x=>x===s.id).length===1,
   'A restored question needs exactly one new, visible control.');
  assertOk(s.type===(q.kind==='fill_blank'?'text':q.kind==='multiple_choice_one'?'radio':'select')&&plain(s.label,1200)&&Array.isArray(s.options)&&s.options.length<=20,
   'Unsupported restored control type or option count.');
  if(s.type==='text')assertOk(s.options.length===0,'Text controls cannot have choices.');
  else assertOk(s.options.length>1&&s.options.every((o:unknown)=>isObj(o)&&keysOnly(o,['value','label'])&&plain(o.value,30)&&o.value.trim()&&plain(o.label,1200)&&o.label.trim())&&new Set(s.options.map((o:{value:string})=>o.value)).size===s.options.length,'Invalid restored choice label/value.');
  assertOk(same(knownKey(keyDoc.keys[String(n)]),knownKey(d.before)),'The reviewed answer key baseline changed.');
  const k=d.after;
  assertOk(isObj(k)&&keysOnly(k,[...fieldNames])&&k.kind===q.kind&&k.missing===false&&plain(k.answer,500)&&k.answer.trim()&&plain(k.referenceQuote,5000)&&text(k.explanationHtml,10000)&&k.explanationHtml.trim()&&safeExplanation(k.explanationHtml)===k.explanationHtml,'The restored key is invalid or explanation markup is unsupported.');
  if(s.type!=='text')assertOk((k.answer as string).split('||').every(v=>s.options.some((o:{value:string})=>o.value===v.trim())),'A restored answer is not one of the control options.');
  privateChanges.set(n,k as PrivateFix);
 }
 const oldSummaries=meta.sectionSummaries as Summary[];
 const summary=oldSummaries.find(x=>x.id===c.sectionId);
 assertOk(summary&&Array.isArray(summary.kinds)&&summary.questions===old.length&&typeof meta.questions==='number'&&meta.questions===sections.reduce((s,p)=>s+p.questions.length,0),'Catalog counts or section metadata changed.');
 const newTypes=[...new Set(next.filter(q=>ns.includes(q.number)).map(q=>questionFamily(q.kind)))].filter(k=>!summary.kinds.includes(k));
 const summaries=oldSummaries.map(s=>s===summary?{...s,questions:next.length,kinds:[...newTypes,...s.kinds]}:s);
 const count=meta.questions+next.length-old.length;
 for(const [field,b,a] of [['sectionSummaries',oldSummaries,summaries],['questions',meta.questions,count]] as const){
  const d=c.catalogFields[field];
  if(d)assertOk(same(d.before,b)&&same(d.after,a),'An asserted catalog change disagrees with the derived section data.');
  else if(additional&&field==='sectionSummaries')assertOk(summaries.length===3&&summary.questions===13&&next.length===14&&newTypes.length===0,'Exact additional Q40 metadata transition changed.');
  else assertOk(same(b,a),'A derived metadata change lacks reviewed before/after values.');
 }
 const sectionWrites={...(p.passageHtml&&!additional?{passageHtml:p.passageHtml.after}:{}),questionHtml:p.questionHtml.after,slots:p.slots.after,questions:next};
 return {sectionWrites,parts:sections.map(s=>s===current?{...s,...sectionWrites}:s).sort(summarySort),privateChanges,metadata:{...(!same(oldSummaries,summaries)?{sectionSummaries:summaries}:{}),...(meta.questions!==count?{questions:count}:{})}};
}
