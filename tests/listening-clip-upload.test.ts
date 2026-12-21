import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clipDigest,preflightListeningClipFiles,validateListeningClipUploadTicket,type PickedListeningClip} from '../src/services/listeningClipUpload';
import {parseListeningAudioManifest} from '../src/services/listeningAudioAssignments';
const host='https://pub-'+'a'.repeat(32)+'.r2.dev';
const part=(i:number)=>({sectionId:'p'+i,expectedTitle:'Part '+(i+1),expectedAudioName:'Master.mp3',start:i*120,end:(i+1)*120,clip:{id:'clip-'+i,name:'Fixture_Part_'+(i+1)+'.mp3',url:host+'/audio/'+String(i).repeat(64)+'.mp3',size:100},evidence:'Actual listening matched question anchors.'});
const parts=[0,1,2,3].map(part);
const manifest=parseListeningAudioManifest(JSON.stringify({format:'ielts-listening-clip-assignment',version:1,tests:[{testId:'t1',baselineUpdatedAt:100,source:{duration:480,size:1000,url:host+'/audio/'+'9'.repeat(64)+'.mp3'},parts}]}));
const files=parts.map(p=>new File([new Uint8Array(100)],p.clip.name,{type:'audio/mpeg'}));
const inspect={hash:async(f:File)=>clipDigest(parts.find(p=>p.clip.name===f.name)!.clip.url),duration:async()=>120};
const signal=new AbortController().signal;
test('bulk upload preflight verifies exact filenames, bytes, identity and durations before allowing uploads',async()=>{
 const approved=await preflightListeningClipFiles(manifest,[...files].reverse(),signal,inspect);
 assert.deepEqual(approved.map(f=>f.file.name),files.map(f=>f.name));
 assert.deepEqual(approved.map(f=>f.duration),[120,120,120,120]);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,files.slice(0,3),signal,inspect),/Missing/);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,[files[0],files[0],...files.slice(2)],signal,inspect),/duplicate/);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,[new File([new Uint8Array(98)],files[0].name),...files.slice(1)],signal,inspect),/size/);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,files,signal,{...inspect,hash:async()=> 'wrong'}),/hash/);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,files,signal,{...inspect,duration:async()=> 140}),/duration/);
 await assert.rejects(()=>preflightListeningClipFiles(manifest,files,AbortSignal.abort(),inspect),/canceled/);
});
test('scoped approved ticket has exact same public URL, same hash and single expected signed header; stored asset is idempotent',()=>{
 const row={clip:parts[0].clip,sha256:clipDigest(parts[0].clip.url)} as PickedListeningClip;
 const uploadUrl='https://'+'a'.repeat(32)+'.r2.cloudflarestorage.com/bucket/audio/'+row.sha256+'.mp3?fake-fixture=short-lived';
 const publicUrl=row.clip.url;
 assert.deepEqual(validateListeningClipUploadTicket(row,{provider:'r2',exists:true,publicUrl}),{exists:true});
 assert.deepEqual(validateListeningClipUploadTicket(row,{provider:'r2',publicUrl,uploadUrl,headers:{'Content-Type':'audio/mpeg'}}),{exists:false,url:uploadUrl,headers:{'Content-Type':'audio/mpeg'}});
 assert.throws(()=>validateListeningClipUploadTicket(row,{provider:'firebase',exists:true,publicUrl}),/exact approved/);
 assert.throws(()=>validateListeningClipUploadTicket(row,{provider:'r2',exists:true,publicUrl:parts[1].clip.url}),/exact approved/);
 assert.throws(()=>validateListeningClipUploadTicket(row,{provider:'r2',publicUrl,uploadUrl:uploadUrl.replace('r2.cloudflarestorage','foreign.example'),headers:{'Content-Type':'audio/mpeg'}}),/ticket/);
 assert.throws(()=>validateListeningClipUploadTicket(row,{provider:'r2',publicUrl,uploadUrl,headers:{'Content-Type':'audio/mpeg',Authorization:'credential'}}),/ticket/);
});
test('logged-out upload review rejects before any upload API or storage call',async()=>{
 const {inspectListeningUploads,sendListeningUploads}=await import('../src/services/listeningClipUploadClient');
 await assert.rejects(()=>inspectListeningUploads(manifest,files,signal),/Verified owner/);
 await assert.rejects(()=>sendListeningUploads({manifest,files,verified:[],uid:'fixture'},signal),/Verified owner/);
});
