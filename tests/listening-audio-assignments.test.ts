import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseListeningAudioManifest,planListeningAudioAssignment} from '../src/services/listeningAudioAssignments';
const url=(n:string)=>'https://pub-'+'a'.repeat(32)+'.r2.dev/audio/'+n.repeat(64)+'.mp3';
const row={testId:'existing',baselineUpdatedAt:100,source:{url:url('9'),duration:600,size:8_000_000},parts:[0,1,2,3].map((i)=>({sectionId:'p'+i,expectedTitle:'Part '+(i+1),expectedAudioName:'Original.mp3',start:i*150,end:i*150+150,evidence:'Verified topic and cues manually against exact audio and questions.',clip:{id:'clip-'+i,name:'Part '+(i+1)+'.mp3',url:url(String(i)),size:1_000_000}}))};
const meta={id:'existing',updatedAt:100,status:'published',skill:'listening',passages:4,coverImage:'keep',sectionSummaries:row.parts.map((p,index)=>({id:p.sectionId,index,title:p.expectedTitle,coverImage:'different cover '+index})),audioFiles:[{id:'original',size:row.source.size,url:row.source.url,name:'Original.mp3'}]};
const parts=new Map(row.parts.map((p,index)=>[p.sectionId,{id:p.sectionId,testId:row.testId,index,title:p.expectedTitle,audio:row.source.url,audioName:p.expectedAudioName,audioStart:0,audioEnd:0,questionHtml:'keep',slots:{answer:'keep'}}]));
const parse=(tests:unknown[])=>parseListeningAudioManifest(JSON.stringify({format:'ielts-listening-clip-assignment',version:1,tests}));

test('exact owner source and four distinct preuploaded content-addressed clips with ordered rows',()=>{
 assert.deepEqual(parse([row]).tests[0],row);
 assert.throws(()=>parse([row,row]),/unique ID/);
 for(const changed of [[],row.parts.slice(1),[row.parts[0],row.parts[0],...row.parts.slice(2)],[row.parts[0],{...row.parts[1],start:50},...row.parts.slice(2)],[{...row.parts[0],clip:{...row.parts[0].clip,url:row.source.url}},...row.parts.slice(1)],[{...row.parts[0],clip:{...row.parts[0].clip,url:'https://example.test/audio/clip.mp3'}},...row.parts.slice(1)]])assert.throws(()=>parse([{...row,parts:changed}]));
});
test('plan touches audio fields only, retains original and leaves existing summaries and question controls intact',()=>{
 const plan=planListeningAudioAssignment(row,row.testId,meta,parts);
 assert.equal(plan.updates.length,4);assert.equal(plan.audioFiles.length,5);
 assert.equal(plan.audioFiles[0],meta.audioFiles[0]);
 assert.deepEqual(Object.keys(plan.updates[0]),['sectionId','audio','audioName','audioStart','audioEnd']);
 assert.equal(plan.updates[1].audio,url('1'));
 assert.deepEqual(plan.updates.map(p=>[p.audioStart,p.audioEnd]),[[0,0],[0,0],[0,0],[0,0]]);
 assert.equal(meta.sectionSummaries[0].coverImage,'different cover 0');
 assert.equal(parts.get('p2')?.questionHtml,'keep');
 assert.equal(plan.rollback.priorSections[3].audio,row.source.url);
});
test('stale revision, existing edits, missing parts, wrong source and duplicate metadata fail closed',()=>{
 for(const drift of [{...meta,updatedAt:101},{...meta,status:'draft'},{...meta,deletedAt:9},{...meta,id:'other'},{...meta,mode:'reading',skill:'reading'},{...meta,audioFiles:[]},{...meta,audioFiles:[...meta.audioFiles,row.parts[0].clip]},{...meta,sectionSummaries:[...meta.sectionSummaries].reverse()}])assert.throws(()=>planListeningAudioAssignment(row,row.testId,drift,parts));
 assert.throws(()=>planListeningAudioAssignment(row,row.testId,meta,new Map([...parts].slice(1))),/four Listening sections/);
 assert.throws(()=>planListeningAudioAssignment(row,row.testId,meta,new Map(parts).set('p3',{...parts.get('p3')!,audioEnd:12})),/unbounded/);
 assert.throws(()=>planListeningAudioAssignment(row,row.testId,meta,new Map(parts).set('p0',{...parts.get('p0')!,audio:url('7')})),/original unbounded/);
});
test('non-owner refused before any dry run or apply network call',async()=>{
 const {reviewListeningAudioAssignments}=await import('../src/services/listeningAudioAssignmentsClient');
 const batch=parse([row]),signal=new AbortController().signal;
 await assert.rejects(()=>reviewListeningAudioAssignments(batch,signal),/Verified owner/);
 await assert.rejects(()=>reviewListeningAudioAssignments(batch,signal,[{testId:row.testId,title:'fixture',ready:true,message:'fixture'}]),/Verified owner/);
});
