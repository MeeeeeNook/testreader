import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {EditablePart,EditableTest} from '../src/types';
import {knownListeningFallbackLinks,knownListeningExamNotice,knownListeningPlayback,playableKnownListeningParts,prepareKnownListeningAudio} from '../src/services/knownListeningAudio';

const id='test_f870738c-722c-4af9-b0fb-7184b894bd4d';
const vol='test_d2e72025-b3d5-4900-bee8-e8b483262572';
const host='https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/';
const wrong=host+'3c83c31767cf4feed5481b2e5daa463bc5c548b566733eee2ea61b5609dea29b.mp3';
const volWrong=host+'44c6059dde98e398bb63b4780d59ec02e1c73f9c9630bcd360b91588cc16f004.mp3';
const corrected=host+'1'.repeat(64)+'.mp3';
const make=(index:number):EditablePart=>({id:'p'+index,title:'Part '+(index+1),position:index+1,questionHtml:'kept',passageHtml:'',questions:[],slots:{},audio:wrong,audioUnboundedShared:true});
const data={skill:'listening',id,parts:[0,1,2,3].map(make)} as EditableTest;
test('only exact proven wrong audio by test, source section and exact full URL is suppressed',()=>{
 const {parts,blocked}=knownListeningPlayback(data);
 assert.deepEqual(parts.map(x=>x.id),['p0']);assert.deepEqual(blocked.map(x=>x.position),[2,3,4]);
 assert.match(knownListeningExamNotice(blocked),/Parts 2, 3 and 4/);
 assert.equal(knownListeningPlayback({...data,id:'different'}).blocked.length,0);
 const replacement={...data,parts:data.parts.map(p=>({...p,audio:corrected}))};
 assert.equal(knownListeningPlayback(replacement).blocked.length,0);
 const mini={...data,id:'some-derived-id',sourceTestId:id,sectionIds:['p1'],parts:[{...make(1),id:'local-mini-id',audioStart:10}]};
 assert.equal(knownListeningPlayback(mini).blocked.length,1);
 const mixed={...data,id:'custom',sourceSections:[{testId:id,sectionId:'p3'}],parts:[{...make(0),id:'p0'}]};
 assert.equal(knownListeningPlayback(mixed).blocked.length,1);
 const mixedWarning=playableKnownListeningParts(prepareKnownListeningAudio(mixed).parts).warning;
 assert.equal(knownListeningFallbackLinks(mixedWarning)[0]?.url,'https://www.cambridge.org/ELT_IELTS17_t1_audio4');
});
test('playback clone removes only wrong urls; questions and practice choices remain; exact Part 1 still plays',()=>{
 const prepared=prepareKnownListeningAudio(data);
 assert.equal(prepared.parts.length,4);
 assert.deepEqual(prepared.parts.map(p=>p.questionHtml),['kept','kept','kept','kept']);
 assert.equal(data.parts[1].audio,wrong);
 assert.equal(prepared.parts[0].audio,wrong);
 assert.equal(prepared.parts[0].audioUnboundedShared,false);
 assert.deepEqual(playableKnownListeningParts(prepared.parts).parts?.map(p=>p.position),[1]);
 const mini={...data,sourceTestId:id,sectionIds:['p2'],parts:[make(2)]};
 assert.equal(playableKnownListeningParts(prepareKnownListeningAudio(mini).parts).parts?.length,0);
 const other={...data,id:vol,parts:[0,1,2,3].map(i=>({...make(i),audio:i<2?volWrong:corrected}))};
 const player=playableKnownListeningParts(prepareKnownListeningAudio(other).parts);
 assert.deepEqual(player.parts?.map(p=>p.position),[1,3,4]);
 assert.deepEqual(player.warning,[{position:2,sourceTestId:vol,sourceSectionId: 'p1'}]);
});

test('Cambridge 18 Test 2 suppresses only the verified mismatched Part 4 recording',()=>{
 const test2='test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113';
 const test1='test_e854284c-4782-4bd9-a1d5-49a46ad0081b';
 const elephants=host+'9b806549dff81227f54bf62e6233f3cac848ce1840ce11343a3ac64726807a35.mp3';
 const source={...data,id:test2,parts:data.parts.map((p,i)=>({...p,audio:i===3?elephants:corrected}))};
 const found=knownListeningPlayback(source);
 assert.deepEqual(found.parts.map(p=>p.id),['p0','p1','p2']);
 assert.deepEqual(found.blocked.map(p=>p.position),[4]);
 const prepared=prepareKnownListeningAudio(source);
 assert.equal(source.parts[3].audio,elephants);
 assert.equal(prepared.parts[3].questionHtml,source.parts[3].questionHtml);
 assert.equal(prepared.parts[3].audio,'');
 assert.deepEqual(knownListeningPlayback({...source,id:test1}).blocked,[]);
 const repaired={...source,parts:source.parts.map(p=>({...p,audio:corrected}))};
 assert.deepEqual(knownListeningPlayback(repaired).blocked,[]);
 const mini={...source,id:'mini',sourceTestId:test2,sectionIds:['p3'],parts:[source.parts[3]]};
 assert.equal(knownListeningPlayback(mini).blocked.length,1);
});

test('VOL 2 Test 8 suppresses only incorrect Part 2 driving-licence track',()=>{
 const id='test_7eabd359-7647-4cbb-83fd-77170ff85237';
 const driving=host+'65181cbfc940b2575e245f5595233db7b4164de2a071d07e7045e68098df4209.mp3';
 const source={...data,id,parts:data.parts.map((p,i)=>({...p,audio:i===1?driving:corrected}))};
 const found=knownListeningPlayback(source);
 assert.deepEqual(found.parts.map(p=>p.id),['p0','p2','p3']);
 assert.deepEqual(found.blocked.map(p=>p.position),[2]);
 assert.equal(prepareKnownListeningAudio(source).parts[1].audio,'');
 assert.equal(source.parts[1].audio,driving);
 assert.deepEqual(knownListeningPlayback({...source,id:'other'}).blocked,[]);
 assert.deepEqual(knownListeningPlayback({...source,parts:source.parts.map(p=>({...p,audio:corrected}))}).blocked,[]);
 assert.deepEqual(knownListeningFallbackLinks(found.blocked),[{title:'IELTS Vol 2 Academic Listening Test 8 · Part 2',url:'https://engnovate.com/ielts-listening-tests/ielts-vol-2-academic-listening-test-8/#ielts-listening-part-announcement-2',source:'Engnovate'}]);
});
