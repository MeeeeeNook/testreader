import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import type {EditableTest} from '../src/types';

test('workspace question shortcuts focus the actual answer, including a custom select after switching parts', async () => {
  const cache=resolve('node_modules/.cache');
  mkdirSync(cache,{recursive:true});
  const tmp=mkdtempSync(join(cache,'question-jump-'));
  const dom=new JSDOM('<div id="root"></div>',{url:'https://local.test',pretendToBeVisual:true});
  const {window}=dom;
  const globals={window,document:window.document,Node:window.Node,localStorage:window.localStorage,IS_REACT_ACT_ENVIRONMENT:true};
  const oldGlobals=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis,globals);
  const scrolls:Element[]=[];
  Object.assign(window.HTMLElement.prototype,{scrollIntoView(this:HTMLElement){scrolls.push(this)}});
  Object.assign(window.HTMLMediaElement.prototype,{load(){},pause(){}});
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(window.document.getElementById('root')!);
  try {
    const output=join(tmp,'workspace.cjs');
    await build({entryPoints:['src/components/TestWorkspace.tsx'],outfile:output,bundle:true,platform:'node',format:'cjs',packages:'external',plugins:[{name:'offline-question-jump',setup(builder){
      builder.onResolve({filter:/services\/(auth|assessmentClient|firestoreAdapter)$|(?:^|\/)firebase$/},args=>({path:args.path.split('/').pop()!,namespace:'offline'}));
      builder.onLoad({filter:/.*/,namespace:'offline'},args=>({contents:({
        auth:'export async function loginWithGoogle(){}',
        firebase:'export const auth={currentUser:null}',
        assessmentClient:'export async function assessmentRequest(){throw new Error("Unexpected network request")}',
        firestoreAdapter:'export const firestoreAdapter={put:async()=>{}}',
      } as Record<string,string>)[args.path]}));
    }}]});
    const {TestWorkspace}=createRequire(import.meta.url)(output);
    const parts:EditableTest['parts']=[{
      id:'p0',position:2,title:'Part 2',passageHtml:'',questionHtml:'<p><span data-slot="s0"></span></p>',
      slots:{s0:{id:'s0',type:'select',label:'',numbers:[11],options:[{label:'True',value:'TRUE'},{label:'False',value:'FALSE'},{label:'Not Given',value:'NOT GIVEN'}]}},
      questions:[{number:11,kind:'fill_blank',answer:''}],
    },{
      id:'p1',position:3,title:'Part 3',passageHtml:'',questionHtml:'<p><span data-slot="s9"></span></p>',
      slots:{s9:{id:'s9',type:'select',label:'',numbers:[20],options:[{label:'The first long option',value:'A'},{label:'The second long option',value:'B'}]}},
      questions:[{number:20,kind:'fill_blank',answer:''},{number:21,kind:'fill_blank',answer:''}],
    }];
    const data:EditableTest={schemaVersion:1,id:'practice',title:'Practice',skill:'listening',access:'free',status:'published',source:'Forecast',duration:60,createdAt:1,updatedAt:1,parts};
    const noop=()=>{};
    await act(async()=>root.render(React.createElement(TestWorkspace,{test:data,mode:'practice',initialDurationMinutes:60,profile:{id:'guest'},sessionId:'keyboard',onSessionActive:noop,onHistorySaved:noop,onReturnToLibrary:noop,onSaveVocabulary:async()=>{},onNotify:noop})));
    const exact=(label:string)=>window.document.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
    const click=async (element:HTMLButtonElement) => {
      element.focus();
      // JSDOM does not synthesize the native click for Enter/Space on a button.
      // This is the actual browser activation event for both (detail=0).
      await act(async()=>element.dispatchEvent(new window.MouseEvent('click',{bubbles:true,cancelable:true,detail:0})));
    };
    const waitFor=async (get:()=>Element|null) => {
      for(let tries=0;tries<30;tries++) {
        await act(async()=>new Promise(resolve=>window.requestAnimationFrame(resolve)));
        if(get() && window.document.activeElement===get()) return;
      }
      assert.equal(window.document.activeElement,get());
    };

    assert.equal(window.document.querySelector('.reader-passage-tabs .active')?.getAttribute('title') ?? [...window.document.querySelectorAll('button')].find(b=>b.textContent==='Part 2')?.title,'Part 2');
    await click(exact('Question 11'));
    const firstRadio=()=>window.document.querySelector('[data-q-anchor="11"] [role="radio"]');
    await waitFor(firstRadio);
    assert.equal(firstRadio()?.getAttribute('aria-checked'),'false');

    await click(exact('Question 20'));
    const answer=()=>window.document.querySelector('#answer-p1-s9[role="combobox"]');
    await waitFor(answer);
    assert.equal(answer()?.getAttribute('aria-expanded'),'false','navigation never opens or changes the answer');
    assert.equal(scrolls.at(-1)?.getAttribute('data-q-anchor'),'20');

    await click(exact('Question 21'));
    const heading=()=>window.document.querySelector('.questions-pane .pane-label');
    await waitFor(heading);
    assert.equal(heading()?.getAttribute('tabindex'),'-1');
  } finally {
    await act(async()=>root.unmount());
    window.close();
    for(const [name,descriptor] of Object.entries(oldGlobals)) {
      if (descriptor) Object.defineProperty(globalThis,name,descriptor);
      else Reflect.deleteProperty(globalThis,name);
    }
    rmSync(tmp,{recursive:true,force:true});
  }
});
