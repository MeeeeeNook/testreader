import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';

const full=(id:string,title:string,skill:'listening'|'reading')=>({id,title,skill,folderPath:'',source:'',status:'published',passages:skill==='listening'?4:3,questions:40} as any);

test('teacher makes a test by book, then sees class figures, answers and question results',async()=>{
  const dom=new JSDOM('<main id="app"></main>',{url:'https://ielts.example/teacher-tests',pretendToBeVisual:true});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,Node:dom.window.Node,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');
  const {TeacherExamCreate,TeacherExamDetail,TeacherExamList}=await import('../src/components/TeacherExamPanel');
  const root=createRoot(document.getElementById('app')!);
  const calls:{action:string;body:any}[]=[],messages:string[]=[],visited:string[]=[];
  let copied='',finished=false;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{copied=value;}}});
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{
    const action=String(url).split('/').pop()!,body=JSON.parse(String(init?.body));
    calls.push({action,body});
    if(action==='list')return Response.json({exams:[{id:'afternoon',title:'Cam 18 Test 1 + Cam 18 Test 1',label:'Class 10A',createdAt:2,students:3,submitted:1}]});
    if(action==='create')return Response.json({id:'afternoon'});
    if(action==='review')return Response.json({durations:{listening:120,reading:155},
      listening:[{number:2,response:'river',answer:'lake',status:'incorrect'}],reading:[{number:4,response:'',answer:'TRUE',status:'blank'}]});
    if(action==='questions')return Response.json({submitted:2,
      listening:[{number:1,answer:'key',correct:2,incorrect:0,blank:0},{number:2,answer:'lake',correct:0,incorrect:2,blank:0,commonWrong:'river',commonWrongCount:2}],
      reading:[]});
    assert.equal(action,'dashboard');
    return Response.json({title:'Cam 18 Test 1 + Cam 18 Test 1',label:'Class 10A',createdAt:2,options:{dictionary:false,translation:false,tabs:true,fullscreen:false},attempts:[
      {id:'student',name:'Mai',stage:finished?'results':'reading',answered:4,updatedAt:5,tabs:2,fullscreen:0,durations:finished?{listening:1800,reading:3000}:undefined,
        scores:finished?{listening:{correct:31,band:7},reading:{correct:36,band:8}}:undefined},
      {id:'other',name:'An',stage:'listening',answered:10,updatedAt:5,tabs:0,fullscreen:0}]});
  };
  const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label)!;
  const click=async(label:string)=>{const b=button(label);assert.ok(b,label);await act(async()=>b.click());};
  const text=()=>document.body.textContent;
  try{
    await act(async()=>root.render(React.createElement(TeacherExamList,{onNavigate:(p:string)=>visited.push(p)})));
    assert.match(text(),/Class 10A/);
    assert.match(text(),/3 students · 1 submitted/);
    const card=document.querySelector<HTMLAnchorElement>('.teacher-exam-card')!;
    assert.equal(card.getAttribute('href'),'/teacher-tests?exam=afternoon');

    const tests=[full('l1','Cambridge 18 Test 1','listening'),full('r1','Cambridge 18 Test 1','reading'),full('r2','Cambridge 18 Test 2','reading')];
    await act(async()=>root.render(React.createElement(TeacherExamCreate,{tests,initial:{listening:'',reading:''},onNavigate:(p:string)=>visited.push(p),onNotify:(s:string)=>messages.push(s)})));
    assert.equal(button('Create student link').disabled,true);
    await act(async()=>document.querySelector<HTMLButtonElement>('.teacher-pick-row')!.click());
    assert.equal(button('Create student link').disabled,false);
    await act(async()=>document.querySelector<HTMLButtonElement>('[aria-label="Reading · Cambridge 18 Test 2"]')!.click());
    const label=document.querySelector<HTMLInputElement>('input[placeholder^="e.g."]')!;
    await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(label,' Class 10A ');label.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
    await click('Create student link');
    assert.deepEqual(calls.find(c=>c.action==='create')?.body,{listening:'l1',reading:'r2',label:'Class 10A',options:{dictionary:false,translation:false,tabs:true,fullscreen:false}});
    assert.equal(visited.at(-1),'/teacher-tests?exam=afternoon');

    await act(async()=>root.render(React.createElement(TeacherExamDetail,{exam:'afternoon',onNavigate:()=>{},onNotify:(s:string)=>messages.push(s)})));
    assert.match(text(),/Class 10A/);
    assert.match(text(),/Count tab leaves on/);
    assert.match(text(),/Reading · 4\/40 answered/);
    assert.match(text(),/1 still working|2 still working/);
    await click('Copy student link');
    assert.equal(copied,'https://ielts.example/full-exam?exam=afternoon');
    finished=true;
    await click('Refresh progress');
    assert.match(text(),/31\/40 · Band 7\.0/);
    assert.match(text(),/Listening average7\.0/);
    assert.match(text(),/Top score7\.5Mai/);
    assert.match(text(),/Tab leaves: 2/);
    await click('View answers');
    const review=document.querySelector('dialog')!;
    assert.match(review.textContent,/river.*lake.*Incorrect/);
    await act(async()=>[...review.querySelectorAll('button')].find(b=>b.textContent==='Close')!.click());
    await click('Questions');
    assert.match(text(),/From 2 submitted tests/);
    const first=document.querySelector('.teacher-question-rows li')!;
    assert.match(first.textContent,/Q2.*0\/2 right.*Most common wrong answer: “river” \(2\)/);
    assert.ok(first.classList.contains('hard'));
  }finally{await act(async()=>root.unmount());globalThis.fetch=originalFetch;dom.window.close();}
});
