import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {AdminCatalogGate} from '../src/components/AdminCatalogGate';
import {AdminView} from '../src/components/AdminView';
import type {TestMeta} from '../src/types';

test('public fallback never exposes partial Archive or Trash; Retry restores actual Admin records and tools',async()=>{
 const {window}=parseHTML('<html><body><div id="app"></div></body></html>');
 Object.assign(globalThis,{window,document:window.document,Node:window.Node,IS_REACT_ACT_ENVIRONMENT:true});
 const root=createRoot(document.getElementById('app')!);
 const published:TestMeta={id:'pub',title:'Public test',skill:'reading',source:'Fixture',status:'published',access:'free',questions:40,passages:3,duration:60,updatedAt:1};
 const archived={...published,id:'archived',title:'Archived test',status:'archived' as const};
 const deleted={...published,id:'deleted',title:'Deleted test',deletedAt:2};
 const noop=()=>{}, asyncNoop=async()=>{};
 const props={reports:[],learners:[],adminUid:'owner',onUploadFiles:asyncNoop,onNewTest:noop,onEditTest:noop,onExportTest:noop,onArchiveToggle:noop,onExportBank:noop,onOpenUpload:noop,onToggleReportStatus:asyncNoop,onToggleLearnerStatus:asyncNoop,onNotify:noop,onDeleteTest:asyncNoop,onPermanentDelete:asyncNoop,onRestoreTest:asyncNoop,onSetCollection:asyncNoop,onSetStatus:asyncNoop,onViewStudents:noop,onExportSelected:asyncNoop};
 let complete!:()=>void;
 const ownerFetch=new Promise<void>(resolve=>{complete=resolve;});
 let retries=0;
 function Fixture(){
  const [ready,setReady]=React.useState(false);
  const [retrying,setRetrying]=React.useState(false);
  const tests=ready?[published,archived,deleted]:[published];
  return React.createElement(AdminCatalogGate,{ready,retrying,error:ready?'':'Owner catalog request failed',onRetry:()=>{retries++;setRetrying(true);void ownerFetch.then(()=>{setReady(true);setRetrying(false);});},children:React.createElement(React.Fragment,null,
   React.createElement(AdminView,{...props,tests,section:'archive',location:'/admin/archive'}),
   React.createElement(AdminView,{...props,tests,section:'trash',location:'/admin/trash'}),
  )});
 }
 try{
  await act(async()=>root.render(React.createElement(Fixture)));
  assert.match(document.querySelector('[role="alert"]')?.textContent||'',/Admin catalog unavailable.*Owner catalog request failed/);
  assert.doesNotMatch(document.body.textContent||'',/Archived test|Deleted test|Restore as draft|Free up storage|Export filtered CSV/);
  await act(async()=>document.querySelector('button')!.dispatchEvent(new window.Event('click',{bubbles:true})));
  assert.equal(retries,1);
  assert.match(document.querySelector('[role="status"]')?.textContent||'',/Loading the complete Admin catalog/);
  assert.equal(document.querySelector('button'),null);
  await act(async()=>complete());
  assert.equal(document.querySelector('[role="alert"]'),null);
  for (const label of ['Archived test','Deleted test','Restore as draft','Free up storage','Export filtered CSV']) assert.ok(document.body.textContent?.includes(label),label);
 }finally{await act(async()=>root.unmount());}
});
