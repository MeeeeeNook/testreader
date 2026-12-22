import type {EditablePart,EditableTest} from '../types';

const media='https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/';
type KnownAudio={digest:string;sections:readonly string[]};
const cases:Readonly<Record<string,KnownAudio>>={
 // VOL 2 Test 8 Part 2 expects Moving Office; this exact learner file discusses driving licences.
 'test_7eabd359-7647-4cbb-83fd-77170ff85237':{digest:'65181cbfc940b2575e245f5595233db7b4164de2a071d07e7045e68098df4209',sections:['p1']},
 // Cambridge 18 Test 2 Part 4 shares Test 1's elephant recording; Test 2 asks about pockets.
 'test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113':{digest:'9b806549dff81227f54bf62e6233f3cac848ce1840ce11343a3ac64726807a35',sections:['p3']},
 'test_f870738c-722c-4af9-b0fb-7184b894bd4d':{digest:'3c83c31767cf4feed5481b2e5daa463bc5c548b566733eee2ea61b5609dea29b',sections:['p1','p2','p3']},
 'test_6e1086eb-267d-46dd-ae1e-484f1f1c1b35':{digest:'1094b575b6e08ae721018a12dc1d340a5c0faca8225c97438fb6b4febca4966b',sections:['p1','p2','p3']},
 'test_99c33455-e08d-4fcc-850a-8ee85057a25b':{digest:'f98c81b1b87a07cec4641441e5d870e28e8c72a778c9119f680f7abe473e803c',sections:['p1','p2','p3']},
 'test_ab94ffc4-46b9-4475-b911-e1f7d58efdb1':{digest:'037255073db9587bf55b5e1795c025a6f6d9ad4e1ae8901bf663772624ff6f13',sections:['p1','p2','p3']},
 'test_d2e72025-b3d5-4900-bee8-e8b483262572':{digest:'44c6059dde98e398bb63b4780d59ec02e1c73f9c9630bcd360b91588cc16f004',sections:['p1']},
};
type Scope=Pick<EditableTest,'id'|'skill'|'parts'|'sourceTestId'|'sectionIds'|'sourceSections'>;
export type KnownListeningBlock={part:EditablePart;position:number;sourceTestId:string;sourceSectionId:string};
export function knownListeningPlayback(test:Scope):{parts:EditablePart[];blocked:KnownListeningBlock[]}{
 if(test.skill!=='listening')return {parts:test.parts,blocked:[]};
 const blocked:KnownListeningBlock[]=[],parts:EditablePart[]=[];
 for(const [i,part] of test.parts.entries()){
  const source=test.sourceSections?.[i];
  const sourceTestId=source?.testId||test.sourceTestId||test.id;
  const sourceSectionId=source?.sectionId||test.sectionIds?.[i]||part.id;
  const rule=Object.hasOwn(cases,sourceTestId)?cases[sourceTestId]:undefined;
  // A new recording releases the warning. Renaming or setting time bounds on
  // the exact known wrong file cannot turn it into a different part recording.
  if(rule?.sections.includes(sourceSectionId)&&part.audio===media+rule.digest+'.mp3'){
   const original=/^p([0-3])$/.exec(sourceSectionId);
   blocked.push({part,sourceTestId,sourceSectionId,position:part.position||(original?Number(original[1])+1:i+1)});
  }else parts.push(part);
 }
 return {parts:blocked.length?parts:test.parts,blocked};
}
type PlaybackPart=EditablePart&{knownWrongListeningPart?:number;knownWrongListeningTestId?:string;knownWrongListeningSectionId?:string};
/** Presentation-only clone, never passed to owner saves or assessment keys. */
export function prepareKnownListeningAudio<T extends Scope>(test:T):T{
 if(test.skill!=='listening')return test;
 const affected=new Map(knownListeningPlayback(test).blocked.map(issue=>[issue.part.id,issue]));
 let changed=false;
 const parts=test.parts.map((part,i):PlaybackPart=>{
  const issue=affected.get(part.id);
  if(issue){changed=true;return {...part,audio:'',knownWrongListeningPart:issue.position,knownWrongListeningTestId:issue.sourceTestId,knownWrongListeningSectionId:issue.sourceSectionId};}
  const source=test.sourceSections?.[i];
  const id=source?.testId||test.sourceTestId||test.id;
  const section=source?.sectionId||test.sectionIds?.[i]||part.id;
  const rule=Object.hasOwn(cases,id)?cases[id]:undefined;
  if(rule&&section==='p0'&&part.audio===media+rule.digest+'.mp3'&&part.audioUnboundedShared){
   changed=true;return {...part,audioUnboundedShared:false};
  }
  return part;
 });
 return changed?{...test,parts}:test;
}
export function playableKnownListeningParts(parts:EditablePart[]|undefined){
 const warning=(parts as PlaybackPart[]|undefined)?.filter(part=>part.knownWrongListeningPart&&!part.audio).map(part=>({position:part.knownWrongListeningPart!,sourceTestId:part.knownWrongListeningTestId,sourceSectionId:part.knownWrongListeningSectionId}))||[];
 return {parts:warning.length?parts?.filter(part=>!((part as PlaybackPart).knownWrongListeningPart&&!part.audio)):parts,warning};
}
export function knownListeningNotice(blocked:ReadonlyArray<{position:number}>){
 const nums=[...new Set(blocked.map(b=>b.position))].sort((a,b)=>a-b);
 if(!nums.length)return '';
 const format=nums.length===1?'Part '+nums[0]:'Parts '+nums.slice(0,-1).join(', ')+' and '+nums.at(-1);
 return 'The correct recording for '+format+' is unavailable. Its audio will not be played.';
}
export function knownListeningExamNotice(blocked:KnownListeningBlock[]){
 return knownListeningNotice(blocked)+' Choose a part with working audio, or use Practice mode to review the questions.';
}

const cambridge17Fallbacks=new Map([
 ['test_f870738c-722c-4af9-b0fb-7184b894bd4d',1],
 ['test_6e1086eb-267d-46dd-ae1e-484f1f1c1b35',2],
 ['test_99c33455-e08d-4fcc-850a-8ee85057a25b',3],
 ['test_ab94ffc4-46b9-4475-b911-e1f7d58efdb1',4],
]);
export type KnownListeningFallbackIssue={sourceTestId?:string;sourceSectionId?:string;position?:number};
type FallbackLink={title:string;url:string;source:'Cambridge'|'Engnovate'};

function originalPart(b:KnownListeningFallbackIssue){
 // Derived exams may display a source part at a different position. Prefer
 // its preserved source section; only use position for older presentation data.
 if(b.sourceSectionId!==undefined){
  const match=/^p([0-3])$/.exec(b.sourceSectionId);
  return match?Number(match[1])+1:undefined;
 }
 return Number.isInteger(b.position)?b.position:undefined;
}
export function knownListeningFallbackLinks(blocked:ReadonlyArray<KnownListeningFallbackIssue>){
 const links=new Map<string,FallbackLink>();
 for(const b of blocked){
  const part=originalPart(b);
  const id=b.sourceTestId||'';
  const number=cambridge17Fallbacks.get(id);
  // Public publisher QR redirects, verified to resolve to that exact MP3.
  // These must remain deliberate external navigation, never embedded or copied.
  let link:FallbackLink|undefined;
  if(number&&part!==undefined&&part>=2&&part<=4){
   link={title:'Cambridge IELTS 17 Listening Test '+number+' · Part '+part,url:'https://www.cambridge.org/ELT_IELTS17_t'+number+'_audio'+part,source:'Cambridge'};
  }else if(id==='test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113'&&part===4){
   link={title:'Cambridge IELTS 18 Listening Test 2 · Part 4',url:'https://www.cambridge.org/ELT_IELTS18_t2_audio4',source:'Cambridge'};
  }else if(id==='test_d2e72025-b3d5-4900-bee8-e8b483262572'&&part===2){
   link={title:'IELTS Vol 5 Academic Listening Test 4 · Part 2',url:'https://engnovate.com/ielts-listening-tests/ielts-vol-5-academic-listening-test-4/#ielts-listening-part-announcement-2',source:'Engnovate'};
  }else if(id==='test_7eabd359-7647-4cbb-83fd-77170ff85237'&&part===2){
   link={title:'IELTS Vol 2 Academic Listening Test 8 · Part 2',url:'https://engnovate.com/ielts-listening-tests/ielts-vol-2-academic-listening-test-8/#ielts-listening-part-announcement-2',source:'Engnovate'};
  }
  if(link)links.set(link.url,link);
 }
 return [...links.values()].sort((a,b)=>a.title.localeCompare(b.title));
}
