import assert from 'node:assert/strict';
import {test} from 'node:test';
import {answerMatches,scoreTest} from '../src/services/scoring';
import {assessmentTextFormats} from '../src/services/structuredAnswers';
import {integerWordPolicy} from '../src/services/cardinalAnswers';
import {loadAssessment,markAssessment} from '../server/assessment';

const check=(answer:string,response:string)=>answerMatches(response,{answer,kind:'fill_blank'},'structured');
test('bare digit integers and exact English cardinal words match symmetrically',()=>{
 for(const [digits,words] of [
  ['0','zero'],['8','EIGHT'],['9','nine'],['11','eleven'],['20','twenty'],['21','twenty-one'],['21','twenty one'],['99','ninety-nine'],
  ['100','one hundred'],['105','one hundred and five'],['105','one hundred five'],['999','nine hundred and ninety-nine'],
 ]){assert.ok(check(digits,words));assert.ok(check(words,digits));}
 assert.ok(check('nine||8','eight'));assert.ok(check('8||eight people','eight people'));
 assert.ok(!answerMatches('eight',{answer:'8',kind:'fill_blank'}));
 assert.ok(!answerMatches('eight',{answer:'8',kind:'matching_features'},'structured'));
 assert.ok(!answerMatches('eight',{answer:'8',kind:'fill_blank'},'clock'));
});
test('cardinal grammar rejects extra prose, units, codes, signs, decimals and neighbouring numbers',()=>{
 for(const [answer,response] of [
  ['8','nine'],['8','eighth'],['8','eight-ish'],['8','about eight'],['8','8 people'],['8','eight people'],['8','eight km'],['8','eight-to-nine'],
  ['8','8-9'],['8','(eight)'],['8','e i g h t'],['8','eigt'],['8','Ocho'],['8','eight.'],['eight','08'],['eight','8.0'],['eight','+8'],['eight','-8'],
  ['12','one two'],['20','twenty-zero'],['21','twentyone'],['105','one hundred and zero five'],['110','one hundred ten ten'],
  ['101','one hundred and'],['101','one hundred-one'],['999','one thousand minus one'],['1000','one thousand'],['8 kg','eight kg'],['£8','eight'],
  ['8 May','eight May'],['8:00','eight'],['08123','eight one two three'],['A8','a eight'],['AB 8','eight'],['8','viii'],
  ['John Eight','John 8'],['Eight Bells','8 Bells'],
 ])assert.ok(!check(answer,response),answer+' / '+response);
 assert.ok(check('-8 kg','−8kg'));assert.ok(check('1,000','1000'));assert.ok(check('8.00','8.00'));assert.ok(!check('8.00','8.0'));
});
const blank=(id:string)=>'<span data-slot="'+id+'"></span>';
const practiceLayout='<p class="group-heading">Questions 1–7</p><p><strong>Write ONE WORD ONLY</strong> for each answer.</p>'+
 '<p>Helen’s son is going into grade '+blank('s1')+'.</p><p>Class capacity '+blank('s2')+' people.</p>'+
 '<table><tr><td>Booking number</td><td>'+blank('s3')+'</td></tr></table>'+
 '<p>Student name: '+blank('s4')+'</p><p>Choose a numbered answer '+blank('s5')+'.</p>'+
 '<p>Departure time: '+blank('s6')+' p.m.</p><p>Holiday date: '+blank('s7')+' April.</p>'+
 '<p class="group-heading">Questions 8–9</p><p>Write in numerals only.</p><p>Number of copies: '+blank('s8')+'.</p>'+
 '<p>Which option '+blank('s9')+'</p>';
const keys={1:{answer:'8'},2:{answer:'21'},3:{answer:'8'},4:{answer:'Eight'},5:{answer:'8'},6:{answer:'8'},7:{answer:'8'},8:{answer:'8'},9:{answer:'8'}};
const qs=Object.keys(keys).map(n=>({number:+n,kind:n==='9'?'matching_features':'fill_blank'}));
const slots=qs.map(q=>({id:'s'+q.number,type:q.number===5?'select':'text',numbers:[q.number]}));
const inputs={1:'eight',2:'twenty-one',3:'eight',4:'8',5:'eight',6:'eight',7:'eight',8:'eight',9:'eight'};
test('server Reading, Listening, custom remapping and local editor grading use the same guarded context',async()=>{
 const store={
  test:async(id:string)=>({id,skill:id as 'reading'|'listening',status:'published',title:'Fixture'}),
  sections:async()=>[{id:'p0',questionHtml:practiceLayout,slots:Object.fromEntries(slots.map(s=>[s.id,s])),questions:qs}],
  keys:async()=>({keys}),
 };
 for(const skill of ['reading','listening']){
  const a=await loadAssessment(store,{testId:skill},false);
  assert.deepEqual(markAssessment(a,inputs).result.rows.map(r=>r.status),['correct','correct','incorrect','incorrect','incorrect','incorrect','incorrect','incorrect','incorrect']);
  assert.equal(markAssessment(a,{2:'twenty one'}).result.correct,0);
  assert.equal(markAssessment(a,{3:'8',4:'Eight',5:'8',8:'8',9:'8'}).result.correct,5);
 }
 const remapped=await loadAssessment(store,{sourceSections:[{testId:'reading',sectionId:'p0'}]},false);
 assert.equal(markAssessment(remapped,inputs).result.correct,2);
 const preview=scoreTest([{numbers:qs.map(q=>q.number),keys,structuredFormats:assessmentTextFormats(slots,practiceLayout,undefined,qs)}],inputs);
 assert.equal(preview.correct,2);
});
test('explicit form constraints preserve existing alternate keys and distinguish ONE NUMBER ONLY from digits only',()=>{
 const id=(s:string)=>({id:'a',label:s});
 for(const s of ['Phone number','Membership ID','Postcode','Room','House number','Year','Email address','Passport reference','Candidate ID','Name','Surname']){
  const policy=integerWordPolicy(id(s),blank('a'));
  assert.ok(policy.excluded,s);
  assert.ok(!answerMatches('eight',{answer:'8'}, {format:'structured',integerWords:policy}));
 }
 const one=integerWordPolicy(id('Group size'),'<p>Write ONE WORD AND/OR A NUMBER for each answer.</p>'+blank('a'));
 assert.deepEqual(one,{maxWords:1,numberAllowed:true});
 const numbers=integerWordPolicy(id('Group size'),'<p>Write ONE NUMBER ONLY for each answer.</p>'+blank('a'));
 assert.ok(answerMatches('eight',{answer:'8'}, {format:'structured',integerWords:numbers}));
 const words=integerWordPolicy(id('Group size'),'<p>Write ONE WORD ONLY.</p>'+blank('a'));
 assert.ok(!answerMatches('8',{answer:'eight'}, {format:'structured',integerWords:words}));
 assert.ok(answerMatches('8',{answer:'eight||8'}, {format:'structured',integerWords:words}));
 const letters=integerWordPolicy({id:'a'},'<p>Choose the correct letter, A–D.</p>'+blank('a'));
 assert.ok(!answerMatches('eight',{answer:'8'}, {format:'structured',integerWords:letters}));
});
