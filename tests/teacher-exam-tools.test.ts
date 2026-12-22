import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

test('learner practice supports opt-in translation and assigned exams preserve the teacher tool gates',async()=>{
  const cache=resolve('node_modules/.cache');mkdirSync(cache,{recursive:true});
  const temp=mkdtempSync(join(cache,'teacher-tools-')),output=join(temp,'reader.cjs');
  const originalFetch=globalThis.fetch;
  try{
    await build({entryPoints:['src/components/TestWorkspace.tsx'],outfile:output,bundle:true,platform:'node',packages:'external',format:'cjs',plugins:[{
      name:'offline',setup(builder){
        builder.onResolve({filter:/services\/(auth|assessmentClient|firestoreAdapter)$|\/firebase$/},args=>({path:args.path,namespace:'offline'}));
        builder.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:'export const auth={currentUser:null}, firestoreAdapter={}; export function loginWithGoogle(){};export function assessmentRequest(){throw Error("Unexpected grading")}'}));
      }
    }]});
    const {TestWorkspace}=createRequire(import.meta.url)(output);
    const noop=()=>{};
    const scenarios=[...([false,true] as const).flatMap(dictionary=>([false,true] as const).map(translation=>({mode:'exam' as const,teacherOptions:{dictionary,translation},dictionary,translation,provider:'mymemory'}))),{mode:'practice' as const,teacherOptions:undefined,dictionary:true,translation:true,provider:'mymemory'},{mode:'exam' as const,teacherOptions:undefined,dictionary:false,translation:false,provider:'google'},{mode:'practice' as const,teacherOptions:undefined,dictionary:true,translation:true,provider:'google'},{mode:'exam' as const,teacherOptions:{dictionary:false,translation:true},dictionary:false,translation:true,provider:'google'}];
    for(const {mode,teacherOptions,dictionary,translation,provider} of scenarios){
      const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
      const getItem=()=>JSON.stringify({responses:{1:'filled',2:' '}});
      Object.assign(globalThis,{window,document:window.document,Node:window.Node,localStorage:{getItem,setItem:noop},IS_REACT_ACT_ENVIRONMENT:true});
      const fetched:string[]=[],counts:number[]=[];
      globalThis.fetch=async(url:any,init?:RequestInit)=>{
        const path=String(url);fetched.push(path);
        if(path==='/api/translation/provider'){assert.equal(init?.body,undefined);return Response.json({provider});}
        if(path==='/api/translation'){assert.equal(init?.method,'POST');assert.deepEqual(JSON.parse(String(init?.body)),{text:mode==='practice'?'learn':'investigate'});return Response.json({provider:'google',translation:'nghiên cứu'});}
        if(path.includes('mymemory'))return mode==='practice'?Response.json({responseStatus:429},{status:429}):Response.json({responseStatus:200,responseData:{translatedText:'nghiên cứu'}});
        if(path.includes('wiktionary'))return Response.json({en:[{definitions:[{definition:'To study.'}]}]});
        return Response.json({exists:true,word:'research',results:[{meanings:[{definition:'nghiên cứu',definition_lang:'vi'}]}]});
      };
      const selectedWord=provider==='google'?(mode==='practice'?'learn':'investigate'):(mode==='practice'?'study':'research');
      const questions=[1,2].map(number=>({number,kind:'fill_blank',answer:'',explanationHtml:''}));
      const test={id:'r',title:'Reading',skill:'reading',status:'published',parts:[{id:'p',title:'Research',passageHtml:'<p>'+selectedWord+'</p>',questions,questionHtml:'<p>Question</p>',slots:{}}]};
      const root=createRoot(document.getElementById('root')!);
      const click=async(el:Element)=>act(async()=>{el.dispatchEvent(new window.Event('click',{bubbles:true}));});
      try{
        await act(async()=>root.render(React.createElement(TestWorkspace,{test,teacherOptions,onAnswered:(count:number)=>counts.push(count),mode,sessionId:'attempt',initialDurationMinutes:40,profile:{id:'guest'},onSessionActive:noop,onHistorySaved:noop,onReturnToLibrary:noop,onSaveVocabulary:noop,onNotify:noop})));
        assert.deepEqual(counts,[1]);
        assert.equal(document.querySelector('[aria-label="Dictionary"]')!.hasAttribute('disabled'),!dictionary);
        assert.equal(document.querySelector('.app')!.getAttribute('translate'),teacherOptions?.translation===false?'no':null);
        const selectResearch=async()=>{
          const passage=document.querySelector('.passage-pane p')!,node=passage.firstChild!;
          const range={commonAncestorContainer:node,startContainer:node,startOffset:0,toString:()=>selectedWord,getBoundingClientRect:()=>({left:10,top:80}),cloneRange:()=>({selectNodeContents:noop,setEnd:noop,toString:()=>''})};
          window.getSelection=()=>({isCollapsed:false,rangeCount:1,getRangeAt:()=>range,toString:()=>selectedWord} as any);
          await act(async()=>{passage.dispatchEvent(new window.Event('mouseup',{bubbles:true}));});
          return [...document.querySelectorAll<HTMLButtonElement>('.selection-tools button')];
        };
        let tools=await selectResearch();
        assert.equal(tools.find(b=>b.textContent==='Save word')!.disabled,!dictionary);
        assert.equal(tools.find(b=>b.textContent==='Dictionary')!.disabled,!dictionary);
        assert.equal(!!tools.find(b=>b.textContent==='Translate'),translation);
        if(translation){
          await click(tools.find(b=>b.textContent==='Translate')!);
          const modal=document.querySelector('dialog[aria-label="Vietnamese translation"]')!;
          assert.match(modal.textContent!,/third-party translation service/);
          assert.ok(!fetched.some(u=>u.includes('mymemory')||u==='/api/translation'));
          assert.match(modal.textContent!,provider==='google'?/Google Translate/:/MyMemory/);
          await click([...modal.querySelectorAll('button')].find(b=>b.textContent==='Send for translation')!);
          if(mode==='practice'&&provider==='mymemory'){
            assert.match(modal.querySelector('[role=alert]')!.textContent!,/Translation provider has reached its free quota. Try again later\./);
            assert.ok(![...modal.querySelectorAll('button')].some(b=>b.textContent==='Retry'));
          }else assert.match(modal.textContent!,/nghiên cứu/);
          await click(modal.querySelector('button')!);tools=await selectResearch();
        }
        if(dictionary){
          await click(tools.find(b=>b.textContent==='Dictionary')!);
          assert.match(document.querySelector('.dictionary-panel ol')!.textContent!,translation?/nghiên cứu/:/To study/);
          assert.ok(fetched.some(u=>u.includes(translation?'minhqnd':'wiktionary')));
        } else assert.equal(fetched.some(u=>u.includes('minhqnd')||u.includes('wiktionary')),false);
        assert.equal(fetched.some(u=>u.includes('mymemory')),translation&&provider==='mymemory');
        assert.equal(fetched.some(u=>u==='/api/translation'),translation&&provider==='google');
        assert.equal(fetched.some(u=>u==='/api/translation/provider'),translation);
      }finally{await act(async()=>root.unmount());}
    }
  }finally{globalThis.fetch=originalFetch;rmSync(temp,{recursive:true,force:true});}
});
