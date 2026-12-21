import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupReadingEdits,parseReadingPatch,planReadingEdits,type SourceMeta,type SourcePart} from '../src/services/readingPatch';
const edit={testId:'test_a',sectionId:'p0',questionNumber:1,baselineUpdatedAt:123,field:'explanationHtml',before:'',after:'<p>Evidence and reasoning</p>',evidence:'Verified passage quotation.'};
const parse=(edits:unknown[])=>parseReadingPatch(JSON.stringify({format:'ielts-reading-review',version:1,edits}));
const meta:SourceMeta={id:'test_a',skill:'reading',updatedAt:123,sectionSummaries:[{id:'p0'}],slug:'original-slug',status:'published'};
const parts:SourcePart[]=[{id:'p0',title:'Example',passageHtml:'<p>A texxt.</p>',questionHtml:'<span data-slot="q1"></span>',slots:{q1:{numbers:[1]}},questions:[{number:1,kind:'short_answer'}]}];
const keys={testId:'test_a',keys:{'1':{answer:'existing correct answer',customKeyField:'preserve'}}};
const policy={isTextOnly:(before:string,after:string)=>before.replace(/>[^<]*</g,'><')===after.replace(/>[^<]*</g,'><'),safeExplanation:(s:string)=>s.startsWith('<p>')?s:''};
const textEdit={...edit,questionNumber:undefined,field:'passageHtml',before:'<p>A texxt.</p>',after:'<p>A text.</p>'};
test('selective Reading patch keeps untouched keys/status, repairs text and expected empty explanation',()=>{
  const batch=parse([edit,textEdit]);
  const plan=planReadingEdits(groupReadingEdits(batch).get('test_a')!,meta,parts,keys,policy);
  assert.deepEqual(plan.sectionChanges.get('p0'),{passageHtml:'<p>A text.</p>'});
  assert.deepEqual(plan.changedKeys.get('1'),{explanationHtml:edit.after});
  assert.deepEqual(plan.keyRows['1'],{answer:'existing correct answer',customKeyField:'preserve',explanationHtml:edit.after});
  assert.equal(parts[0].passageHtml,textEdit.before);
  assert.equal(meta.slug,'original-slug');
  assert.equal(meta.status,'published');
});
test('requires exact version, expected values and section/question identity',()=>{
  const tryPlan=(overrides:object,base=meta,source=parts)=>()=>planReadingEdits(parse([{...edit,...overrides}]).edits,base,source,keys,policy);
  assert.throws(tryPlan({baselineUpdatedAt:124}),/changed after review/i);
  assert.throws(tryPlan({before:'something different'}),/changed after review/i);
  assert.throws(tryPlan({sectionId:'p9'}),/section no longer exists/i);
  assert.throws(tryPlan({questionNumber:2}),/question number/i);
  assert.throws(tryPlan({}, {...meta,deletedAt:555}),/non-deleted/i);
  assert.throws(tryPlan({}, {...meta,skill:'listening'}),/Reading/i);
});
test('rejects unauthorized fields and conflicts before applying',()=>{
  for(const field of ['skill','status','slug','id','slots','questions','deletedAt']) {
    assert.throws(()=>parse([{...edit,field}]),/unsupported/i);
  }
  assert.throws(()=>parse([edit,edit]),/only once/i);
  assert.throws(()=>groupReadingEdits(parse([edit,{...edit,field:'answer',baselineUpdatedAt:456}])),/conflicting/i);
  assert.throws(()=>planReadingEdits(parse([{...textEdit,after:'<img src="wrong">'}]).edits,meta,parts,keys,policy),/keep document structure/i);
  assert.throws(()=>planReadingEdits(parse([{...edit,after:'<script>alert(1)</script>'}]).edits,meta,parts,keys,policy),/safe format/i);
});
test('the owner panel starts with no enabled Apply control',async()=>{
  const {createElement}=await import('react');
  const {renderToStaticMarkup}=await import('react-dom/server');
  const {ReadingRepairPanel}=await import('../src/components/ReadingRepairPanel');
  const html=renderToStaticMarkup(createElement(ReadingRepairPanel,{}));
  assert.match(html,/Apply reviewed Reading repairs/);
  assert.doesNotMatch(html,/Apply reviewed changes/);
});
test('repairs slot label text without changing options, type, mapping or other slots',()=>{
  const current=[{...parts[0],slots:{q1:{numbers:[1],label:'Reading P assage 1',options:[]}}}];
  const patch=parse([{...edit,questionNumber:undefined,slotId:'q1',field:'slotLabel',before:'Reading P assage 1',after:'Reading Passage 1'}]);
  const plan=planReadingEdits(patch.edits,meta,current,keys,policy);
  assert.deepEqual(plan.slotChanges,[{sectionId:'p0',slotId:'q1',label:'Reading Passage 1'}]);
  assert.deepEqual(plan.parts[0].slots.q1,{numbers:[1],label:'Reading Passage 1',options:[]});
  assert.equal(current[0].slots.q1.label,'Reading P assage 1');
});
test('anonymous callers cannot preview Firestore data or apply',async()=>{
  const {previewReadingPatch,applyReadingPatch}=await import('../src/services/readingPatchClient');
  const patch=parse([edit]);
  await assert.rejects(previewReadingPatch(patch),/verified owner/i);
  await assert.rejects(applyReadingPatch(patch,['test_a']),/verified owner/i);
});

test('bounds per-test edits and review test count',()=>{
  assert.throws(()=>groupReadingEdits(parse(Array.from({length:101},(_,i)=>({...edit,questionNumber:i+1})))),/100 fields per test/i);
  assert.throws(()=>groupReadingEdits(parse(Array.from({length:101},(_,i)=>({...edit,testId:'test_'+i})))),/100 tests/i);
});
