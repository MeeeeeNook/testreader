import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {build} from 'esbuild';

const store=()=>{const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)};};
test('teacher link opens for a guest, resumes Reading after reload, and submits the assigned skills together',async()=>{
  const cache=resolve('node_modules/.cache');mkdirSync(cache,{recursive:true});
  const temp=mkdtempSync(join(cache,'assigned-full-exam-')),out=join(temp,'view.cjs');
  const firestore=`export const firestoreAdapter={getTestComplete:async id=>{
    const listening=id==='audio',sizes=listening?[10,10,10,10]:[14,13,13];
    return {id,skill:listening?'listening':'reading',title:id,status:'published',updatedAt:1,
      parts:sizes.map((size,index)=>({id:'p'+index,questions:Array.from({length:size},(_,j)=>({number:j+1})),slots:{},questionHtml:'',passageHtml:''}))};
  }}`;
  const workspace=`const React=require('react');export function TestWorkspace(p){
    const skill=p.test.skill;
    React.useEffect(()=>{p.onAnswered?.(skill==='listening'?15:25)},[p.onAnswered,skill]);
    return React.createElement('button',{'data-skill':skill,onClick:()=>p.onStageComplete({responses:{1:skill},startedAt:1,completedAt:2,elapsedSeconds:1}).catch(e=>p.onNotify(e.message))},'Finish '+skill);
  }`;
  await build({entryPoints:['src/components/FullExamView.tsx'],outfile:out,bundle:true,platform:'node',format:'cjs',packages:'external',external:['react'],plugins:[{name:'exam-fixtures',setup(b){
    for(const [filter,path] of [[/services\/firestoreAdapter$/,'store'],[/\/firebase$/,'auth'],[/\.\/TestWorkspace$/,'workspace']] as const)
      b.onResolve({filter},()=>({path,namespace:'test'}));
    b.onLoad({filter:/.*/,namespace:'test'},args=>({contents:args.path==='store'?firestore:args.path==='workspace'?workspace:'export const auth={currentUser:null}'}));
  }}]});
  const {window}=parseHTML('<html><body><main id="app"></main></body></html>');
  const local=store(),session=store(),originalFetch=globalThis.fetch;
  Object.assign(globalThis,{window,document:window.document,Node:window.Node,Event:window.Event,localStorage:local,sessionStorage:session,IS_REACT_ACT_ENVIRONMENT:true});
  window.scrollTo=()=>{};
  const ordinaryDraft=JSON.stringify({version:1,id:'normal',listening:'different',reading:'different',stage:'listening'});
  local.setItem('ielts:full-exam:v1:guest',ordinaryDraft);
  const calls:{action:string;body:any}[]=[];
  let rejectProgress=true;
  globalThis.fetch=async(url,init)=>{
    const action=String(url).split('/').pop()!,body=JSON.parse(String(init?.body));calls.push({action,body});
    assert.equal(body.exam,'room');
    if(action==='open')return Response.json({title:'Assigned class test',listening:'audio',reading:'text',options:{tabs:true,fullscreen:false,translation:false,dictionary:false}});
    if(action==='finish')return Response.json({listening:{result:{correct:15,total:40,rows:[]},band:5},reading:{result:{correct:25,total:40,rows:[]},band:6}});
    assert.ok(['join','progress'].includes(action));
    if(action==='progress'&&rejectProgress)throw Error('Temporary network offline');
    return Response.json({ok:true});
  };
  const {FullExamView}=createRequire(import.meta.url)(out),notices:string[]=[];
  const props={tests:[],profile:{id:'guest'},location:'/full-exam?exam=room',onNavigate:()=>{},onNotify:(n:string)=>notices.push(n),onSaveVocabulary:async()=>{},onHistorySaved:()=>{}};
  let root=createRoot(document.querySelector('main')!);
  const render=()=>act(async()=>root.render(React.createElement(FullExamView,props)));
  const submitName=()=>act(async()=>{document.querySelector('form')!.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));});
  const click=(label:string)=>act(async()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent?.trim()===label);assert.ok(button,label);button.click();});
  try {
    await render();
    assert.match(document.body.textContent!,/Assigned class test/);
    document.querySelector('input')!.value='Minh';
    await submitName();
    assert.equal(document.querySelector('[data-skill]')?.getAttribute('data-skill'),'listening');
    assert.equal(document.querySelector('.full-exam-stagebar'),null);
    assert.doesNotMatch(document.body.textContent!,/Your teacher sees your progress/);
    assert.match(document.querySelector('[role="status"]')?.textContent||'',/No connection.*answers are saved here/);
    rejectProgress=false;
    await act(async()=>window.dispatchEvent(new window.Event('online')));
    assert.doesNotMatch(document.body.textContent!,/No connection/);
    await click('Finish listening');
    assert.match(document.body.textContent!,/Listening complete/);
    assert.equal(calls.filter(c=>c.action==='finish').length,0);
    assert.ok(calls.some(c=>c.action==='progress'&&c.body.stage==='listening'&&c.body.answered===15));
    const secret=calls.find(c=>c.action==='join')!.body.secret;
    await act(async()=>root.unmount());root=createRoot(document.querySelector('main')!);
    await render();assert.match(document.body.textContent!,/Minh/);await submitName();
    assert.match(document.body.textContent!,/Listening complete/);
    assert.equal(calls.filter(c=>c.action==='join').at(-1)!.body.secret,secret);
    await click('Start Reading');assert.equal(document.querySelector('.full-exam-stagebar'),null);await click('Finish reading');
    assert.match(document.body.textContent!,/15 \/ 40/);assert.match(document.body.textContent!,/25 \/ 40/);
    assert.equal(local.getItem('ielts:full-exam:v1:guest'),ordinaryDraft);
    assert.ok(calls.some(c=>c.action==='progress'&&c.body.stage==='reading'&&c.body.answered===25));
    assert.deepEqual(calls.filter(c=>c.action==='finish').map(c=>c.body),[{exam:'room',secret,listening:{1:'listening'},reading:{1:'reading'},durations:{listening:1,reading:1}}]);
    assert.deepEqual(notices,[]);
  } finally {await act(async()=>root.unmount());globalThis.fetch=originalFetch;rmSync(temp,{recursive:true,force:true});}
});
