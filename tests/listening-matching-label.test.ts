import assert from 'node:assert/strict';
import {test} from 'node:test';
import {listeningOptionSnapshot,parseListeningRepair,planListeningRepairs} from '../src/services/listeningRepair.ts';

const options=['A','B','C','D','E','F'].map(value=>({value,label:value}));
const edit={testId:'test-a',sectionId:'p2',baselineUpdatedAt:123,field:'slotLabel',questionNumber:25,
 before:'personal office',after:'personnel office',evidence:'Verified against the exact recording.',
 option:{slotId:'s4',key:'A',snapshot:listeningOptionSnapshot(options)}};
const meta={id:'test-a',skill:'listening',status:'published',updatedAt:123,sectionSummaries:[{id:'p2'}]};
const slot={id:'s4',type:'select',numbers:[25],label:'personal office',options};
const section={id:'p2',testId:'test-a',questions:[{number:25,kind:'matching_names'}],slots:{s4:slot},
 questionHtml:'<p><span data-slot="s4"></span></p>',passageHtml:'unchanged'};
const keys={keys:{'25':{answer:'A'}},transcripts:{p2:'unchanged'}};
const parse=(e=edit)=>parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[e]}));
const plan=(e=edit,m=meta,p=section,k:typeof keys=keys)=>planListeningRepairs(parse(e).edits,m,new Map([['p2',p]]),k,()=>false);

test('only the matching prompt label is planned; the source layout, choices and private key are untouched',()=>{
 const before=structuredClone({section,keys});
 assert.deepEqual(plan(),{publicEdits:[],privateEdits:[],slotLabelWrite:{sectionId:'p2',slotId:'s4',label:'personnel office'}});
 assert.deepEqual({section,keys},before);
});

test('reject stale revision, changed label, option order, ambiguous slot, wrong kind, draft and key mismatch',()=>{
 for(const f of [
  ()=>plan(edit,{...meta,updatedAt:124}),
  ()=>plan(edit,{...meta,status:'draft'}),
  ()=>plan(edit,meta,{...section,slots:{s4:{...slot,label:'already corrected'}}}),
  ()=>plan(edit,meta,{...section,slots:{s4:{...slot,options:[...options].reverse()}}}),
  ()=>plan(edit,meta,{...section,slots:{s4:slot,s5:{...slot,id:'s5'}}} as typeof section),
  ()=>plan(edit,meta,{...section,questions:[{number:25,kind:'multiple_choice_one'}]}),
  ()=>plan(edit,meta,section,{...keys,keys:{'25':{answer:'B'}}}),
 ]) assert.throws(f);
});

test('reject HTML/control characters, invalid slot identity and mixed manifests',()=>{
 for(const after of ['<img src="x">','office\ntext',' office','a'.repeat(261)])assert.throws(()=>parse({...edit,after}));
 assert.throws(()=>parse({...edit,option:{...edit.option,slotId:'s4.label'}}));
 assert.throws(()=>parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[edit,edit]})));
});
