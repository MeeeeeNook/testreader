import {repairVietnameseEmphasis,validVietnameseTarget,validateTranslationEdits,type TranslationEdit} from './cambridgeVietnameseRepair';
import {moveQ3Test12TranscriptSentence,q3Test12TranscriptMove} from './q3Test12TranscriptMove';
export type ListeningEdit={testId:string;sectionId:string;baselineUpdatedAt:number;field:'answer'|'questionHtml'|'passageHtml'|'transcriptAppend'|'q3Test12TranscriptMove'|'cambridgeVietnameseRepair'|'optionLabel'|'slotLabel';option?:{slotId:string;key:string;snapshot:string;group?:[number,string][]};recording?:{sha256:string;startSeconds:number;endSeconds:number};audioSnapshot?:[string,number,number];translationEdits?:TranslationEdit[];questionNumber?:number;before:string;after:string;evidence:string};
export type ListeningBatch={edits:ListeningEdit[]};
export const listeningRepairMax=512_000;
const chars=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length<=n;
const ident=(v:string)=>/^[\w-]{1,128}$/.test(v);
export function parseListeningRepair(raw:string):ListeningBatch {
 if(raw.length>listeningRepairMax)throw Error('Review JSON is too large.');
 const data=JSON.parse(raw);
 if(data?.format!=='ielts-listening-review'||data.version!==1||!Array.isArray(data.edits)||!data.edits.length||data.edits.length>100)throw Error('Expected IELTS Listening review v1 with 1–100 edits.');
 const seen=new Set<string>(),revisions=new Map<string,number>();
 const edits=data.edits.map((e:ListeningEdit)=>{
  if(!e||!chars(e.testId,128)||!ident(e.testId)||!chars(e.sectionId,128)||!ident(e.sectionId)||!Number.isSafeInteger(e.baselineUpdatedAt)||e.baselineUpdatedAt<=0||
  !['answer','questionHtml','passageHtml','transcriptAppend','q3Test12TranscriptMove','cambridgeVietnameseRepair','optionLabel','slotLabel'].includes(e.field)||!chars(e.before,100000)||!chars(e.after,100000)||e.before===e.after||!chars(e.evidence,3000)||!e.evidence.trim())throw Error('Invalid or unchanged Listening edit.');
  if(e.field==='answer'){
   if(!Number.isSafeInteger(e.questionNumber)||e.questionNumber!<1||e.questionNumber!>100||!e.after.trim()||e.after.length>300||/[<>\x00-\x1f]/.test(e.after))throw Error('Invalid answer-key value.');
  }else if(e.field==='optionLabel'){
   if(data.edits.length!==1||!validOptionEdit(e))throw Error('Expected one exact option-label edit in its own file.');
  }else if(e.field==='slotLabel'){
   if(data.edits.length!==1||!validSlotLabelEdit(e))throw Error('Expected one exact matching-slot prompt label edit in its own file.');
  }else if(e.questionNumber!==undefined)throw Error('Section edits must not include a question number.');
  if(e.field==='cambridgeVietnameseRepair'){
   if(!validVietnameseTarget(e.testId,e.sectionId)||repairVietnameseEmphasis(e.before,validateTranslationEdits(e.translationEdits))!==e.after)
    throw Error('Vietnamese repair must change only the exact reviewed emphasis lines.');
  }else if(e.translationEdits!==undefined)throw Error('Unexpected Vietnamese replacement data.');
  if(e.field==='transcriptAppend'&&(data.edits.length!==1||!validRecording(e.recording)))throw Error('A verified transcript append needs its own one-edit file and recording evidence.');
  if(e.field!=='transcriptAppend'&&e.recording!==undefined)throw Error('Recording evidence applies only to a transcript append.');
  if(e.field==='q3Test12TranscriptMove'&&(data.edits.length!==2||e.testId!==q3Test12TranscriptMove.testId
   ||!(e.sectionId===q3Test12TranscriptMove.to||e.sectionId===q3Test12TranscriptMove.from)||!validQ3RecordingSnapshot(e.sectionId,e.audioSnapshot)))throw Error('Expected the two fixed Test 12 transcript edits with their recording snapshots.');
  if(e.field!=='q3Test12TranscriptMove'&&e.audioSnapshot!==undefined)throw Error('Recording snapshots only apply to the fixed Test 12 move.');
  if(e.field!=='optionLabel'&&e.field!=='slotLabel'&&e.option!==undefined)throw Error('Option evidence applies only to one option-label edit.');
  const key=[e.testId,e.sectionId,e.field,e.questionNumber].join('/');
  if(seen.has(key)||(revisions.has(e.testId)&&revisions.get(e.testId)!==e.baselineUpdatedAt))throw Error('Duplicate target or conflicting revision in review file.');
  seen.add(key);revisions.set(e.testId,e.baselineUpdatedAt);
  return {...e};
 });
 return {edits};
}
export function groupListeningRepairs(batch:ListeningBatch) {
 const out=new Map<string,ListeningEdit[]>();
 for(const e of batch.edits)out.set(e.testId,[...(out.get(e.testId)||[]),e]);
 return out;
}
type Section={id:string;testId?:string;audio?:string;audioStart?:number;audioEnd?:number;questions?:{number:number;kind?:string;missing?:boolean}[];slots?:Record<string,{id?:string;numbers:number[];type?:string;label?:string;options?:{value:string;label:string}[]}>;questionHtml?:string;passageHtml?:string};
export type ListeningMeta={id:string;skill:string;status?:string;title?:string;updatedAt:number;deletedAt?:unknown;sectionSummaries?:{id:string}[]};
type Keys={keys?:Record<string,{answer?:string;missing?:boolean}>;transcripts?:Record<string,string>};
const transcriptTags=/^<\/p>$|^<\/?(?:span|strong|b|em|i|u|br|p)>$|^<p style="text-align: justify;">$|^<span style="font-size: (?:18|20|22)px;">$/i;
function safeTranscript(html:string) {
 return html.replace(/<[^<>]*>/g,tag=>{
  if(!transcriptTags.test(tag))return '<';
  return '';
 }).indexOf('<')===-1;
}
export function q3RecordingSnapshot(part:Pick<Section,'audio'|'audioStart'|'audioEnd'>):[string,number,number] {
 return [part.audio??'',part.audioStart??0,part.audioEnd??0];
}
function validQ3RecordingSnapshot(sectionId:string,snapshot:ListeningEdit['audioSnapshot']) {
 const sha=sectionId===q3Test12TranscriptMove.to?q3Test12TranscriptMove.verifiedRecordingSha.p1
  :sectionId===q3Test12TranscriptMove.from?q3Test12TranscriptMove.verifiedRecordingSha.p2:undefined;
 return !!sha&&Array.isArray(snapshot)&&snapshot.length===3
  &&snapshot[0]==='https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/'+sha+'.mp3'
  &&snapshot.slice(1).every(t=>Number.isFinite(t)&&Number(t)>=0);
}
function validRecording(r:ListeningEdit['recording']) {
 return !!r&&Object.keys(r).sort().join(',')==='endSeconds,sha256,startSeconds'&&typeof r.sha256==='string'&&/^[0-9a-f]{64}$/.test(r.sha256)
  &&Number.isFinite(r.startSeconds)&&Number.isFinite(r.endSeconds)&&r.startSeconds>=0&&r.endSeconds>r.startSeconds
  &&r.endSeconds<=21600&&r.endSeconds-r.startSeconds<=600;
}
// Strip only boundary spaces, not any transcript characters or tags.
const trim=(s:string)=>s.trim();
function shortTextEdit(before:string,after:string) {
 let start=0,tail=0;
 while(start<before.length&&start<after.length&&before[start]===after[start])start++;
 while(tail<before.length-start&&tail<after.length-start&&before[before.length-1-tail]===after[after.length-1-tail])tail++;
 const removed=before.slice(start,before.length-tail),added=after.slice(start,after.length-tail);
 return removed.length+added.length<=260&&!/[<>]/.test(removed+added);
}
function validOptionEdit(e:ListeningEdit) {
 const a=e.option;
 return !!a&&Object.keys(a).sort().join(',')===(a.group===undefined?'key,slotId,snapshot':'group,key,slotId,snapshot')
  &&(a.group===undefined||(Array.isArray(a.group)&&a.group.length===2&&a.group.every(row=>Array.isArray(row)&&row.length===2&&Number.isSafeInteger(row[0])&&row[0]>0&&row[0]<=100&&chars(row[1],50)&&!!row[1])&&a.group[1][0]===a.group[0][0]+1))&&/^s[0-9]+$/.test(a.slotId)
  &&Number.isSafeInteger(e.questionNumber)&&e.questionNumber!>0&&e.questionNumber!<=100
  &&chars(a.key,50)&&!!a.key&&chars(a.snapshot,20000)
  &&[e.before,e.after].every(x=>chars(x,500)&&x.trim()===x&&!!x&&!/[<>&\x00-\x1f]/.test(x))&&e.before!==e.after;
}
function validSlotLabelEdit(e:ListeningEdit){
 return validOptionEdit(e)&&e.option!.group===undefined
  &&/^[A-Z]$/.test(e.option!.key)&&e.before.length+e.after.length<=260&&shortTextEdit(e.before,e.after);
}
export function listeningOptionSnapshot(options:{value:string;label:string}[]){
 return JSON.stringify(options.map(o=>[o.value,o.label]));
}
export function planListeningRepairs(edits:ListeningEdit[],meta:ListeningMeta,sections:Map<string,Section>,keys:Keys,isTextOnly:(before:string,after:string)=>boolean){
 if(!edits.length||meta.skill!=='listening'||meta.deletedAt||edits.some(e=>e.testId!==meta.id||e.baselineUpdatedAt!==meta.updatedAt))throw Error('Not an editable Listening test or the catalogue revision changed.');
 const privateEdits:ListeningEdit[]=[],publicEdits:ListeningEdit[]=[], moves:ListeningEdit[]=[];
 if(edits.some(e=>e.field==='cambridgeVietnameseRepair')){
  const [e]=edits,part=sections.get('p0');
  if(edits.length!==1||meta.status!=='published'||meta.deletedAt!=null||!validVietnameseTarget(meta.id,e.sectionId)||
    part?.id!=='p0'||part.testId!==meta.id||keys.transcripts?.p0!==e.before||
    repairVietnameseEmphasis(e.before,validateTranslationEdits(e.translationEdits))!==e.after)
   throw Error('Exact Cambridge Part 1 transcript or reviewed translations changed.');
  return {privateEdits:[e],publicEdits};
 }
 if(edits.some(e=>e.field==='q3Test12TranscriptMove')){
  const {testId,to,from}=q3Test12TranscriptMove;
  const p2=edits.find(e=>e.sectionId===to),p3=edits.find(e=>e.sectionId===from);
  if(meta.id!==testId||meta.status!=='published'||meta.deletedAt!=null||edits.length!==2||!p2||!p3
   ||edits.some(e=>{
    const part=sections.get(e.sectionId);
    return e.field!=='q3Test12TranscriptMove'||meta.sectionSummaries?.filter(x=>x.id===e.sectionId).length!==1
     ||part?.testId!==testId||part.id!==e.sectionId||keys.transcripts?.[e.sectionId]!==e.before
     ||!validQ3RecordingSnapshot(e.sectionId,e.audioSnapshot)||JSON.stringify(q3RecordingSnapshot(part))!==JSON.stringify(e.audioSnapshot);
   }))throw Error('Exact Test 12 transcripts, parts or their recordings changed.');
  const moved=moveQ3Test12TranscriptSentence(p2.before,p3.before);
  if(moved.part2!==p2.after||moved.part3!==p3.after)throw Error('Only the verified sentence may move from Part 3 to Part 2.');
  return {privateEdits:[p2,p3],publicEdits};
 }
 const slotLabelEdit=edits.find(e=>e.field==='slotLabel');
 if(slotLabelEdit){
  const e=slotLabelEdit,p=sections.get(e.sectionId),a=e.option,n=e.questionNumber!;
  const slot=a&&p?.slots?.[a.slotId],q=p?.questions?.find(x=>x.number===n),key=keys.keys?.[n];
  const options=slot?.options;
  if(edits.length!==1||meta.status!=='published'||meta.sectionSummaries?.filter(s=>s.id===e.sectionId).length!==1
   ||!validSlotLabelEdit(e)||p?.id!==e.sectionId||p.testId!==meta.id||slot?.id!==a!.slotId
   ||slot.type!=='select'||slot.numbers.length!==1||slot.numbers[0]!==n||slot.label!==e.before
   ||!q||q.kind!=='matching_names'||q.missing||p.questions?.filter(item=>item.number===n).length!==1
   ||Object.values(p.slots??{}).filter(x=>x.numbers.includes(n)).length!==1
   ||!key||key.missing||key.answer!==a!.key||!Array.isArray(options)||options.length<2||options.length>20
   ||options.some(o=>!o||typeof o.value!=='string'||!(/^[A-Z]$/.test(o.value))||o.label!==o.value)
   ||new Set(options.map(o=>o.value)).size!==options.length||!options.some(o=>o.value===key.answer)
   ||listeningOptionSnapshot(options)!==a!.snapshot)
   throw Error('Exact matching-slot prompt, layout or stored choice did not match.');
  return {privateEdits,publicEdits,slotLabelWrite:{sectionId:e.sectionId,slotId:a!.slotId,label:e.after}};
 }
 const optionEdit=edits.find(e=>e.field==='optionLabel');
 if(optionEdit){
  const e=optionEdit,p=sections.get(e.sectionId),a=e.option,n=e.questionNumber!;
  const slot=a&&p?.slots?.[a.slotId],q=p?.questions?.find(x=>x.number===n),key=keys.keys?.[n];
  const options=slot?.options;
  const group=a?.group;
  const validGrouping=group===undefined
   ? q?.kind==='multiple_choice_one'&&slot?.type==='radio'&&slot.numbers.length===1&&slot.numbers[0]===n
   : slot?.type==='multi'&&slot.numbers.length===2&&group.some(([num])=>num===n)
    &&new Set(group.map(([,answer])=>answer)).size===2
    &&group.every(([num,answer],i)=>slot.numbers[i]===num
     &&p?.questions?.filter(x=>x.number===num).length===1
     &&p.questions.some(x=>x.number===num&&!x.missing&&x.kind==='multiple_choice_many')
     &&Object.values(p.slots??{}).filter(x=>x.numbers.includes(num)).length===1
     &&keys.keys?.[num]?.answer===answer&&!keys.keys[num].missing);
  const correct=group?.map(([,answer])=>answer)??[key?.answer];
  if(edits.length!==1||meta.status!=='published'||meta.sectionSummaries?.filter(s=>s.id===e.sectionId).length!==1
   ||!validOptionEdit(e)||p?.id!==e.sectionId||p.testId!==meta.id||slot?.id!==a!.slotId
   ||!q||q.missing||p.questions?.filter(item=>item.number===n).length!==1||Object.values(p.slots??{}).filter(x=>x.numbers.includes(n)).length!==1||!validGrouping
   ||!key||key.missing||key.answer!==a!.key||!Array.isArray(options)||options.length<2||options.length>20
   ||options.some(o=>typeof o.value!=='string'||typeof o.label!=='string'||!o.value)
   ||new Set(options.map(o=>o.value)).size!==options.length||!correct.every(answer=>options.some(o=>o.value===answer))
   ||options.some(o=>o.label===e.before&&correct.includes(o.value))||listeningOptionSnapshot(options)!==a!.snapshot||options.filter(o=>o.label===e.before).length!==1||options.some(o=>o.label===e.after))
   throw Error('Exact question, option layout or stored correct choice did not match.');
  return {privateEdits,publicEdits,optionWrite:{sectionId:e.sectionId,slotId:a!.slotId,options:options.map(o=>o.label===e.before?{...o,label:e.after}:o)}};
 }
 const append=edits.find(e=>e.field==='transcriptAppend');
 if(append){
  const p=sections.get(append.sectionId),r=append.recording;
  const tail=append.after.slice(append.before.length).trim();
  if(edits.length!==1||meta.status!=='published'||meta.sectionSummaries?.filter(s=>s.id===append.sectionId).length!==1
   ||p?.id!==append.sectionId||p.testId!==meta.id||!validRecording(r)||p.audio?.match(/^https:\/\/pub-[a-f0-9]{32}\.r2\.dev\/audio\/([a-f0-9]{64})\.mp3$/)?.[1]!==r!.sha256
   ||r!.startSeconds<(p.audioStart||0)||(!!p.audioEnd&&r!.endSeconds>p.audioEnd)
   ||keys.transcripts?.[append.sectionId]!==append.before||!append.before.trimEnd().endsWith('</p>')
   ||!append.after.startsWith(append.before)||append.after.length>100000||tail.length>4000
   ||!safeTranscript(tail)||! /^(?:<p>[^<>]+<\/p>\s*)+$/.test(tail)
   ||!tail.replace(/<[^>]+>|&nbsp;|&#160;/g,'').trim())
   throw Error('Exact published transcript, recording or append-only evidence did not match.');
  return {publicEdits,privateEdits:[append]};
 }
 const editedAnswers=new Set<number>();
 for(const e of edits) {
  const part=sections.get(e.sectionId);
  if(!part||part.id!==e.sectionId)throw Error('Section identity does not match '+e.sectionId+'.');
  if(e.field==='answer') {
   const n=e.questionNumber!;
   if(editedAnswers.has(n)||!part.questions?.some(q=>q.number===n)||!Object.values(part.slots||{}).some(s=>s.numbers.includes(n))||keys.keys?.[n]?.answer!==e.before)throw Error('Answer Q'+n+' or its answer slot changed.');
   editedAnswers.add(n);privateEdits.push(e);
  } else if(e.field==='questionHtml') {
   if(part.questionHtml!==e.before||!shortTextEdit(e.before,e.after)||!isTextOnly(e.before,e.after))throw Error('Question wording no longer matches or would change the layout.');
   publicEdits.push(e);
  } else {
   const stored=keys.transcripts?.[e.sectionId];
   if((stored??'')!==e.before||!safeTranscript(e.before)||!safeTranscript(e.after))throw Error('Private transcript changed or contains unsupported formatting.');
   if(e.before||!e.after||part.passageHtml!==e.after)moves.push(e);
   privateEdits.push(e);
  }
 }
 if(moves.length){
  if(moves.length!==2)throw Error('Transcript relocation requires an exact paired move between two parts.');
  const from=moves.find(e=>trim(e.before).startsWith(trim(e.after))&&trim(e.after).length<trim(e.before).length);
  const to=moves.find(e=>trim(e.after).startsWith(trim(e.before))&&trim(e.after).length>trim(e.before).length);
  if(!from||!to||from.sectionId===to.sectionId||!from.after.trim()||!to.before.trim())throw Error('Existing transcript text must be preserved in order.');
  const tail=trim(trim(from.before).slice(trim(from.after).length));
  if(!tail.startsWith('<p')||!tail.endsWith('</p>')||tail!==trim(trim(to.after).slice(trim(to.before).length)))throw Error('Only the exact original transcript tail may be moved.');
 }
 return {privateEdits,publicEdits};
}

export function draftTranscriptAppendHtml(text:string) {
 if(text.length>4000)throw Error('Append text is too long.');
 const escape=(line:string)=>line.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]!);
 const paragraphs=text.trim().split(/\r?\n\s*\r?\n/).map(p=>p.trim().replace(/\s+/g,' ')).filter(Boolean);
 if(!paragraphs.length)throw Error('Enter the verified spoken text.');
 return '\n'+paragraphs.map(p=>'<p>'+escape(p)+'</p>').join('\n');
}

export function draftQuestionWordingHtml(html:string,before:string,after:string){
 if(!before||!after||before===after||before.length+after.length>260||/[<>&\x00-\x1f]/.test(before+after))
  throw Error('Enter two different short plain-text phrases.');
 // Treat tags (including quoted attributes), comments and entities as opaque.
 const opaque=/<!--[^]*?-->|<(?:"[^"]*"|'[^']*'|[^"'<>])*>|&(?:#[0-9]+|#x[\da-f]+|[a-z][\da-z]+);/gi;
 let last=0;const matches:number[]=[];
 const word=(s:string)=>/[\p{L}\p{N}_]/u.test(s);
 function scan(end:number){
  const block=html.slice(last,end);
  if(block.includes('<')||block.includes('>'))throw Error('Unsupported question markup.');
  for(let at=block.indexOf(before);at>=0;at=block.indexOf(before,at+1)){
   if(word(before[0])&&word(block[at-1]||'')||word(before.at(-1)!)&&word(block[at+before.length]||''))continue;
   matches.push(last+at);
  }
 }
 for(const m of html.matchAll(opaque)){scan(m.index!);last=m.index!+m[0].length;}
 scan(html.length);
 if(matches.length!==1)throw Error('The exact phrase must occur once in question text, not in a slot label, option, or markup.');
 const at=matches[0];
 return html.slice(0,at)+after+html.slice(at+before.length);
}
