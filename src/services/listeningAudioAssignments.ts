export const listeningAudioManifestLimit=512_000;
type Recording={id:string;url:string;name:string;size:number};
export type ListeningAudioPart={sectionId:string;expectedTitle:string;expectedAudioName:string;start:number;end:number;clip:Recording;evidence:string};
export type ListeningAudioRow={testId:string;baselineUpdatedAt:number;source:{url:string;duration:number;size:number};parts:ListeningAudioPart[]};
export type ListeningAudioManifest={format:'ielts-listening-clip-assignment';version:1;tests:ListeningAudioRow[]};
export type ListeningAudioCheck={testId:string;title:string;ready:boolean;message:string};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[-\w]{1,128}$/.test(v);
const limited=(v:unknown,n:number):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const bounded=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const int=(v:unknown,min:number,max:number):v is number=>bounded(v,min,max)&&Number.isSafeInteger(v);
const mp3=(v:unknown):v is string=>typeof v==='string'&&/^https:\/\/pub-[a-f0-9]{32}\.r2\.dev\/audio\/[a-f0-9]{64}\.mp3$/.test(v);
const fields=(v:Record<string,unknown>,allowed:string[])=>Object.keys(v).every(k=>allowed.includes(k));
export function parseListeningAudioManifest(raw:string):ListeningAudioManifest {
 if(raw.length>listeningAudioManifestLimit)throw Error('The audio manifest is too large.');
 const data:unknown=JSON.parse(raw.replace(/^\uFEFF/,''));
 if(!obj(data)||!fields(data,['format','version','tests'])||data.format!=='ielts-listening-clip-assignment'||data.version!==1||!Array.isArray(data.tests)||!data.tests.length||data.tests.length>100)throw Error('Expected an IELTS Listening clip assignment v1 JSON with 1–100 tests.');
 const ids=new Set<string>();
 const tests=data.tests.map((r:unknown):ListeningAudioRow=>{
  if(!obj(r)||!fields(r,['testId','baselineUpdatedAt','source','parts'])||!id(r.testId)||ids.has(r.testId)||!int(r.baselineUpdatedAt,1,Number.MAX_SAFE_INTEGER)
      ||!obj(r.source)||!fields(r.source,['url','duration','size'])||!mp3(r.source.url)||!bounded(r.source.duration,150,7200)||!int(r.source.size,1,150*1024*1024)
      ||!Array.isArray(r.parts)||r.parts.length!==4)throw Error('Each test needs a unique ID, exact revision, one canonical source and four reviewed parts.');
  const source={url:r.source.url,duration:r.source.duration,size:r.source.size};
  const partIds=new Set<string>(),clipIds=new Set<string>(),clips=new Set<string>();let lastEnd=0;
  const parts=r.parts.map((p:unknown):ListeningAudioPart=>{
   if(!obj(p)||!fields(p,['sectionId','expectedTitle','expectedAudioName','start','end','clip','evidence'])||!id(p.sectionId)||partIds.has(p.sectionId)||!limited(p.expectedTitle,250)||!limited(p.expectedAudioName,240)
     ||!bounded(p.start,lastEnd,source.duration)||!bounded(p.end,p.start+25,Math.min(p.start+1200,source.duration+.02))
     ||!limited(p.evidence,1000)||!obj(p.clip)||!fields(p.clip,['id','name','url','size'])||!id(p.clip.id)||clipIds.has(p.clip.id)
     ||!limited(p.clip.name,240)||!p.clip.name.toLowerCase().endsWith('.mp3')||!mp3(p.clip.url)||p.clip.url===source.url||clips.has(p.clip.url)||new URL(p.clip.url).origin!==new URL(source.url).origin
     ||!int(p.clip.size,1,Math.min(source.size-1,25*1024*1024)))throw Error('Each exact part needs one unique, canonical MP3, a non-overlapping ordered source range, and reviewed evidence.');
   partIds.add(p.sectionId);clipIds.add(p.clip.id);clips.add(p.clip.url);lastEnd=p.end;
   return {sectionId:p.sectionId,expectedTitle:p.expectedTitle,expectedAudioName:p.expectedAudioName,start:p.start,end:p.end,clip:{id:p.clip.id,name:p.clip.name,url:p.clip.url,size:p.clip.size},evidence:p.evidence};
  });
  ids.add(r.testId);
  return {testId:r.testId,baselineUpdatedAt:r.baselineUpdatedAt,source,parts};
 });
 return {format:'ielts-listening-clip-assignment',version:1,tests};
}
export function planListeningAudioAssignment(row:ListeningAudioRow,docId:string,meta:unknown,sections:Map<string,unknown>){
 if(docId!==row.testId||!obj(meta)||meta.id!==docId||meta.skill!=='listening'||meta.status!=='published'||meta.deletedAt!=null||meta.updatedAt!==row.baselineUpdatedAt)throw Error('The published Listening test or its revision changed.');
 if(meta.passages!==4||!Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length!==4||sections.size!==4)throw Error('The exact four Listening sections are required.');
 const files=meta.audioFiles,summaries=meta.sectionSummaries;
 if(!Array.isArray(files)||files.some(r=>!obj(r)))throw Error('The recording library could not be verified.');
 const original=files.filter(f=>f.url===row.source.url&&f.size===row.source.size);
 if(original.length!==1)throw Error('The exact original recording changed or is no longer in the recording library.');
 const additions:Recording[]=[];
 const updates=row.parts.map((p,index)=>{
  const summary=summaries[index],current=sections.get(p.sectionId);
  if(!obj(summary)||summary.id!==p.sectionId||summary.index!==index||summary.title!==p.expectedTitle||!obj(current)||current.id!==p.sectionId||current.testId!==docId||current.index!==index||current.title!==p.expectedTitle)throw Error('The exact Part '+(index+1)+' section identity or title changed.');
  if(current.audio!==row.source.url||current.audioName!==p.expectedAudioName||current.audioStart!==0||current.audioEnd!==0)throw Error('Part '+(index+1)+' is no longer assigned to the original unbounded recording.');
  if(files.some(f=>f.id===p.clip.id||f.url===p.clip.url))throw Error('A clip already shares an ID or URL with an existing recording. Review the collision.');
  additions.push(p.clip);
  return {sectionId:p.sectionId,audio:p.clip.url,audioName:p.clip.name,audioStart:0,audioEnd:0};
 });
 return {title:typeof meta.title==='string'?meta.title:docId,audioFiles:[...files,...additions],updates,rollback:{testId:docId,original:row.source,priorSections:row.parts.map(p=>({id:p.sectionId,audio:row.source.url,audioName:p.expectedAudioName,audioStart:0,audioEnd:0})),assigned:updates}};
}
