import type {Express} from 'express';
import {createHash, randomUUID} from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';
import {AssessmentError} from './assessment';
import {teacherAccess} from './teacherRoutes';
import {isFullExamTest} from '../src/services/fullExam';

const invalid = (message:string) => new AssessmentError(400,message);
function id(value:unknown) {
  if (typeof value !== 'string' || !/^[\w-]{1,128}$/.test(value)) throw invalid('Invalid test reference.');
  return value;
}
function attemptId(secret:unknown) {
  if(typeof secret!=='string'||!/^[-a-f0-9]{36}$/.test(secret)) throw invalid('Invalid attempt.');
  return createHash('sha256').update(secret).digest('hex');
}
export function registerTeacherExam(app:Express,{caller,backend,grade,apiError}:any) {
  const route=(action:string,run:(req:any)=>Promise<any>)=>app.post('/api/teacher-exam/'+action,async(req,res)=>{
    try {res.set('Cache-Control','no-store').json(await run(req));} catch(e){apiError(res,e);}
  });
  const teacher=async(req:any)=>{
    const c=await caller(req);
    if(!c.isAdmin&&!await teacherAccess(c.db,c.identity))throw new AssessmentError(403,'Teacher access required.');
    return c;
  };
  async function assignment(db:any,key:unknown){
    const ref=db.collection('teacherExams').doc(id(key)), data=(await ref.get()).data();
    if(!data)throw new AssessmentError(404,'This test link is unavailable.');
    return {ref,data};
  }
  async function readReceipt(db:any,attempt:any,chunks:number){
    const receipt=attempt.collection('receipt');
    const refs=Array.from({length:chunks},(_,i)=>receipt.doc(String(i)));
    const parts=await db.getAll(...refs);
    return JSON.parse(gunzipSync(Buffer.concat(parts.map((part:any)=>part.data().bytes))).toString());
  }
  route('create',async req=>{
    const {db,identity}=await teacher(req);
    const {listening,reading,options}=req.body;
    const tests=await db.getAll(db.doc('tests/'+id(listening)),db.doc('tests/'+id(reading)));
    if(!tests.every((t:any,i:number)=>t.exists&&isFullExamTest(t.data(),i===0?'listening':'reading')))throw invalid('Choose two complete published tests.');
    const settings=Object.fromEntries(['dictionary','translation','tabs','fullscreen'].map(k=>{
      if(typeof options?.[k]!=='boolean')throw invalid('Invalid test settings.');
      return [k,options[k]];
    }));
    const ref=db.collection('teacherExams').doc(randomUUID());
    await ref.create({owner:identity.uid,listening,reading,options:settings,title:tests.map((t:any)=>t.data().title).join(' + '),createdAt:Date.now()});
    return {id:ref.id};
  });
  route('list',async req=>{
    const {db,identity}=await teacher(req);
    const snap=await db.collection('teacherExams').where('owner','==',identity.uid).get();
    return {exams:snap.docs.map((d:any)=>({id:d.id,title:d.data().title,createdAt:d.data().createdAt})).sort((a:any,b:any)=>b.createdAt-a.createdAt)};
  });
  route('dashboard',async req=>{
    const {db,identity}=await teacher(req),{ref,data}=await assignment(db,req.body.exam);
    if(data.owner!==identity.uid)throw new AssessmentError(403,'This dashboard belongs to another teacher.');
    const snap=await ref.collection('attempts').get();
    return {options:data.options,attempts:snap.docs.map((doc:any)=>{
      const {name,stage,answered,tabs,fullscreen,updatedAt,scores,durations}=doc.data();
      return {id:doc.id,name,stage,answered,tabs,fullscreen,updatedAt,scores,durations};
    }).sort((a:any,b:any)=>a.name.localeCompare(b.name))};
  });
  route('review',async req=>{
    const {db,identity}=await teacher(req),{ref,data}=await assignment(db,req.body.exam);
    if(data.owner!==identity.uid)throw new AssessmentError(403,'This dashboard belongs to another teacher.');
    const attempt=ref.collection('attempts').doc(id(req.body.attempt));
    const submitted=(await attempt.get()).data();
    if(submitted?.stage!=='results')throw new AssessmentError(404,'Submitted attempt unavailable.');
    const result=await readReceipt(db,attempt,submitted.chunks);
    return {
      durations:submitted.durations||null,
      listening:result.listening.result.rows,
      reading:result.reading.result.rows,
    };
  });
  route('open',async req=>{
    const {data}=await assignment(backend().db,req.body.exam);
    return {title:data.title,listening:data.listening,reading:data.reading,options:data.options};
  });
  route('join',async req=>{
    const {db}=backend(),{ref}=await assignment(db,req.body.exam);
    const name=typeof req.body.name==='string'?req.body.name.trim():'';
    if(typeof name!=='string'||!name||name.length>100)throw invalid('Enter your name (up to 100 characters).');
    const attempt=ref.collection('attempts').doc(attemptId(req.body.secret));
    await db.runTransaction(async(tx:any)=>{
      const existing=(await tx.get(attempt)).data();
      if(existing && existing.name!==name)throw new AssessmentError(409,'This attempt already belongs to another name.');
      if(!existing)tx.create(attempt,{name,stage:'listening',answered:0,tabs:0,fullscreen:0,updatedAt:Date.now(),sequence:0});
    });
    return {ok:true};
  });
  route('progress',async req=>{
    const {db}=backend(),{ref,data}=await assignment(db,req.body.exam);
    const attempt=ref.collection('attempts').doc(attemptId(req.body.secret));
    const {stage,answered,tabs,fullscreen,sequence}=req.body;
    if(!['listening','reading'].includes(stage)||![answered,tabs,fullscreen,sequence].every(n=>Number.isSafeInteger(n)&&n>=0)||answered>40)throw invalid('Invalid progress.');
    await db.runTransaction(async(tx:any)=>{
      const previous=(await tx.get(attempt)).data();
      if(!previous)throw new AssessmentError(404,'Attempt unavailable.');
      if(previous.stage==='results'||previous.sequence>=sequence||(previous.stage==='reading'&&stage==='listening'))return;
      tx.update(attempt,{stage,answered,sequence,tabs:data.options.tabs?Math.max(previous.tabs,tabs):0,fullscreen:data.options.fullscreen?Math.max(previous.fullscreen,fullscreen):0,updatedAt:Date.now()});
    });
    return {ok:true};
  });
  route('finish',async req=>{
    const {db}=backend(),{ref,data}=await assignment(db,req.body.exam);
    const attempt=ref.collection('attempts').doc(attemptId(req.body.secret));
    const existing=(await attempt.get()).data();
    if(!existing)throw new AssessmentError(404,'Attempt unavailable.');
    const inputs={listening:req.body.listening,reading:req.body.reading};
    // Numeric question keys have a stable JSON order for every valid response map.
    const digest=createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
    const durations=req.body.durations;
    if(durations!==undefined&&(!durations||!['listening','reading'].every(skill=>
      Number.isSafeInteger(durations[skill])&&durations[skill]>=0&&durations[skill]<=86400
    )))throw invalid('Invalid test duration.');
    const recordedTime=durations===undefined?{}:{durations:{listening:durations.listening,reading:durations.reading}};
    const receipt=attempt.collection('receipt');
    async function readFinished(previous:any){
      if(previous.digest!==digest)throw new AssessmentError(409,'This attempt has already been submitted with different answers.');
      return readReceipt(db,attempt,previous.chunks);
    }
    if(existing.stage==='results')return readFinished(existing);
    const result=await grade(db,{listening:{testId:data.listening,responses:inputs.listening},reading:{testId:data.reading,responses:inputs.reading}});
    const scores=Object.fromEntries(['listening','reading'].map(skill=>[skill,{correct:result[skill].result.correct,band:result[skill].band}]));
    // Keep the original review available on retry, even after the source test changes.
    // Review transcripts can exceed Firestore's per-document limit.
    const bytes=gzipSync(JSON.stringify(result)),chunkSize=500_000;
    const winner=await db.runTransaction(async(tx:any)=>{
      const previous=(await tx.get(attempt)).data();
      if(previous.stage==='results')return previous;
      const chunks=Math.ceil(bytes.length/chunkSize);
      for(let i=0;i<chunks;i++)tx.create(receipt.doc(String(i)),{bytes:bytes.subarray(i*chunkSize,(i+1)*chunkSize)});
      tx.update(attempt,{stage:'results',answered:40,scores,digest,chunks,...recordedTime,updatedAt:Date.now()});
      return null;
    });
    return winner?readFinished(winner):result;
  });
}
