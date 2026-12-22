import assert from 'node:assert/strict';
import {test} from 'node:test';
import {answerMatches,scoreTest} from '../src/services/scoring';
import {assessmentTextFormats,textAnswerFormat} from '../src/services/structuredAnswers';
import {loadAssessment,markAssessment} from '../server/assessment';
const b=(id:string)=>'<span data-slot="'+id+'"></span>';
// Exact structure of Q2 Forecast T6 Part1, including preceding subsection
// heading rather than an imagined per-slot "cost" label.
const layout='<p class="group-heading">Questions 1-10</p><p>Complete the form below. Write <strong>ONE WORD AND/OR A NUMBER</strong> for each answer.&nbsp;</p>'
 +'<p><span><strong>Appointment</strong></span></p><ul><li><span>Book an appointment at '+b('s2')+'</span></li></ul>'
 +'<p><span style="font-size: 18px;"><strong>Costs of treatment</strong></span></p><ul><li><span style="font-size: 18px;">'+b('s3')+' (X-rays)</span></li>'
 +'<li><span style="font-size: 18px;">'+b('s4')+' notice of a cancellation (required)</span></li></ul>'
 +'<p><strong>Dental Insurance</strong></p><ul><li>Weight: '+b('s5')+'</li><li>Ratio: '+b('s6')+'</li></ul>';
const answers=['1.30','20 pounds','24 hours','20 pounds','1.30'];
const qs=answers.map((answer,i)=>({number:i+3,kind:'fill_blank',missing:false,answer}));
const keys=Object.fromEntries(qs.map(q=>[q.number,q]));
const slots=qs.map(q=>({id:'s'+(q.number-1),type:'text',numbers:[q.number],label:''}));
const formats=assessmentTextFormats(slots,layout,undefined,qs);
const responses={3:'1:30',4:'£20',5:'twenty-four hours',6:'£20',7:'1:30'};
test('missing Q2 T6 formats now grade consistently in all shared marking routes and preview',async()=>{
 assert.equal(formats.get(3)?.format,'clock');assert.equal(formats.get(4)?.moneyHint,true);
 assert.equal(formats.get(6)?.moneyHint,undefined);assert.equal(formats.get(7)?.format,'structured');
 const store={
  test:async()=>({skill:'listening',status:'published',title:'Forecast sample'}),
  sections:async()=>[{id:'p0',questionHtml:layout,questions:qs,slots:Object.fromEntries(slots.map(s=>[s.id,s]))}],
  keys:async()=>({keys}),
 };
 for(const admin of [false,true]){
  const assessment=await loadAssessment(store,{testId:'fixture',sectionIds:['p0']},admin);
  assert.deepEqual(markAssessment(assessment,responses).result.rows.map(r=>r.status),['correct','correct','correct','incorrect','incorrect']);
  // Signed-in history and guest submit use the same loadAssessment/markAssessment pair.
 }
 const custom=await loadAssessment(store,{sourceSections:[{testId:'fixture',sectionId:'p0'}]},false);
 assert.equal(markAssessment(custom,{1:'1:30',2:'£20',3:'twenty-four hours',4:'£20',5:'1:30'}).result.correct,3);
 assert.equal(scoreTest([{numbers:qs.map(q=>q.number),keys,structuredFormats:formats}],responses).correct,3);
});
test('appointment hint is local and does not infer a decimal, missing AM/PM or different time',()=>{
 const key={answer:'1.30',kind:'fill_blank'};
 assert.ok(answerMatches('1:30',key,formats.get(3)));
 for(const bad of ['1.31','1:03','13:30','1:30 pm','1:3','1:60'])assert.ok(!answerMatches(bad,key,formats.get(3)),bad);
 assert.ok(!answerMatches('1:30',key,formats.get(7)));
 assert.equal(textAnswerFormat({id:'a',label:'Book an appointment at the clinic'},'<p>'+b('a')+'</p>'),'structured');
});
test('pounds currency equivalence requires explicit scoped cost context and keeps amounts, units and precision',()=>{
 const key={answer:'20 pounds',kind:'fill_blank'};
 for(const good of ['£20','£ 20'])assert.ok(answerMatches(good,key,formats.get(4)),good);
 assert.ok(answerMatches('20 pounds',{...key,answer:'£20'},formats.get(4)));
 for(const bad of ['20','20 kg','£21','€20','$20','£20.00','GBP20','20£','20 pound'])assert.ok(!answerMatches(bad,key,formats.get(4)),bad);
 assert.ok(!answerMatches('20 pound',{...key,answer:'£20'},formats.get(4)));
 assert.ok(!answerMatches('£20',key,formats.get(6)));
 const explicitWeight='<p><strong>Costs of treatment</strong></p><p>Weight: '+b('s3')+'</p>';
 const weight=assessmentTextFormats([slots[1]],explicitWeight,undefined,qs).get(4);
 assert.ok(!answerMatches('£20',key,weight));
 const suffixWeight='<p><strong>Costs of treatment</strong></p><p>'+b('s3')+' is the weight</p>';
 assert.ok(!answerMatches('£20',key,assessmentTextFormats([slots[1]],suffixWeight,undefined,qs).get(4)));
});
test('word-number measurement requires matching unit, explicit word/number allowance, and no over-limit extra prose',()=>{
 const key={answer:'24 hours',kind:'fill_blank'};
 assert.ok(answerMatches('twenty-four hours',key,formats.get(5)));
 assert.ok(answerMatches('24 hours',{...key,answer:'twenty-four hours'},formats.get(5)));
 for(const bad of ['twenty-five hours','twenty-four minutes','twenty four hours','twenty-four hour','24','twenty-four','24 hrs','about twenty-four hours','24.0 hours','024 hours','one hundred hours','twenty-four hours notice'])assert.ok(!answerMatches(bad,key,formats.get(5)),bad);
 const restricted=(rule:string,label='')=>assessmentTextFormats([{id:'a',type:'text',numbers:[1],label}],'<p>'+rule+'</p><p>'+b('a')+'</p>').get(1);
 for(const [rule,label] of [['Write ONE WORD ONLY.',''],['Write digits only.',''],['Write ONE WORD AND/OR A NUMBER.','Booking number'],['','']])assert.ok(!answerMatches('twenty-four hours',key,restricted(rule,label)),rule+' '+label);
 const two=restricted('Write NO MORE THAN TWO WORDS AND/OR A NUMBER.');
 assert.ok(answerMatches('twenty four hours',key,two));
 assert.ok(!answerMatches('twenty-four hours',{...key,kind:'multiple_choice_one'},formats.get(5)));
 assert.ok(!answerMatches('twenty-four hours',key,'structured')); // no context
});
