import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {externalAudioMaxBytes,publicExternalAudioUrl,reviewExternalListeningAudio} from '../src/services/externalListeningAudio';

test('external recording only accepts public HTTPS DNS names',()=>{
 assert.equal(publicExternalAudioUrl(' https://media.publisher.com/listening.mp3?version=2 '),'https://media.publisher.com/listening.mp3?version=2');
 for(const url of [
  '/audio.mp3','http://media.publisher.com/audio.mp3','https://user:password@media.publisher.com/audio.mp3',
  'https://media.publisher.com:8080/audio.mp3','https://media.publisher.com/audio.mp3#part',
  'https://localhost./audio.mp3','https://private.internal/audio.mp3','https://printer.local/audio.mp3',
  'https://169.254.169.254/audio.mp3','https://127.0.0.1/audio.mp3','https://0x7f000001/audio.mp3',
  'https://[::1]/audio.mp3','https://2130706433/audio.mp3','https://10.0.0.1/audio.mp3','https://printer/audio.mp3',
  'file:///tmp/test.mp3','data:audio/mpeg;base64,a'
 ])assert.throws(()=>publicExternalAudioUrl(url),/HTTPS/,url);
});

test('external audio URLs cannot expose common signed or access credential query parameters',()=>{
 for(const key of ['X-Amz-Signature','x-goog-credential','X-Amz-Date','TOKEN','Signature','access_token','auth','key','api_key','%61ccess%5Ftoken','Key-Pair-Id','expires','sig','se','client_id','session-id','password','code','jwt'])
  assert.throws(()=>publicExternalAudioUrl('https://media.publisher.com/audio.mp3?'+key+'=secret'),/without signed links/,key);
 assert.equal(publicExternalAudioUrl('https://media.publisher.com/audio.mp3?v=2&version=3&lang=en'),'https://media.publisher.com/audio.mp3?v=2&version=3&lang=en');
});

const url='https://media.publisher.com/audio.mp3';
const makeResponse=(body:BodyInit|null='audio bytes',type='audio/mpeg',status=200,headers:Record<string,string>={})=>new Response(body,{status,headers:{'content-type':type,...headers}});
const signal=()=>new AbortController().signal;
test('external audio downloads a full CORS guest response and decodes before returning preview bytes',async()=>{
 let decodes=0;
 const result=await reviewExternalListeningAudio(url,signal(),{
  fetch:async (input,init)=>{
   assert.equal(input,url);assert.equal(init?.mode,'cors');assert.equal(init?.credentials,'omit');assert.equal(init?.redirect,'error');assert.equal(init?.referrerPolicy,'no-referrer');
   return makeResponse();
  },
  checkPlayable:async(blob)=>{decodes++;assert.equal(blob.type,'audio/mpeg');assert.equal(await blob.text(),'audio bytes');return 300},
 });
 assert.equal(decodes,1);assert.equal(result.url,url);assert.equal(result.duration,300);assert.equal(result.blob.size,11);
});
test('reject failed CORS, HTML, partial responses, empty, oversized and decode failure',async()=>{
 const review=(response:Response|Error,decode=async()=>120)=>reviewExternalListeningAudio(url,signal(),{
  fetch:async()=>{if(response instanceof Error)throw response;return response},checkPlayable:decode,
 });
 await assert.rejects(review(Error('CORS')),/guest/);
 await assert.rejects(review(makeResponse('html','text/html')),/Content-Type/);
 await assert.rejects(review(makeResponse('audio','audio/mpeg',206)),/HTTP 200/);
 await assert.rejects(review(makeResponse('', 'audio/mpeg')),/empty/);
 await assert.rejects(review(makeResponse('audio','audio/mpeg',200,{'content-length':String(externalAudioMaxBytes+1)})),/150 MB/);
 const largeChunk=new Uint8Array(10_000_000);
 let sent=0, canceled=false;
 const stream=new ReadableStream<Uint8Array>({pull(controller){sent++;controller.enqueue(largeChunk)},cancel(){canceled=true}});
 await assert.rejects(review(makeResponse(stream)),/150 MB/);
 assert.ok(sent<=17);assert.ok(canceled);
 await assert.rejects(review(makeResponse(),async()=>{throw Error('decode failed')}),/decode failed/);
 await assert.rejects(review(makeResponse(),async()=>Infinity),/finite duration/);
 await assert.rejects(review(makeResponse(),async()=>7201),/two hours/);
});
test('explicit cancellation never stores an external recording',async()=>{
 const controller=new AbortController();let reachedDecode=false;
 await assert.rejects(reviewExternalListeningAudio(url,controller.signal,{
  fetch:async()=>{controller.abort(Error('Canceled'));return makeResponse()},
  checkPlayable:async()=>{reachedDecode=true;return 100},
 }),/Canceled/);
 assert.equal(reachedDecode,false);
});
test('external editor keeps standard recording assignments and requires permission, a review and a name',()=>{
 const source=readFileSync('src/components/ListeningMediaEditor.tsx','utf8');
 assert.match(source,/if\(!review\|\|!permission\|\|busy\|\|!externalName.trim\(\)\)return/);
 assert.match(source,/I have permission to use this audio on the site/);
 assert.match(source,/audioFiles:\[\.\.\.files,\{id:createId\(\),name:externalName.trim\(\),url:review.url,size:review.blob.size\}\]/);
 assert.match(source,/src=\{review.previewUrl\}/);
 assert.match(source,/Assign it to the relevant parts below/);
 assert.match(source,/onUpload\(new File/);assert.match(source,/Recording for part/);
});

test('external audio controls and validation errors have Vietnamese translations',async()=>{
 const {translateUi}=await import('../src/services/i18n');
 const service=readFileSync('src/services/externalListeningAudio.ts','utf8');
 const errors=[...service.matchAll(/Error\('([^']+)'\)/g)].map(x=>x[1]);
 assert.ok(errors.length>=10);
 for(const text of [...errors,'Checking external audio as a guest…','External audio validation','Close external audio','Add external audio URL','External audio URL','Recording name','I have permission to use this audio on the site.','Validate and preview','Cancel check','Validated','Preview before adding.','Add validated recording','This recording is already in the library.']){
  assert.notEqual(translateUi('vi',text),text,text);
  assert.equal(translateUi('en',text),text);
 }
 assert.equal(translateUi('vi','Individual part/section from a test'),'Luyện từng bài đọc hoặc phần nghe của một đề');
});

test('default fetch keeps its native Window/globalThis receiver',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async function(this:typeof globalThis,_url,options){
   assert.equal(this,globalThis);
   assert.equal(options?.credentials,'omit');
   return makeResponse('not audio','text/html');
  };
  // Reject at MIME validation, not at fetch invocation. A detached browser fetch would
  // throw an illegal-invocation error, masked as a guest download error.
  await assert.rejects(reviewExternalListeningAudio(url,signal()),/Content-Type/);
 }finally{globalThis.fetch=original}
});
