import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalCoverUrl,checkCoverRows,checkCoverTarget,makeCoverRollback,parseCoverManifest,type CoverCheck,type CoverEntry} from '../src/services/coverAssignment';

const row:CoverEntry={testId:'test_1',baselineUpdatedAt:123,assetId:'original-cover-1',license:'Original studio illustration',source:'Owner-approved artwork'};
const meta={id:row.testId,skill:'reading',status:'published',updatedAt:123,title:'Test 1'};
const parse=(entries:unknown[])=>parseCoverManifest(JSON.stringify({format:'ielts-cover-assignment',version:1,entries}));

test('cover manifest accepts only licensed asset IDs and exact test revisions',()=>{
 assert.deepEqual(parse([row]).entries,[row]);
 assert.equal(canonicalCoverUrl(row.assetId),'https://ielts.vungocmanhcuong.id.vn/studio-covers/original-cover-1.webp');
 for(const assetId of ['../file','folder/file','https://example.com/path','data:webp;base64,bytes','file.webp','x?foo','x#top']) {
  assert.throws(()=>parse([{...row,assetId}]),/valid test ID/i);
 }
 assert.throws(()=>parse([{...row,signedUrl:'https://example.com'}]),/only asset IDs/i);
 assert.throws(()=>parse([{...row,license:''}]),/license/i);
 assert.throws(()=>parse([row,row]),/one cover per test/i);
});
test('guards current test revision, visible state, Trash and exact blank representation',()=>{
 assert.deepEqual(checkCoverTarget(row,'test_1',meta).previousCover,{state:'absent'});
 assert.deepEqual(checkCoverTarget(row,'test_1',{...meta,coverImage:''}).previousCover,{state:'empty'});
 assert.deepEqual(checkCoverTarget(row,'test_1',{...meta,skill:'listening'}).previousCover,{state:'absent'});
 for(const override of [{status:'draft'},{status:'archived'},{deletedAt:2},{skill:'other'},{deletedAt:0}])assert.throws(()=>checkCoverTarget(row,'test_1',{...meta,...override}),/not a published/i);
 for(const coverImage of ['https://existing.example/image.webp',' ',null,false])assert.throws(()=>checkCoverTarget(row,'test_1',{...meta,coverImage}),/already has/i);
 assert.throws(()=>checkCoverTarget(row,'test_1',{...meta,updatedAt:124}),/changed after/i);
 assert.throws(()=>checkCoverTarget(row,'wrong',meta),/exact existing/i);
 assert.throws(()=>checkCoverTarget(row,'test_1',{...meta,id:'wrong'}),/exact existing/i);
});
test('bounded dry run starts four reads and does not schedule after cancellation',async()=>{
 const entries=Array.from({length:262},(_,i)=>({...row,testId:'test_'+i}));
 const signal=new AbortController(),pending:(()=>void)[]=[];
 const promise=checkCoverRows(entries, async e=>{
  await new Promise<void>(resolve=>pending.push(resolve));
  return {testId:e.testId,title:e.testId,assetId:e.assetId,ready:true,message:'Test'};
 },signal.signal);
 assert.equal(pending.length,4);
 signal.abort();pending.forEach(resolve=>resolve());
 assert.deepEqual(await promise,[]);
 assert.equal(pending.length,4);
});
test('all rows remain in review, including unavailable assets',async()=>{
 const entries=Array.from({length:262},(_,i)=>({...row,testId:'test_'+i}));
 const results=await checkCoverRows(entries,async (e):Promise<CoverCheck>=>{
  if(e.testId==='test_7')throw Error('Image unavailable');
  return {testId:e.testId,title:e.testId,assetId:e.assetId,ready:true,message:'Ready'};
 },new AbortController().signal);
 assert.equal(results.length,262);
 assert.equal(results[7].ready,false);
 assert.equal(results[7].message,'Image unavailable');
});
test('downloadable rollback includes exact assigned pathname and prior blank state',()=>{
 const e={testId:row.testId,revision:123,previousCover:{state:'absent' as const},assignedPath:'/studio-covers/original-cover-1.webp',assignedUrl:canonicalCoverUrl(row.assetId)};
 assert.deepEqual(makeCoverRollback([e],new Date(0)),{format:'ielts-cover-assignment-rollback',version:1,appliedAt:'1970-01-01T00:00:00.000Z',entries:[e]});
});
test('unauthenticated visitors cannot dry-run or apply; commit updates only cover metadata',async()=>{
 const {previewCoverManifest,applyVerifiedCovers}=await import('../src/services/coverAssignmentClient');
 const manifest=parse([row]);
 await assert.rejects(previewCoverManifest(manifest,new AbortController().signal),/verified owner/i);
 await assert.rejects(applyVerifiedCovers(manifest,[]),/verified owner/i);
 const file=readFileSync(new URL('../src/services/coverAssignmentClient.ts',import.meta.url),'utf8');
 assert.match(file,/runTransaction\(db,async tx=>[\s\S]*checkCoverTarget\(row,latest\.id,latest\.data\(\)\);[\s\S]*tx\.update\(ref,\{coverImage:url\}\);/);
 assert.doesNotMatch(file,/test_keys|\/sections|writeBatch\(/);
});
