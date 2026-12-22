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
  let copied='',finished=false,zeroFlags=false;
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
    return Response.json({title:'Cam 18 Test 1 + Cam 18 Test 1',label:'Class 10A',createdAt:2,options:{dictionary:false,translation:false,tabs:true,fullscreen:true},attempts:[
      {id:'student',name:'Mai',stage:finished?'results':'reading',answered:4,updatedAt:5,tabs:zeroFlags?0:2,fullscreen:zeroFlags?0:1,tabEvents:zeroFlags?[]:[{index:2,at:1797912000123,stage:'reading'}],durations:finished?{listening:1800,reading:3000}:undefined,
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
    const tabHistory=button('Tab leaves: 2');
    const tabRegion=document.getElementById(tabHistory.getAttribute('aria-controls')!)!;
    assert.equal(tabRegion.hidden,true);
    // Pointer hover opens without requiring a click.
    await act(async()=>{
      const event=new dom.window.MouseEvent('pointerover',{bubbles:true});
      Object.defineProperty(event,'pointerType',{value:'mouse'});
      tabHistory.dispatchEvent(event);
    });
    assert.equal(tabRegion.hidden,false);
    assert.match(tabRegion.textContent,/Reading/);
    assert.match(tabRegion.textContent,/Timestamps unavailable for 1 earlier or unrecorded exit/);
    assert.equal(tabRegion.querySelector('time')?.getAttribute('datetime'),new Date(1797912000123).toISOString());
    await act(async()=>tabHistory.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
    assert.equal(tabRegion.hidden,true);
    // Keyboard focus opens the list, and Escape dismisses it without stealing focus.
    await act(async()=>tabHistory.focus());
    assert.equal(tabRegion.hidden,false);
    await act(async()=>tabRegion.focus());
    await act(async()=>tabRegion.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
    assert.equal(tabRegion.hidden,true);
    assert.equal(document.activeElement,tabHistory);
    // Tapping/clicking legacy history shows the explicit unavailable message.
    const legacy=button('Fullscreen exits: 1');
    const legacyRegion=document.getElementById(legacy.getAttribute('aria-controls')!)!;
    await click('Fullscreen exits: 1');
    assert.equal(legacyRegion.hidden,false);
    assert.match(legacyRegion.textContent,/Timestamps unavailable for this attempt/);
    await act(async()=>legacy.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
    assert.equal(legacyRegion.hidden,true);
    await click('View answers');
    const review=document.querySelector('dialog')!;
    assert.match(review.textContent,/river.*lake.*Incorrect/);
    const modalButton=(modal:HTMLDialogElement,label:string)=>[...modal.querySelectorAll('button')].find(b=>b.textContent.trim()===label)!;
    const modalTab=modalButton(review,'Tab leaves: 2');
    assert.ok(modalTab);
    const modalHistory=document.getElementById(modalTab.getAttribute('aria-controls')!)!;
    await act(async()=>modalTab.click());
    assert.equal(modalHistory.hidden,false);
    assert.equal(modalHistory.querySelector('time')?.getAttribute('datetime'),new Date(1797912000123).toISOString());
    const escape=new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
    await act(async()=>modalTab.dispatchEvent(escape));
    assert.equal(modalHistory.hidden,true);
    assert.equal(escape.defaultPrevented,true);
    assert.ok(document.querySelector('dialog'));
    const modalFullscreen=modalButton(review,'Fullscreen exits: 1');
    await act(async()=>modalFullscreen.click());
    assert.match(document.getElementById(modalFullscreen.getAttribute('aria-controls')!)!.textContent,/Timestamps unavailable/);
    await act(async()=>modalButton(review,'Close').click());

    zeroFlags=true;
    await click('Refresh progress');
    await click('View answers');
    const zeroReview=document.querySelector('dialog')!;
    const zeroTab=modalButton(zeroReview,'Tab leaves: 0');
    await act(async()=>zeroTab.click());
    const zeroHistory=document.getElementById(zeroTab.getAttribute('aria-controls')!)!;
    assert.equal(zeroHistory.hidden,false);
    assert.match(zeroHistory.textContent,/No exits recorded/);
    assert.equal(zeroHistory.querySelectorAll('time').length,0);
    assert.doesNotMatch(zeroHistory.textContent,/unavailable/);
    const zeroFullscreen=modalButton(zeroReview,'Fullscreen exits: 0');
    await act(async()=>zeroFullscreen.click());
    assert.match(document.getElementById(zeroFullscreen.getAttribute('aria-controls')!)!.textContent,/No exits recorded/);
    await act(async()=>modalButton(zeroReview,'Close').click());
    await click('Questions');
    assert.match(text(),/From 2 submitted tests/);
    const first=document.querySelector('.teacher-question-rows li')!;
    assert.match(first.textContent,/Q2.*0\/2 right.*Most common wrong answer: “river” \(2\)/);
    assert.ok(first.classList.contains('hard'));
  }finally{await act(async()=>root.unmount());globalThis.fetch=originalFetch;dom.window.close();}
});
