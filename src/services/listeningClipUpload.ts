import type {ListeningAudioManifest,ListeningAudioPart} from './listeningAudioAssignments';
type Clip=ListeningAudioPart['clip'];
export type PickedListeningClip={ clip:Clip; file:File; duration:number; sha256:string };
type Inspections={hash:(file:File)=>Promise<string>;duration:(file:File,signal:AbortSignal)=>Promise<number>};
export const clipDigest=(url:string)=>new URL(url).pathname.split('/').at(-1)!.slice(0,-4);

export async function preflightListeningClipFiles(manifest:ListeningAudioManifest,files:readonly File[],signal:AbortSignal,inspect:Inspections):Promise<PickedListeningClip[]>{
 const expect=new Map<string,{part:ListeningAudioPart;duration:number}>();
 for(const row of manifest.tests)for(const part of row.parts){
  const duration=part.end-part.start,existing=expect.get(part.clip.name);
  if(existing&&(existing.part.clip.url!==part.clip.url||existing.part.clip.size!==part.clip.size||Math.abs(existing.duration-duration)>.05))
   throw Error('Multiple different clips use '+part.clip.name+'. Split the manifest before uploading.');
  expect.set(part.clip.name,{part,duration});
 }
 const selected=new Map<string,File>();
 for(const file of files){
  if(selected.has(file.name)||!expect.has(file.name))throw Error('Unexpected or duplicate file: '+file.name+'. Choose only files named in this manifest.');
  selected.set(file.name,file);
 }
 if(selected.size!==expect.size)throw Error('Missing local clips: '+[...expect.keys()].filter(name=>!selected.has(name)).slice(0,10).join(', ')+'.');
 const verified:PickedListeningClip[]=[];
 for(const [name,{part,duration:expected}] of expect){
  if(signal.aborted)throw Error('Clip verification canceled.');
  const file=selected.get(name)!,digest=clipDigest(part.clip.url);
  if(file.size!==part.clip.size)throw Error(name+' size differs from the reviewed file.');
  const sha256=await inspect.hash(file);
  if(signal.aborted)throw Error('Clip verification canceled.');
  if(sha256!==digest)throw Error(name+' hash differs from the reviewed file.');
  const duration=await inspect.duration(file,signal);
  if(!Number.isFinite(duration)||Math.abs(duration-expected)>1.5)throw Error(name+' duration differs from the reviewed source cut.');
  verified.push({clip:part.clip,file,duration,sha256});
 }
 if(signal.aborted)throw Error('Clip verification canceled.');
 return verified;
}
type Ticket={provider?:string;exists?:boolean;publicUrl?:string;uploadUrl?:string;headers?:Record<string,string>};
export function validateListeningClipUploadTicket(row:PickedListeningClip,ticket:Ticket){
 if(ticket.provider!=='r2'||ticket.publicUrl!==row.clip.url)throw Error('Storage did not return the exact approved clip URL. Nothing further was uploaded.');
 if(ticket.exists===true)return {exists:true as const};
 let signed:URL;try{signed=new URL(ticket.uploadUrl||'');}catch{throw Error('Storage did not provide a valid upload ticket.');}
 if(signed.protocol!=='https:'||signed.username||signed.password||signed.hash||!/^([a-f0-9]{32})\.r2\.cloudflarestorage\.com$/.test(signed.hostname)
    ||signed.port||!signed.pathname.endsWith('/audio/'+row.sha256+'.mp3')||!signed.search||ticket.headers?.['Content-Type']!=='audio/mpeg'||Object.keys(ticket.headers||{}).length!==1)
    throw Error('Storage ticket does not match this exact MP3. Nothing further was uploaded.');
 return {exists:false as const,url:signed.href,headers:{'Content-Type':'audio/mpeg'}};
}
