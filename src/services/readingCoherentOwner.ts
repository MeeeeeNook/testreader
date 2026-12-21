// Only the digest and two exact target IDs are checked in; source materials stay in the owner's local file.
import {structuralMapHash as sha} from './listeningStructuralMaps';
import {questionFamily} from './portal';
export const coherentReadingLimit=600_000;
const SHA='4025b0d53044f0e36db2fab068f26591e520ec589d6cf4b735369a98a22be4b0';
const IDS=['test_50b8b7e1-95d8-4600-8e5e-88a2eca8cfad','test_d18fa128-c8c8-47b2-97dd-b43cb48e194e'];
const PARTS=['p0','p1','p2'];
const LAYOUT=['passageHtml','questionHtml','slots','questions'] as const;
const KEYS=['kind','missing','answer','referenceQuote','explanationHtml'] as const;
type Part={sectionId:string;beforeLayoutSha:string;beforeKeysSha:string;publicWrites:Partial<Record<typeof LAYOUT[number],unknown>>;keyWrites:Record<string,Partial<Record<typeof KEYS[number],unknown>>>;source:string};
export type CoherentReadingTest={testId:string;revision:number;title:string;parts:Part[]};
export async function loadCoherentReading(raw:string){
 if(new TextEncoder().encode(raw).length>coherentReadingLimit||await sha(raw)!==SHA)
  throw Error('Use the exact approved local Reading repair file.');
 const packet=JSON.parse(raw) as {format:string;tests:CoherentReadingTest[]};
 if(packet.format!=='ielts-reading-coherent-owner-v1'||JSON.stringify(packet.tests.map(t=>t.testId))!==JSON.stringify(IDS)||
  packet.tests.some(t=>JSON.stringify(t.parts.map(p=>p.sectionId))!==JSON.stringify(PARTS)||!Number.isSafeInteger(t.revision)||t.revision<=0))
  throw Error('The approved Reading targets do not match.');
 return packet;
}
function canonical(x:unknown):string{
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x&&typeof x==='object'){
  const v=x as Record<string,unknown>;
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 }
 if(x===undefined)throw Error('A reviewed source field is absent.');
 return JSON.stringify(x);
}
function key(row:any){
 if(typeof row?.kind!=='string'||typeof row?.answer!=='string')throw Error('An exact private key is absent.');
 return {kind:row.kind,missing:row.missing===true,answer:row.answer,referenceQuote:row.referenceQuote??'',explanationHtml:row.explanationHtml??''};
}
const safeExplanation=(value:string)=>new RegExp('^(?:[^<>]|</?(?:p|b|strong|i|em|u|br)>)*$','i').test(value);
export async function planCoherentReading(spec:CoherentReadingTest,meta:any,sectionDocs:Map<string,any>,keys:any){
 if(meta?.id!==spec.testId||meta.skill!=='reading'||meta.status!=='published'||meta.deletedAt!=null||meta.updatedAt!==spec.revision||
   !Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length!==3||meta.questions!==40)
  throw Error('The published Reading test or exact reviewed revision changed.');
 if(keys?.testId!==spec.testId||!keys.keys||Object.keys(keys.keys).length!==40||sectionDocs.size!==3)
  throw Error('The exact three sections and 40 private question records are required.');
 const sectionWrites=new Map<string,Record<string,unknown>>(),privateWrites:Record<string,unknown>={};
 const summaries=[...meta.sectionSummaries],parts:any[]=[];
 for(const [i,p] of spec.parts.entries()){
  const section=sectionDocs.get(p.sectionId),sm=summaries.findIndex(s=>s?.id===p.sectionId),summary=summaries[sm];
  if(!section||section.id!==p.sectionId||section.testId!==spec.testId||section.index!==i||summary?.index!==i||summary.title!==section.title)
   throw Error('Reviewed section identity no longer matches.');
  const current=Object.fromEntries(LAYOUT.map(name=>[name,section[name]]));
  const first=[1,14,27][i],last=[13,26,40][i],ns=Array.from({length:last-first+1},(_,j)=>first+j);
  const currentKeys=Object.fromEntries(ns.map(n=>[n,key(keys.keys[n])]));
  if(await sha(canonical(current))!==p.beforeLayoutSha||await sha(canonical(currentKeys))!==p.beforeKeysSha)
   throw Error('Exact questions, passage, slots or private keys changed in '+p.sectionId+'.');
  if(Object.keys(p.publicWrites).some(f=>!(LAYOUT as readonly string[]).includes(f))||
    Object.keys(p.keyWrites).some(k=>!ns.includes(Number(k))||String(Number(k))!==k))throw Error('Unreviewed write path.');
  const result={...section,...p.publicWrites};
  if(!Array.isArray(result.questions)||result.questions.length!==ns.length||
    result.questions.some((q:any,j:number)=>q.number!==ns[j])||typeof result.passageHtml!=='string'||typeof result.questionHtml!=='string')
    throw Error('Reading question numbering or layout is incomplete.');
  const markers=Array.from((result.passageHtml+'\n'+result.questionHtml).matchAll(/\bdata-slot=['"]([^'"]+)['"]/g),m=>m[1]);
  const controls=Object.entries(result.slots) as [string,{id:string;numbers:number[];type:string;options:{value:string}[] }][];
  if(markers.length!==ns.length||new Set(markers).size!==ns.length||controls.length!==ns.length||
    controls.some(([id,slot])=>slot.id!==id||!markers.includes(id)||slot.numbers.length!==1||!ns.includes(slot.numbers[0])))
    throw Error('Every restored Reading question needs one visible answer control.');
  const fullQuestions=result.questions.map((q:any)=>{
   const n=q.number,w=p.keyWrites[n]??{};
   if(Object.keys(w).some(f=>!(KEYS as readonly string[]).includes(f)))throw Error('Unreviewed answer field.');
   const k={...currentKeys[n],...w};
   const matching=controls.filter(([,s])=>s.numbers[0]===n);
   const slot=matching[0]?.[1];
   if(matching.length!==1||q.missing!==false||k.missing!==false||k.kind!==q.kind||typeof k.answer!=='string'||!k.answer.trim()||
    typeof k.explanationHtml!=='string'||!k.explanationHtml.trim()||(w.explanationHtml!==undefined&&!safeExplanation(k.explanationHtml))||
    (!slot.options.length?slot.type!=='text':slot.type==='text'||!k.answer.split('||').every((a:string)=>slot.options.some(x=>x.value===a.trim()))))
    throw Error('Reviewed answer and visible control disagree at Q'+n+'.');
   for(const [field,value] of Object.entries(w))privateWrites['keys.'+n+'.'+field]=value;
   return {...q,answer:k.answer,referenceQuote:k.referenceQuote,explanationHtml:k.explanationHtml};
  });
  sectionWrites.set(p.sectionId,p.publicWrites);
  summaries[sm]={...summary,questions:ns.length,kinds:[...new Set<string>(result.questions.map((q:any)=>questionFamily(q.kind)))]};
  parts.push({...result,questions:fullQuestions});
 }
 return {sectionWrites,privateWrites,summaries,parts,title:spec.title};
}
