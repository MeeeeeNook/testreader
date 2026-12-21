import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseListeningRepair,planListeningRepairs,type ListeningEdit} from '../src/services/listeningRepair';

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
