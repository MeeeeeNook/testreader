import type {EditablePart} from '../types';
import {diagramPngData,missingReadingDiagrams,replaceMissingReadingDiagram} from '../components/AdminDiagramRepair';

const APPROVED_PACKET_SHA256='14184d5fb43e4e48352682fed7a3e044dfd0831e7b8429cc63682ded8c853919';
export const structuralMapLimit=1_200_000;
type KeyField='answer'|'explanationHtml';
type KeyChange={number:number;field:KeyField;before:string;after:string};
type Case={title:string;testId:string;sectionId:string;sectionTitle:string;sectionIndex:number;filename:string;alt:string;png:string;pngDigest:string;structureDigest:string;variants:{before:string;after:string}[];keys:KeyChange[];evidence:string};
export type StructuralMapCase=Omit<Case,'png'>&{src:string};
export type StructuralMapsPacket={revisions:Record<string,number>;cases:StructuralMapCase[]};
const validObject=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);

export async function structuralMapHash(value:string|Uint8Array<ArrayBuffer>){
 const data=typeof value==='string'?new TextEncoder().encode(value):value;
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
}
const canonical=(v:unknown):string=>{
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(validObject(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return JSON.stringify(v);
};
export async function loadStructuralMapsPacket(raw:string,decode?:Parameters<typeof diagramPngData>[1]):Promise<StructuralMapsPacket>{
 if(new TextEncoder().encode(raw).length>structuralMapLimit)throw Error('This reviewed packet is too large.');
 const data:unknown=JSON.parse(raw.replace(/^\uFEFF/,''));
 if(!validObject(data)||data.format!=='ielts-listening-reviewed-maps'||data.version!==1||typeof data.approvedPacket!=='string'||!validObject(data.revisions))throw Error('Choose the approved Listening map packet.');
 if(await structuralMapHash(data.approvedPacket)!==APPROVED_PACKET_SHA256)throw Error('This is not the exact approved seven-map packet. Its map, markup or private key evidence may have changed.');
 const source=JSON.parse(data.approvedPacket) as Case[];
 const ids=new Set(source.map(c=>c.testId));
 const revisions:Record<string,number>={};
 if(Object.keys(data.revisions).length!==ids.size)throw Error('Each approved test needs one exact metadata revision.');
 for(const id of ids){
  const v=data.revisions[id];
  if(typeof v!=='number'||!Number.isSafeInteger(v)||v<=0)throw Error('Missing exact metadata revision for '+id+'.');
  revisions[id]=v;
 }
 const cases:StructuralMapCase[]=[];
 for(const {png,...rest} of source){
  const bytes=Uint8Array.from(atob(png),ch=>ch.charCodeAt(0));
  if(await structuralMapHash(bytes)!==rest.pngDigest)throw Error('The approved PNG bytes changed.');
  const src=await diagramPngData(new File([bytes],'reviewed.png',{type:'image/png'}),decode);
  cases.push({...rest,src});
 }
 return {revisions,cases};
}
export function groupStructuralMaps(packet:StructuralMapsPacket){
 const groups=new Map<string,StructuralMapCase[]>();
 for(const row of packet.cases)groups.set(row.testId,[...(groups.get(row.testId)||[]),row]);
 return groups;
}
function slotIds(html:string){return Array.from(html.matchAll(/data-slot=["']([^"']+)["']/g),m=>m[1]).sort();}
const explanationTags=/^<\/?(?:div|p|strong|em|b|i|u|br)>$/i;
export async function planStructuralMaps(cases:StructuralMapCase[],revision:number,testId:string,meta:unknown,sections:Map<string,unknown>,keys:unknown){
 if(!validObject(meta)||meta.id!==testId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||meta.updatedAt!==revision||!Array.isArray(meta.sectionSummaries))
  throw Error('Current published Listening test or exact metadata revision changed.');
 if(!validObject(keys)||keys.testId!==testId||!validObject(keys.keys))throw Error('Private key record does not match.');
 const keyRows=keys.keys,sectionsMeta=meta.sectionSummaries;
 const patches=new Map<string,string>(),keyChanges:KeyChange[]=[];
 for(const c of cases){
  const live=sections.get(c.sectionId),sum=sectionsMeta.find(s=>s?.id===c.sectionId);
  if(c.testId!==testId||patches.has(c.sectionId)||!validObject(live)||live.id!==c.sectionId||live.testId!==testId||live.title!==c.sectionTitle||live.index!==c.sectionIndex||!sum||sum.title!==c.sectionTitle||sum.index!==c.sectionIndex||
    typeof live.questionHtml!=='string'||!Array.isArray(live.questions)||!validObject(live.slots))
   throw Error('Approved part identity no longer matches '+c.sectionId+'.');
  const variant=c.variants.find(v=>v.before===live.questionHtml);
  if(!variant)throw Error(c.sectionId+' full question markup changed.');
  if(await structuralMapHash(canonical({questions:live.questions,slots:live.slots}))!==c.structureDigest)throw Error(c.sectionId+' question numbering, slot shape or options changed.');
  for(const change of c.keys){
   const row=keyRows[String(change.number)];
   if(!live.questions.some(q=>q?.number===change.number)||!validObject(row)||row[change.field]!==change.before)throw Error('Exact private '+change.field+' for Q'+change.number+' changed.');
   if(change.before!==change.after){
    if(change.field==='explanationHtml'&&(change.after.match(/<[^>]*>/g)||[]).some(t=>!explanationTags.test(t)))throw Error('Unsupported explanation markup.');
    keyChanges.push(change);
   }
  }
  const part={...live,questionHtml:variant.after} as unknown as EditablePart;
  if(JSON.stringify(slotIds(variant.before))!==JSON.stringify(slotIds(part.questionHtml)))throw Error('Response controls must stay unchanged.');
  const targets=missingReadingDiagrams(part).filter(t=>t.field==='questionHtml'&&t.filename===c.filename);
  if(targets.length!==1)throw Error('The exact missing diagram marker changed.');
  const replacement=replaceMissingReadingDiagram(part,targets[0],c.src,c.alt,true);
  patches.set(c.sectionId,replacement.after);
 }
 return {title:typeof meta.title==='string'?meta.title:testId,patches,keyChanges};
}
