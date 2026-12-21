import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {PracticeCatalog} from '../src/components/PracticeCatalog';
import {FolderPage} from '../src/components/FolderPage';
import {parseRoute} from '../src/services/browserHistory.js';
const environment=()=>{const {window}=parseHTML('<html><body><div id="app"></div></body></html>');Object.assign(globalThis,{window,document:window.document,Node:window.Node,IS_REACT_ACT_ENVIRONMENT:true});window.HTMLElement.prototype.getBoundingClientRect=()=>({left:0,right:300,top:10,bottom:40,width:300,height:30} as any);return window;};
const folders:any=[{id:'cam',name:'Cambridge',parentId:null},{id:'cam16',name:'Cam 16',parentId:'cam'},{id:'test1',name:'Test 1',parentId:'cam16'},{id:'forecast',name:'Forecast',parentId:null}];
const tests:any=['reading','listening'].map(skill=>({id:skill,title:skill+' test',skill,status:'published',source:'Cambridge / Cam 16',folderId:'cam16',folderPath:'Cambridge / Cam 16',passages:skill==='reading'?3:4,questions:40,duration:40,updatedAt:1,sectionSummaries:Array.from({length:skill==='reading'?3:4},(_,index)=>({id:'p'+index,index,title:skill==='reading'?'Named passage '+index:'Part '+(index+1),questions:10,kinds:[index===0?'multiple_choice':'matching_features']}))}));
const profile:any={id:'guest'};
test('catalog collections keep the same tabs, show every series and the chosen series\' collections, and preserve skill and view',async()=>{
 const window=environment(),root=createRoot(document.getElementById('app')!);let location='';
 function Catalog(){const [path,setPath]=React.useState('/full-tests?skill=listening');location=path;const route=parseRoute(path),props={folders,tests,profile,attempts:[],location:path,onNavigate:setPath};return route.name==='folder'?React.createElement(FolderPage,{...props,id:route.id!}):React.createElement(PracticeCatalog,{...props,full:true});}
 const fire=(node:Element)=>act(async()=>node.dispatchEvent(Object.assign(new window.Event('click',{bubbles:true,cancelable:true}),{button:0})));
 const click=async(selector:string,label:string)=>fire([...document.querySelectorAll(selector)].find(node=>node.textContent===label)!);
 const url=()=>new URL(location,'https://test.local');
 const names=()=>[...document.querySelectorAll('.catalog-collection-option')].map(node=>node.textContent);
 const pressed=()=>[...document.querySelectorAll('.catalog-folder-link[aria-pressed="true"]')].map(node=>node.textContent);
 const shell=()=>{assert.equal(document.querySelectorAll('.format-tabs a').length,3);assert.equal(document.querySelectorAll('.skill-switch button').length,2);assert.equal(document.querySelector('.catalog-collection-back'),null);assert.equal(document.querySelector('.collection-view-tabs'),null);};
 try{await act(async()=>root.render(React.createElement(Catalog)));
 // Forecast has no Listening tests, so it is not offered on the Listening side.
 assert.deepEqual(names(),['Cambridge']);assert.deepEqual(pressed(),['All']);shell();assert.equal(document.querySelector('.catalog-filter-panel .folder-tree'),null);assert.doesNotMatch(document.querySelector('.catalog-folders')!.textContent!,/folders/i);assert.equal(document.querySelector('.catalog-folders svg'),null);
 assert.ok([...document.querySelector('.practice-page')!.children].indexOf(document.querySelector('.catalog-folders')!)<[...document.querySelector('.practice-page')!.children].indexOf(document.querySelector('.catalog-layout')!));
 await click('.catalog-folder-link','Cambridge');
 assert.deepEqual(names(),['Cambridge','Cam 16']);assert.deepEqual(pressed(),['Cambridge','All Cambridge']);shell();
 assert.equal(url().searchParams.get('skill'),'listening');assert.equal(url().searchParams.get('view'),'full');assert.match(document.querySelector('.format-tabs [aria-current="page"]')!.textContent!,/Full tests/);
 await click('.catalog-folder-link','Cam 16');
 assert.deepEqual(names(),['Cambridge','Cam 16']);assert.deepEqual(pressed(),['Cambridge','Cam 16']);assert.equal(document.querySelectorAll('.practice-card').length,1);
 await click('.format-tabs a','Mini tests');
 assert.equal(url().pathname,'/folders/cam16');assert.equal(url().searchParams.get('view'),'practice');assert.equal(url().searchParams.get('skill'),'listening');assert.equal(document.querySelectorAll('.practice-card').length,4);
 await fire([...document.querySelectorAll('.skill-switch button')].find(b=>b.textContent?.includes('Reading'))!);
 assert.equal(url().pathname,'/folders/cam16');assert.equal(url().searchParams.get('skill'),'reading');assert.equal(document.querySelectorAll('.practice-card').length,3);
 await click('.catalog-collection-all','All Cambridge');assert.equal(url().pathname,'/folders/cam');assert.deepEqual(pressed(),['Cambridge','All Cambridge']);
 await click('.catalog-collection-all','All');assert.match(location,/^\/practice\?skill=reading/);assert.deepEqual(names(),['Cambridge','Forecast']);
 }finally{await act(async()=>root.unmount());}
});
test('Mini Test defaults to Reading, restores passage/type filters and switches to four Listening parts',async()=>{
 const window=environment(),root=createRoot(document.getElementById('app')!);let location='';
 function Catalog(){const [path,setPath]=React.useState('/practice');location=path;return React.createElement(PracticeCatalog,{tests,folders,profile,attempts:[],location:path,onNavigate:setPath});}
 const click=async(selector:string)=>act(async()=>document.querySelector(selector)!.dispatchEvent(new window.Event('click',{bubbles:true})));
 try{await act(async()=>root.render(React.createElement(Catalog)));assert.equal(document.querySelectorAll('.skill-switch button').length,2);assert.match(document.querySelector('.skill-switch [aria-pressed="true"]')!.textContent!,/Reading/);assert.match(document.querySelector('.catalog-filter-panel')!.textContent!,/Passage|Question type/);assert.equal(document.querySelectorAll('.practice-card').length,3);
 await click('[aria-label="Passage or section"]');assert.ok([...document.querySelectorAll('[role="option"]')].some(option=>option.textContent==='Passage 3'));assert.ok(![...document.querySelectorAll('[role="option"]')].some(option=>option.textContent==='Part 4'));
 await click('[aria-label="Passage or section"]');
 await act(async()=>[...document.querySelectorAll('.skill-switch button')].find(b=>b.textContent?.includes('Listening'))!.dispatchEvent(new window.Event('click',{bubbles:true})));
 assert.equal(new URL(location,'https://test.local').searchParams.get('skill'),'listening');assert.equal(document.querySelectorAll('.practice-card').length,4);assert.match(document.querySelector('.catalog-filter-panel')!.textContent!,/Part|Question type/);assert.doesNotMatch(document.querySelector('.catalog-filter-panel')!.textContent!,/TRUE|Headings/);
 await click('[aria-label="Passage or section"]');await act(async()=>[...document.querySelectorAll('[role="option"]')].find(option=>option.textContent==='Part 4')!.dispatchEvent(new window.Event('click',{bubbles:true})));assert.equal(document.querySelectorAll('.practice-card').length,1);assert.match(document.querySelector('.practice-card')!.textContent!,/PART 4/);
 const matching=[...document.querySelectorAll('.catalog-filter-panel label')].find(node=>node.textContent==='Matching')!.querySelector('input')!;await act(async()=>{(matching as any).checked=true;matching.dispatchEvent(new window.Event('click',{bubbles:true}));});assert.equal(new URL(location,'https://test.local').searchParams.get('types'),'matching_features');assert.equal(document.querySelectorAll('.practice-card').length,1);
 }finally{await act(async()=>root.unmount());}
});

test('Reading and Listening complete-test catalogs expose filters and match type within the chosen passage or part',async()=>{
 const window=environment(),root=createRoot(document.getElementById('app')!);
 const additional=tests.map((t:any)=>({...t,id:t.id+'-other',title:'Other '+t.title,sectionSummaries:t.sectionSummaries.map((section:any)=>({...section,kinds:['multiple_choice']}))}));
 const click=async(selector:string)=>act(async()=>document.querySelector(selector)!.dispatchEvent(new window.Event('click',{bubbles:true})));
 try{for(const skill of ['reading','listening']){
  function Catalog(){const [path,setPath]=React.useState('/full-tests?skill='+skill);return React.createElement(PracticeCatalog,{tests:[...tests,...additional],folders,profile,attempts:[],full:true,location:path,onNavigate:setPath});}
  await act(async()=>root.render(React.createElement(Catalog,{key:skill})));assert.equal(document.querySelectorAll('.practice-card').length,2);assert.ok(document.querySelector('[aria-label="Passage or section"]'));assert.match(document.querySelector('.catalog-filter-panel')!.textContent!,/Question type/);
  await click('[aria-label="Passage or section"]');await act(async()=>[...document.querySelectorAll('[role="option"]')].find(node=>node.textContent===(skill==='reading'?'Passage 2':'Part 2'))!.dispatchEvent(new window.Event('click',{bubbles:true})));
  const matching=[...document.querySelectorAll('.catalog-filter-panel label')].find(node=>node.textContent===(skill==='reading'?'Matching Features':'Matching'))!.querySelector('input')!;await act(async()=>{(matching as any).checked=true;matching.dispatchEvent(new window.Event('click',{bubbles:true}));});
  assert.equal(document.querySelectorAll('.practice-card').length,1);assert.ok(document.querySelector('.practice-card')!.textContent!.includes(skill+' test'));assert.match(document.querySelector('.practice-full-banner-meta')!.textContent!,new RegExp(skill.toUpperCase()));assert.equal(document.querySelector('.practice-card-art img'),null);assert.ok(document.querySelector('.practice-card [aria-label="Share test introduction"]'));
  await click('[aria-label="Passage or section"]');await act(async()=>[...document.querySelectorAll('[role="option"]')].find(node=>node.textContent===(skill==='reading'?'Passage 1':'Part 1'))!.dispatchEvent(new window.Event('click',{bubbles:true})));assert.equal(document.querySelectorAll('.practice-card').length,0);
 }}finally{await act(async()=>root.unmount());}
});

test('catalogues default to Series order; explicit sorts override it and Mini orders part indexes',async()=>{
 const window=environment(),root=createRoot(document.getElementById('app')!);
 const series=[[2,1],[1,10],[1,2],[1,1]].map(([q,n],i)=>({...tests[0],id:'series-'+i,slug:'q-'+q+'-t-'+n,title:`Forecast Reading Quý ${q} - Test ${n}`,updatedAt:100-i,sectionSummaries:[2,0,1].map(k=>({id:'p'+k,index:k,title:`Quarter ${q}, test ${n}, passage ${k+1}`,questions:10,kinds:[]}))}));
 let setPath:(path:string)=>void=()=>{};
 function Catalog({full}: {full:boolean}){const [path,set]=React.useState(full?'/full-tests':'/practice');setPath=set;return React.createElement(PracticeCatalog,{tests:series,profile,attempts:[],location:path,onNavigate:set,full});}
 const headings=()=>[...document.querySelectorAll('.practice-card h2')].map(node=>node.textContent);
 const select=async(label:string)=>{await act(async()=>document.querySelector('[aria-label="Sort tests"]')!.dispatchEvent(new window.Event('click',{bubbles:true})));await act(async()=>[...document.querySelectorAll('[role="option"]')].find(o=>o.textContent===label)!.dispatchEvent(new window.Event('click',{bubbles:true})));};
 try{
  await act(async()=>root.render(React.createElement(Catalog,{key:'full',full:true})));
  assert.match(document.querySelector('[aria-label="Sort tests"]')!.textContent!,/Series order/);
  const expected=[series[3],series[2],series[1],series[0]].map(t=>t.title);assert.deepEqual(headings(),expected);
  await select('Recently updated');assert.deepEqual(headings(),series.map(t=>t.title));
  await act(async()=>setPath('/full-tests?sort=title-desc'));assert.deepEqual(headings(),[...expected].reverse());
  await select('Series order');assert.deepEqual(headings(),expected);
  await act(async()=>root.render(React.createElement(Catalog,{key:'mini',full:false})));
  assert.deepEqual(headings().slice(0,4),['Quarter 1, test 1, passage 1','Quarter 1, test 1, passage 2','Quarter 1, test 1, passage 3','Quarter 1, test 2, passage 1']);
 }finally{await act(async()=>root.unmount());}
});
