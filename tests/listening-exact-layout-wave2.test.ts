import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planExactLayoutWave2,exactLayoutWave2Targets} from '../src/services/listeningExactLayoutWave2';
import {reviewSkydiveTest,loadSkydivePacket} from '../src/services/skydiveListeningQa';
import {structuralMapHash as sha} from '../src/services/listeningStructuralMaps';
const s=(id:string)=>'<span data-slot="'+id+'"></span>';
const choices=(labels:string[])=>labels.map((label,i)=>({value:String.fromCharCode(65+i),label}));
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
function fixture(id:string,section:string,rows:{numbers:number[];id:string;kind:string;answers:string[];label:string;options:string[]}[],html:string,transcript='old private transcript'){
 const qs=rows.flatMap(r=>r.numbers.map(number=>({number,kind:r.kind,missing:false})));
 const keys=Object.fromEntries(rows.flatMap(r=>r.numbers.map((number,i)=>[number,{kind:r.kind,answer:r.answers[i],missing:false,explanationHtml:'KEEP'}])));
 const slots=Object.fromEntries(rows.map(r=>[r.id,{id:r.id,numbers:r.numbers,type:r.kind==='fill_blank'?'text':r.kind==='matching_names'?'select':r.kind==='multiple_choice_many'?'multi':'radio',label:r.label,options:choices(r.options)}]));
 return {p:{id:section,testId:id,index:Number(section[1]),title:'Fixture '+section,questionHtml:html,questions:qs,slots,audio:'/keep.mp3',audioStart:0,audioEnd:0},k:{testId:id,keys,transcripts:{[section]:transcript}}};
}
const row=(id:string,n:number,answer:string,kind='fill_blank',label='',options:string[]=[])=>({numbers:[n],id,kind,answers:[answer],label,options});
test('exact relocated Science Faculty correct option B in both copies, preserving other options and key',()=>{
 const ids=['test_7aeb45b3-9819-4715-afac-b6cbebb3bf31','test_3756cb20-89d0-46f5-b5c2-e5fef4ec9e6b'];
 for(let i=0;i<ids.length;i++){
  const id=ids[i],labels=["quick response to students' queries",i?'has a unclear timetable for students':'has an unclear timetable for students','has a comprehensive website'];
  const {p,k}=fixture(id,'p2',[row('s3',24,'B','multiple_choice_one','What did the Professor think about the Science Faculty?',labels)],s('s3'));
  assert.deepEqual(planExactLayoutWave2(id,'p2',p,k),{publicWrites:{'slots.s3.options':choices([labels[0],'is disorganised',labels[2]])},privateWrites:{}});
  assert.throws(()=>planExactLayoutWave2(id,'p2',{...p,slots:{...p.slots,s3:{...p.slots.s3,options:choices([labels[2],labels[1],labels[0]])}}},k),/control changed/);
  assert.throws(()=>planExactLayoutWave2(id,'p2',p,{...k,keys:{24:{...k.keys[24],answer:'C'}}}),/key changed/);
 }
});
test('actual Q24–25 duplicate label replaced only D; group C/E exact and option numbering preserved',()=>{
 const id='test_a415eba3-95f9-4b63-a410-9a7c8ed59b3d',labels=[' A. professors','B. companies',' C. university students','D. local residents','E. local residents'];
 const r={numbers:[24,25],id:'s3',kind:'multiple_choice_many',answers:['C','E'],label:'Which TWO types of interviewees do Greg and Syria choose to do the survey?',options:labels};
 const {p,k}=fixture(id,'p2',[r],s('s3'));const before=structuredClone({p,k});
 assert.deepEqual(planExactLayoutWave2(id,'p2',p,k),{publicWrites:{'slots.s3.options':choices([...labels.slice(0,3),'D. administrative staff',labels[4]])},privateWrites:{}});
 assert.deepEqual({p,k},before);
 assert.throws(()=>planExactLayoutWave2(id,'p2',p,{...k,keys:{...k.keys,25:{...k.keys[25],answer:'D'}}}),/key changed/);
 assert.throws(()=>planExactLayoutWave2(id,'p2',{...p,slots:{...p.slots,s3:{...p.slots.s3,numbers:[25,24]}}},k),/control changed/);
});
test('Surtsey wording and transcript change atomically and only exact spoken error gets replaced',async()=>{
 const id='test_3b10d080-1af3-490a-bed5-096168a82fe2',part='p3';
 const before='In the 1970s, '+s('s4')+' were probably carried to the island.';
 const transcript='<p>Keep. <span>(35) bacteria</span> species declined rapidly to 35 until about the 1970s. Keep.</p>';
 const {p,k}=fixture(id,part,[row('s4',35,'bacteria')],'<p>'+before+'</p>',transcript);
 const m={id,status:'published',skill:'listening',updatedAt:3,sectionSummaries:[{id:part,index:p.index,title:p.title}]};
 const spec={testId:id,revision:3,parts:[{sectionId:part,htmlSha:await sha(p.questionHtml),slotsSha:await sha(canonical(p.slots)),questionsSha:await sha(canonical(p.questions)),keysSha:await sha(canonical({'35':['bacteria',false]})),audio:p.audio,changes:[],layoutWave2:{transcriptSha:await sha(transcript),audioWindow:[0,0] as [number,number]}}]};
 const run=(M:any=m,P:any=p,K:any=k,S:any=spec)=>reviewSkydiveTest(S,M,new Map([[part,P]]),K);
 const result=await run();
 assert.deepEqual(result,{title:id,sections:{p3:{questionHtml:'<p>By about 1970, the number of '+s('s4')+' species had risen to 35.</p>'}},privateWrites:{'transcripts.p3':transcript.replace('declined rapidly','increased rapidly')}});
 assert.equal(k.keys[35].explanationHtml,'KEEP');assert.equal(k.keys[35].answer,'bacteria');
 await assert.rejects(run({...m,updatedAt:4}),/revision changed/);
 await assert.rejects(run(m,{...p,audioStart:3}),/recording window/);
 await assert.rejects(run(m,p,{...k,transcripts:{p3:transcript+'changed'}},spec),/transcript changed/);
 await assert.rejects(run(m,p,k,{...spec,parts:[{...spec.parts[0],questionHtml:'arbitrary markup'}]}),/no other edits/);
 assert.throws(()=>planExactLayoutWave2(id,part,p,{...k,transcripts:{p3:transcript+transcript}}),/unique source text changed/);
 await assert.rejects(loadSkydivePacket(JSON.stringify({version:'listening-exact-layout-wave2-v1',tests:[spec]})),/exact approved local/);
});
test('exact text prompt and phone instruction fixes preserve all response controls',()=>{
 const id='test_7aeb45b3-9819-4715-afac-b6cbebb3bf31',b='Leatherbacks can '+s('s3')+' in the water for several hours due to their size of lungs.';
 const {p,k}=fixture(id,'p3',[row('s3',34,'sleep')],'<p>'+b+'</p>');
 assert.deepEqual(planExactLayoutWave2(id,'p3',p,k),{publicWrites:{questionHtml:'<p>Leatherbacks can dive to great depths and even '+s('s3')+' for long periods of time.</p>'},privateWrites:{}});
 const q2id='test_3756cb20-89d0-46f5-b5c2-e5fef4ec9e6b',f=fixture(q2id,'p0',[row('s1',2,'02079460385||0207 9460 385')],'<p>Complete the form below. Write <strong>ONE WORD ONLY</strong> for each answer.</p>'+s('s1'));
 assert.deepEqual(planExactLayoutWave2(q2id,'p0',f.p,f.k),{publicWrites:{questionHtml:f.p.questionHtml.replace('ONE WORD ONLY','ONE WORD AND/OR A NUMBER')},privateWrites:{}});
});
test('volcano choices preserve letter and unrelated punctuation; cross-markup final note is deterministic',()=>{
 const id='test_cbb70a06-aa73-4efe-9b9b-bff5e5909148',r1=row('s1',22,'A','multiple_choice_one','Why does the man think they should avoid including the pictures of the first volcano in the presentation?',['They are not attractive.','The time is limited.','People have never heard of it.']),r2=row('s2',23,'A','multiple_choice_one','About Mount Fago, a volcano in Mexico or the USA, the man thinks',['they should not use inaccurate information in the presentation.','they should use another example.','it does not matter where the volcano is.']);
 const {p,k}=fixture(id,'p2',[r1,r2],s('s1')+s('s2'));
 assert.deepEqual(planExactLayoutWave2(id,'p2',p,k),{publicWrites:{'slots.s1.options':choices(['They may be upsetting.',...r1.options.slice(1)]),'slots.s2.options':choices(['listing two locations is not very scientific, but neither location has been confirmed.',...r2.options.slice(1)])},privateWrites:{}});
 const f=fixture(id,'p3',[row('s9',40,'new competitors')],'<td>Smaller flocks because of&nbsp;<br>'+s('s9')+' arrival of &nbsp;in recent years</td>');
 assert.deepEqual(planExactLayoutWave2(id,'p3',f.p,f.k),{publicWrites:{questionHtml:'<td>Smaller flocks because of the arrival of '+s('s9')+' in recent years</td>'},privateWrites:{}});
 assert.equal(Object.keys(exactLayoutWave2Targets).length,10);
});
