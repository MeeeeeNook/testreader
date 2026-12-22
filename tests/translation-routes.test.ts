import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {registerTranslationRoutes,reserveTranslationBudget,translationBudget} from '../server/translationRoutes';

test('server selects provider without exposing secrets, validates, reserves and sends only explicit text',async()=>{
 const app=express();app.use(express.json());let key='',allowed=true,reservations:number[]=[],requests:number=0;
 registerTranslationRoutes(app,{key:()=>key,reserve:async n=>{reservations.push(n);return allowed},fetch:async(url,options)=>{
  requests++;assert.equal(url,'https://translation.googleapis.com/language/translate/v2');
  assert.equal(options?.method,'POST');assert.equal(new Headers(options?.headers).get('x-goog-api-key'),'server-secret');
  assert.deepEqual(JSON.parse(String(options?.body)),{q:'hello',source:'en',target:'vi',format:'text'});
  return Response.json({data:{translations:[{translatedText:'xin chào'}]}});
 }});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const address=server.address();assert.ok(address&&typeof address!=='string');const base='http://127.0.0.1:'+address.port;
  const get=()=>fetch(base+'/api/translation/provider');
  const post=(text:unknown)=>fetch(base+'/api/translation',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text})});
  assert.deepEqual(await (await get()).json(),{provider:'mymemory'});
  assert.equal((await post('hello')).status,503);assert.equal(requests,0);assert.deepEqual(reservations,[]);
  key='server-secret';const status=await get();assert.deepEqual(await status.json(),{provider:'google'});assert.equal(status.headers.get('cache-control'),'no-store');
  assert.equal((await post(' '.repeat(2))).status,400);assert.equal((await post('a'.repeat(501))).status,400);
  assert.equal((await post(['hello'])).status,400);assert.deepEqual(reservations,[]);
  allowed=false;assert.equal((await post('hello')).status,429);assert.deepEqual(reservations,[5]);assert.equal(requests,0);
  allowed=true;const result=await post('hello');assert.equal(result.status,200);assert.deepEqual(await result.json(),{provider:'google',translation:'xin chào'});assert.equal(requests,1);assert.deepEqual(reservations,[5,5]);
 }finally{server.close();}
});

test('global server budget records only counted usage across days, prevents overrun and fails closed',async()=>{
 const records=new Map<string,any>();
 let locked=Promise.resolve();
 const db={doc:(path:string)=>path,runTransaction:(run:(tx:any)=>Promise<boolean>)=>{
  const result=locked.then(()=>run({get:async(path:string)=>({data:()=>records.get(path)}),set:(path:string,value:any)=>records.set(path,value)}));
  locked=result.then(()=>{});return result;
 }};
 const limits={month:10,day:6};
 const day1=new Date('2026-12-11T02:00:00Z'),day2=new Date('2026-12-12T02:00:00Z');
 assert.deepEqual(await Promise.all([reserveTranslationBudget(db,4,day1,limits),reserveTranslationBudget(db,4,day1,limits)]),[true,false]);
 assert.equal(await reserveTranslationBudget(db,2,day1,limits),true);
 assert.equal(await reserveTranslationBudget(db,5,day2,limits),false);
 assert.equal(await reserveTranslationBudget(db,4,day2,limits),true);
 assert.deepEqual(records.get('translation_usage/2026-12'),{monthCount:10,day:'2026-12-12',dayCount:4,dayRequests:1});
 assert.equal(await reserveTranslationBudget(db,1,day2,limits),false);
 assert.equal(await reserveTranslationBudget(db,1,new Date('2027-01-01T00:00:00Z'),limits),true);
 assert.equal(translationBudget({IELTS_TRANSLATE_MONTHLY_CHARS:'600000'}).month,500_000);
 assert.deepEqual(translationBudget({}),{month:150_000,day:15000});
 const day3=new Date('2027-02-01T00:00:00Z');records.set('translation_usage/2027-02',{monthCount:299,day:'2027-02-01',dayCount:299,dayRequests:299});
 assert.equal(await reserveTranslationBudget(db,1,day3,{month:1000,day:1000}),true);
 assert.equal(await reserveTranslationBudget(db,1,day3,{month:1000,day:1000}),false);
});
