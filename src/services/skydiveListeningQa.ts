// ONLY the digest and target IDs are committed. The owner chooses the exact reviewed local JSON in Studio.
import {structuralMapHash as sha} from './listeningStructuralMaps';
import {intrinsicListeningLabelPins} from './listeningIntrinsicLabelPins';
import {questionFamily} from './portal';
import {exactLayoutNextTargets,planExactLayoutNext} from './listeningExactLayoutNext';
import {exactLayoutWave2Targets,planExactLayoutWave2} from './listeningExactLayoutWave2';
import {exactLayoutWave2Digest} from './listeningExactLayoutWave2Pin';
import {exactLayoutNextDigest} from './listeningExactLayoutNextPin';
import {moveQ3Test12TranscriptSentence} from './q3Test12TranscriptMove';
export const skydivePacketLimit=150_000;
const digest='4848d262422c37d370d862ec749c10cfd946b48139f4f56ebf55a1c2a2cb9dab';
const targetParts:Record<string,string[]>={
 'test_1c8f92bd-5d75-4690-8599-dce174ed3a2d':['p2'],
 'test_3756cb20-89d0-46f5-b5c2-e5fef4ec9e6b':['p1'],
 'test_3b10d080-1af3-490a-bed5-096168a82fe2':['p2','p3'],
 'test_508ee4bb-a9e5-4a3a-96c8-ba3f0fcb9538':['p1'],
 'test_a038c28b-c172-44ec-a79f-351cfc6a2254':['p1','p3'],
 'test_b7ae58d7-ada1-4b56-8f23-849f7daa60d6':['p1'],
 'test_f467feb5-c251-407d-95c6-e38171ea1f50':['p1'],
};
const matchingLabelDigest='c8efca518d457c16f15186e8154da6c1fabe5c3f65231752e972897fa31d13f3';
const matchingTargets:Record<string,string[]>={
 'test_19a66003-8dc1-4a87-9845-323ea1204fba':['p1','p2'],
 'test_3bc1bdab-dbfc-45cb-b3ca-643340174ba6':['p1','p2'],
 'test_e2651590-2eaa-4367-b6c6-479763ccd225':['p3'],
};
const vol7MatchingDigest='5aba4f809121447b0721cffe3023ee70671167d5096b303150810a0460bb725a';
const vol7Targets:Record<string,string[]>={
 'test_cff24e23-8519-416d-a3a4-a7f20638a7d2':['p2'],
 'test_968ab2d9-97ed-403c-bb5c-dd2f9e3d67a4':['p1'],
 'test_5ff1431b-dd52-40d1-80fb-74d64e3238e2':['p2'],
};
// Exact owner-reviewed transcript corrections; no source text is checked in.
const transcriptRepairDigest='738973a0da84385f1a0bb525d7879f6307b28376f4b70c7ff7b42cdc19762967';
const transcriptRepairTargets:Record<string,string[]>={
 'test_a3d51a93-2aff-4a39-a753-e5ee0a740829':['p2'],
 'test_9403d47d-5f0a-4e7a-9e7c-aa8228d8d8ed':['p3'],
 'test_b3f2525b-c9f4-4d43-b2df-5d0f0e410eaa':['p1','p2'],
};
const q3Test6MatchingId='test_58f621e6-96da-4170-a273-58944eac6ab9';
const q3Test6MatchingDigest='7630b37f8808374f5f25d37cd98b67ea717682349c2d83f1b37658f60d52d639';
const q3Test6MatchingTargets:Record<string,string[]>={[q3Test6MatchingId]:['p0','p2']};
const vol1T4OptionId='test_a0b3141e-41b2-4e48-88b3-28de6a4f71ac';
const vol1T5CurrencyId='test_a7b20750-249b-4ddd-8c50-0e3a8de3a3f8';
const vol1T8OptionId='test_88761265-c03a-47c0-8e22-c6783d6e8212';
const vol1T458LayoutDigest='fc6aa057ee191995ea8ffdc774af144d4eedcb13ba4e21c59fc496012749b622';
const vol1T458LayoutTargets:Record<string,string[]>={[vol1T4OptionId]:['p2'],[vol1T5CurrencyId]:['p0'],[vol1T8OptionId]:['p1']};
const vol8T1Q20Id='test_441e2a8d-35e5-4a78-a777-0fa43f3605dc';
const vol8T1Q20Digest='8c57fb9ecc376ff18da4180c340258af660d1042f95cb2f4258416e10e20691e';
const vol8T1Q20Targets:Record<string,string[]>={[vol8T1Q20Id]:['p1']};
type MatchingConversion={options:{value:string;label:string}[];rows:{number:number;slotId:string;before:string;after:string}[]};
type PartSpec={
 sectionId:string; htmlSha:string; slotsSha:string; questionsSha:string; audio:string; keysSha:string;
 changes:string[]; questionHtml?:string; slotOptions?:Record<string,{label:string;value:string}[]>;
 transcript?:{beforeSha:string;after:string;audioWindow?:{start:number;end:number}}; keyEdit?:{number:number;before:string;after:string};
 matching?:MatchingConversion;
 layoutNext?:{transcriptSha:string;audioWindow:[number,number]};
 layoutWave2?:{transcriptSha:string;audioWindow:[number,number]};
 vol8OptionEvidence?:{transcriptSha:string;audioWindow:[number,number];keySha:string};
};
export type SkydiveTestSpec={testId:string;revision:number;parts:PartSpec[]};
export async function loadSkydivePacket(raw:string){
 if(new TextEncoder().encode(raw).length>skydivePacketLimit)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const hash=await sha(raw),intrinsic=intrinsicListeningLabelPins[hash],matching=hash===matchingLabelDigest||!!intrinsic,vol7=hash===vol7MatchingDigest,verifiedTranscript=hash===transcriptRepairDigest,q3Test6=hash===q3Test6MatchingDigest,vol1T458=hash===vol1T458LayoutDigest,layoutNext=hash===exactLayoutNextDigest,layoutWave2=hash===exactLayoutWave2Digest,vol8T1=hash===vol8T1Q20Digest;
 if(hash!==digest&&!matching&&!vol7&&!verifiedTranscript&&!q3Test6&&!vol1T458&&!layoutNext&&!layoutWave2&&!vol8T1)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const targets=vol8T1?vol8T1Q20Targets:layoutWave2?exactLayoutWave2Targets:layoutNext?exactLayoutNextTargets:vol1T458?vol1T458LayoutTargets:q3Test6?q3Test6MatchingTargets:verifiedTranscript?transcriptRepairTargets:vol7?vol7Targets:intrinsic??(matching?matchingTargets:targetParts);
 const packet=JSON.parse(raw) as {version:string;tests:SkydiveTestSpec[]};
 if(packet.version!==(vol8T1?'listening-vol8-t1-q20-exact-option-v1':layoutWave2?'listening-exact-layout-wave2-v1':layoutNext?'listening-exact-layout-next-v1':vol1T458?'listening-vol1-t4t5t8-exact-layout-v1':q3Test6?'listening-q3-test6-matching-v1':verifiedTranscript?'listening-exact-transcripts-v1':vol7?'listening-vol7-matching-v1':intrinsic?'listening-intrinsic-letter-labels-v1':matching?'listening-matching-labels-v1':'skydive-listening-qa-v1')||packet.tests.length!==Object.keys(targets).length||
   new Set(packet.tests.map(t=>t.testId)).size!==packet.tests.length||packet.tests.some(t=>
    !Object.hasOwn(targets,t.testId)||JSON.stringify(t.parts.map(p=>p.sectionId))!==JSON.stringify(targets[t.testId])||
    !Number.isSafeInteger(t.revision)||t.revision<=0||
    (vol8T1?t.parts.some(p=>!p.vol8OptionEvidence||p.layoutNext||p.layoutWave2||p.questionHtml!==undefined||Object.keys(p.slotOptions??{}).join(',')!=='s9'||p.transcript||p.keyEdit||p.matching):t.parts.some(p=>p.vol8OptionEvidence!==undefined))||
    (layoutWave2?t.parts.some(p=>!p.layoutWave2||p.layoutNext||p.questionHtml!==undefined||p.slotOptions||p.transcript||p.keyEdit||p.matching):t.parts.some(p=>p.layoutWave2!==undefined))||
    (layoutNext?t.parts.some(p=>!p.layoutNext||p.questionHtml!==undefined||p.slotOptions||p.transcript||p.keyEdit||p.matching):t.parts.some(p=>p.layoutNext!==undefined))||
    (matching&&t.parts.some(p=>typeof p.questionHtml!=='string'||p.transcript||p.keyEdit||p.slotOptions))||
    ((vol7||q3Test6)?t.parts.some(p=>!p.matching||p.transcript||p.keyEdit||p.slotOptions||(q3Test6&&typeof p.questionHtml!=='string')):t.parts.some(p=>p.matching))||
    (vol1T458&&t.parts.some(p=>p.transcript||p.keyEdit||p.matching||
      (t.testId===vol1T4OptionId?(p.questionHtml!==undefined||Object.keys(p.slotOptions??{}).join(',')!=='s0'):
       t.testId===vol1T5CurrencyId?(typeof p.questionHtml!=='string'||p.slotOptions):
       (p.questionHtml!==undefined||Object.keys(p.slotOptions??{}).join(',')!=='s3'))))||
    (verifiedTranscript?t.parts.some(p=>!p.transcript||!p.transcript.audioWindow||p.questionHtml!==undefined||p.slotOptions||p.keyEdit||p.matching):
      t.parts.some(p=>p.transcript?.audioWindow!==undefined))))throw Error('Approved Listening targets do not match.');
 return packet;
}
function canonical(value:unknown):string{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object'){
  const data=value as Record<string,unknown>;
  return '{'+Object.keys(data).sort().map(k=>JSON.stringify(k)+':'+canonical(data[k])).join(',')+'}';
 }
 if(value===undefined)throw Error('Exact source field is missing.');
 return JSON.stringify(value);
}
const slots=(html:string)=>Array.from(html.matchAll(/data-slot=['"]([^'"]+)['"]/g),m=>m[1]);
// Reviewed transcript replacements can use text-only markup and the existing fixed paragraph/span styles.
// Validate literal tags plus nesting, rather than sanitizing an unexpected payload or allowing attributes.
export function safeReviewedTranscript(html:string){
 if(typeof html!=='string'||!html.trim()||html.length>50_000)return false;
 const allowed=/^<(?:p(?: style="(?:text-align: justify;|line-height: 1\.4;)")?|span(?: style="font-size: (?:18|22)px;")?|strong|em|b|i)>$/;
 const stack:string[]=[];
 let last=0;
 for(const m of html.matchAll(/<[^<>]*>/g)){
  if(/[<>]/.test(html.slice(last,m.index)))return false;
  const tag=m[0];last=m.index!+tag.length;
  if(tag==='<br>'||tag==='<br/>')continue;
  if(allowed.test(tag))stack.push(/^<(\w+)/.exec(tag)![1]);
  else {
   const close=/^<\/(p|span|strong|em|b|i)>$/.exec(tag);
   if(!close||stack.pop()!==close[1])return false;
  }
 }
 return stack.length===0&&!/[<>]/.test(html.slice(last))&&!!html.replace(/<[^>]*>|&nbsp;/g,'').trim();
}

function retainsTranscriptParagraphs(before:string,after:string){
 const paragraphs=before.match(/<p(?: style="text-align: justify;")?>[\s\S]*?<\/p>/g)??[];
 if(!paragraphs.length)return false;
 let offset=0;
 for(const paragraph of paragraphs){
  const at=after.indexOf(paragraph,offset);
  if(at<0)return false;
  offset=at+paragraph.length;
 }
 return true;
}
export function moveVol9Test2TranscriptSentences(part2:string,part3:string){
 const first=moveQ3Test12TranscriptSentence(part2,part3);
 const sentence='Sounds like a plan. OK, and we...',next='That is the end of Part 2.',destination="Yes, that's a good idea. Go ahead.";
 const from=first.part2.indexOf(sentence),to=first.part3.indexOf(destination),end=to+destination.length;
 if(from<0||to<0||first.part2.indexOf(sentence,from+1)!==-1||first.part2[from-1]!=='>'
  ||!first.part2.startsWith(sentence+' '+next,from)||first.part3.includes(sentence)
  ||first.part3.indexOf(destination,to+1)!==-1||first.part3.lastIndexOf('<',to)>first.part3.lastIndexOf('>',to)
  ||!/^<\/(?:span|p)>/.test(first.part3.slice(end)))
  throw Error('The exact VOL9 final dialogue anchors no longer match.');
 return {
  part2:first.part2.slice(0,from)+first.part2.slice(from+sentence.length+1),
  part3:first.part3.slice(0,end)+' '+sentence+first.part3.slice(end)
 };
}
// Literal option letters survive the existing cleanLayout sanitizer; OL type=A does not.
// Require the exact one simple option bank, verify every label against the same select options, and change nothing else.
export function rewriteQ3Test6MatchingBank(html:string,options:MatchingConversion['options']){
 const banks=Array.from(html.matchAll(/<ol>\s*((?:<li><span style="font-size: 22px;">[^<>]+<\/span><\/li>\s*)+)<\/ol>/g));
 if(banks.length!==1)throw Error('Expected exactly one reviewed numeric option bank.');
 const bank=banks[0],items=Array.from(bank[1].matchAll(/<li><span style="font-size: 22px;">([^<>]+)<\/span><\/li>/g));
 if(!Array.isArray(options)||items.length!==options.length||items.length<2||items.length>8)
  throw Error('Reviewed option bank length changed.');
 const replacement=items.map((m,i)=>{
  const letter=String.fromCharCode(65+i),raw=m[1],label=raw.replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim();
  if(!label||options[i].value!==letter||options[i].label!==letter+' - '+label)
   throw Error('Exact option bank label changed.');
  return '<p><span style="font-size: 22px;"><strong>'+letter+'.</strong> '+raw+'</span></p>';
 }).join('\n');
 return html.slice(0,bank.index)+replacement+html.slice(bank.index!+bank[0].length);
}
export async function reviewSkydiveTest(spec:SkydiveTestSpec,meta:any,parts:Map<string,any>,keyData:any){
 if(meta?.id!==spec.testId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||meta.updatedAt!==spec.revision||!Array.isArray(meta.sectionSummaries))
  throw Error('The published Listening test or reviewed revision changed.');
 if(keyData?.testId!==spec.testId||!keyData.keys)throw Error('The exact private key document does not match.');
 const sections:Record<string,Record<string,unknown>>={},privateWrites:Record<string,unknown>={};
 let sectionSummaries:any[]|undefined;
 const layoutWave2=spec.parts.some(p=>p.layoutWave2!==undefined);
 if(layoutWave2&&(!Object.hasOwn(exactLayoutWave2Targets,spec.testId)||
  JSON.stringify(spec.parts.map(p=>p.sectionId))!==JSON.stringify(exactLayoutWave2Targets[spec.testId])||
  spec.parts.some(p=>!p.layoutWave2||p.layoutNext||p.questionHtml!==undefined||p.slotOptions||p.transcript||p.keyEdit||p.matching||
   Object.keys(p.layoutWave2).sort().join(',')!=='audioWindow,transcriptSha')))
  throw Error('Exact second layout repair requires every target part with no other edits.');
 const layoutNext=spec.parts.some(p=>p.layoutNext!==undefined);
 if(layoutNext&&(!Object.hasOwn(exactLayoutNextTargets,spec.testId)||
  JSON.stringify(spec.parts.map(p=>p.sectionId))!==JSON.stringify(exactLayoutNextTargets[spec.testId])||
  spec.parts.some(p=>!p.layoutNext||p.questionHtml!==undefined||p.slotOptions||p.transcript||p.keyEdit||p.matching||
   Object.keys(p.layoutNext).sort().join(',')!=='audioWindow,transcriptSha')))
  throw Error('Exact reviewed layout repair requires every target part with no other edits.');
 if(spec.testId===q3Test6MatchingId&&spec.parts.some(p=>p.matching)){
  if(spec.parts.length!==2||spec.parts.map(p=>p.sectionId).join(',')!=='p0,p2'||
    spec.parts.some(p=>!p.matching||p.transcript||p.slotOptions||p.keyEdit))
   throw Error('The exact two Q3 Test 6 matching groups are required.');
 }
 // For the VOL9 copy of the misplaced Iron Age sentence, the reviewed changes must be a complete pair
 // in the same test transaction, using the already tested deterministic move and both live transcripts.
 if(spec.testId==='test_b3f2525b-c9f4-4d43-b2df-5d0f0e410eaa'&&spec.parts.some(p=>p.transcript?.audioWindow)){
  const p1=spec.parts.find(p=>p.sectionId==='p1'),p2=spec.parts.find(p=>p.sectionId==='p2');
  if(spec.parts.length!==2||!p1?.transcript?.audioWindow||!p2?.transcript?.audioWindow||
    typeof keyData.transcripts?.p1!=='string'||typeof keyData.transcripts?.p2!=='string')
   throw Error('The exact VOL9 paired transcript move is required.');
  const moved=moveVol9Test2TranscriptSentences(keyData.transcripts.p1,keyData.transcripts.p2);
  if(moved.part2!==p1.transcript.after||moved.part3!==p2.transcript.after)
   throw Error('The exact VOL9 paired transcript move is required.');
 }

 for(const p of spec.parts){
  const part=parts.get(p.sectionId),summary=meta.sectionSummaries.find((x:any)=>x?.id===p.sectionId);
  if(part?.id!==p.sectionId||part.testId!==spec.testId||!summary||summary.index!==part.index||summary.title!==part.title||
    typeof part.questionHtml!=='string'||!Array.isArray(part.questions)||!part.slots||(part.audio??'')!==p.audio||
    await sha(part.questionHtml)!==p.htmlSha||await sha(canonical(part.slots))!==p.slotsSha||await sha(canonical(part.questions))!==p.questionsSha)
   throw Error('Exact question, controls or recording evidence changed in '+p.sectionId+'.');
  const checks=Object.fromEntries(part.questions.map(({number}:{number:number})=>{
   const key=keyData.keys[number];
   if(typeof key?.answer!=='string')throw Error('Current answer is missing in '+p.sectionId+'.');
   return [String(number),[key.answer,key.missing===true]];
  }));
  if(await sha(canonical(checks))!==p.keysSha)throw Error('Private answers changed in '+p.sectionId+'.');
  if(layoutWave2){
   const evidence=p.layoutWave2!,window=evidence.audioWindow,transcript=keyData.transcripts?.[p.sectionId];
   if(!Array.isArray(window)||window.length!==2||window.some(x=>!Number.isFinite(x)||x<0)||
      (window[1]!==0&&window[1]<=window[0])||(part.audioStart??0)!==window[0]||(part.audioEnd??0)!==window[1]||
      typeof transcript!=='string'||!transcript.trim()||await sha(transcript)!==evidence.transcriptSha)
    throw Error('Exact second layout repair recording window or transcript changed.');
   const plan=planExactLayoutWave2(spec.testId,p.sectionId,part,keyData);
   if(Object.keys(plan.publicWrites).length)sections[p.sectionId]=plan.publicWrites;
   Object.assign(privateWrites,plan.privateWrites);
   continue;
  }
  if(layoutNext){
   const evidence=p.layoutNext!,window=evidence.audioWindow,transcript=keyData.transcripts?.[p.sectionId];
   if(!Array.isArray(window)||window.length!==2||window.some(x=>!Number.isFinite(x)||x<0)||
      (window[1]!==0&&window[1]<=window[0])||(part.audioStart??0)!==window[0]||(part.audioEnd??0)!==window[1]||
      typeof transcript!=='string'||!transcript.trim()||await sha(transcript)!==evidence.transcriptSha)
    throw Error('Exact reviewed layout repair recording window or transcript changed.');
   const plan=planExactLayoutNext(spec.testId,p.sectionId,part,keyData);
   sections[p.sectionId]=plan.publicWrites;
   Object.assign(privateWrites,plan.privateWrites);
   continue;
  }
  const writes:Record<string,unknown>={};
  if(spec.testId===vol1T5CurrencyId&&p.questionHtml!==undefined){
   if(spec.parts.length!==1||p.sectionId!=='p0'||p.slotOptions||p.transcript||p.matching||p.keyEdit||
      (part.questionHtml.match(/£/g)??[]).length!==5||part.questionHtml.includes('€')||
      p.questionHtml!==part.questionHtml.replaceAll('£','€'))
    throw Error('Only the five exact VOL1 T5 euro symbols may be corrected.');
  }
  if(p.questionHtml!==undefined){
   if(JSON.stringify(slots(p.questionHtml))!==JSON.stringify(slots(part.questionHtml)))throw Error('Answer controls must stay in their exact positions.');
   writes.questionHtml=p.questionHtml;
  }
  if(spec.testId===vol1T4OptionId&&p.slotOptions){
   const slot=part.slots.s0,options=p.slotOptions.s0;
   const labels=slot?.options;
   const expected=['Plants and fish are poisoned ','Farmers cannot fish  ',"The dam's structure is damaged  ",'Electricity production is affected  ','lectricity production is affected '];
   const targetLabels=[...expected.slice(0,3),'People are poisoned','Electricity production is affected'];
   const keysMatch=[21,22].every((n,i)=>part.questions.filter((q:any)=>q.number===n&&q.kind==='multiple_choice_many'&&!q.missing).length===1&&
      keyData.keys[n]?.answer===(i===0?'B':'E')&&keyData.keys[n]?.kind==='multiple_choice_many'&&!keyData.keys[n]?.missing);
   if(spec.parts.length!==1||p.sectionId!=='p2'||p.questionHtml!==undefined||p.matching||p.keyEdit||p.transcript||
      Object.keys(p.slotOptions).join(',')!=='s0'||slot?.id!=='s0'||slot?.type!=='multi'||JSON.stringify(slot.numbers)!=='[21,22]'||
      !keysMatch||!Array.isArray(labels)||!Array.isArray(options)||labels.length!==5||options.length!==5||
      labels.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==expected[i])||
      options.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==targetLabels[i]))
    throw Error('The exact VOL1 Q21–22 duplicate-option repair no longer matches.');
  }
  if(spec.testId===vol1T8OptionId&&p.slotOptions){
   const slot=part.slots.s3,options=p.slotOptions.s3,labels=slot?.options;
   const expected=['play with the toys trains','look at the all the dolls','see the board'];
   const targetLabels=[...expected.slice(0,2),'see the board games'];
   const q=part.questions.filter((q:any)=>q.number===14&&q.kind==='multiple_choice_one'&&!q.missing);
   if(spec.parts.length!==1||p.sectionId!=='p1'||p.questionHtml!==undefined||p.matching||p.keyEdit||p.transcript||
      Object.keys(p.slotOptions).join(',')!=='s3'||slot?.id!=='s3'||slot?.type!=='radio'||JSON.stringify(slot.numbers)!=='[14]'||
      q.length!==1||keyData.keys[14]?.answer!=='C'||keyData.keys[14]?.kind!=='multiple_choice_one'||keyData.keys[14]?.missing||
      !Array.isArray(labels)||!Array.isArray(options)||labels.length!==3||options.length!==3||
      labels.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==expected[i])||
      options.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==targetLabels[i]))
    throw Error('The exact VOL1 T8 Q14 truncated option repair no longer matches.');
  }
  if(p.vol8OptionEvidence!==undefined||spec.testId===vol8T1Q20Id&&p.slotOptions){
   const evidence=p.vol8OptionEvidence,slot=part.slots.s9,options=p.slotOptions?.s9,labels=slot?.options,key=keyData.keys[20];
   const expected=['encourage their works to be published','to become professional poet','to become professional poet'];
   const next=[...expected.slice(0,2),'to read their poems in public'],window=evidence?.audioWindow,transcript=keyData.transcripts?.p1;
   if(spec.testId!==vol8T1Q20Id||spec.parts.length!==1||p.sectionId!=='p1'||!evidence||Object.keys(evidence).sort().join(',')!=='audioWindow,keySha,transcriptSha'||
      p.questionHtml!==undefined||p.transcript||p.keyEdit||p.matching||p.layoutNext||p.layoutWave2||
      Object.keys(p.slotOptions??{}).join(',')!=='s9'||slot?.id!=='s9'||slot?.type!=='radio'||slot.label!=='poetry workshop'||JSON.stringify(slot.numbers)!=='[20]'||
      slots(part.questionHtml).filter(s=>s==='s9').length!==1||Object.values(part.slots).filter((s:any)=>s.numbers?.includes(20)).length!==1||
      part.questions.filter((q:any)=>q.number===20&&q.kind==='multiple_choice_one'&&!q.missing).length!==1||key?.answer!=='C'||key.kind!=='multiple_choice_one'||key.missing===true||
      !Array.isArray(labels)||!Array.isArray(options)||labels.length!==3||options.length!==3||
      labels.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==expected[i])||
      options.some((o:any,i:number)=>o.value!==String.fromCharCode(65+i)||o.label!==next[i])||
      !Array.isArray(window)||window.length!==2||(part.audioStart??0)!==window[0]||(part.audioEnd??0)!==window[1]||
      typeof transcript!=='string'||await sha(transcript)!==evidence.transcriptSha||
      await sha(canonical({kind:key.kind,missing:key.missing===true,answer:key.answer,referenceQuote:key.referenceQuote??'',explanationHtml:key.explanationHtml??''}))!==evidence.keySha)
     throw Error('The exact VOL8 T1 Q20 correct option, source or private key changed.');
  }
  for(const [id,options] of Object.entries(p.slotOptions??{})){
   if(!/^s\d+$/.test(id)||!part.slots[id])throw Error('Exact matching control is missing.');
   writes['slots.'+id+'.options']=options;
  }
  if(p.matching){
   const {options,rows}=p.matching;
   if(!Array.isArray(options)||options.length<2||options.length>26||
     options.some((o,i)=>o.value!==String.fromCharCode(65+i)||typeof o.label!=='string'||!o.label.startsWith(o.value+' - ')||!o.label.slice(4).trim())||
     !Array.isArray(rows)||!rows.length||new Set(rows.map(r=>r.number)).size!==rows.length||new Set(rows.map(r=>r.slotId)).size!==rows.length)
    throw Error('Exact matching conversion is invalid.');
   if(spec.testId===q3Test6MatchingId){
    const start=p.sectionId==='p0'?1:25,firstSlot=p.sectionId==='p0'?0:4,nOptions=p.sectionId==='p0'?4:8;
    if(rows.length!==6||options.length!==nOptions||rows.some((r,i)=>r.number!==start+i||r.slotId!=='s'+(firstSlot+i)||r.before!==r.after)||
      rewriteQ3Test6MatchingBank(part.questionHtml,options)!==p.questionHtml)
     throw Error('Only the exact existing Q3 letters and matching bank may change controls.');
   }
   const kinds=new Map<number,string>();
   for(const row of rows){
    const {number,slotId,before,after}=row,slot=part.slots[slotId],qs=part.questions.filter((q:any)=>q.number===number),key=keyData.keys[number];
    if(!Number.isSafeInteger(number)||!/^s\d+$/.test(slotId)||slot?.id!==slotId||slot.type!=='text'||slot.label!==''||
      JSON.stringify(slot.numbers)!==JSON.stringify([number])||JSON.stringify(slot.options)!=='[]'||
      slots(part.questionHtml).filter(id=>id===slotId).length!==1||qs.length!==1||qs[0].kind!=='fill_blank'||qs[0].missing!==false||
      key?.kind!=='fill_blank'||key.answer!==before||key.missing!==false||!options.some(o=>o.value===after))
     throw Error('Exact text input and matching answer changed at Q'+number+'.');
    kinds.set(number,'matching_features');
    writes['slots.'+slotId+'.type']='select';
    writes['slots.'+slotId+'.options']=options;
    privateWrites['keys.'+number+'.kind']='matching_features';
    if(before!==after)privateWrites['keys.'+number+'.answer']=after;
   }
   const updatedQuestions=part.questions.map((q:any)=>kinds.has(q.number)?{...q,kind:kinds.get(q.number)}:q);
   writes.questions=updatedQuestions;
   if(!Array.isArray(summary.kinds)||summary.questions!==updatedQuestions.length)
    throw Error('Exact question summary changed.');
   // Retain unrelated inferred tags (e.g. short_answer), but replace the summary question family if no longer present.
   const beforeFamilies=new Set(part.questions.map((q:any)=>questionFamily(q.kind)));
   const afterFamilies=new Set(updatedQuestions.map((q:any)=>questionFamily(q.kind)));
   const nextKinds=[...new Set<string>([...summary.kinds.filter((k:string)=>!beforeFamilies.has(k)||afterFamilies.has(k)),...afterFamilies])];
   sectionSummaries??=[...meta.sectionSummaries];
   sectionSummaries[sectionSummaries.findIndex(s=>s.id===p.sectionId)]={...summary,kinds:nextKinds};
  }
  if(Object.keys(writes).length)sections[p.sectionId]=writes;
  if(p.transcript){
   const before=keyData.transcripts?.[p.sectionId];
   if(typeof before!=='string'||await sha(before)!==p.transcript.beforeSha)throw Error('Private transcript changed in '+p.sectionId+'.');
   if(p.transcript.audioWindow){
    const {start,end}=p.transcript.audioWindow;
    if(!Object.hasOwn(transcriptRepairTargets,spec.testId)||!transcriptRepairTargets[spec.testId].includes(p.sectionId)||
      p.questionHtml!==undefined||p.slotOptions||p.keyEdit||p.matching||
      !Number.isFinite(start)||!Number.isFinite(end)||start<0||end<0||(end!==0&&end<=start)||
      (part.audioStart??0)!==start||(part.audioEnd??0)!==end||
      before===p.transcript.after||!safeReviewedTranscript(p.transcript.after)||
      (spec.testId==='test_a3d51a93-2aff-4a39-a753-e5ee0a740829'&&!retainsTranscriptParagraphs(before,p.transcript.after)))
     throw Error('Exact recording window or reviewed transcript markup changed.');
   }
   privateWrites['transcripts.'+p.sectionId]=p.transcript.after;
  }
  if(p.keyEdit){
   const {number,before,after}=p.keyEdit, key=keyData.keys[number];
   if(key?.answer!==before||key.missing===true)throw Error('Exact answer variant no longer matches.');
   if(before!==after)privateWrites['keys.'+number+'.answer']=after;
  }
 }
 return {title:typeof meta.title==='string'?meta.title:spec.testId,sections,privateWrites,...(sectionSummaries?{sectionSummaries}:{})};
}
