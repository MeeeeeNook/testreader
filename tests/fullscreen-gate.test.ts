import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';

test('required full screen blurs and disables the test until the student turns it on',async()=>{
  const dom=new JSDOM('<div id="session"></div>',{url:'https://ielts.example/full-exam?exam=a',pretendToBeVisual:true});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,Node:dom.window.Node,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  let current:Element|null=null;
  Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>current});
  Object.defineProperty(document,'fullscreenEnabled',{configurable:true,value:true});
  document.documentElement.requestFullscreen=async()=>{current=document.documentElement;document.dispatchEvent(new dom.window.Event('fullscreenchange'));};
  const {createRoot}=await import('react-dom/client');
  const {FullscreenGate}=await import('../src/components/FullscreenGate');
  const session=document.getElementById('session')!;
  const root=createRoot(session);
  const view=(required:boolean)=>React.createElement(React.Fragment,null,
    React.createElement(FullscreenGate,{required}),React.createElement('main',{id:'test'},'Question 1'));
  try{
    await act(async()=>root.render(view(true)));
    const testArea=document.getElementById('test')!;
    assert.ok(session.classList.contains('fullscreen-locked'));
    assert.equal(testArea.inert,true);
    const go=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Go full screen'))!;
    assert.ok(go);
    await act(async()=>go.click());
    assert.equal(document.querySelector('.fullscreen-gate-card'),null);
    assert.ok(!session.classList.contains('fullscreen-locked'));
    assert.ok(!testArea.inert);
    // Leaving full screen locks the test again.
    await act(async()=>{current=null;document.dispatchEvent(new dom.window.Event('fullscreenchange'));});
    assert.ok(session.classList.contains('fullscreen-locked'));
    // Not required: never locked.
    await act(async()=>root.render(view(false)));
    assert.ok(!session.classList.contains('fullscreen-locked'));
    assert.ok(!document.getElementById('test')!.inert);
  }finally{await act(async()=>root.unmount());}
});

test('browsers without page full screen, like iPhone Safari, are not blocked',async()=>{
  const dom=new JSDOM('<div id="session"></div>',{url:'https://ielts.example/',pretendToBeVisual:true});
  const {canFullscreen,isFullscreen}=await import('../src/services/fullscreen');
  const el=dom.window.document.documentElement as any;
  delete el.requestFullscreen;el.requestFullscreen=undefined;
  assert.equal(canFullscreen(dom.window.document),false);
  assert.equal(isFullscreen(dom.window.document),false);
  el.webkitRequestFullscreen=()=>{};
  assert.equal(canFullscreen(dom.window.document),true);
});
