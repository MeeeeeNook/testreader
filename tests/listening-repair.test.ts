import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listeningOptionSnapshot,draftQuestionWordingHtml,draftTranscriptAppendHtml,parseListeningRepair,planListeningRepairs,type ListeningEdit} from '../src/services/listeningRepair';

const base={testId:'test-fixture',sectionId:'p0',baselineUpdatedAt:100,evidence:'Fixture evidence'};
const meta={id:base.testId,skill:'listening',updatedAt:100};
const exact=(a:string,b:string)=>String(a.match(/<[^>]+>/g))===String(b.match(/<[^>]+>/g));
const part1='<p>Old Part 1 text</p>',part3='<p>Older Part 3 text</p>',tail='<p><span style="font-size: 22px;">Exact Part 3 tail.</span></p>';
const q='<p>Read the text and answer questions 1–10</p><span data-slot="a"></span>';
const live=new Map([['p0',{id:'p0',questions:[{number:1}],slots:{a:{numbers:[1]}},questionHtml:q}],['p2',{id:'p2',questions:[],questionHtml:''}]]);
const keys={keys:{'1':{answer:'',body:'unchanged'},'2':{answer:'keep'}},transcripts:{p0:part1+'\n'+tail,p2:part3,p3:'other'}};
const move:ListeningEdit[]=[{...base,field:'passageHtml',before:keys.transcripts.p0,after:part1},{...base,sectionId:'p2',field:'passageHtml',before:part3,after:part3+'\n'+tail}];
const answer:ListeningEdit={...base,field:'answer',questionNumber:1,before:'',after:'station'};
const wording:ListeningEdit={...base,field:'questionHtml',before:q,after:q.replace('Read the text and','Listen and')};
test('Listening moves exact existing text only between private fields while preserving questionHtml',()=>{
 const p=planListeningRepairs(move,meta,live,keys,exact);
 assert.deepEqual(p.privateEdits,move);assert.equal(p.publicEdits.length,0);
 assert.equal(live.get('p0')?.questionHtml,q);assert.equal(keys.transcripts.p3,'other');
 assert.throws(()=>planListeningRepairs([move[0]],meta,live,keys,exact),/paired move/);
 assert.throws(()=>planListeningRepairs([move[0],{...move[1],after:part3+tail.replace('Exact','Edited')}],meta,live,keys,exact),/exact original transcript tail/);
 assert.throws(()=>planListeningRepairs([move[0],{...move[1],after:part3+'<img src="evil">'}],meta,live,keys,exact),/unsupported formatting/);
});
test('Listening answer and text repair require exact revision, old value, section and answer slot',()=>{
 const p=planListeningRepairs([answer,wording],meta,live,keys,exact);assert.deepEqual(p.privateEdits,[answer]);assert.deepEqual(p.publicEdits,[wording]);
 assert.throws(()=>planListeningRepairs([answer],{...meta,updatedAt:101},live,keys,exact),/revision/);
 assert.throws(()=>planListeningRepairs([answer],{...meta,skill:'reading'},live,keys,exact),/Listening test/);
 assert.throws(()=>planListeningRepairs([{...answer,before:'already changed'}],meta,live,keys,exact),/changed/);
 assert.throws(()=>planListeningRepairs([{...answer,sectionId:'p2'}],meta,live,keys,exact),/slot changed/);
 assert.throws(()=>planListeningRepairs([{...wording,after:q.replace('data-slot="a"','data-slot="x"')}],meta,live,keys,exact),/layout/);
 assert.throws(()=>planListeningRepairs([{...wording,after:q.replace('Read', 'a'.repeat(270))}],meta,live,keys,exact),/layout/);
});
test('Listening patch format refuses duplicate fields, injected keys and unexpected fields',()=>{
 const parse=(edits:unknown[])=>parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits}));
 assert.equal(parse([answer,...move]).edits.length,3);
 assert.throws(()=>parse([answer,answer]),/Duplicate/);
 assert.throws(()=>parse([{...answer,after:'<p>not plain text</p>'}]),/answer-key/);
 assert.throws(()=>parse([{...answer,field:'audio'}]),/Invalid/);
});

test('verified append writes one private transcript and fails closed on stale, mixed or unsafe input',()=>{
 const sha='a'.repeat(64), before='<p>Prior transcript.</p>';
 const raw={format:'ielts-listening-review',version:1,edits:[{testId:'sample',sectionId:'p3',baselineUpdatedAt:7,field:'transcriptAppend',before,after:before+'\n<p>Closing narration.</p>',evidence:'Verified closing narration against recording.',recording:{sha256:sha,startSeconds:7,endSeconds:11}}]};
 const [edit]=parseListeningRepair(JSON.stringify(raw)).edits;
 const meta={id:'sample',skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:'p3'}]};
 const part={id:'p3',testId:'sample',audio:'https://pub-'+('b'.repeat(32))+'.r2.dev/audio/'+sha+'.mp3',audioStart:2,audioEnd:12};
 const keys={transcripts:{p3:before}};
 const plan=(edits=[edit],m=meta,p=part,k=keys)=>planListeningRepairs(edits,m,new Map([['p3',p]]),k,()=>{throw Error('Unexpected public write')});
 assert.deepEqual(plan(),{publicEdits:[],privateEdits:[edit]});
 assert.throws(()=>plan([edit,edit]),/did not match/);
 assert.throws(()=>plan([edit],{...meta,status:'draft'}),/did not match/);
 assert.throws(()=>plan([edit],{...meta,updatedAt:8}),/revision/);
 assert.throws(()=>plan([edit],meta,{...part,audioEnd:9}),/did not match/);
 assert.throws(()=>plan([edit],meta,{...part,audio:'other.mp3'}),/did not match/);
 assert.throws(()=>plan([edit],meta,part,{transcripts:{p3:'<p>Changed.</p>'}}),/did not match/);
 for(const after of [before+'<script>unsafe</script>',before+'<p>Unclosed','<p>Rewritten.</p><p>Closing narration.</p>',before+'<p>&nbsp;</p>'])
  assert.throws(()=>plan([{...edit,after}]),/did not match/);
 assert.throws(()=>parseListeningRepair(JSON.stringify({...raw,edits:[...raw.edits,...raw.edits]})),/one-edit file/);
});

test('plain text draft escapes markup and splits only on blank lines',()=>{
 assert.equal(draftTranscriptAppendHtml('One <test> & "word".\nContinue.\n\nNext paragraph.'),'\n<p>One &lt;test&gt; &amp; &quot;word&quot;. Continue.</p>\n<p>Next paragraph.</p>');
 assert.throws(()=>draftTranscriptAppendHtml('  '),/verified spoken text/);
});

test('wording draft changes exactly one text occurrence and never attributes, entities or partial words',()=>{
 const before='<p title="speling > note">A speling example.<span data-slot="s1"></span></p>';
 const after=draftQuestionWordingHtml(before,'speling','spelling');
 assert.equal(after,before.replace('A speling','A spelling'));
 for(const html of ['<p title="speling">Text</p>','<p>speling speling</p>','<p>misspeling</p>','<p>&speling;</p>','<!-- speling --><p>Text</p>'])
  assert.throws(()=>draftQuestionWordingHtml(html,'speling','spelling'),/occur once/);
 assert.throws(()=>draftQuestionWordingHtml(before,'speling','<b>spelling</b>'),/plain-text/);
});

test('one option label changes without reordering or touching keys, and races refuse',()=>{
 const id='sample',sid='p3',choices=[{value:'A',label:'Old label'},{value:'B',label:'Good label'}];
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sid}]};
 const part={id:sid,testId:id,questions:[{number:32,kind:'multiple_choice_one'}],slots:{s1:{id:'s1',type:'radio',numbers:[32],options:choices}}};
 const keys={keys:{'32':{answer:'B'}}};
 const edit:ListeningEdit={testId:id,sectionId:sid,questionNumber:32,baselineUpdatedAt:7,field:'optionLabel',before:'Old label',after:'New label',evidence:'Independent fixture comparison.',option:{slotId:'s1',key:'B',snapshot:listeningOptionSnapshot(choices)}};
 const parse=(edits:ListeningEdit[])=>parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits}));
 const plan=(edits=[edit],p=part,k=keys,m=meta)=>planListeningRepairs(edits,m,new Map([[sid,p]]),k,()=>false);
 assert.equal(parse([edit]).edits.length,1);
 assert.deepEqual(plan(),{privateEdits:[],publicEdits:[],optionWrite:{sectionId:sid,slotId:'s1',options:[{value:'A',label:'New label'},choices[1]]}});
 assert.equal(choices[0].label,'Old label');
 assert.throws(()=>plan([{...edit,before:'Good label'}]),/did not match/);
 assert.throws(()=>plan([edit],{...part,slots:{...part.slots,s2:{...part.slots.s1,id:'s2'}}} as typeof part),/did not match/);
 assert.throws(()=>parse([edit,edit]),/own file/);
 assert.throws(()=>parse([{...edit,option:{...edit.option!,slotId:'s1.options'}}]),/option-label/);
 assert.throws(()=>plan([edit,edit]),/did not match/);
 assert.throws(()=>plan([edit],part,{keys:{'32':{answer:'A'}}}),/did not match/);
 assert.throws(()=>plan([edit],{...part,slots:{s1:{...part.slots.s1,options:[]}}}),/did not match/);
 assert.throws(()=>plan([edit],{...part,slots:{s1:{...part.slots.s1,options:[...choices].reverse()}}}),/did not match/);
 assert.throws(()=>plan([edit],part,keys,{...meta,updatedAt:8}),/revision/);
});

test('shared checkboxes preserve both keys and exact ordered group membership',()=>{
 const id='sample',sid='p2',numbers=[21,22];
 const opts=[{value:'A',label:'First'},{value:'B',label:'Second'},{value:'C',label:'Third'},{value:'D',label:'Fourth'}];
 const meta={id,skill:'listening',status:'published',updatedAt:7,sectionSummaries:[{id:sid}]};
 const p={id:sid,testId:id,questions:numbers.map(number=>({number,kind:'multiple_choice_many'})),slots:{s0:{id:'s0',type:'multi',numbers,options:opts}}};
 const keys={keys:{21:{answer:'B'},22:{answer:'D'}}};
 const edit:ListeningEdit={testId:id,sectionId:sid,questionNumber:21,baselineUpdatedAt:7,field:'optionLabel',before:'Third',after:'Revised third',evidence:'Synthetic.',option:{slotId:'s0',key:'B',snapshot:listeningOptionSnapshot(opts),group:[[21,'B'],[22,'D']]}};
 const check=(e=edit,part=p,k=keys)=>planListeningRepairs([e],meta,new Map([[sid,part]]),k,()=>false);
 assert.equal(parseListeningRepair(JSON.stringify({format:'ielts-listening-review',version:1,edits:[edit]})).edits.length,1);
 const result=check();
 assert.deepEqual(result.privateEdits,[]);
 assert.deepEqual(result.optionWrite?.options,opts.map(o=>o.value==='C'?{...o,label:'Revised third'}:o));
 assert.throws(()=>check({...edit,before:'Second'}),/did not match/);
 assert.throws(()=>check({...edit,before:'Fourth'}),/did not match/);
 assert.throws(()=>check(edit,p,{keys:{21:{answer:'B'},22:{answer:'A'}}}),/did not match/);
 assert.throws(()=>check(edit,{...p,slots:{s0:{...p.slots.s0,numbers:[22,21]}}}),/did not match/);
});
