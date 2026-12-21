import assert from 'node:assert/strict';
import {test} from 'node:test';
import express from 'express';
import {loadAssessment,markAssessment} from '../server/assessment';
import {cam16ListeningOriginalHtmlSha,cam16ListeningPartId,cam16ListeningQuestions,cam16ListeningTestId,planCam16ListeningRestore,questionHtmlDigest} from '../server/cam16ListeningRestore';
import {registerCam16ListeningRestore} from '../server/cam16ListeningRestoreRoute';
import {AnswerControl} from '../src/components/QuestionLayout';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

function fixture(){
 const meta={id:cam16ListeningTestId,status:'published',skill:'listening',title:'Fixture Cambridge 16',updatedAt:17,questions:40,sectionSummaries:['p0','p1','p2','p3'].map((id,index)=>({id,index,questions:10,title:'Part '+(index+1),kinds:index===1?['multiple_choice','summary']:['summary'],coverImage:index===1?'/keep.webp':undefined}))};
 const questions=Array.from({length:10},(_,i)=>({number:i+11,kind:i>=5&&i<=7?'fill_blank':i<5?'multiple_choice_one':'multiple_choice_many',missing:i>=5&&i<=7}));
 const ids=[11,12,13,14,15,19].map((n,i)=>['s'+i,{id:'s'+i,numbers:n===19?[19,20]:[n],type:n===19?'multi':'radio',label:'Untouched',options:[{value:'A',label:'Unchanged'}]}]);
 const part={id:cam16ListeningPartId,testId:meta.id,index:1,questions,slots:Object.fromEntries(ids),audio:'keep.mp3',passageHtml:'Keep original transcript',questionHtml:[
  '<p style="text-align: center;"><strong><span style="font-size: 22px;">Minster Park</span></strong></p>',
  ...[0,1,2,3,4].map(n=>'<p><span data-slot="s'+n+'"></span></p>'),
  '<p style="text-align: justify;"><strong><span style="font-size: 22px;">Food available at serving points in Food Hall</span></strong></p>',
  '<div><div>pupils help to plan menus</div><div>only vegetarian food</div><div>different food every week</div><div>daily change in menu</div></div>',
  '<p>Questions 19 and 20</p><span data-slot="s5"></span>',
  ...[16,17,18].map(n=>'<p>'+n+'. Question text is missing from the saved file.</p>'),
 ].join('\n')};
 const privateDoc={testId:meta.id,transcripts:{p1:'Keep exact private transcript'},keys:Object.fromEntries(questions.map(q=>[String(q.number),{...q,answer:cam16ListeningQuestions.find(x=>x.number===q.number)?.before||'A',explanationHtml:'<p>Keep original explanation</p>',referenceQuote:'Keep original evidence'}]))};
 return {meta,part,privateDoc};
}

test('the exact pinned planner restores three matching controls and no recording or unrelated question/key',async()=>{
 const {meta,part,privateDoc}=fixture(), before=JSON.stringify({meta,part,privateDoc});
 const p=planCam16ListeningRestore(meta,part,privateDoc,cam16ListeningOriginalHtmlSha,17);
 assert.equal(Object.keys(p.sectionWrites).sort().join(','),'questionHtml,questions,slots');
 assert.equal(Object.keys(p.privateWrites).length,9);
 assert.deepEqual(p.metadata.sectionSummaries[1].kinds,['multiple_choice','matching_features']);
 assert.equal(p.metadata.sectionSummaries[1].coverImage,'/keep.webp');
 assert.deepEqual(p.metadata.sectionSummaries.filter(s=>s.id!=='p1'),meta.sectionSummaries.filter(s=>s.id!=='p1'));
 assert.equal(JSON.stringify({meta,part,privateDoc}),before);
 assert.match(p.sectionWrites.questionHtml,/Dartfield House school/);
 assert.doesNotMatch(p.sectionWrites.questionHtml,/Minster Park|Question text is missing/);
 const h=p.sectionWrites.questionHtml;
 assert.ok(h.indexOf('restored16')<h.indexOf('restored17')&&h.indexOf('restored17')<h.indexOf('restored18')&&h.indexOf('restored18')<h.indexOf('Questions 19 and 20'));
 for(const k of Object.keys(part.slots))assert.deepEqual(p.sectionWrites.slots[k],part.slots[k]);
 const mergedKeys=structuredClone(privateDoc.keys);
 for(const [path,value] of Object.entries(p.privateWrites)){const [,n,f]=path.split('.');(mergedKeys[n] as Record<string,unknown>)[f]=value;}
 const restoredPart={...part,...p.sectionWrites};
 const assessment=await loadAssessment({test:async()=>meta,sections:async()=>[restoredPart],keys:async()=>({...privateDoc,keys:mergedKeys})},{testId:meta.id,sectionIds:['p1']},true);
 const scored=markAssessment(assessment,{16:'D',17:'A',18:'B',19:'A'});
 assert.equal(scored.result.total,10);
 assert.equal(scored.result.ungraded,0);
 assert.ok(scored.result.rows.filter(r=>[16,17,18].includes(r.number)).every(r=>r.status==='correct'));
 assert.equal(assessment.transcripts.p1,privateDoc.transcripts.p1);
 assert.ok([16,17,18].every(n=>mergedKeys[n].referenceQuote===privateDoc.keys[n].referenceQuote&&mergedKeys[n].explanationHtml===privateDoc.keys[n].explanationHtml));
 const control=renderToStaticMarkup(React.createElement(AnswerControl,{slot:p.sectionWrites.slots.restored16,part:restoredPart,responses:{},showAnswers:false,disabled:false,onChange:()=>{},onMultiChange:()=>{}} as any));
 assert.match(control,/World Adventures/);
 assert.match(control,/Answer for question 16/);
 assert.doesNotMatch(control,/Answer:/);
});
test('layout digest, revision, key content, controls and section identity fail closed',()=>{
 const {meta,part,privateDoc}=fixture();
 const go=(m=meta,p=part,k=privateDoc,hash=cam16ListeningOriginalHtmlSha,v=17)=>planCam16ListeningRestore(m,p,k,hash,v);
 assert.throws(()=>go(meta,{...part,questionHtml:part.questionHtml+'x'},privateDoc,questionHtmlDigest(part.questionHtml+'x')),/layout changed/);
 assert.throws(()=>go({...meta,updatedAt:18}),/revision changed/);
 assert.throws(()=>go(meta,{...part,id:'p2'}),/layout changed/);
 assert.throws(()=>go(meta,part,{...privateDoc,keys:{...privateDoc.keys,16:{...privateDoc.keys[16],answer:'another answer'}}}),/private key changed/);
 assert.throws(()=>go(meta,{...part,slots:{...part.slots,restored16:{id:'restored16',numbers:[16],type:'select',options:[]}}}),/controls changed/);
});
test('the route requires owner and explicit fixed operations before accessing Firestore',async()=>{
 const app=express();app.use(express.json());
 let dbCalls=0;
 registerCam16ListeningRestore(app,async req=>({isAdmin:req.headers.authorization==='Bearer test-owner',db:{doc:()=>{dbCalls++;throw Error('must not touch Firestore');}} as any}),(res,e)=>res.status((e as any).status||500).json({error:(e as Error).message}));
 const server=app.listen(0,'127.0.0.1');
 try{
  await new Promise<void>(r=>server.once('listening',r));
  const {port}=server.address() as {port:number};
  const send=(body:object,owner=false)=>fetch('http://127.0.0.1:'+port+'/api/admin/listening/cam16-test2-restore',{method:'POST',headers:{'Content-Type':'application/json',...(owner?{Authorization:'Bearer test-owner'}:{})},body:JSON.stringify(body)});
  assert.equal((await send({mode:'check'})).status,403);
  assert.equal((await send({mode:'apply',baselineUpdatedAt:17,confirmed:false},true)).status,400);
  assert.equal((await send({mode:'check',testId:'other'},true)).status,400);
  assert.equal((await send({mode:'apply',baselineUpdatedAt:17,confirmed:true,answer:'X'},true)).status,400);
  assert.equal(dbCalls,0);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
