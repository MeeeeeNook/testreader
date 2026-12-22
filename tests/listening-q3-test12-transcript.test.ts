import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseListeningRepair,planListeningRepairs,q3RecordingSnapshot,type ListeningEdit} from '../src/services/listeningRepair';
import {moveQ3Test12TranscriptSentence,q3Test12TranscriptMove} from '../src/services/q3Test12TranscriptMove';

const {testId,to,from,sentence,destinationAnchor,sourceNext}=q3Test12TranscriptMove;
const p2Prefix='<p><span style="font-size: 18px;">(14:24 - 14:40)</span><br><span style="font-size: 18px;">Earlier words. ';
const p2Tail='</span></p><p>Part 2 closing words.</p><p>&nbsp;</p>';
const p3Prefix='<p>Section 3</p><p><span style="font-size: 18px;">(14:41 - 15:47)</span><br><span style="font-size: 18px;">';
const p3Tail=sourceNext+' preparing for their presentation.</span></p><p>Later words.</p>';
const before2=p2Prefix+destinationAnchor+p2Tail;
const before3=p3Prefix+sentence+' '+p3Tail;
const after2=p2Prefix+destinationAnchor+' '+sentence+p2Tail;
const after3=p3Prefix+p3Tail;
const clip2='360f83d809144fc14bdde8bd3e26933326271803a7e13073dd2064f098bcbc02';
const clip3='f63ea60f02b7ccd48f3ee24fc17cbdea76afadb04e2f51968cf6a6cb3f0b2725';
const url=(sha:string)=>'https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/'+sha+'.mp3';
const meta={id:testId,skill:'listening',status:'published',updatedAt:100,sectionSummaries:[{id:'p0'},{id:to},{id:from},{id:'p3'}]};
const parts=new Map([[to,{id:to as string,testId,audio:url(clip2),audioStart:0,audioEnd:0}], [from,{id:from as string,testId,audio:url(clip3),audioStart:0,audioEnd:0}]]);
const keys={transcripts:{[to]:before2,[from]:before3,p3:'unchanged'},keys:{20:{answer:'unchanged'}}};
const common={testId,baselineUpdatedAt:100,field:'q3Test12TranscriptMove',evidence:'Fixture audio evidence.'} as const;
const edits:ListeningEdit[]=[
 {...common,sectionId:to,before:before2,after:after2,audioSnapshot:q3RecordingSnapshot(parts.get(to)!)},
 {...common,sectionId:from,before:before3,after:after3,audioSnapshot:q3RecordingSnapshot(parts.get(from)!)},
];
const parse=(e:ListeningEdit[])=>parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:e}));
const plan=(e=edits,m=meta,p=parts,k=keys)=>planListeningRepairs(e,m,p,k,()=>{throw Error('No public write expected');});

test('Test 12 transcript mover inserts once and preserves both timestamps, HTML and the remaining text byte-for-byte',()=>{
 assert.deepEqual(moveQ3Test12TranscriptSentence(before2,before3),{part2:after2,part3:after3});
 assert.deepEqual(plan(parse(edits).edits),{privateEdits:edits,publicEdits:[]});
 assert.throws(()=>moveQ3Test12TranscriptSentence(after2,after3),/already moved/);
 assert.throws(()=>moveQ3Test12TranscriptSentence(before2,before3.replace('Emma and Nick','other names')),/anchors/);
 assert.throws(()=>moveQ3Test12TranscriptSentence(before2+'<p>'+destinationAnchor+'</p>',before3),/anchors/);
 assert.throws(()=>moveQ3Test12TranscriptSentence(before2,before3+'<p>'+sentence+'</p>'),/anchors/);
 assert.throws(()=>moveQ3Test12TranscriptSentence(before2+'<p>'+sentence+'</p>',before3),/anchors/);
});

test('Test 12 transcript dry run rejects a stale revision, changed private transcript or reassigned recording',()=>{
 assert.throws(()=>plan(edits,{...meta,updatedAt:101}),/revision changed/);
 assert.throws(()=>plan(edits,{...meta,status:'draft'}),/changed/);
 assert.throws(()=>plan(edits,{...meta,sectionSummaries:[...meta.sectionSummaries,{id:to}]}),/changed/);
 assert.throws(()=>plan(edits,meta,parts,{...keys,transcripts:{...keys.transcripts,[to]:before2+' change'}}),/changed/);
 const reassigned=new Map(parts);reassigned.set(to,{...parts.get(to)!,audio:url(clip3)});
 assert.throws(()=>plan(edits,meta,reassigned),/recordings changed/);
 const swapped=[{...edits[0],audioSnapshot:edits[1].audioSnapshot},{...edits[1],audioSnapshot:edits[0].audioSnapshot}];
 assert.throws(()=>parse(swapped),/recording snapshots/);
 reassigned.set(from,{...parts.get(from)!,audio:url(clip2)});
 assert.throws(()=>plan(swapped,meta,reassigned),/recordings changed/);
 const shifted=new Map(parts);shifted.set(to,{...parts.get(to)!,audioEnd:12});
 assert.throws(()=>plan(edits,meta,shifted),/recordings changed/);
 assert.throws(()=>parse([edits[0]]),/two fixed/);
 assert.throws(()=>parse([{...edits[0],testId:'other-test'},edits[1]]),/two fixed/);
 assert.throws(()=>plan([{...edits[0],after:after2+'<p>Additional edit</p>'},edits[1]]),/Only the verified sentence/);
 assert.throws(()=>plan([edits[0],{...edits[1],after:after3.replace('14:41','14:43')}]),/Only the verified sentence/);
});
