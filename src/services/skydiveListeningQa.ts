// ONLY the digest and target IDs are committed. The owner chooses the exact reviewed local JSON in Studio.
import {structuralMapHash as sha} from './listeningStructuralMaps';
import {intrinsicListeningLabelPins} from './listeningIntrinsicLabelPins';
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
type PartSpec={
 sectionId:string; htmlSha:string; slotsSha:string; questionsSha:string; audio:string; keysSha:string;
 changes:string[]; questionHtml?:string; slotOptions?:Record<string,{label:string;value:string}[]>;
 transcript?:{beforeSha:string;after:string}; keyEdit?:{number:number;before:string;after:string};
};
export type SkydiveTestSpec={testId:string;revision:number;parts:PartSpec[]};
export async function loadSkydivePacket(raw:string){
 if(new TextEncoder().encode(raw).length>skydivePacketLimit)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const hash=await sha(raw),intrinsic=intrinsicListeningLabelPins[hash],matching=hash===matchingLabelDigest||!!intrinsic;
 if(hash!==digest&&!matching)
  throw Error('Choose an exact approved local Listening JSON. No packet data was sent.');
 const targets=intrinsic??(matching?matchingTargets:targetParts);
 const packet=JSON.parse(raw) as {version:string;tests:SkydiveTestSpec[]};
 if(packet.version!==(intrinsic?'listening-intrinsic-letter-labels-v1':matching?'listening-matching-labels-v1':'skydive-listening-qa-v1')||packet.tests.length!==Object.keys(targets).length||
   new Set(packet.tests.map(t=>t.testId)).size!==packet.tests.length||packet.tests.some(t=>
    !Object.hasOwn(targets,t.testId)||JSON.stringify(t.parts.map(p=>p.sectionId))!==JSON.stringify(targets[t.testId])||
    !Number.isSafeInteger(t.revision)||t.revision<=0||
    (matching&&t.parts.some(p=>typeof p.questionHtml!=='string'||p.transcript||p.keyEdit||p.slotOptions))))throw Error('Approved Listening targets do not match.');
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
 return {title:typeof meta.title==='string'?meta.title:spec.testId,sections,privateWrites};
}
