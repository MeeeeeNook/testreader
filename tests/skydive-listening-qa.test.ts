import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSkydivePacket,reviewSkydiveTest,safeReviewedTranscript,moveVol9Test2TranscriptSentences,rewriteQ3Test6MatchingBank,skydivePacketLimit} from '../src/services/skydiveListeningQa';
import {structuralMapHash as sha} from '../src/services/listeningStructuralMaps';
import {q3Test12TranscriptMove as moveFixture} from '../src/services/q3Test12TranscriptMove';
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

test('reviewed transcripts allow only balanced safe text markup and exact recording windows',async()=>{
 const id='test_a3d51a93-2aff-4a39-a753-e5ee0a740829',sectionId='p2',q='<p><span data-slot="s0"></span></p>';
 const before='<p><span style="font-size: 22px;">prior</span></p>',after='<p><span style="font-size: 22px;">prior</span></p><p>Newly reviewed spoken text.</p>';
 const section={id:sectionId,testId:id,title:'Part 3',index:2,questionHtml:q,slots:{s0:{}},questions:[{number:21}],audio:'/keep.mp3',audioStart:0,audioEnd:0};
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sectionId,title:section.title,index:2}]};
 const keys={testId:id,keys:{21:{answer:'C',explanationHtml:'keep'}},transcripts:{p2:before,p3:'do not change'}};
 const spec={testId:id,revision:7,parts:[{sectionId,htmlSha:await sha(q),slotsSha:await sha('{"s0":{}}'),questionsSha:await sha('[{"number":21}]'),keysSha:await sha('{"21":["C",false]}'),audio:section.audio,changes:[],transcript:{beforeSha:await sha(before),after,audioWindow:{start:0,end:0}}}]};
 const run=(p:any=section,k:any=keys,s:any=spec)=>reviewSkydiveTest(s,meta,new Map([[sectionId,p]]),k);
 assert.deepEqual(await run(),{title:id,sections:{},privateWrites:{'transcripts.p2':after}});
 assert.equal(keys.transcripts.p2,before);assert.equal(keys.keys[21].explanationHtml,'keep');
 await assert.rejects(run({...section,audioStart:1}),/recording window/);
 await assert.rejects(run(section,{...keys,transcripts:{...keys.transcripts,p2:'changed'}}),/transcript changed/);
 await assert.rejects(run(section,keys,{...spec,parts:[{...spec.parts[0],questionHtml:q}]}),/recording window/);
 for(const h of ['<p onload="bad()">test</p>','<script>alert(1)</script>','<p><span>broken</p></span>','<p>not closed','<p><img src="bad"></p>','<p><span data-slot="s1">answer</span></p>','<p>bad < tag</p>']){
  assert.equal(safeReviewedTranscript(h),false);
  await assert.rejects(run(section,keys,{...spec,parts:[{...spec.parts[0],transcript:{...spec.parts[0].transcript,after:h}}]}),/markup changed/);
 }
 await assert.rejects(run(section,keys,{...spec,parts:[{...spec.parts[0],transcript:{...spec.parts[0].transcript,after:'<p>Prior paragraph overwritten.</p>'}}]}),/markup changed/);
 assert.ok(safeReviewedTranscript('<p style="text-align: justify;"><em><span style="font-size: 22px;">text&nbsp;</span></em></p>'));
});

test('VOL9 duplicate misplaced sentence must move atomically between exact adjacent transcripts',async()=>{
 const id='test_b3f2525b-c9f4-4d43-b2df-5d0f0e410eaa';
 const html='<p><span data-slot="s0"></span></p>',slots={s0:{}};
 const p1='<p style="line-height: 1.4;"><span style="font-size: 18px;">'+moveFixture.destinationAnchor+'</span></p><p><span>Sounds like a plan. OK, and we... That is the end of Part 2.</span></p>';
 const p2='<p style="line-height: 1.4;"><span style="font-size: 18px;">'+moveFixture.sentence+' '+moveFixture.sourceNext+' ...</span></p><p><span>Yes, that\'s a good idea. Go ahead.</span></p>';
 const moved=moveVol9Test2TranscriptSentences(p1,p2);
 const base={testId:id,questionHtml:html,slots,audioStart:0,audioEnd:0};
 const s1={...base,id:'p1',index:1,title:'Part 2',questions:[{number:11}],audio:'/p1.mp3'};
 const s2={...base,id:'p2',index:2,title:'Part 3',questions:[{number:21}],audio:'/p2.mp3'};
 const parts=new Map([['p1',s1],['p2',s2]]);
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[s1,s2].map(({id,index,title})=>({id,index,title}))};
 const keys={testId:id,keys:{11:{answer:'X'},21:{answer:'X'}},transcripts:{p1,p2}};
 const spec={testId:id,revision:7,parts:await Promise.all([
  {s:s1,before:p1,after:moved.part2,n:11},{s:s2,before:p2,after:moved.part3,n:21}
 ].map(async({s,before,after,n})=>({sectionId:s.id,htmlSha:await sha(html),slotsSha:await sha('{"s0":{}}'),questionsSha:await sha('[{"number":'+n+'}]'),keysSha:await sha('{"'+n+'":["X",false]}'),audio:s.audio,changes:[],transcript:{beforeSha:await sha(before),after,audioWindow:{start:0,end:0}}})))};
 assert.deepEqual(await reviewSkydiveTest(spec,meta,parts,keys),{title:id,sections:{},privateWrites:{'transcripts.p1':moved.part2,'transcripts.p2':moved.part3}});
 await assert.rejects(reviewSkydiveTest({...spec,parts:[spec.parts[0]]},meta,parts,keys),/paired transcript/);
 await assert.rejects(reviewSkydiveTest({...spec,parts:[spec.parts[0],{...spec.parts[1],transcript:{...spec.parts[1].transcript,after:p2}}]},meta,parts,keys),/paired transcript/);
 await assert.rejects(reviewSkydiveTest(spec,meta,new Map([['p1',{...s1,audio:'/other.mp3'}],['p2',s2]]),keys),/recording evidence/);
});

test('Q3 Test 6 requires both exact letter banks and keeps all existing answer values',async()=>{
 const id='test_58f621e6-96da-4170-a273-58944eac6ab9';
 const canonical=(value:any):string=>Array.isArray(value)?'['+value.map(canonical).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}':JSON.stringify(value);
 const parts=new Map<string,any>(),keyRows:Record<number,any>={},summaries:any[]=[];
 const specs=await Promise.all([{part:'p0',index:0,first:1,slotOffset:0,count:4},{part:'p2',index:2,first:25,slotOffset:4,count:8}].map(async config=>{
  const {part,index,first,slotOffset,count}=config,options=Array.from({length:count},(_,i)=>({value:String.fromCharCode(65+i),label:String.fromCharCode(65+i)+' - Example '+i}));
  const rows=Array.from({length:6},(_,i)=>({number:first+i,slotId:'s'+(slotOffset+i),before:options[i%count].value,after:options[i%count].value}));
  const slots=Object.fromEntries(rows.map(r=>[r.slotId,{id:r.slotId,numbers:[r.number],type:'text',label:'',options:[]}]));
  const questions=rows.map(r=>({number:r.number,kind:'fill_blank',missing:false}));
  const html='<p>Keep before</p><ol>\n'+options.map((o,i)=>'<li><span style="font-size: 22px;">&nbsp;Example '+i+'&nbsp;</span></li>').join('\n')+'</ol><p>Keep after</p>'+rows.map(r=>'<span data-slot="'+r.slotId+'"></span>').join('');
  for(const row of rows)keyRows[row.number]={answer:row.before,kind:'fill_blank',missing:false,explanationHtml:'do not change'};
  const section={id:part,testId:id,title:part,index,questionHtml:html,slots,questions,audio:'/keep.mp3'};
  parts.set(part,section);summaries.push({id:part,index,title:part,questions:6,kinds:['summary']});
  const after=rewriteQ3Test6MatchingBank(html,options);
  assert.ok(after.includes('<strong>A.</strong> &nbsp;Example 0')&&!after.includes('<ol>')&&after.includes('<p>Keep after</p>'));
  return {sectionId:part,htmlSha:await sha(html),slotsSha:await sha(canonical(slots)),questionsSha:await sha(canonical(questions)),keysSha:await sha(canonical(Object.fromEntries(rows.map(r=>[r.number,[r.before,false]])))),audio:section.audio,changes:[],questionHtml:after,matching:{options,rows}};
 }));
 const spec={testId:id,revision:7,parts:specs},meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:summaries},keys={testId:id,keys:keyRows};
 const plan=await reviewSkydiveTest(spec,meta,parts,keys);
 assert.equal(Object.keys(plan.privateWrites).length,12);
 assert.ok(Object.entries(plan.privateWrites).every(([k,v])=>k.endsWith('.kind')&&v==='matching_features'));
 assert.ok(Object.values(plan.sections).every(p=>Object.keys(p).length===14));
 assert.ok(Object.values(keyRows).every(k=>k.explanationHtml==='do not change'));
 await assert.rejects(reviewSkydiveTest({...spec,parts:[specs[0]]},meta,parts,keys),/exact two/);
 const malformed={...spec,parts:[{...specs[0],questionHtml:specs[0].questionHtml.replace('Keep after','changed')},specs[1]]};
 await assert.rejects(reviewSkydiveTest(malformed,meta,parts,keys),/exact existing Q3/);
 const changed={...spec,parts:[{...specs[0],matching:{...specs[0].matching,rows:[{...specs[0].matching.rows[0],after:'B'},...specs[0].matching.rows.slice(1)]}},specs[1]]};
 await assert.rejects(reviewSkydiveTest(changed,meta,parts,keys),/exact existing Q3/);
});

test('VOL1 Test 4 restores exact duplicate distractor and typo without rewriting B/E answers',async()=>{
 const id='test_a0b3141e-41b2-4e48-88b3-28de6a4f71ac',sectionId='p2',q='<p><span data-slot="s0"></span></p>';
 const labels=['Plants and fish are poisoned ','Farmers cannot fish  ',"The dam's structure is damaged  ",'Electricity production is affected  ','lectricity production is affected '];
 const choices=labels.map((label,i)=>({value:String.fromCharCode(65+i),label}));
 const fixed=[...choices.slice(0,3),{value:'D',label:'People are poisoned'},{value:'E',label:'Electricity production is affected'}];
 const questions=[21,22].map(number=>({number,kind:'multiple_choice_many',missing:false}));
 const slots={s0:{id:'s0',numbers:[21,22],type:'multi',label:'Which TWO problems?',options:choices}};
 const section={id:sectionId,testId:id,title:'Part 3',index:2,questionHtml:q,slots,questions,audio:'/keep.mp3'};
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sectionId,title:section.title,index:2}]};
 const keys={testId:id,keys:{21:{answer:'B',kind:'multiple_choice_many'},22:{answer:'E',kind:'multiple_choice_many'}}};
 const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 const spec={testId:id,revision:7,parts:[{sectionId,htmlSha:await sha(q),slotsSha:await sha(canonical(slots)),questionsSha:await sha(canonical(questions)),keysSha:await sha('{"21":["B",false],"22":["E",false]}'),audio:section.audio,changes:[],slotOptions:{s0:fixed}}]};
 const run=(s:any=spec,p:any=section,k:any=keys)=>reviewSkydiveTest(s,meta,new Map([[sectionId,p]]),k);
 assert.deepEqual(await run(),{title:id,sections:{p2:{'slots.s0.options':fixed}},privateWrites:{}});
 assert.equal(keys.keys[21].answer,'B');assert.equal(keys.keys[22].answer,'E');
 await assert.rejects(run({...spec,parts:[{...spec.parts[0],slotOptions:{s0:[...fixed.slice(0,4),{value:'E',label:'Different'}]}}]}),/duplicate-option/);
 await assert.rejects(run(spec,section,{...keys,keys:{...keys.keys,22:{...keys.keys[22],answer:'D'}}}),/answers changed/);
});

test('VOL1 Test 5 currency correction permits only the five exact pound-to-euro changes',async()=>{
 const id='test_a7b20750-249b-4ddd-8c50-0e3a8de3a3f8',sectionId='p0';
 const q='<p>£ <span data-slot="s0"></span> to £315. £75. £30. £42.50.</p>';
 const fixed=q.replaceAll('£','€'),section={id:sectionId,testId:id,title:'Part 1',index:0,questionHtml:q,slots:{s0:{}},questions:[{number:1}],audio:'/keep.mp3'};
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sectionId,title:section.title,index:0}]};
 const keys={testId:id,keys:{1:{answer:'360'}}};
 const spec={testId:id,revision:7,parts:[{sectionId,htmlSha:await sha(q),slotsSha:await sha('{"s0":{}}'),questionsSha:await sha('[{"number":1}]'),keysSha:await sha('{"1":["360",false]}'),audio:section.audio,changes:[],questionHtml:fixed}]};
 const run=(s:any=spec)=>reviewSkydiveTest(s,meta,new Map([[sectionId,section]]),keys);
 assert.deepEqual(await run(),{title:id,sections:{p0:{questionHtml:fixed}},privateWrites:{}});
 await assert.rejects(run({...spec,parts:[{...spec.parts[0],questionHtml:fixed.replace('315','350')}]}),/five exact/);
 await assert.rejects(run({...spec,parts:[{...spec.parts[0],questionHtml:fixed.replace('€75','£75')}]}),/five exact/);
});

test('VOL1 Test 8 exact Q14 option truncation changes only the correct label without changing key C',async()=>{
 const id='test_88761265-c03a-47c0-8e22-c6783d6e8212',sectionId='p1',q='<p><span data-slot="s3"></span></p>';
 const choices=['play with the toys trains','look at the all the dolls','see the board'].map((label,i)=>({value:String.fromCharCode(65+i),label}));
 const fixed=[...choices.slice(0,2),{value:'C',label:'see the board games'}];
 const questions=[{number:14,kind:'multiple_choice_one',missing:false}];
 const slots={s3:{id:'s3',numbers:[14],type:'radio',label:'Prompt',options:choices}};
 const section={id:sectionId,testId:id,title:'Part 2',index:1,questionHtml:q,slots,questions,audio:'/keep.mp3'};
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sectionId,title:section.title,index:1}]};
 const keys={testId:id,keys:{14:{answer:'C',kind:'multiple_choice_one'}}};
 const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 const spec={testId:id,revision:7,parts:[{sectionId,htmlSha:await sha(q),slotsSha:await sha(canonical(slots)),questionsSha:await sha(canonical(questions)),keysSha:await sha('{"14":["C",false]}'),audio:section.audio,changes:[],slotOptions:{s3:fixed}}]};
 const run=(s:any=spec,k:any=keys)=>reviewSkydiveTest(s,meta,new Map([[sectionId,section]]),k);
 assert.deepEqual(await run(),{title:id,sections:{p1:{'slots.s3.options':fixed}},privateWrites:{}});
 await assert.rejects(run({...spec,parts:[{...spec.parts[0],slotOptions:{s3:[...fixed.slice(0,2),{value:'C',label:'Wrong'}]}}]}),/truncated option/);
 await assert.rejects(run(spec,{...keys,keys:{14:{...keys.keys[14],answer:'B'}}}),/answers changed/);
});
