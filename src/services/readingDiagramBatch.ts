import {diagramPngData,missingReadingDiagrams,replaceMissingReadingDiagram} from '../components/AdminDiagramRepair';
import type {EditablePart} from '../types';
import type {SourceMeta,SourcePart} from './readingPatch';

const MAX_PNG=45*1024;
export const DIAGRAM_BATCH_MAX_BYTES=3*1024*1024;
export type DiagramBatchSkill='reading'|'listening';
export type DiagramBatchItem={
 testId:string;sectionId:string;baselineUpdatedAt:number;
 filename:string;before:string;alt:string;pngBase64:string;evidence:string;
};
export type PreparedDiagramBatchItem=Omit<DiagramBatchItem,'pngBase64'>&{src:string};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const id=(x:unknown)=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const text=(x:unknown,length:number):x is string=>typeof x==='string'&&x.length<=length&&x.trim().length>0;
const single=(x:unknown,length:number):x is string=>text(x,length)&&!/[\x00-\x1f\x7f]/.test(x);
const titleKeys=['testId','sectionId','baselineUpdatedAt','filename','before','alt','pngBase64','evidence'];

export function parseDiagramBatch(input:string,skill:DiagramBatchSkill='reading'):DiagramBatchItem[]{
 if(new TextEncoder().encode(input).length>DIAGRAM_BATCH_MAX_BYTES)throw Error('Use a diagram review file no larger than 3 MiB.');
 const value:unknown=JSON.parse(input.replace(/^\uFEFF/,''));
 if(!record(value)||Object.keys(value).some(k=>!['format','version','items'].includes(k))||
  value.format!=='ielts-'+skill+'-diagram-batch'||value.version!==1||!Array.isArray(value.items)||
  value.items.length<1||value.items.length>10)throw Error('Expected 1–10 reviewed '+(skill==='listening'?'Listening':'Reading')+' diagrams.');
 const seen=new Set<string>(),revisions=new Map<string,number>();
 for(const row of value.items){
  if(!record(row)||Object.keys(row).length!==titleKeys.length||Object.keys(row).some(k=>!titleKeys.includes(k)))throw Error('Unexpected diagram review fields.');
  const {testId,sectionId,baselineUpdatedAt,filename,before,alt,pngBase64,evidence}=row;
  if(!id(testId)||!id(sectionId)||typeof baselineUpdatedAt!=='number'||!Number.isSafeInteger(baselineUpdatedAt)||baselineUpdatedAt<=0||
   !single(filename,250)||!text(before,875000)||!single(alt,160)||!text(evidence,2000)||
   !text(pngBase64,MAX_PNG*4/3)||pngBase64.length%4!==0||!/^[a-zA-Z0-9+/]+={0,2}$/.test(pngBase64))throw Error('A reviewed diagram has invalid identity, evidence or image data.');
  const sid=[testId,sectionId,filename].join('\0');
  if(seen.has(sid))throw Error('A diagram notice is repeated.');
  const key=String(testId),previous=revisions.get(key);
  if(previous!==undefined&&previous!==baselineUpdatedAt)throw Error('All items for the same test must have one baseline revision.');
  seen.add(sid);revisions.set(key,baselineUpdatedAt);
 }
 return value.items as DiagramBatchItem[];
}
export async function prepareDiagramBatch(items:DiagramBatchItem[],decode?:Parameters<typeof diagramPngData>[1]):Promise<PreparedDiagramBatchItem[]>{
 const result:PreparedDiagramBatchItem[]=[];
 for(const {pngBase64,...row} of items){
  const bytes=Uint8Array.from(atob(pngBase64),ch=>ch.charCodeAt(0));
  if(bytes.length>MAX_PNG)throw Error('Use PNG files no larger than 45 KiB each.');
  const src=await diagramPngData(new File([bytes],'replacement.png',{type:'image/png'}),decode);
  result.push({...row,src});
 }
 return result;
}

export function groupDiagramBatch(items:PreparedDiagramBatchItem[]){
 const groups=new Map<string,PreparedDiagramBatchItem[]>();
 for(const row of items)groups.set(row.testId,[...(groups.get(row.testId)||[]),row]);
 return groups;
}

export function planDiagramBatch(items:PreparedDiagramBatchItem[],meta:SourceMeta,parts:SourcePart[],skill:DiagramBatchSkill='reading'){
 if(skill==='listening'&&meta.status!=='published')throw Error('Only published Listening tests can receive diagram patches.');
 const questionHtml=new Map<string,string>();
 for(const row of items){
  if(meta.id!==row.testId||meta.skill!==skill||meta.deletedAt||meta.updatedAt!==row.baselineUpdatedAt)throw Error('The test or skill changed since it was reviewed.');
  const original=parts.find(part=>part.id===row.sectionId);
  if(!original||original.questionHtml!==row.before)throw Error('The question layout no longer matches the reviewed copy.');
  const part={...original,questionHtml:questionHtml.get(row.sectionId)??original.questionHtml} as EditablePart;
  const targets=missingReadingDiagrams(part).filter(target=>target.field==='questionHtml'&&target.filename===row.filename);
  if(targets.length!==1)throw Error('Expected exactly one matching notice for '+row.filename+'.');
  const replacement=replaceMissingReadingDiagram(part,targets[0],row.src,row.alt,true);
  questionHtml.set(row.sectionId,replacement.after);
 }
 return {questionHtml,parts:parts.map(part=>questionHtml.has(part.id)?{...part,questionHtml:questionHtml.get(part.id)!}:part).sort((a,b)=>(a.index??0)-(b.index??0))};
}
