import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {TeacherExamEntry,type TeacherExamStart} from '../src/components/TeacherExamEntry';

test('a shared assignment supports guest entry, retry, reload and another student',async()=>{
  const {window}=parseHTML('<html><body><main></main></body></html>');
  const store=new Map<string,string>(), calls:{path:string;body:any}[]=[];
  const starts:TeacherExamStart[]=[];
  let failJoin=true,failOpen=true,fullscreenCalls=0;
  Object.assign(globalThis,{window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true,
    sessionStorage:{getItem:(k:string)=>store.get(k)||null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},
  });
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{
    const path=String(url),body=JSON.parse(String(init?.body));
    calls.push({path,body});
    assert.deepEqual(init?.headers,{'Content-Type':'application/json'});
    if(path.endsWith('/open')){
      if(failOpen)return Response.json({error:'Link unavailable'},{status:404});
      return Response.json({title:'Class test',listening:'L',reading:'R',options:{dictionary:false,translation:false,tabs:true,fullscreen:true}});
    }
    assert.ok(path.endsWith('/join'));
    if(failJoin){failJoin=false;return Response.json({error:'Retry entry'},{status:503});}
    return Response.json({ok:true});
  };
  document.documentElement.requestFullscreen=async()=>{fullscreenCalls++;throw Error('Unsupported');};
  let root=createRoot(document.querySelector('main')!);
  const render=async(exam:string)=>act(async()=>root.render(React.createElement(TeacherExamEntry,{exam,onStart:(info)=>{starts.push(info);}})));
  const submit=async()=>act(async()=>{document.querySelector('form')!.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));});
  const click=async(label:string)=>act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent===label)!.click();});
  const input=()=>document.querySelector('input')!;
  try {
    await render('abc');
    assert.match(document.body.textContent!,/Link unavailable/);
    failOpen=false;await click('Retry');
    assert.equal(input().getAttribute('name'),'studentName');
    input().value='  ';await submit();
    assert.equal(fullscreenCalls,0);
    input().value='  Minh  ';await submit();
    assert.equal(fullscreenCalls,1);
    assert.match(document.body.textContent!,/Your browser blocked full screen/);
    assert.equal(calls.filter(c=>c.path.endsWith('/join')).length,0);
    await submit();
    assert.match(document.body.textContent!,/Retry entry/);
    await submit();
    assert.equal(starts.length,1);
    const firstSecret=starts[0].secret;
    const joins=calls.filter(c=>c.path.endsWith('/join')).map(c=>c.body);
    assert.deepEqual(joins,[{exam:'abc',name:'Minh',secret:firstSecret},{exam:'abc',name:'Minh',secret:firstSecret}]);
    await act(async()=>root.unmount());
    root=createRoot(document.querySelector('main')!);
    document.documentElement.requestFullscreen=async()=>{fullscreenCalls++;};
    await render('abc');
    assert.match(document.body.textContent!,/Minh/);
    await submit();
    assert.equal(starts[1].secret,firstSecret);
    await click('Start as a different student');
    input().value='Hoa';await submit();
    assert.notEqual(starts[2].secret,firstSecret);
    assert.equal(calls.at(-1)?.body.name,'Hoa');
    await render('different-exam');
    assert.equal(input().value,'');
    assert.doesNotMatch(document.body.textContent!,/Minh|Hoa/);
  } finally {await act(async()=>root.unmount());globalThis.fetch=originalFetch;}
});
