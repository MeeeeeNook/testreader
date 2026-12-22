// ONLY the digest and target IDs are committed. The owner chooses the exact reviewed local JSON in Studio.
import {structuralMapHash as sha} from './listeningStructuralMaps';
import {intrinsicListeningLabelPins} from './listeningIntrinsicLabelPins';
import {questionFamily} from './portal';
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
type MatchingConversion={options:{value:string;label:string}[];rows:{number:number;slotId:string;before:string;after:string}[]};
type PartSpec={
 sectionId:string; htmlSha:string; slotsSha:string; questionsSha:string; audio:string; keysSha:string;
 changes:string[]; questionHtml?:string; slotOptions?:Record<string,{label:string;value:string}[]>;
 transcript?:{beforeSha:string;after:string}; keyEdit?:{number:number;before:string;after:string};
 matching?:MatchingConversion;
};
export type SkydiveTestSpec={testId:string;revision:number;parts:PartSpec[]};
export async function loadSkydivePacket(raw:string){
 if(new TextEncoder().encode(raw).length>skydivePacketLimit)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const hash=await sha(raw),intrinsic=intrinsicListeningLabelPins[hash],matching=hash===matchingLabelDigest||!!intrinsic,vol7=hash===vol7MatchingDigest;
 if(hash!==digest&&!matching&&!vol7)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const targets=vol7?vol7Targets:intrinsic??(matching?matchingTargets:targetParts);
 const packet=JSON.parse(raw) as {version:string;tests:SkydiveTestSpec[]};
 if(packet.version!==(vol7?'listening-vol7-matching-v1':intrinsic?'listening-intrinsic-letter-labels-v1':matching?'listening-matching-labels-v1':'skydive-listening-qa-v1')||packet.tests.length!==Object.keys(targets).length||
   new Set(packet.tests.map(t=>t.testId)).size!==packet.tests.length||packet.tests.some(t=>
    !Object.hasOwn(targets,t.testId)||JSON.stringify(t.parts.map(p=>p.sectionId))!==JSON.stringify(targets[t.testId])||
    !Number.isSafeInteger(t.revision)||t.revision<=0||
    (matching&&t.parts.some(p=>typeof p.questionHtml!=='string'||p.transcript||p.keyEdit||p.slotOptions))||
    (vol7?t.parts.some(p=>!p.matching||p.transcript||p.keyEdit||p.slotOptions):t.parts.some(p=>p.matching))))throw Error('Approved Listening targets do not match.');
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
export async function reviewSkydiveTest(spec:SkydiveTestSpec,meta:any,parts:Map<string,any>,keyData:any){
 if(meta?.id!==spec.testId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||meta.updatedAt!==spec.revision||!Array.isArray(meta.sectionSummaries))
  throw Error('The published Listening test or reviewed revision changed.');
 if(keyData?.testId!==spec.testId||!keyData.keys)throw Error('The exact private key document does not match.');
 const sections:Record<string,Record<string,unknown>>={},privateWrites:Record<string,unknown>={};
 let sectionSummaries:any[]|undefined;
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
  const writes:Record<string,unknown>={};
  if(p.questionHtml!==undefined){
   if(JSON.stringify(slots(p.questionHtml))!==JSON.stringify(slots(part.questionHtml)))throw Error('Answer controls must stay in their exact positions.');
   writes.questionHtml=p.questionHtml;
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
    privateWrites['keys.'+number+'.answer']=after;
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
   privateWrites['transcripts.'+p.sectionId]=p.transcript.after;
  }
  if(p.keyEdit){
   const {number,before,after}=p.keyEdit, key=keyData.keys[number];
   if(key?.answer!==before||key.missing===true)throw Error('Exact answer variant no longer matches.');
   privateWrites['keys.'+number+'.answer']=after;
  }
 }
 return {title:typeof meta.title==='string'?meta.title:spec.testId,sections,privateWrites,...(sectionSummaries?{sectionSummaries}:{})};
}
