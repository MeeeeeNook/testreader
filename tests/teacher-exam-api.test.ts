import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {test} from 'node:test';
import express from 'express';
import {registerTeacherExam,questionStats} from '../server/teacherExam';
import {AssessmentError} from '../server/assessment';
import {markFullExam} from '../server/fullExam';

function memoryDb(){
  const rows=new Map<string,any>();
  const doc=(path:string)=>({
    id:path.split('/').at(-1),path,
    get:async()=>({id:path.split('/').at(-1),exists:rows.has(path),data:()=>rows.get(path)}),
    create:async(value:any)=>{assert.ok(!rows.has(path)); rows.set(path,value);},
    collection:(name:string)=>collection(path+'/'+name)
  });
  function collection(path:string) {
    const select=async(filter?:(value:any)=>boolean)=>({
      docs:await Promise.all([...rows.keys()].filter(k=>k.startsWith(path+'/')&&!k.slice(path.length+1).includes('/')&&(!filter||filter(rows.get(k)))).map(k=>doc(k).get()))
    });
    return {doc:(key:string)=>doc(path+'/'+key),get:()=>select(),where:(key:string,op:string,value:string)=>({get:()=>select(row=>row[key]===value)})};
  }
  let queue=Promise.resolve();
  return {doc,collection,rows,getAll:(...refs:any[])=>Promise.all(refs.map(r=>r.get())),runTransaction(fn:any){
    const next=queue.then(()=>fn({get:(ref:any)=>ref.get(),create:(ref:any,value:any)=>ref.create(value),update:(ref:any,value:any)=>rows.set(ref.path,{...rows.get(ref.path),...value})}));
    queue=next.catch(()=>{});return next;
  }};
}

test('teacher assignment supports a guest sitting, isolates the dashboard, and preserves the first submitted grade',async(t)=>{
  const db=memoryDb(),app=express();
  db.rows.set('teachers/teacher',{email:'teacher@example.com',active:true});
  const parts:Record<string,any[]>={};
  const keys=Object.fromEntries(Array.from({length:40},(_,i)=>[i+1,{answer:'key'}]));
  for(const [skill,sections] of [['listening',4],['reading',3]] as const){
    db.rows.set('tests/'+skill,{title:skill,skill,status:'published',questions:40,passages:sections});
    parts[skill]=Array.from({length:sections},(_,i)=>{
      const first=Math.floor(i*40/sections),end=Math.floor((i+1)*40/sections);
      const numbers=Array.from({length:end-first},(_,n)=>first+n+1);
      return {id:'part'+i,index:i,slots:Object.fromEntries(numbers.map(n=>[n,{type:'text',numbers:[n]}])),questions:numbers.map(n=>({number:n}))};
    });
  }
  let grades=0;
  app.use(express.json());
  registerTeacherExam(app,{
    backend:()=>({db}),
    caller:async(req:any)=>{
      const uid=req.headers['x-test-user'];
      if(!uid)throw new AssessmentError(401,'Unauthorized');
      return {db,identity:{uid,email:uid+'@example.com',email_verified:true},isAdmin:uid==='owner'};
    },
    grade:async(_db:any,request:any)=>{
      grades++;return markFullExam({test:async id=>db.rows.get('tests/'+id),sections:async id=>parts[id],keys:async()=>({keys})},request);
    },
    apiError:(res:any,e:any)=>res.status(e.status||500).json({error:e.message})
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise<void>(done=>server.close(()=>done())));
  const address=server.address();assert.ok(address&&typeof address==='object');
  const call=async(action:string,body:any,user?:string)=>{
    const res=await fetch('http://127.0.0.1:'+address.port+'/api/teacher-exam/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(user?{'x-test-user':user}:{})},body:JSON.stringify(body)});
    return {status:res.status,body:await res.json()};
  };
  const options={dictionary:true,translation:false,tabs:true,fullscreen:false};
  const config={listening:'listening',reading:'reading',options};
  assert.equal((await call('create',config,'learner')).status,403);
  assert.equal((await call('create',{...config,reading:'listening'},'teacher')).status,400);
  const created=await call('create',config,'teacher');assert.equal(created.status,200);
  const exam=created.body.id,secret=randomUUID(),attempt={exam,secret};
  assert.equal((await call('create',{...config,label:'x'.repeat(81)},'teacher')).status,400);
  const listed=(await call('list',{},'teacher')).body.exams;
  assert.deepEqual([listed[0].id,listed[0].students,listed[0].submitted,'label' in listed[0]],[exam,0,0,false]);
  assert.deepEqual((await call('list',{},'owner')).body.exams,[]);
  assert.equal((await call('dashboard',{exam},'owner')).status,403);
  assert.equal((await call('dashboard',{exam})).status,401);
  assert.deepEqual(Object.keys((await call('open',{exam})).body).sort(),['listening','options','reading','title']);
  assert.equal((await call('join',{...attempt,name:'  '})).status,400);
  assert.equal((await call('join',{...attempt,name:' Mai '})).status,200);
  assert.equal((await call('join',{...attempt,name:'Mai'})).status,200);
  assert.equal((await call('join',{...attempt,name:'Hoa'})).status,409);
  const progress={...attempt,stage:'reading',answered:15,tabs:2,fullscreen:5,sequence:3};
  assert.equal((await call('progress',{...progress,secret:randomUUID()})).status,404);
  const at=Date.now();
  assert.equal((await call('progress',progress)).status,200); // older clients only sent counts
  assert.equal((await call('progress',{...progress,sequence:4,tabEvents:[{index:3,at,stage:'reading'}]})).status,400);
  assert.equal((await call('progress',{...progress,sequence:4,tabEvents:[{index:2,at,stage:'reading'},{index:2,at,stage:'reading'}]})).status,400);
  assert.equal((await call('progress',{...progress,sequence:4,tabEvents:[{index:2,at:-1,stage:'reading'}]})).status,400);
  assert.equal((await call('progress',{...progress,sequence:4,tabEvents:[{index:2,at,stage:'results'}]})).status,400);
  const recorded={index:2,at,stage:'reading'};
  assert.equal((await call('progress',{...progress,sequence:4,tabEvents:[{...recorded,url:'discard this'}],fullscreenEvents:[{index:5,at,stage:'reading'}]})).status,200);
  // Subsequent/retried old-client progress must not erase history or allow timestamp rewriting.
  assert.equal((await call('progress',{...progress,sequence:5,tabs:3,tabEvents:[{index:2,at:at+1,stage:'reading'},{index:3,at:at+2,stage:'reading'}]})).status,200);
  assert.equal((await call('progress',{...progress,sequence:6,tabs:3})).status,200);
  assert.equal((await call('progress',{...progress,sequence:2,answered:1})).status,200);
  assert.equal((await call('progress',{...progress,stage:'listening',sequence:4})).status,200);
  const dashboard=async()=>(await call('dashboard',{exam},'teacher')).body;
  const before=await dashboard();assert.deepEqual(before.options,options);assert.equal(before.attempts.length,1);
  const student=before.attempts[0];assert.equal(student.name,'Mai');assert.equal(student.stage,'reading');assert.equal(student.answered,15);
  assert.equal(student.tabs,3);assert.equal(student.fullscreen,0);
  assert.deepEqual(student.tabEvents,[recorded,{index:3,at:at+2,stage:'reading'}]);
  assert.equal('fullscreenEvents' in student,false);
  const storedAttempt=db.rows.get('teacherExams/'+exam+'/attempts/'+student.id);
  assert.equal('fullscreenEvents' in storedAttempt,false);
  const review={exam,attempt:student.id};
  assert.equal((await call('review',review,'teacher')).status,404);
  const submit={...attempt,listening:{1:'key',2:'wrong'},reading:{1:'key',2:'key'},durations:{listening:40,reading:55}};
  assert.equal((await call('finish',{...submit,durations:{listening:-1,reading:1}})).status,400);
  assert.equal((await call('finish',{...submit,reading:{41:'no'}})).status,400);
  const [first,second]=await Promise.all([call('finish',submit),call('finish',{...submit,reading:{}})]);
  const committed=first.status===200?first:second;
  assert.deepEqual([first.status,second.status].sort(),[200,409]);
  assert.equal(committed.body.listening.result.correct,1);
  const original=first.status===200?submit:{...submit,reading:{}};
  const gradingCalls=grades;
  db.rows.delete('tests/reading');
  const retry=await call('finish',original);assert.equal(retry.status,200);
  assert.deepEqual(retry.body,committed.body);assert.equal(grades,gradingCalls);
  await call('progress',{...progress,sequence:9,tabs:4,tabEvents:[{index:4,at:at+3,stage:'reading'}]});
  const after=(await dashboard()).attempts[0];assert.equal(after.stage,'results');
  assert.deepEqual(after.tabEvents,student.tabEvents);
  const counted=(await call('list',{},'teacher')).body.exams.find((e:any)=>e.id===exam);
  assert.deepEqual([counted.students,counted.submitted],[1,1]);
  assert.equal((await call('questions',{exam},'owner')).status,403);
  const stats=(await call('questions',{exam},'teacher')).body;
  assert.equal(stats.submitted,1);
  assert.deepEqual(stats.listening.find((q:any)=>q.number===2),{number:2,answer:'key',correct:0,incorrect:1,blank:0});
  db.rows.set('tests/reading',{title:'reading',skill:'reading',status:'published',questions:40,passages:3});
  const named=(await call('create',{...config,label:'  Class 10A '},'teacher')).body.id;
  assert.equal((await call('open',{exam:named})).body.label,'Class 10A');
  assert.equal((await call('dashboard',{exam:named},'teacher')).body.label,'Class 10A');
  const tracked=(await call('create',{...config,options:{...options,tabs:false,fullscreen:true}},'teacher')).body.id;
  const guest={exam:tracked,secret:randomUUID()};
  const exited={index:1,at,stage:'listening'};
  await call('join',{...guest,name:'Fullscreen guest'});
  assert.equal((await call('progress',{...guest,stage:'listening',answered:0,tabs:1,fullscreen:1,sequence:1,
    tabEvents:[exited],fullscreenEvents:[exited]})).status,200);
  const onlyFullscreen=(await call('dashboard',{exam:tracked},'teacher')).body.attempts[0];
  assert.equal(onlyFullscreen.tabs,0);
  assert.equal('tabEvents' in onlyFullscreen,false);
  assert.deepEqual(onlyFullscreen.fullscreenEvents,[exited]);
  assert.deepEqual(after.scores.reading,{correct:committed.body.reading.result.correct,band:committed.body.reading.band});
  assert.equal(after.digest,undefined);
  assert.deepEqual(after.durations,submit.durations);
  assert.equal((await call('review',review)).status,401);
  assert.equal((await call('review',review,'owner')).status,403);
  const detail=await call('review',review,'teacher');
  assert.equal(detail.status,200);
  assert.deepEqual(detail.body.durations,submit.durations);
  const wrong=detail.body.listening.find((row:any)=>row.number===2);
  assert.deepEqual([wrong.status,wrong.response,wrong.answer],['incorrect','wrong','key']);
  const attemptPath='teacherExams/'+exam+'/attempts/'+student.id;
  delete db.rows.get(attemptPath).durations;
  const legacy=await call('review',review,'teacher');
  assert.equal(legacy.body.durations,null);
  assert.deepEqual(legacy.body.listening,detail.body.listening);
});

test('question results count right, wrong and blank answers and name a repeated wrong answer',()=>{
  const sheet=(r:string)=>[{number:1,answer:'lake',response:r,status:r==='lake'?'correct':r?'incorrect':'blank'}];
  assert.deepEqual(questionStats([sheet('lake'),sheet('River'),sheet('river '),sheet(''),sheet('sea')]),[
    {number:1,answer:'lake',correct:1,incorrect:3,blank:1,commonWrong:'river',commonWrongCount:2}]);
  assert.deepEqual(questionStats([sheet('sea')])[0].commonWrong,undefined);
});
