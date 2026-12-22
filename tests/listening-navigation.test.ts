import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {ListeningAudio} from '../src/components/ListeningAudio';
import {listeningTracks} from '../src/services/listening';
import {learnerListeningPlaybackParts,listeningClipEnd,listeningPartJumps,listeningMiniClip,listeningSeekTime,locateListeningPosition,wholeListeningTimeline} from '../src/services/listeningTimeline';
import type {EditablePart} from '../src/types';

const bounds=[100,140,160,200];
const parts:EditablePart[]=bounds.map((end,i)=>({id:'p'+i,position:i+1,title:'Original part '+(i+1),audio:'https://audio.test/part-'+i+'.mp3',audioEnd:end,passageHtml:'',questionHtml:'',slots:{},questions:[]}));
const shared=parts.map((p,i)=>({...p,audio:'https://audio.test/shared.mp3',audioStart:i*120,audioEnd:0}));
test('timeline uses measured durations and stored clips, never quarters',()=>{
 const tracks=listeningTracks(parts);
 assert.deepEqual(locateListeningPosition(tracks,bounds,97+5),{index:1,time:2});
 assert.deepEqual(locateListeningPosition(tracks,bounds,97+15),{index:1,time:12});
 assert.deepEqual(locateListeningPosition(tracks,bounds,104-15),{index:0,time:89});
 assert.deepEqual(locateListeningPosition(tracks,bounds,-100),{index:0,time:0});
 assert.deepEqual(locateListeningPosition(tracks,bounds,2000),{index:3,time:200});
 assert.equal(wholeListeningTimeline([100,0],new Set([0,1])),false);
 assert.equal(listeningClipEnd({start:190,end:350},335),335);
 assert.equal(listeningSeekTime({start:190,end:350},480,200,-15),190);
 assert.equal(listeningSeekTime({start:190,end:350},480,346,15),350);
 const unclear=shared.map(p=>({...p,audioStart:0}));
 assert.deepEqual(listeningPartJumps(unclear,listeningTracks(unclear)).map(x=>x.available),[true,false,false,false]);
 assert.equal(listeningMiniClip(shared[1],shared).audioEnd,240);
 assert.equal(listeningMiniClip(unclear[1],unclear).audioUnboundedShared,true);
 assert.equal(listeningMiniClip(parts[1],parts),parts[1]);
});

async function mount(initial:EditablePart[],exam=false){
 const {window}=new JSDOM('<html><body><input id="outside" /><div id="root"></div></body></html>',{url:'https://local.test'});
 Object.assign(globalThis,{window,document:window.document,Node:window.Node,IS_REACT_ACT_ENVIRONMENT:true});
 let loads=0,plays=0;
 const playing=new WeakSet<HTMLMediaElement>();
 Object.defineProperties(window.HTMLMediaElement.prototype,{
  paused:{configurable:true,get(this:HTMLMediaElement){return !playing.has(this)}},
  duration:{configurable:true,get(this:HTMLMediaElement){const i=this.getAttribute('src')?.match(/part-(\d)/)?.[1];return i==null?480:bounds[+i]}},
  pause:{configurable:true,value:function(this:HTMLMediaElement){playing.delete(this);this.dispatchEvent(new window.Event('pause'));}},
  play:{configurable:true,value:function(this:HTMLMediaElement){plays++;playing.add(this);this.dispatchEvent(new window.Event('play'));return Promise.resolve();}},
  load:{configurable:true,value:function(this:HTMLMediaElement){if(this.isConnected)loads++;playing.delete(this);}},
 });
 const {createRoot}=await import('react-dom/client');
 const root=createRoot(window.document.querySelector('#root')!);
 const query=(name:string)=>window.document.querySelector('[aria-label="'+name+'"]')!;
 const audio=()=>window.document.querySelector('audio')!;
 const click=async(el:Element,detail=1)=>act(async()=>{el.dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail,cancelable:true}))});
 const event=async(el:Element,type:string)=>act(async()=>{el.dispatchEvent(new window.Event(type,{bubbles:true,cancelable:true}))});
 const key=async(el:Element,name:string,opts:KeyboardEventInit={})=>{
  const e=new window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:name,...opts});
  await act(async()=>{el.dispatchEvent(e)});return e.defaultPrevented;
 };
 const time=async(sec:number)=>{audio().currentTime=sec;await event(audio(),'timeupdate')};
 return {query,audio,click,key,event,time,window,root,stats:()=>({loads,plays}),render:()=>act(async()=>{root.render(React.createElement(ListeningAudio,{parts:initial,exam}))}),close:()=>act(async()=>root.unmount())};
}

test('one click is 5 seconds and a mouse double click is 15 total across a verified Part boundary',async()=>{
 const h=await mount(parts);
 try{
  await h.render();await h.event(h.audio(),'loadedmetadata');
  await h.time(97);
  await h.click(h.query('Forward 5 seconds'),1);
  assert.match(h.audio().src,/part-1\.mp3$/);
  // The second click may occur before the new file has loaded.
  await h.click(h.query('Forward 5 seconds'),2);
  await h.event(h.query('Forward 5 seconds'),'dblclick');await h.event(h.audio(),'loadedmetadata');
  assert.equal(h.audio().currentTime,12);
  assert.equal(h.stats().plays,0);assert.equal(h.query('Jump to Part 2').getAttribute('aria-current'),'step');
  await h.time(4);
  await h.click(h.query('Back 5 seconds'),0);await h.event(h.audio(),'loadedmetadata');
  assert.equal(h.audio().currentTime,99);
  await h.click(h.query('Play recording'),0);
  await h.click(h.query('Jump to Part 3'),1);
  await h.event(h.audio(),'loadedmetadata');await h.event(h.audio(),'canplay');
  assert.equal(h.audio().currentTime,0);assert.equal(h.stats().plays,2);
 }finally{await h.close()}
});
test('a shared-source verified jump avoids reload, and focused repeating arrows seek by five only in the player',async()=>{
 const h=await mount(shared);
 try{
  await h.render();await h.event(h.audio(),'loadedmetadata');
  const before=h.stats();
  await h.click(h.query('Jump to Part 2'));assert.equal(h.audio().currentTime,120);assert.equal(h.stats().loads,before.loads);
  const range=h.query('Recording position'),speed=h.query('Playback speed');
  assert.equal(await h.key(range,'ArrowRight'),true);
  assert.equal(await h.key(range,'ArrowRight',{repeat:true}),true);
  assert.equal(h.audio().currentTime,130);
  assert.equal(await h.key(range,'Home'),false);
  assert.equal(await h.key(speed,'ArrowLeft'),false);
  assert.equal(await h.key(h.window.document.querySelector('#outside')!,'ArrowLeft'),false);
  assert.equal(await h.key(range,'ArrowLeft',{ctrlKey:true}),false);
  assert.equal(h.audio().currentTime,130);
 }finally{await h.close()}
});
test('a Mini clamps to its permitted range, preserves exam controls, and never offers unverified jumps',async()=>{
 const bounded={...parts[1],audio:'https://audio.test/full.mp3',audioStart:190,audioEnd:350};
 const h=await mount([bounded]);
 try{
  await h.render();await h.event(h.audio(),'loadedmetadata');assert.equal(h.audio().currentTime,190);
  await h.time(346);await h.click(h.query('Forward 5 seconds'),1);await h.click(h.query('Forward 5 seconds'),2);await h.event(h.query('Forward 5 seconds'),'dblclick');
  assert.equal(h.audio().currentTime,350);
  await h.event(h.audio(),'ended');assert.match(h.audio().src,/full\.mp3$/);
  await h.click(h.query('Back 5 seconds'),0);assert.equal(h.audio().currentTime,345);
  await h.click(h.query('Play recording'),0);assert.equal(h.audio().currentTime,345);
 }finally{await h.close()}
 const unclear=shared.map(p=>({...p,audioStart:0}));
 const u=await mount(unclear);try{await u.render();await u.event(u.audio(),'loadedmetadata');assert.equal(u.query('Jump to Part 3').hasAttribute('disabled'),true);assert.equal(u.window.document.querySelectorAll('.audio-verified-ticks span').length,0);}
 finally{await u.close()}
 const e=await mount(parts,true);try{await e.render();await e.event(e.audio(),'loadedmetadata');await e.time(36);assert.equal(e.query('Forward 5 seconds'),null);assert.equal(e.query('Recording position').hasAttribute('disabled'),true);assert.equal(await e.key(e.query('Play recording'),'ArrowRight'),false);assert.equal(e.audio().currentTime,36);}
 finally{await e.close()}
});
test('touch clicks can double-tap without adding a third seek, and focus is kept local',async()=>{
 const h=await mount(parts);
 try{
  await h.render();await h.event(h.audio(),'loadedmetadata');await h.time(50);
  const forward=h.query('Forward 5 seconds');
  const tap=async()=>act(async()=>{const touch=h.window.Event?new h.window.Event('pointerdown',{bubbles:true}):null!;Object.defineProperty(touch,'pointerType',{value:'touch'});forward.dispatchEvent(touch);forward.dispatchEvent(new h.window.MouseEvent('click',{bubbles:true,detail:1}));});
  await tap();assert.equal(h.audio().currentTime,55);
  await tap();await h.event(forward,'dblclick');assert.equal(h.audio().currentTime,65);
  await h.click(h.query('Back 5 seconds'),0);assert.equal(h.audio().currentTime,60);
 }finally{await h.close()}
});

const volTestId='test_029e7620-f44a-4241-a7ff-c3de138f9cb8';
const volSource='https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/208427bee94007dd18e6d5d12ca426d8a8d47449fb94b7e1a61428bb3da35387.mp3';
const volPart={...parts[3],audio:volSource,audioEnd:0,audioStart:0};
const volPractice={skill:'listening' as const,sourceTestId:volTestId,sectionIds:['p3'],parts:[volPart]};
test('paper transfer tail cap only applies to the exact standalone recording in learner practice',()=>{
 const capped=learnerListeningPlaybackParts(volPractice,true);
 assert.equal(capped[0].audioEnd,374.5);
 assert.equal(capped[0].audio,volSource);
 assert.equal(volPart.audioEnd,0);
 assert.equal(learnerListeningPlaybackParts(volPractice,false),volPractice.parts);
 for(const alternate of [
  {...volPractice,sourceTestId:'different'},
  {...volPractice,sourceTestId:undefined,sectionIds:undefined,parts:[...parts.slice(0,3),volPart]},
  {...volPractice,parts:[...parts.slice(0,3),volPart]},
  {...volPractice,sectionIds:['p0'],parts:[{...volPart,id:'p0'}]},
  {...volPractice,parts:[{...volPart,audio:volSource.replace('.mp3','_replacement.mp3')}]},
  {...volPractice,parts:[{...volPart,audioStart:1}]},
  {...volPractice,parts:[{...volPart,audioEnd:350}]},
  {...volPractice,sourceSections:[{testId:volTestId,sectionId:'p3'}]},
 ])assert.equal(learnerListeningPlaybackParts(alternate,true),alternate.parts);
});
test('actual learner audio player starts, seeks, stops and replays within the capped recording',async()=>{
 const h=await mount(learnerListeningPlaybackParts(volPractice,true));
 try{
  await h.render();await h.event(h.audio(),'loadedmetadata');
  const timeline=h.query('Recording position');
  assert.equal(h.audio().src,volSource);
  assert.equal(timeline.getAttribute('max'),'374.5');
  assert.equal(h.audio().currentTime,0);
  await h.click(h.query('Play recording'),0);
  await h.time(373);
  assert.equal(h.audio().paused,false);
  await h.time(374.5);
  assert.equal(h.audio().paused,true);
  await h.click(h.query('Play recording'),0);
  assert.equal(h.audio().currentTime,0);
  await h.time(372);
  await h.key(timeline,'ArrowRight');
  assert.equal(h.audio().currentTime,374.5);
  assert.equal(h.audio().paused,true);
  await h.key(timeline,'ArrowLeft');
  assert.equal(h.audio().currentTime,369.5);
 }finally{await h.close()}
});
