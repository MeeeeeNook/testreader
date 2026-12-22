import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseVietnameseReview,repairVietnameseEmphasis} from '../src/services/cambridgeVietnameseRepair';
import {parseListeningRepair,planListeningRepairs} from '../src/services/listeningRepair';
const testId='test_99c33455-e08d-4fcc-850a-8ee85057a25b';
const sectionId='p0';
const translationEdits=[{before:'Các b?n ?ã t?i.',after:'Các bạn đã tới.'}];
const source='<p><span>They have arrived.</span><br><em>Các b?n ?ã t?i.</em><em>Họ tới khi nào?</em></p>';
const after='<p><span>They have arrived.</span><br><em>Các bạn đã tới.</em><em>Họ tới khi nào?</em></p>';
const entry={testId,sectionId,baselineUpdatedAt:16,before:source,after,field:'cambridgeVietnameseRepair' as const,evidence:'Exact translation from adjacent English',translationEdits};
const meta={id:testId,skill:'listening',status:'published',updatedAt:16,sectionSummaries:[{id:sectionId}]};
const sections=new Map([[sectionId,{id:sectionId,testId,audio:'unchanged'}]]);
const keys={transcripts:{p0:source},keys:{1:{answer:'unchanged'}}};
const internal=(...edits:unknown[])=>JSON.stringify({format:'ielts-listening-review',version:1,edits});
const run=(e=entry,m=meta,k=keys)=>planListeningRepairs([e],m,sections,k,()=>false);
test('Cambridge repair replaces only exact reviewed corrupted Vietnamese in <em>',()=>{
 assert.deepEqual(parseVietnameseReview(JSON.stringify([{testId,sectionId,edits:translationEdits}])),[{testId,sectionId,edits:translationEdits}]);
 assert.equal(repairVietnameseEmphasis(source,translationEdits),after);
 assert.deepEqual(parseListeningRepair(internal(entry)).edits,[entry]);
 const action=run();
 assert.deepEqual(action,{publicEdits:[],privateEdits:[entry]});
});
test('Cambridge repair cannot modify other structural content, sources or versions',()=>{
 assert.throws(()=>parseVietnameseReview(JSON.stringify([{testId,sectionId:'p1',edits:translationEdits}])));
 assert.throws(()=>parseVietnameseReview(JSON.stringify([{testId:'unlisted',sectionId,edits:translationEdits}])));
 assert.throws(()=>parseListeningRepair(internal({...entry,after:after.replace('They have','We have')})));
 assert.throws(()=>run(entry,{...meta,updatedAt:17}));
 assert.throws(()=>run(entry,meta,{...keys,transcripts:{p0:source+' changed'}}));
 assert.throws(()=>repairVietnameseEmphasis(source+source,translationEdits));
 assert.throws(()=>repairVietnameseEmphasis(source.replace('<em>','<span>'),translationEdits));
 assert.throws(()=>repairVietnameseEmphasis('<!-- '+source+' -->',translationEdits));
});
test('Cambridge replacement rejects HTML and preserves existing line breaks exactly',()=>{
 for(const bad of ['<img src=x>Chữ','Chữ <br>','&lt;script&gt; Chữ','Các b?n','English only'])assert.throws(()=>repairVietnameseEmphasis(source,[{before:translationEdits[0].before,after:bad}]));
 assert.equal(repairVietnameseEmphasis('<em>???c r?i.<br></em>',[{before:'???c r?i.<br>',after:'Được rồi.<br>'}]),'<em>Được rồi.<br></em>');
});
