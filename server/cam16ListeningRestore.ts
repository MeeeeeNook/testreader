import {createHash} from 'node:crypto';
import {questionFamily} from '../src/services/portal';
import type {SectionSummary,TestSlot} from '../src/types';

// A narrow correction for one independently verified import defect, not a batch structural writer.
export const cam16ListeningTestId='test_87a238b2-ffe3-4a0c-8af6-ca442d50e7a4';
export const cam16ListeningPartId='p1';
export const cam16ListeningOriginalHtmlSha='3df200c8c68b7dc5711899e69ecdcbc68c584ada5baa2e2eeef9f28dfd0871c9';
export const cam16ListeningQuestions=[
 {number:16,label:'World Adventures',answer:'D',before:'daily change in menu'},
 {number:17,label:'Street Life',answer:'A',before:'pupils help to plan menus'},
 {number:18,label:'Speedy Italian',answer:'B',before:'only vegetarian food'},
] as const;
const kind='matching_features';
const numbers=cam16ListeningQuestions.map(q=>Number(q.number));
const expected=new Set(numbers);
const range=Array.from({length:10},(_,i)=>i+11);
const options=[
 {value:'A',label:'A – Pupils help plan the menus'},
 {value:'B',label:'B – All food is vegetarian'},
 {value:'C',label:'C – The food changes weekly'},
 {value:'D',label:'D – The menu changes daily'},
];
const insertAfter='<p style="text-align: justify;"><strong><span style="font-size: 22px;">Food available at serving points in Food Hall</span></strong></p>';
const duplicateOptions='<div><div>pupils help to plan menus</div><div>only vegetarian food</div><div>different food every week</div><div>daily change in menu</div></div>';
const mismatchedTitle='<p style="text-align: center;"><strong><span style="font-size: 22px;">Minster Park</span></strong></p>';
const accurateTitle='<p style="text-align: center;"><strong><span style="font-size: 22px;">Dartfield House school</span></strong></p>';
const slotId=(n:number)=>'restored'+n;
const notice=(n:number)=>'<p>'+n+'. Question text is missing from the saved file.</p>';
const slot=(n:number)=>'<p><span data-slot="'+slotId(n)+'"></span></p>';
const once=(haystack:string,needle:string,replacement:string)=>{
 if(!haystack.includes(needle)||haystack.indexOf(needle)!==haystack.lastIndexOf(needle))throw Error('Expected one exact Cambridge 16 repair anchor.');
 return haystack.replace(needle,replacement);
};
function requireCheck(ok:unknown,message:string):asserts ok {
 if(!ok)throw Error(message);
}
type Meta={id?:string;skill?:string;status?:string;deletedAt?:unknown;questions?:number;updatedAt?:number;sectionSummaries?:SectionSummary[]};
type Key={answer?:string;kind?:string;missing?:boolean};
type Question={number:number;kind:string;missing?:boolean};
type Part={id?:string;testId?:string;index?:number;questionHtml?:string;questions?:Question[];slots?:Record<string,TestSlot>};
type PrivateDoc={testId?:string;keys?:Record<string,Key>};
export function questionHtmlDigest(value:string) {
 return createHash('sha256').update(value,'utf8').digest('hex');
}

export function planCam16ListeningRestore(meta:Meta,part:Part,privateDoc:PrivateDoc,observedDigest:string,baselineUpdatedAt?:number) {
 requireCheck(meta.id===cam16ListeningTestId&&meta.skill==='listening'&&meta.status==='published'&&!meta.deletedAt&&
  Number.isSafeInteger(meta.updatedAt)&&meta.updatedAt!>0&&meta.questions===40&&
  (baselineUpdatedAt===undefined||baselineUpdatedAt===meta.updatedAt),'This is not the reviewed Cambridge 16 Listening test, or its revision changed. Run the dry run again.');
 const summaries=meta.sectionSummaries;
 requireCheck(Array.isArray(summaries)&&summaries.length===4&&summaries.every(s=>s.questions===10)&&
  ['p0','p1','p2','p3'].every((id,i)=>summaries.filter(s=>s.id===id&&s.index===i).length===1),'The four-part catalogue inventory changed.');
 const summary=summaries.find(s=>s.id===cam16ListeningPartId);
 requireCheck(summary&&Array.isArray(summary.kinds)&&[...summary.kinds].sort().join(',')==='multiple_choice,summary','The current Part 2 type summary is not the reviewed import.');
 requireCheck(part.testId===cam16ListeningTestId&&part.id===cam16ListeningPartId&&part.index===1&&
  typeof part.questionHtml==='string'&&observedDigest===cam16ListeningOriginalHtmlSha,'Exact reviewed Part 2 question layout changed or was already repaired.');
 const all=part.questions, controls=part.slots;
 requireCheck(Array.isArray(all)&&all.length===10&&all.every((q,i)=>q.number===range[i]&&
  (expected.has(q.number)?q.missing===true&&q.kind==='fill_blank':!q.missing))&&
  controls&&Object.values(controls).flatMap(s=>s.numbers).sort((a,b)=>a-b).join(',')==='11,12,13,14,15,19,20'&&
  numbers.every(n=>!Object.hasOwn(controls,slotId(n))),'Question numbers, target missing flags, or existing answer controls changed.');
 requireCheck(privateDoc.testId===cam16ListeningTestId&&privateDoc.keys,'The private Listening key document has the wrong identity.');
 for(const q of cam16ListeningQuestions){
  const current=privateDoc.keys[String(q.number)];
  requireCheck(current?.missing===true&&current.kind==='fill_blank'&&current.answer===q.before,'The existing private key changed for Q'+q.number+'.');
 }
 let questionHtml=once(part.questionHtml,mismatchedTitle,accurateTitle);
 questionHtml=once(questionHtml,duplicateOptions,'');
 questionHtml=once(questionHtml,insertAfter,insertAfter+'\n'+numbers.map(slot).join('\n'));
 for(const n of numbers)questionHtml=once(questionHtml,notice(n),'');
 requireCheck(questionHtml.includes('Questions 19 and 20')&&questionHtml.indexOf(slot(18))<questionHtml.indexOf('Questions 19 and 20'),'Reviewed answer controls are outside the Q16–18 group.');
 const questions=all.map(q=>expected.has(q.number)?{...q,kind,missing:false}:q);
 const slots={...controls};
 for(const q of cam16ListeningQuestions)slots[slotId(q.number)]={id:slotId(q.number),type:'select',label:q.label,numbers:[q.number],options:options.map(v=>({...v}))};
 const sectionSummaries=summaries.map(s=>s===summary?{...s,kinds:[...new Set(questions.map(q=>questionFamily(q.kind)))]}:s);
 const privateWrites:Record<string,string|boolean>={};
 for(const q of cam16ListeningQuestions){
  privateWrites['keys.'+q.number+'.answer']=q.answer;
  privateWrites['keys.'+q.number+'.kind']=kind;
  privateWrites['keys.'+q.number+'.missing']=false;
 }
 return {baselineUpdatedAt:meta.updatedAt!,sectionWrites:{questionHtml,slots,questions},metadata:{sectionSummaries},privateWrites};
}
