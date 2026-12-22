import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReadingPatch,planReadingEdits,type SourceMeta,type SourcePart} from '../src/services/readingPatch';
import {planReadingVol4T2Option} from '../src/services/readingVol4T2Option';
import {loadReadingStructure} from '../src/services/readingStructure';
const row={testId:'test_d18357a9-ba48-4bae-827c-f91ccb242178',sectionId:'p2',slotId:'s11',baselineUpdatedAt:1792789077017,field:'vol4t2q38Option',before:'It allowed pterosaurs to glide rather than fly.',after:'It increased the speed pterosaurs could reach in the air.',evidence:'Exact matching original sources.'};
const parse=(edits:unknown[])=>parseReadingPatch(JSON.stringify({format:'ielts-reading-review',version:1,edits}));
test('only specific owner reviewed Reading option edit is parseable; no generic option mutation or mixed packet',()=>{
 assert.deepEqual(parse([row]).edits,[row]);
 for(const change of [{testId:'other'},{sectionId:'p0'},{slotId:'s12'},{baselineUpdatedAt:row.baselineUpdatedAt+1},{before:'other'},{after:'other'},{field:'optionLabel'},{questionNumber:38},{options:[]}])
  assert.throws(()=>parse([{...row,...change}]),/unsupported/i);
 assert.throws(()=>parse([row,row]),/unsupported/i);
 assert.throws(()=>parse([row,{...row,field:'slotLabel',slotId:'s10'}]),/unsupported/i);
});
test('ordinary planner rejects special option edit, exact planner fails closed on wrong revision/layout and anonymous client',async()=>{
 const meta:SourceMeta={id:row.testId,skill:'reading',status:'published',updatedAt:row.baselineUpdatedAt,sectionSummaries:['p0','p1','p2'].map(id=>({id}))};
 const parts:SourcePart[]=['p0','p1','p2'].map((id,index)=>({id,index,testId:row.testId,title:'How a prehistoric predator took to the skies',passageHtml:'wrong',questionHtml:'wrong',questions:[],slots:{}}));
 const keys={testId:row.testId,keys:{38:{kind:'multiple_choice_one',answer:'A'}}},edits=parse([row]).edits;
 assert.throws(()=>planReadingEdits(edits,meta,parts,keys,{safeExplanation:x=>x,isTextOnly:()=>true}),/exact verified Q38/);
 await assert.rejects(planReadingVol4T2Option(edits,{...meta,updatedAt:1},parts,keys),/revision or inventory/);
 await assert.rejects(planReadingVol4T2Option(edits,meta,parts,keys),/control layout changed/);
 const {previewReadingPatch,applyReadingPatch}=await import('../src/services/readingPatchClient');
 await assert.rejects(previewReadingPatch(parse([row])),/verified owner/);
 await assert.rejects(applyReadingPatch(parse([row]),[row.testId]),/verified owner/);
});
test('additional practice question remains exact digest only; arbitrary inline packet cannot open owner path',async()=>{
 await assert.rejects(loadReadingStructure(JSON.stringify({format:'ielts-reading-inline-owner-v1',version:1,cases:[]})),/exact approved local/);
 await assert.rejects(loadReadingStructure(JSON.stringify({format:'reading-additional-practice-question-review-only',version:1,testId:'test_3d27c76a-4d98-4065-bdf8-39361ee084ed'})),/Reading structural review/);
});

test('Listening VOL8 Q20 changes only correct C duplicate label, preserves B and rejects wrong source/key/extra fields',async()=>{
 const {reviewSkydiveTest}=await import('../src/services/skydiveListeningQa');
 const {structuralMapHash:sha}=await import('../src/services/listeningStructuralMaps');
 const id='test_441e2a8d-35e5-4a78-a777-0fa43f3605dc',sectionId='p1',html='<span data-slot="s9"></span>';
 const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 const opts=['encourage their works to be published','to become professional poet','to become professional poet'].map((label,i)=>({label,value:String.fromCharCode(65+i)}));
 const next=opts.map(o=>o.value==='C'?{...o,label:'to read their poems in public'}:o);
 const section={id:sectionId,testId:id,index:1,title:'Part 2',questionHtml:html,slots:{s9:{id:'s9',type:'radio',numbers:[20],label:'poetry workshop',options:opts}},questions:[{number:20,kind:'multiple_choice_one',missing:false}],audio:'/exact.mp3',audioStart:0,audioEnd:0};
 const meta={id,skill:'listening',status:'published',updatedAt:1,sectionSummaries:[{id:sectionId,index:1,title:'Part 2'}]};
 const key={kind:'multiple_choice_one',missing:false,answer:'C',referenceQuote:'',explanationHtml:'keep'};
 const keys={testId:id,keys:{20:key},transcripts:{p1:'correct spoken cue'}};
 const spec={testId:id,revision:1,parts:[{sectionId,htmlSha:await sha(html),slotsSha:await sha(canonical(section.slots)),questionsSha:await sha(canonical(section.questions)),audio:section.audio,keysSha:await sha(canonical({20:['C',false]})),changes:[],slotOptions:{s9:next},vol8OptionEvidence:{transcriptSha:await sha(keys.transcripts.p1),audioWindow:[0,0] as [number,number],keySha:await sha(canonical(key))}}]};
 const run=(m:any=meta,p:any=section,k:any=keys,s:any=spec)=>reviewSkydiveTest(s,m,new Map([[sectionId,p]]),k);
 assert.deepEqual(await run(),{title:id,sections:{p1:{'slots.s9.options':next}},privateWrites:{}});
 assert.equal(section.slots.s9.options[2].label,'to become professional poet');
 await assert.rejects(run(meta,section,{...keys,keys:{20:{...key,explanationHtml:'changed'}}}),/source or private key changed/);
 await assert.rejects(run(meta,section,{...keys,transcripts:{p1:'changed'}}),/source or private key changed/);
 await assert.rejects(run(meta,section,keys,{...spec,parts:[{...spec.parts[0],slotOptions:{s9:opts.map(o=>o.value==='B'?{...o,label:'wrong'}:o)}}]}),/source or private key changed/);
 await assert.rejects(run(meta,section,keys,{...spec,parts:[{...spec.parts[0],keyEdit:{number:20,before:'C',after:'B'}}]}),/source or private key changed/);
});
