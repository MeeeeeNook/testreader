import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listeningExplanationSha,parseListeningExplanationReview,planListeningExplanationReview,type ListeningExplanationItem} from '../src/services/listeningExplanationReview';
const fakeHtml='<p><span data-slot="s1"></span></p>';
const fakeTranscript='<p>Verified dialogue. Q16.</p>';
async function specimen(){
 const item:ListeningExplanationItem={
  testId:'sample',sectionId:'p1',questionNumber:16,baselineUpdatedAt:1234,slotId:'s1',slotNumbers:[16],expectedAnswer:'B',expectedKind:'matching_features',
  beforeExplanationHtml:'',explanationText:"The two speakers choose Jim's café & library route.",questionHtmlSha256:await listeningExplanationSha(fakeHtml),transcriptSha256:await listeningExplanationSha(fakeTranscript),
  evidence:'Independent check with the exact transcript marker Q16.',
 };
 const meta={id:'sample',skill:'listening',status:'published',updatedAt:1234,title:'Fixture test',sectionSummaries:[{id:'p1'}]};
 const section={id:'p1',testId:'sample',questionHtml:fakeHtml,questions:[{number:16,kind:'matching_features',missing:false}],slots:{s1:{id:'s1',numbers:[16]}}};
 const keys={testId:'sample',keys:{16:{answer:'B',kind:'matching_features',missing:false,explanationHtml:''}},transcripts:{p1:fakeTranscript}};
 const bundle=(items:ListeningExplanationItem[])=>JSON.stringify({format:'ielts-listening-explanation-review',version:1,items});
 return {item,meta,section,keys,bundle};
}
test('Listening explanation dry-run derives escaped plain HTML, and no answer or content changes',async()=>{
 const {item,meta,section,keys,bundle}=await specimen();
 const before=JSON.stringify({meta,section,keys});
 const parsed=parseListeningExplanationReview(bundle([item]));
 const plan=await planListeningExplanationReview(parsed.items,meta,new Map([['p1',section]]),keys);
 assert.deepEqual(plan,[{questionNumber:16,html:'<p>The two speakers choose Jim&#39;s café &amp; library route.</p>'}]);
 assert.equal(JSON.stringify({meta,section,keys}),before);
});
test('explanation review rejects fields outside scope, pre-existing HTML, injected markup, duplicates and oversized batches',async()=>{
 const {item,bundle}=await specimen();
 assert.throws(()=>parseListeningExplanationReview(bundle([{...item,answer:'C'} as any])),/unsupported/);
 assert.throws(()=>parseListeningExplanationReview(bundle([{...item,beforeExplanationHtml:'<p>old</p>'} as any])),/unsupported/);
 assert.throws(()=>parseListeningExplanationReview(bundle([{...item,explanationText:'<script>alert(1)</script>'}])),/unsupported/);
 assert.throws(()=>parseListeningExplanationReview(bundle([{...item,explanationText:'x'.repeat(601)}])),/unsupported/);
 assert.throws(()=>parseListeningExplanationReview(bundle([item,item])),/Duplicate/);
 assert.throws(()=>parseListeningExplanationReview(bundle(Array.from({length:31},(_,i)=>({...item,questionNumber:i+1,slotNumbers:[i+1]})))),/1–30/);
});
test('changed question, transcript, section, slot, grading key or nonempty explanation always stops the write plan',async()=>{
 const {item,meta,section,keys}=await specimen();
 const plan=(m=meta,p=section,k=keys)=>planListeningExplanationReview([item],m,new Map([['p1',p]]),k);
 await assert.rejects(()=>plan({...meta,updatedAt:1235}),/revision/);
 await assert.rejects(()=>plan({...meta,skill:'reading'}),/identity/);
 await assert.rejects(()=>plan(meta,{...section,testId:'other'}),/another test/);
 await assert.rejects(()=>plan(meta,{...section,questionHtml:fakeHtml+'!'}),/layout or transcript changed/);
 await assert.rejects(()=>plan(meta,section,{...keys,transcripts:{p1:fakeTranscript+'!'}}),/layout or transcript changed/);
 await assert.rejects(()=>plan(meta,{...section,slots:{s1:{id:'s1',numbers:[16,17]}}}),/control changed/);
 await assert.rejects(()=>plan(meta,section,{...keys,keys:{16:{...keys.keys[16],answer:'C'}}}),/blank explanation changed/);
 await assert.rejects(()=>plan(meta,section,{...keys,keys:{16:{...keys.keys[16],explanationHtml:'<p>Previously written</p>'}}}),/blank explanation changed/);
});
