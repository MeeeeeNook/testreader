import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';

test('teacher can reopen an assignment, create a separate link, and refresh scores without mixing classes',async()=>{
  const dom=new JSDOM('<main id="app"></main>',{url:'https://ielts.example/full-exam',pretendToBeVisual:true});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,Node:dom.window.Node,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');
  const {TeacherExamPanel}=await import('../src/components/TeacherExamPanel');
  const root=createRoot(document.getElementById('app')!);
  const exams=[{id:'existing',title:'Morning class',createdAt:1}];
  const calls:{action:string;body:any}[]=[],messages:string[]=[];
  let copied='',finished=false,allowCreation=false;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{copied=value;}}});
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{
    const action=String(url).split('/').pop()!,body=JSON.parse(String(init?.body));
    calls.push({action,body});
    if(action==='list')return Response.json({exams});
    if(action==='create'){
      if(!allowCreation)return Response.json({error:'Try creating again'},{status:503});
      exams.unshift({id:'afternoon',title:'Afternoon class',createdAt:2});
      return Response.json({id:'afternoon'});
    }
    if(action==='review'){
      assert.deepEqual(body,{exam:'afternoon',attempt:'student'});
      return Response.json({durations:{listening:120,reading:155},
        listening:[{number:2,response:'river',answer:'lake',status:'incorrect'}],
        reading:[{number:4,response:'',answer:'TRUE',status:'blank'}]});
    }
    assert.equal(action,'dashboard');
    const old=body.exam==='existing';
    return Response.json({options:{tabs:!old,fullscreen:false},attempts:[{id:'student',name:old?'Old student':'New student',stage:finished?'results':'reading',answered:4,updatedAt:5,tabs:2,fullscreen:0,
      scores:finished?{listening:{correct:31,band:7},reading:{correct:36,band:8}}:undefined}]});
  };
  const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label)!;
  const click=async(label:string)=>{const b=button(label);assert.ok(b,label);await act(async()=>b.click());};
  const render=(listening:string)=>act(async()=>root.render(React.createElement(TeacherExamPanel,{listening,reading:'reading',onNotify:(s:string)=>messages.push(s)})));
  try{
    await render('');
    assert.equal(calls.length,0);
    await click('Teacher test mode');
    assert.equal(button('Create student link').disabled,true);
    assert.match(document.body.textContent,/Morning class/);
    assert.match(document.body.textContent,/Old student/);
    assert.doesNotMatch(document.body.textContent,/Tab leaves/);
    await render('listening');
    const tabs=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Record tab leaves'))!.querySelector('input')!;
    await act(async()=>tabs.click());
    await click('Create student link');
    assert.match(document.body.textContent,/Try creating again/);
    assert.equal(button('Create student link').disabled,false);
    allowCreation=true;
    await click('Create student link');
    assert.deepEqual(calls.filter(c=>c.action==='create').at(-1)?.body,{listening:'listening',reading:'reading',options:{dictionary:false,translation:false,tabs:true,fullscreen:false}});
    assert.match(document.body.textContent,/Afternoon class/);
    assert.match(document.body.textContent,/New student/);
    assert.doesNotMatch(document.body.textContent,/Old student/);
    assert.match(document.body.textContent,/Reading · 4\/40 answered/);
    assert.match(document.body.textContent,/Tab leaves/);
    await click('Copy student link');
    assert.equal(copied,'https://ielts.example/full-exam?exam=afternoon');
    assert.equal(messages.at(-1),'Link copied');
    finished=true;
    await click('Refresh progress');
    assert.match(document.body.textContent,/31\/40 · Band 7.0/);
    assert.match(document.body.textContent,/36\/40 · Band 8.0/);
    assert.match(document.body.textContent,/Submitted/);
    await click('View answers');
    const review=document.querySelector('dialog')!;
    assert.match(review.textContent,/Listening time: 2m 0s/);
    assert.match(review.textContent,/river.*lake.*Incorrect/);
    assert.match(review.textContent,/Tab leaves: 2/);
    await act(async()=>[...review.querySelectorAll('button')].find(b=>b.textContent==='Reading')!.click());
    assert.match(review.textContent,/TRUE.*Unanswered/);
    await click('Close');
    assert.equal(document.querySelector('dialog'),null);
  }finally{await act(async()=>root.unmount());globalThis.fetch=originalFetch;dom.window.close();}
});
