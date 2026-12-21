import {STUDENT_ORIGIN} from './siteOrigins';
export const MAX_COVER_MANIFEST_BYTES=512*1024;
export const MAX_COVER_ENTRIES=500;
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[-\w]{1,128}$/.test(v);
const validAssetId=(v:unknown):v is string=>typeof v==='string'&&v.length<=160&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export type CoverEntry={testId:string;baselineUpdatedAt:number;assetId:string;license:string;source:string};
export type CoverManifest={format:'ielts-cover-assignment';version:1;entries:CoverEntry[]};
export type CoverCheck={testId:string;title:string;assetId:string;ready:boolean;message:string};
export type CoverRollbackEntry={testId:string;revision:number;previousCover:{state:'absent'|'empty'};assignedPath:string;assignedUrl:string};
type CoverReader=(entry:CoverEntry)=>Promise<CoverCheck>;
function boundedText(value:unknown,limit:number):value is string {
 return typeof value==='string'&&value.length<=limit&&Boolean(value.trim())&&!/[\x00-\x1f\x7f]/.test(value);
}
export function canonicalCoverUrl(assetId:string){
 if(!validAssetId(assetId))throw Error('Invalid cover asset ID.');
 return STUDENT_ORIGIN+'/studio-covers/'+assetId+'.webp';
}
export function parseCoverManifest(raw:string):CoverManifest{
 const input:unknown=JSON.parse(raw.replace(/^\uFEFF/,''));
 if(!object(input)||input.format!=='ielts-cover-assignment'||input.version!==1||!Array.isArray(input.entries)||input.entries.length===0||input.entries.length>MAX_COVER_ENTRIES)throw Error('Expected an IELTS cover assignment v1 JSON file with 1–500 entries.');
 const ids=new Set<string>();
 const entries=input.entries.map((r:unknown,i):CoverEntry=>{
  if(!object(r)||Object.keys(r).some(k=>!['testId','baselineUpdatedAt','assetId','license','source'].includes(k)))throw Error('Unexpected fields in row '+(i+1)+'. Only asset IDs are accepted, never direct URLs or image data.');
  const {testId,baselineUpdatedAt,assetId,license,source}=r;
  if(!validId(testId)||typeof baselineUpdatedAt!=='number'||!Number.isSafeInteger(baselineUpdatedAt)||baselineUpdatedAt<1||!validAssetId(assetId)||
    !boundedText(license,200)||!boundedText(source,600))throw Error('Row '+(i+1)+' needs a valid test ID, revision, asset ID, license and source.');
  if(ids.has(testId))throw Error('One cover per test is allowed.');
  ids.add(testId);
  return {testId,baselineUpdatedAt,assetId,license,source};
 });
 return {format:'ielts-cover-assignment',version:1,entries};
}

export function checkCoverTarget(entry:CoverEntry,documentId:string,meta:unknown):{title:string;previousCover:CoverRollbackEntry['previousCover']} {
 if(documentId!==entry.testId||!object(meta)||meta.id!==entry.testId)throw Error('The exact existing test could not be verified.');
 if(meta.status!=='published'||meta.deletedAt!=null||(meta.skill!=='reading'&&meta.skill!=='listening'))throw Error('This test is not a published Reading or Listening test.');
 const has=Object.hasOwn(meta,'coverImage');
 if(has&&meta.coverImage!=='')throw Error('This test already has a cover value; it was preserved.');
 if(meta.updatedAt!==entry.baselineUpdatedAt)throw Error('This test changed after the manifest was prepared.');
 return {title:typeof meta.title==='string'?meta.title:documentId,previousCover:{state:has?'empty':'absent'}};
}

export async function checkCoverRows(rows:CoverEntry[],read:CoverReader,signal:AbortSignal,progress?:(done:number,total:number)=>void){
 let offset=0,done=0;
 const checks:Array<CoverCheck|undefined>=Array(rows.length).fill(undefined);
 progress?.(0,rows.length);
 const worker=async()=>{
  while(!signal.aborted){
   const i=offset++,entry=rows[i];if(!entry)return;
   try {
    const result=await read(entry);
    if(signal.aborted)return;
    checks[i]=result;
   }catch(e){
    if(signal.aborted)return;
    checks[i]={testId:entry.testId,title:entry.testId,assetId:entry.assetId,ready:false,message:e instanceof Error?e.message:'Could not verify the test and image.'};
   }
   progress?.(++done,rows.length);
  }
 };
 await Promise.all(Array.from({length:Math.min(4,rows.length)},worker));
 return checks.filter((r):r is CoverCheck=>r!==undefined);
}
export function makeCoverRollback(entries:CoverRollbackEntry[],now=new Date()){
 return {format:'ielts-cover-assignment-rollback',version:1,appliedAt:now.toISOString(),entries};
}
