import assert from 'node:assert/strict';
import {test} from 'node:test';
import {planExactLayoutNext,exactLayoutNextTargets} from '../src/services/listeningExactLayoutNext';
import {reviewSkydiveTest,loadSkydivePacket} from '../src/services/skydiveListeningQa';
import {structuralMapHash as sha} from '../src/services/listeningStructuralMaps';
const s=(id:string)=>'<span data-slot="'+id+'"></span>';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const choices=(labels:string[])=>labels.map((label,i)=>({value:String.fromCharCode(65+i),label}));
const n=(number:number,id:string,kind:string,answer:string,label='',options:string[]=[])=>({q:{number,kind,missing:false},s:{id,numbers:[number],type:kind==='fill_blank'?'text':kind==='matching_names'?'select':'radio',label,options:choices(options)},key:{answer,kind,missing:false,explanationHtml:'KEEP OLD EXPLANATION'}});
function part(testId:string,id:string,rows:ReturnType<typeof n>[],html:string){
 return {id,testId,index:Number(id[1]),title:'Fixture '+id,questionHtml:html,questions:rows.map(r=>r.q),slots:Object.fromEntries(rows.map(r=>[r.s.id,r.s])),audio:'/keep.mp3',audioStart:0,audioEnd:0};
}
function kd(testId:string,rows:ReturnType<typeof n>[],sections:string[]){
 return {testId,keys:Object.fromEntries(rows.map(r=>[r.q.number,r.key])),transcripts:Object.fromEntries(sections.map(p=>[p,'exact preserved transcript '+p]))};
}
const cleaning='test_5b84037b-1da3-4b2b-b4f8-c41689736eb6',forecast='test_ee663992-3373-4753-9e0f-69e24b2e5ef4';
test('correct option and radio stem only, preserving distractors, metadata, private answer and unrelated controls',()=>{
 const r=n(6,'s5','multiple_choice_one','B','What will be cleaned most thoroughly every fortnight?',['the children’s room','the garage','the bathroom']);
 const keep=n(7,'s6','multiple_choice_one','A','keep',['one','two','three']),p=part(cleaning,'p0',[r,keep],'<p>'+s('s5')+s('s6')+'</p>'),k=kd(cleaning,[r,keep],['p0']);
 const before=structuredClone({p,k});
 const plan=planExactLayoutNext(cleaning,'p0',p,k);
 assert.deepEqual(plan,{publicWrites:{'slots.s5.label':'What will be cleaned more thoroughly every three months?','slots.s5.options':choices(['the children’s room','the carpet','the bathroom'])},privateWrites:{}});
 assert.deepEqual({p,k},before);
 assert.throws(()=>planExactLayoutNext(cleaning,'p0',{...p,slots:{...p.slots,s5:{...r.s,label:'new question'}}},k),/changed at Q6/);
 assert.throws(()=>planExactLayoutNext(cleaning,'p0',{...p,slots:{...p.slots,s5:{...r.s,options:choices(['the garage','the children’s room','the bathroom'])}}},k),/changed at Q6/);
 assert.throws(()=>planExactLayoutNext(cleaning,'p0',p,{...k,keys:{...k.keys,6:{...r.key,answer:'A'}}}),/changed at Q6/);
 assert.throws(()=>planExactLayoutNext(cleaning,'p0',{...p,questionHtml:p.questionHtml+s('s5')},k),/changed at Q6/);
});
test('matching correction and radio stem only; exact B/D keys unchanged',()=>{
 const r1=n(22,'s1','matching_names','D','Balldown','ABCDEFG'.split('')),r2=n(27,'s6','multiple_choice_one','B','Winchfield and Sarrowood look for information about the company’s',['seek for cheaper suppliers','set up an overseas office','compete with major competitors']);
 const p=part(cleaning,'p2',[r1,r2],s('s1')+s('s6')),k=kd(cleaning,[r1,r2],['p2']);
 assert.deepEqual(planExactLayoutNext(cleaning,'p2',p,k),{publicWrites:{'slots.s1.label':'Drill Down','slots.s6.label':'What factor did Sam overlook for the future growth of the company?'},privateWrites:{}});
});
test('remove fictitious inline blank placeholders and hyphen hint without changing slot order or key',()=>{
 const id='test_ac01ee98-450d-415f-aff9-f17443c0a85c',r=n(27,'s6','fill_blank','questions and discussion||questions - discussion||question - discussion');
 const before='( plus time for 27 …….. and ……… '+s('s6')+' ) <em>(?áp án câu 27 cách nhau là "-")</em>';
 const p=part(id,'p2',[r],'<p>Keep</p><p>'+before+'</p>'),k=kd(id,[r],['p2']);
 assert.deepEqual(planExactLayoutNext(id,'p2',p,k),{publicWrites:{questionHtml:'<p>Keep</p><p>( plus time for '+s('s6')+' )</p>'},privateWrites:{}});
 assert.throws(()=>planExactLayoutNext(id,'p2',{...p,questionHtml:p.questionHtml.replace('plus time','time')},k),/unique source text changed/);
});
test('VOL3 duplicate inline strong number is removed and no markup beyond exact rule is altered',()=>{
 const id='test_0190021d-3e97-4510-9e2b-21d0dbb5f537',r=n(35,'s4','fill_blank','heart and stomach||heart - stomach||heart-stomach');
 const before='higher incidence of <strong>35</strong> ……… problems and ……… &nbsp;problems &nbsp;'+s('s4');
 const p=part(id,'p3',[r],'<li>'+before+'</li><p>Keep</p>'),k=kd(id,[r],['p3']);
 assert.deepEqual(planExactLayoutNext(id,'p3',p,k),{publicWrites:{questionHtml:'<li>higher incidence of '+s('s4')+' problems</li><p>Keep</p>'},privateWrites:{}});
});
test('Q35 malformed prompt completes the contrast without leaking answer',()=>{
 const id='test_4d57ab55-f4c7-4d5b-bbea-6d322a95562a',r=n(35,'s4','fill_blank','fire'),p=part(id,'p3',[r],'<p>Aristotle: Why does the sun cause sneezing while ? '+s('s4')+' </p>'),k=kd(id,[r],['p3']);
 assert.deepEqual(planExactLayoutNext(id,'p3',p,k),{publicWrites:{questionHtml:'<p>Aristotle: Why does the sun cause sneezing while a '+s('s4')+' does not?</p>'},privateWrites:{}});
});
test('forecast wording and key repair must project together, exact answer leaf only and all user metadata preserved',async()=>{
 const rows=[n(26,'s5','fill_blank','2 copies'),n(33,'s2','fill_blank','chocolate'),n(37,'s6','fill_blank','newspaper'),n(40,'s9','fill_blank','parks')];
 const html2='<p>26 Prepare '+s('s5')+' for teacher and other students.</p>';
 const html3='<li>Candy store appeals to people’s sense of '+s('s2')+' to draw in customers</li><li>Very few young people buy '+s('s6')+'</li><li>A good scene for a water purification commercial would be public '+s('s9')+'</li>';
 const p2=part(forecast,'p2',rows.slice(0,1),html2),p3=part(forecast,'p3',rows.slice(1),html3);
 const parts=new Map([['p2',p2],['p3',p3]]),meta={id:forecast,title:'fixture',skill:'listening',status:'published',updatedAt:1,sectionSummaries:[p2,p3].map(({id,index,title})=>({id,index,title}))};
 const k=kd(forecast,rows,['p2','p3']);
 const spec={testId:forecast,revision:1,parts:await Promise.all([p2,p3].map(async p=>({sectionId:p.id,htmlSha:await sha(p.questionHtml),slotsSha:await sha(canonical(p.slots)),questionsSha:await sha(canonical(p.questions)),keysSha:await sha(canonical(Object.fromEntries(p.questions.map(q=>[q.number,[k.keys[q.number].answer,false]])))),audio:p.audio,changes:[],layoutNext:{transcriptSha:await sha(k.transcripts[p.id]),audioWindow:[0,0] as [number,number]}})))};
 const run=(m:any=meta,P:Map<string,any>=parts,K:any=k,S:any=spec)=>reviewSkydiveTest(S,m,P,K);
 const result=await run();
 assert.deepEqual(result,{title:'fixture',sections:{p2:{questionHtml:'<p>26 Prepare '+s('s5')+' of the report.</p>'},p3:{questionHtml:'<li>Candy store uses the smell of '+s('s2')+' to draw in customers</li><li>Very few young people buy a '+s('s6')+'</li><li>A good scene for a water purification commercial would be a national '+s('s9')+'</li>'}},privateWrites:{'keys.40.answer':'park'}});
 assert.equal(k.keys[40].answer,'parks');assert.equal(k.keys[40].explanationHtml,'KEEP OLD EXPLANATION');
 await assert.rejects(run({...meta,updatedAt:2}),/revision changed/);
 await assert.rejects(run(meta,new Map([['p2',p2],['p3',{...p3,audioStart:1}]])),/recording window/);
 await assert.rejects(run(meta,new Map([['p2',p2],['p3',{...p3,questionHtml:html3+s('s9')}]])),/evidence changed/);
 await assert.rejects(run(meta,parts,{...k,transcripts:{...k.transcripts,p3:'new transcript'}}),/transcript changed/);
 await assert.rejects(run(meta,parts,{...k,keys:{...k.keys,40:{...k.keys[40],answer:'park'}}}),/Private answers changed/);
 await assert.rejects(run(meta,parts,k,{...spec,parts:[spec.parts[1]]}),/every target part/);
 await assert.rejects(run(meta,parts,k,{...spec,parts:[spec.parts[0],{...spec.parts[1],questionHtml:'unrelated arbitrary edit'}]}),/no other edits/);
 await assert.rejects(loadSkydivePacket(JSON.stringify({version:'listening-exact-layout-next-v1',tests:[spec]})),/exact approved local/);
 assert.equal(Object.keys(exactLayoutNextTargets).length,6);
});
