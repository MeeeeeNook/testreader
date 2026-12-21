import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReadingStructure,planReadingStructure,type ReadingStructureCase} from '../src/services/readingStructure';
import type {SourceMeta,SourcePart} from '../src/services/readingPatch';
const q={number:2,kind:'fill_blank',missing:true};
const part:SourcePart={id:'p0',index:0,title:'Example',passageHtml:'<p>Rare data.</p>',questionHtml:'<p>Q: rare {CAU_2 found here.</p><p>2. Question text is missing from the saved file.</p>',questions:[q],slots:{}};
const summary={id:'p0',index:0,title:'Example',questions:1,kinds:['summary']};
const meta:SourceMeta={id:'test_a',skill:'reading',status:'published',slug:'existing',updatedAt:123,sectionSummaries:[summary],questions:1};
const beforeKey={answer:'',kind:'fill_blank',missing:true,explanationHtml:'',referenceQuote:''};
const keyDoc={testId:'test_a',keys:{'2':beforeKey}};
const sample:ReadingStructureCase={testId:'test_a',sectionId:'p0',questionNumbers:[2],baselineUpdatedAt:123,evidence:['Verified passage and source display.'],publicFields:{
 questionHtml:{before:part.questionHtml,after:'<p>Q: rare <span data-slot="restored2"></span> found here.</p>'},
 slots:{before:{},after:{restored2:{id:'restored2',numbers:[2],type:'text',label:'',options:[]}}},
 questions:{before:[q],after:[{...q,missing:false}]},
},catalogFields:{},privateKeys:{'2':{before:beforeKey,after:{...beforeKey,answer:'data',missing:false,explanationHtml:'<p>The passage has data.</p>'}}}};
const safe=(s:string)=>s.startsWith('<p>')?s:'';
function parse(cases:unknown[]){return parseReadingStructure(JSON.stringify({format:'ielts-reading-structural-staging',version:1,cases}));}
const plan=(patch=sample,m=meta,ps=[part],k=keyDoc)=>planReadingStructure(parse([patch])[0],m,ps,k,safe);
test('restores the exact missing inline question with one private key, preserving metadata and original snapshots',()=>{
 const p=plan();
 assert.equal(p.parts[0].questions[0].missing,false);
 assert.equal(p.privateChanges.get(2)?.answer,'data');
 assert.deepEqual(p.metadata,{});
 assert.equal(meta.slug,'existing');assert.equal(meta.status,'published');assert.equal(part.questions[0].missing,true);
});
test('rejects version drift and changed destination content or key baseline',()=>{
 assert.throws(()=>plan(sample,{...meta,updatedAt:125}),/version changed/i);
 assert.throws(()=>plan(sample,meta,[{...part,questionHtml:'different'}]),/no longer matches/i);
 assert.throws(()=>plan(sample,meta,[part],{...keyDoc,keys:{'2':{...beforeKey,answer:'different'}}}),/baseline changed/i);
 assert.throws(()=>plan(sample,meta,[{...part,questions:[{...q,missing:false}]}]),/no longer matches/i);
});
test('rejects arbitrary tags, existing control mutations, slot duplication or unrelated question edits',()=>{
 const alter=(field:keyof ReadingStructureCase['publicFields'],after:unknown)=>({
  ...sample,publicFields:{...sample.publicFields,[field]:{...sample.publicFields[field],after}}
 });
 assert.throws(()=>plan(alter('questionHtml',sample.publicFields.questionHtml.after+'<img onerror="alert(1)">')),/HTML contains/i);
 assert.throws(()=>plan(alter('questionHtml',sample.publicFields.questionHtml.after+'<p><span data-slot="restored2"></span></p>\n')),/HTML contains|exactly one/i);
 assert.throws(()=>plan(alter('slots',{restored2:{id:'restored2',numbers:[3],type:'text',label:'',options:[]}})),/exactly one/i);
 assert.throws(()=>plan(alter('questions',[{number:1,missing:false,kind:'heading'},{...q,missing:false}])),/wrong order/i);
});
test('preserves metadata and rejects asserted counts not derived from the audited section',()=>{
 const wrong={...sample,catalogFields:{questions:{before:1,after:500}}};
 assert.throws(()=>plan(wrong),/derived section data/i);
 assert.throws(()=>parse([sample,sample]),/repeated test/i);
});
test('rejects an anonymous Firebase caller before any protected structural reads or writes',async()=>{
 const {previewReadingStructure,applyReadingStructure}=await import('../src/services/readingPatchClient');
 await assert.rejects(previewReadingStructure([sample]),/verified owner/i);
 await assert.rejects(applyReadingStructure([sample],['test_a']),/verified owner/i);
});
