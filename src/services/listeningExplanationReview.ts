export type ListeningExplanationItem={
 testId:string;sectionId:string;baselineUpdatedAt:number;questionNumber:number;slotId:string;slotNumbers:number[];
 expectedAnswer:string;expectedKind:string;beforeExplanationHtml:'';beforeExplanationSha256?:string;explanationText:string;
 questionHtmlSha256:string;transcriptSha256:string;evidence:string;
};
export type ListeningExplanationBatch={items:ListeningExplanationItem[]};
export const listeningExplanationMax=140000;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[\w-]{1,128}$/.test(v);
const validInt=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const number=(v:unknown):v is number=>validInt(v)&&v<=100;
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const plain=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&v===v.trim()&&v.length>0&&!/[<>\x00-\x1f\x7f]/.test(v);
function assert(ok:unknown,message:string):asserts ok {if(!ok)throw Error(message);}
const fields=['testId','sectionId','baselineUpdatedAt','questionNumber','slotId','slotNumbers','expectedAnswer','expectedKind','beforeExplanationHtml','explanationText','questionHtmlSha256','transcriptSha256','evidence'];
const sameOrder=(a:number[],b:number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);

export function parseListeningExplanationReview(raw:string):ListeningExplanationBatch{
 assert(raw.length<=listeningExplanationMax,'Explanation review is too large.');
 const d=JSON.parse(raw.replace(/^\uFEFF/,''));
 assert(d?.format==='ielts-listening-explanation-review'&&d.version===1&&Array.isArray(d.items)&&d.items.length>=1&&d.items.length<=30&&Object.keys(d).sort().join(',')==='format,items,version','Expected an exact Listening explanation review v1 with 1–30 items.');
 const revisions=new Map<string,number>(),seen=new Set<string>();
 const items=d.items.map((e:ListeningExplanationItem)=>{
  assert(e&&fields.every(f=>Object.hasOwn(e,f))&&Object.keys(e).every(f=>fields.includes(f)||f==='beforeExplanationSha256')&&
   (!Object.hasOwn(e,'beforeExplanationSha256')||digest(e.beforeExplanationSha256))&&
   id(e.testId)&&id(e.sectionId)&&validInt(e.baselineUpdatedAt)&&number(e.questionNumber)&&id(e.slotId)&&
   Array.isArray(e.slotNumbers)&&e.slotNumbers.length>0&&e.slotNumbers.length<=5&&e.slotNumbers.every(number)&&
   new Set(e.slotNumbers).size===e.slotNumbers.length&&e.slotNumbers.includes(e.questionNumber)&&
   plain(e.expectedAnswer,300)&&id(e.expectedKind)&&e.beforeExplanationHtml===''&&plain(e.explanationText,600)&&
   digest(e.questionHtmlSha256)&&digest(e.transcriptSha256)&&plain(e.evidence,450),'Invalid or unsupported Listening explanation item.');
  const k=e.testId+'/'+e.questionNumber;
  assert(!seen.has(k)&&(!revisions.has(e.testId)||revisions.get(e.testId)===e.baselineUpdatedAt),'Duplicate explanation target or conflicting test revision.');
  seen.add(k);revisions.set(e.testId,e.baselineUpdatedAt);
  return {...e,slotNumbers:[...e.slotNumbers]};
 });
 return {items};
}
export function groupListeningExplanationReview(batch:ListeningExplanationBatch){
 const byTest=new Map<string,ListeningExplanationItem[]>();
 for(const i of batch.items)byTest.set(i.testId,[...(byTest.get(i.testId)||[]),i]);
 return byTest;
}
export async function listeningExplanationSha(text:string){
 const data=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('');
}
const explainHtml=(s:string)=>'<p>'+s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')+'</p>';
type Key={answer?:string;kind?:string;missing?:boolean;explanationHtml?:string};
type Keys={testId?:string;keys?:Record<string,Key>;transcripts?:Record<string,string>};
export type ListeningExplanationMeta={id?:string;skill?:string;status?:string;title?:string;deletedAt?:unknown;updatedAt?:number;sectionSummaries?:{id:string}[]};
type Part={id?:string;testId?:string;questionHtml?:string;questions?:{number:number;kind:string;missing?:boolean}[];slots?:Record<string,{id:string;numbers:number[]}>};

export async function planListeningExplanationReview(items:ListeningExplanationItem[],meta:ListeningExplanationMeta,parts:Map<string,Part>,keyDoc:Keys){
 assert(items.length&&meta.skill==='listening'&&meta.status==='published'&&!meta.deletedAt&&keyDoc.testId===meta.id&&keyDoc.keys&&
  items.every(i=>i.testId===meta.id&&i.baselineUpdatedAt===meta.updatedAt),'Test identity or catalogue revision changed. Re-verify from current source.');
 const verified=new Map<string,{question:string;transcript:string}>();
 const planned: {questionNumber:number;html:string}[]=[];
 for(const i of items){
  const part=parts.get(i.sectionId);
  assert(part&&part.id===i.sectionId&&part.testId===i.testId&&meta.sectionSummaries?.filter(s=>s.id===i.sectionId).length===1&&
   typeof part.questionHtml==='string'&&part.questions&&part.slots,'Part is missing or belongs to another test.');
  if(!verified.has(i.sectionId)){
   const transcript=keyDoc.transcripts?.[i.sectionId];
   assert(typeof transcript==='string'&&transcript.trim(),'The private Listening transcript is missing. Do not infer explanations.');
   const [question,transcriptHash]=await Promise.all([listeningExplanationSha(part.questionHtml),listeningExplanationSha(transcript)]);
   verified.set(i.sectionId,{question,transcript:transcriptHash});
  }
  const hashes=verified.get(i.sectionId)!;
  assert(hashes.question===i.questionHtmlSha256&&hashes.transcript===i.transcriptSha256,'Question layout or transcript changed for '+i.sectionId+'.');
  const qs=part.questions.filter(q=>q.number===i.questionNumber),matches=Object.values(part.slots).filter(s=>s.numbers.includes(i.questionNumber));
  const control=part.slots[i.slotId];
  assert(qs.length===1&&!qs[0].missing&&qs[0].kind===i.expectedKind&&matches.length===1&&matches[0]===control&&control.id===i.slotId&&sameOrder(control.numbers,i.slotNumbers),
   'Question or answer control changed for Q'+i.questionNumber+'.');
  const key=keyDoc.keys[String(i.questionNumber)];
  assert(key&&key.answer===i.expectedAnswer&&key.kind===i.expectedKind&&!key.missing&&i.beforeExplanationHtml==='',
   'Answer or blank explanation changed for Q'+i.questionNumber+'.');
  if(i.beforeExplanationSha256!==undefined){
   assert(digest(i.beforeExplanationSha256)&&typeof key.explanationHtml==='string'&&key.explanationHtml.trim()
    &&await listeningExplanationSha(key.explanationHtml)===i.beforeExplanationSha256,
    'Existing explanation hash changed for Q'+i.questionNumber+'.');
   assert(explainHtml(i.explanationText)!==key.explanationHtml,'Replacement explanation is unchanged.');
  }else assert(key.explanationHtml==='','Answer or blank explanation changed for Q'+i.questionNumber+'.');
  assert(plain(i.explanationText,600),'Only bounded, plain-text explanations are supported.');
  planned.push({questionNumber:i.questionNumber,html:explainHtml(i.explanationText)});
 }
 return planned;
}
