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

test('matching conversion keeps unrelated response slots, rewrites private/public kinds together and updates catalog family',async()=>{
 const id='test_fixture',partId='p2',qHtml='<p><span data-slot="s0"></span><span data-slot="s1"></span></p><p>G This is happens infrequently</p>';
 const questions=[{kind:'multiple_choice_one',number:26,missing:false},{kind:'fill_blank',number:27,missing:false}];
 const slots={s0:{id:'s0',numbers:[26],type:'radio',label:'Keep',options:[{value:'A',label:'Keep'}]},s1:{id:'s1',numbers:[27],type:'text',label:'',options:[]}};
 const section={id:partId,index:2,title:'Part 3',testId:id,questions,slots,questionHtml:qHtml,audio:'/keep.mp3'};
 const keys={testId:id,keys:{26:{kind:'multiple_choice_one',missing:false,answer:'A'},27:{kind:'fill_blank',missing:false,answer:'old text',explanationHtml:'keep'}}};
 const other={id:'p1',title:'Keep',index:1,questions:10,kinds:['summary']};
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[other,{id:partId,index:2,title:'Part 3',questions:2,kinds:['multiple_choice','summary','short_answer']}]};
 const canonical=(value:any):string=>Array.isArray(value)?'['+value.map(canonical).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}':JSON.stringify(value);
 const options=[{value:'A',label:'A - One'},{value:'B',label:'B - Two'}];
 const spec={testId:id,revision:7,parts:[{sectionId:partId,htmlSha:await sha(qHtml),slotsSha:await sha(canonical(slots)),questionsSha:await sha(canonical(questions)),keysSha:await sha(canonical({'26':['A',false],'27':['old text',false]})),audio:section.audio,changes:[],questionHtml:qHtml.replace('This is happens','This happens'),matching:{options,rows:[{number:27,slotId:'s1',before:'old text',after:'B'}]}}]};
 const run=(m:any=meta,p:any=section,k:any=keys,s:any=spec)=>reviewSkydiveTest(s,m,new Map([[partId,p]]),k);
 assert.deepEqual(await run(),{title:id,sections:{p2:{questionHtml:spec.parts[0].questionHtml,'slots.s1.type':'select','slots.s1.options':options,questions:[questions[0],{...questions[1],kind:'matching_features'}]}},privateWrites:{'keys.27.kind':'matching_features','keys.27.answer':'B'},sectionSummaries:[other,{...meta.sectionSummaries[1],kinds:['multiple_choice','short_answer','matching_features']}]});
 assert.equal(section.slots.s1.type,'text');assert.equal(keys.keys[27].answer,'old text');assert.equal(keys.keys[27].explanationHtml,'keep');
 await assert.rejects(run(meta,section,{...keys,keys:{...keys.keys,27:{...keys.keys[27],kind:'matching_names'}}}),/changed at Q27/);
 await assert.rejects(run(meta,section,keys,{...spec,parts:[{...spec.parts[0],matching:{options,rows:[{...spec.parts[0].matching.rows[0],after:'Z'}]}}]}),/changed at Q27/);
 await assert.rejects(run(meta,section,keys,{...spec,parts:[{...spec.parts[0],questionHtml:'<p>missing controls</p>'}]}),/exact positions/);
 await assert.rejects(run({...meta,sectionSummaries:[other,{...meta.sectionSummaries[1],questions:9}]}),/summary changed/);
});
