import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSkydivePacket,reviewSkydiveTest,skydivePacketLimit} from '../src/services/skydiveListeningQa';
import {structuralMapHash as sha} from '../src/services/listeningStructuralMaps';
test('only the pinned local file is valid; arbitrary data and oversized content fail',async()=>{
 await assert.rejects(loadSkydivePacket(JSON.stringify({version:'skydive-listening-qa-v1',tests:[]})),/exact approved local/);
 await assert.rejects(loadSkydivePacket(' '.repeat(skydivePacketLimit+1)),/exact approved local/);
});
test('guarded planner writes exact leaves only and rejects stale key, media, revision and layout',async()=>{
 const meta={id:'test_fixture',skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:'p0',title:'Fixture',index:0}]};
 const q='<p><span data-slot="s0"></span></p>';
 const section={id:'p0',testId:'test_fixture',title:'Fixture',index:0,questionHtml:q,slots:{s0:{}},questions:[{number:1}],audio:'/keep.mp3'};
 const keys={testId:'test_fixture',keys:{1:{answer:'example',explanationHtml:'keep'}},transcripts:{p0:'before'}};
 const spec={testId:'test_fixture',revision:7,parts:[{sectionId:'p0',htmlSha:await sha(q),slotsSha:await sha('{"s0":{}}'),questionsSha:await sha('[{"number":1}]'),keysSha:await sha('{"1":["example",false]}'),audio:'/keep.mp3',changes:[],questionHtml:'<p>Fixed</p>'+q,slotOptions:{s0:[{label:'A',value:'A'}]},transcript:{beforeSha:await sha('before'),after:'after'},keyEdit:{number:1,before:'example',after:'example||sample'}}]};
 const run=(m:any=meta,p:any=section,k:any=keys)=>reviewSkydiveTest(spec,m,new Map([['p0',p]]),k);
 assert.deepEqual(await run(),{title:'test_fixture',sections:{p0:{questionHtml:'<p>Fixed</p>'+q,'slots.s0.options':[{label:'A',value:'A'}]}},privateWrites:{'transcripts.p0':'after','keys.1.answer':'example||sample'}});
 assert.equal(keys.keys[1].explanationHtml,'keep');
 await assert.rejects(run({...meta,updatedAt:8}),/revision/);
 await assert.rejects(run({...meta,status:'draft'}),/published/);
 await assert.rejects(run(meta,{...section,questionHtml:'change'}),/evidence/);
 await assert.rejects(run(meta,{...section,slots:{s1:{}}}),/evidence/);
 await assert.rejects(run(meta,{...section,audio:'/other.mp3'}),/evidence/);
 await assert.rejects(run(meta,section,{...keys,keys:{1:{answer:'other'}}}),/answers changed/);
 await assert.rejects(run(meta,section,{...keys,transcripts:{p0:'different'}}),/transcript changed/);
 await assert.rejects(run(meta,section,{...keys,testId:'other'}),/exact private key/);
});
