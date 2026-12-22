import React, {useEffect, useId, useMemo, useState} from 'react';
import {ArrowLeft, BarChart3, Copy, Plus, RefreshCw, Users} from 'lucide-react';
import {auth} from '../firebase';
import {requestJson} from '../services/apiRequest';
import {shareTest} from '../services/shareTest';
import {Modal} from './Modal';
import {formatDuration} from '../services/historyAnalytics';
import type {ScoreRow} from '../services/scoring';
import type {TestMeta} from '../types';
import {Select} from './Select';
import {TeacherTestPicker} from './TeacherTestPicker';
import {parseTeacherExitEvents,type TeacherExitEvent} from '../services/teacherExitEvents';

export interface ExamOptions {dictionary:boolean; translation:boolean; tabs:boolean; fullscreen:boolean}
export interface ExamSummary {id:string; title:string; label?:string; createdAt:number; students?:number; submitted?:number}
interface Score {correct:number; band:number|null}
type Skill = 'listening'|'reading';
type Durations = Record<Skill,number>;
interface AttemptReview {durations:Durations|null;listening:ScoreRow[];reading:ScoreRow[]}
export interface Attempt {
  id:string; name:string; stage:Skill|'results'; answered:number; updatedAt:number;
  durations?:Durations; tabs:number; fullscreen:number; tabEvents?:TeacherExitEvent[]; fullscreenEvents?:TeacherExitEvent[]; scores?:Record<Skill,Score>;
}
interface Dashboard {title?:string; label?:string; createdAt?:number; attempts:Attempt[]; options:ExamOptions}
export interface QuestionStat {number:number; answer:string; correct:number; incorrect:number; blank:number; commonWrong?:string; commonWrongCount?:number}
interface QuestionReport {submitted:number; listening:QuestionStat[]; reading:QuestionStat[]}
type Navigate = (path:string)=>void;

const optionText:Record<keyof ExamOptions,[string,string]>={
  dictionary:['Dictionary','Students can tap a word to see its meaning.'],
  translation:['Translation','Students can translate a selected sentence.'],
  tabs:['Count tab leaves','You see how many times and when each student left the test tab.'],
  fullscreen:['Require full screen','The test stays blurred until a student turns on full screen, and you see each exit and its time. iPhones can\'t use full screen, so they aren\'t blocked.'],
};
const api=<T,>(action:string, body:unknown={})=>requestJson<T>('/api/teacher-exam/'+action, body, ()=>auth.currentUser);
const plainClick=(e:React.MouseEvent)=>e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey;
const linkTo=(href:string,onNavigate:Navigate)=>({href,onClick:(e:React.MouseEvent)=>{if(plainClick(e)){e.preventDefault();onNavigate(href);}}});
const examLink=(id:string)=>'/teacher-tests?'+new URLSearchParams({exam:id});
const dateText=(time?:number)=>time?new Date(time).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
const band=(value:number|null|undefined)=>value==null?'—':value.toFixed(1);

/** Class figures a teacher reads at a glance. Only submitted attempts count toward scores and times. */
export function examMetrics(attempts:Attempt[]) {
  const done=attempts.filter(a=>a.stage==='results'&&a.scores);
  const average=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
  const per=(skill:Skill)=>({
    band:average(done.map(a=>a.scores![skill].band).filter((b):b is number=>b!=null)),
    correct:average(done.map(a=>a.scores![skill].correct)),
    time:average(done.map(a=>a.durations?.[skill]).filter((t):t is number=>typeof t==='number')),
  });
  const overall=(a:Attempt)=>{const l=a.scores?.listening.band,r=a.scores?.reading.band;return l==null||r==null?null:(l+r)/2;};
  const ranked=done.filter(a=>overall(a)!=null).sort((a,b)=>overall(b)!-overall(a)!);
  return {
    joined:attempts.length, submitted:done.length, working:attempts.length-done.length,
    listening:per('listening'), reading:per('reading'),
    best:ranked[0]?{name:ranked[0].name,band:overall(ranked[0])!}:null,
    flagged:attempts.filter(a=>a.tabs>0||a.fullscreen>0).length,
  };
}

export function sortAttempts(attempts:Attempt[], order:'name'|'score'|'progress') {
  const total=(a:Attempt)=>a.scores?a.scores.listening.correct+a.scores.reading.correct:-1;
  const progress=(a:Attempt)=>a.stage==='results'?80:(a.stage==='reading'?40:0)+a.answered;
  return [...attempts].sort((a,b)=>
    (order==='score'?total(b)-total(a):order==='progress'?progress(b)-progress(a):0) || a.name.localeCompare(b.name));
}

export function TeacherExamList({onNavigate}:{onNavigate:Navigate}) {
  const [exams,setExams]=useState<ExamSummary[]|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let alive=true;setError('');
    api<{exams:ExamSummary[]}>('list').then(data=>{if(alive)setExams(data.exams);}).catch(e=>{if(alive)setError(e.message);});
    return ()=>{alive=false;};
  },[retry]);
  return <section className="teacher-exam-list" aria-label="Your teacher tests">
    <div className="teacher-section-head"><h2>Your tests</h2><a className="studio-primary" {...linkTo('/teacher-tests?new=1',onNavigate)}><Plus size={17}/>New test</a></div>
    {error?<p role="alert">{error} <button className="quiet-button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:
      !exams?<p role="status">Loading your tests…</p>:
      !exams.length?<div className="studio-panel teacher-empty"><h3>No tests yet</h3><p>Make your first test: pick a book, choose the rules, and share the link with your class.</p><a className="studio-primary" {...linkTo('/teacher-tests?new=1',onNavigate)}><Plus size={17}/>Make a test</a></div>:
      <ul>{exams.map(exam=><li key={exam.id}><a className="studio-panel teacher-exam-card" {...linkTo(examLink(exam.id),onNavigate)}>
        <strong>{exam.label||exam.title}</strong>
        {exam.label&&<span>{exam.title}</span>}
        <small><time dateTime={new Date(exam.createdAt).toISOString()}>{dateText(exam.createdAt)}</time>
          {exam.students!=null&&<> · {exam.students} {exam.students===1?'student':'students'} · {exam.submitted} submitted</>}</small>
      </a></li>)}</ul>}
  </section>;
}

export function TeacherExamCreate({tests,initial,onNavigate,onNotify}:{tests:TestMeta[];initial:{listening:string;reading:string};onNavigate:Navigate;onNotify:(m:string)=>void}) {
  const [pick,setPick]=useState(initial);
  const [label,setLabel]=useState('');
  const [options,setOptions]=useState<ExamOptions>({dictionary:false,translation:false,tabs:true,fullscreen:false});
  const [creating,setCreating]=useState(false),[error,setError]=useState('');
  const create=async()=>{
    setCreating(true);setError('');
    try{
      const {id}=await api<{id:string}>('create',{...pick,options,...(label.trim()?{label:label.trim()}:{})});
      onNotify('Test created. Share the link with your class.');
      onNavigate(examLink(id));
    }catch(e){setError((e as Error).message);}
    finally{setCreating(false);}
  };
  return <section className="teacher-exam-create" aria-label="New teacher test">
    <a className="quiet-button teacher-back" {...linkTo('/teacher-tests',onNavigate)}><ArrowLeft size={16}/>All tests</a>
    <div className="studio-panel"><h2><span>1</span> Choose the test</h2>
      <p>Tap a test to take its Listening and Reading together, or pick each one on its own.</p>
      <TeacherTestPicker tests={tests} listening={pick.listening} reading={pick.reading} onChange={setPick}/></div>
    <div className="studio-panel"><h2><span>2</span> Name it <small>(optional)</small></h2>
      <label className="studio-field">Class or group<input value={label} maxLength={80} placeholder="e.g. Class 10A, Monday" onChange={e=>setLabel(e.target.value)}/></label></div>
    <div className="studio-panel"><h2><span>3</span> Rules during the test</h2>
      <div className="teacher-rules">{(Object.keys(optionText) as (keyof ExamOptions)[]).map(key=><label key={key}>
        <input type="checkbox" checked={options[key]} onChange={e=>setOptions({...options,[key]:e.target.checked})}/>
        <span><strong>{optionText[key][0]}</strong><small>{optionText[key][1]}</small></span>
      </label>)}</div></div>
    {error&&<p className="studio-callout" role="alert">{error}</p>}
    <button className="studio-primary teacher-create-button" disabled={creating||!pick.listening||!pick.reading} onClick={()=>void create()}>{creating?'Creating…':'Create student link'}</button>
  </section>;
}

function Metric({label,value,note}:{label:string;value:React.ReactNode;note?:React.ReactNode}) {
  return <div className="teacher-metric"><span>{label}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div>;
}

export function ExitHistory({label,count,events}:{label:string;count:number;events?:TeacherExitEvent[]}) {
  const id=useId(), [hovered,setHovered]=useState(false),[focused,setFocused]=useState(false),[pinned,setPinned]=useState(false);
  const visible=hovered||focused||pinned;
  const history=parseTeacherExitEvents(events,count)||[];
  const missing=count-history.length;
  const dismiss=()=>{setHovered(false);setFocused(false);setPinned(false);};
  return <div className="teacher-exit-popover"
    onPointerEnter={e=>{if(e.pointerType==='mouse')setHovered(true);}}
    onPointerLeave={()=>setHovered(false)}
    onFocus={e=>{const trigger=e.currentTarget.querySelector('button');if(trigger&&(e.target as HTMLElement)===trigger&&trigger.matches(':focus-visible'))setFocused(true);}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)){setFocused(false);setPinned(false);}}}
    onKeyDown={e=>{if(e.key==='Escape'&&visible){e.preventDefault();e.stopPropagation();const trigger=e.currentTarget.querySelector('button');if(trigger&&e.target!==trigger)trigger.focus();dismiss();}}}>
    <button type="button" className="teacher-exit-trigger" aria-expanded={visible} aria-controls={id}
      onClick={()=>{if(pinned){dismiss();}else setPinned(true);}}>{label}: {count}</button>
    <div id={id} hidden={!visible} role="region" aria-label={label+' history'} className="teacher-exit-history" tabIndex={visible?0:-1}>
      <strong>{label} · {count}</strong>
      {history.length>0&&<>
        <small>Device-reported times · your local time zone</small>
        <div role="list">{history.map(event=><div role="listitem" key={event.index} className="teacher-exit-row">
          <span>#{event.index} · {event.stage==='listening'?'Listening':'Reading'}</span>
          <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'medium'})}</time>
        </div>)}</div>
      </>}
      {count===0&&<small>No exits recorded.</small>}
      {missing>0&&<small>{history.length?'Timestamps unavailable for '+missing+' earlier or unrecorded '+(missing===1?'exit.':'exits.'):'Timestamps unavailable for this attempt.'}</small>}
    </div>
  </div>;
}

function StudentRows({attempts,options,onReview}:{attempts:Attempt[];options:ExamOptions;onReview:(a:Attempt)=>void}) {
  if(!attempts.length)return <p className="teacher-empty-note">No students have joined yet. Share the link above.</p>;
  return <ul className="teacher-students">{attempts.map(a=>{
    const done=a.stage==='results';
    return <li key={a.id} className={done?'done':''}>
      <div className="teacher-student-name"><strong>{a.name}</strong>
        <span className="teacher-stage">{done?'Submitted':(a.stage==='listening'?'Listening':'Reading')+' · '+a.answered+'/40 answered'}</span></div>
      <div className="teacher-student-scores">{(['listening','reading'] as const).map(skill=>{
        const score=a.scores?.[skill];
        return <span key={skill}><small>{skill==='listening'?'Listening':'Reading'}</small>{score?<>{score.correct}/40{score.band!=null&&' · Band '+band(score.band)}</>:'—'}</span>;
      })}<span><small>Time</small>{done?formatDuration(a.durations&&a.durations.listening+a.durations.reading):'—'}</span></div>
      {(options.tabs&&a.tabs>0||options.fullscreen&&a.fullscreen>0)&&<div className="teacher-student-flags">
        {options.tabs&&a.tabs>0&&<ExitHistory label="Tab leaves" count={a.tabs} events={a.tabEvents}/>}
        {options.fullscreen&&a.fullscreen>0&&<ExitHistory label="Fullscreen exits" count={a.fullscreen} events={a.fullscreenEvents}/>}</div>}
      <div className="teacher-student-foot"><time dateTime={new Date(a.updatedAt).toISOString()}>Updated {new Date(a.updatedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time>
        {done&&<button className="studio-secondary" onClick={()=>onReview(a)}>View answers</button>}</div>
    </li>;
  })}</ul>;
}

function QuestionStats({exam}:{exam:string}) {
  const [report,setReport]=useState<QuestionReport|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const [skill,setSkill]=useState<Skill>('listening'),[order,setOrder]=useState<'number'|'hardest'>('hardest');
  useEffect(()=>{
    let alive=true;setError('');
    api<QuestionReport>('questions',{exam}).then(data=>{if(alive)setReport(data);}).catch(e=>{if(alive)setError(e.message);});
    return ()=>{alive=false;};
  },[exam,retry]);
  const rows=useMemo(()=>{
    const list=[...(report?.[skill]||[])];
    return order==='hardest'?list.sort((a,b)=>a.correct-b.correct||a.number-b.number):list;
  },[report,skill,order]);
  if(error)return <p role="alert">{error} <button className="quiet-button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>;
  if(!report)return <p role="status">Counting answers…</p>;
  if(!report.submitted)return <p className="teacher-empty-note">Question results appear after the first student submits.</p>;
  return <div className="teacher-questions">
    <div className="teacher-toolbar">
      <div className="teacher-segment"><button aria-pressed={skill==='listening'} onClick={()=>setSkill('listening')}>Listening</button><button aria-pressed={skill==='reading'} onClick={()=>setSkill('reading')}>Reading</button></div>
      <label>Order<Select value={order} onChange={e=>setOrder(e.target.value as 'number'|'hardest')}><option value="hardest">Hardest first</option><option value="number">Question number</option></Select></label>
      <button className="quiet-button" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={15}/>Refresh</button>
    </div>
    <p className="teacher-hint">From {report.submitted} submitted {report.submitted===1?'test':'tests'}.</p>
    <ol className="teacher-question-rows">{rows.map(q=>{
      const total=q.correct+q.incorrect+q.blank||1,share=Math.round(q.correct/total*100);
      return <li key={q.number} className={share<50?'hard':''}>
        <strong>Q{q.number}</strong>
        <span className="teacher-bar" aria-hidden><span style={{width:share+'%'}}/></span>
        <span className="teacher-question-count">{q.correct}/{q.correct+q.incorrect+q.blank} right</span>
        <small>Answer: {q.answer||'—'}{q.blank>0&&' · '+q.blank+' left blank'}{q.commonWrong&&<> · Most common wrong answer: “{q.commonWrong}” ({q.commonWrongCount})</>}</small>
      </li>;
    })}</ol>
  </div>;
}

export function TeacherExamDetail({exam,onNavigate,onNotify}:{exam:string;onNavigate:Navigate;onNotify:(m:string)=>void}) {
  const [dashboard,setDashboard]=useState<Dashboard|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  const [view,setView]=useState<'students'|'questions'>('students'),[order,setOrder]=useState<'name'|'score'|'progress'>('name');
  const [reviewAttempt,setReviewAttempt]=useState<Attempt|null>(null);
  useEffect(()=>{
    let alive=true, timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try {
        if(document.visibilityState!=='hidden'){
          const next=await api<Dashboard>('dashboard',{exam});
          if(alive){setDashboard(next);setError('');}
        }
      } catch(e){if(alive)setError((e as Error).message);}
      finally{if(alive)timer=setTimeout(poll,15000);}
    };
    void poll();
    return ()=>{alive=false;clearTimeout(timer);};
  },[exam,refresh]);
  const metrics=useMemo(()=>examMetrics(dashboard?.attempts||[]),[dashboard]);
  const studentLink='/full-exam?'+new URLSearchParams({exam});
  const copy=()=>void shareTest(studentLink,'IELTS full test').then(onNotify).catch(e=>onNotify(e.message));
  const rules=dashboard?(Object.keys(optionText) as (keyof ExamOptions)[]).map(k=>optionText[k][0]+(dashboard.options[k]?' on':' off')):[];
  return <section className="teacher-exam-detail" aria-label="Teacher test results">
    <a className="quiet-button teacher-back" {...linkTo('/teacher-tests',onNavigate)}><ArrowLeft size={16}/>All tests</a>
    <header className="teacher-detail-head">
      <h2>{dashboard?.label||dashboard?.title||'Teacher test'}</h2>
      {dashboard&&<p>{dashboard.label&&<>{dashboard.title} · </>}{dateText(dashboard.createdAt)}</p>}
    </header>
    <div className="studio-panel teacher-share">
      <div><strong>Student link</strong><small>Students open it, type their name and start.</small></div>
      <button className="studio-primary" onClick={copy}><Copy size={16}/>Copy student link</button>
      {dashboard&&<ul className="teacher-rule-chips">{rules.map(r=><li key={r}>{r}</li>)}</ul>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {!dashboard?!error&&<p role="status">Loading results…</p>:<>
      <div className="teacher-metrics">
        <Metric label="Joined" value={metrics.joined} note={metrics.working?metrics.working+' still working':metrics.joined?'All submitted':undefined}/>
        <Metric label="Submitted" value={metrics.submitted}/>
        <Metric label="Listening average" value={band(metrics.listening.band)} note={metrics.listening.correct!=null&&metrics.listening.correct.toFixed(1)+'/40 · '+formatDuration(metrics.listening.time)}/>
        <Metric label="Reading average" value={band(metrics.reading.band)} note={metrics.reading.correct!=null&&metrics.reading.correct.toFixed(1)+'/40 · '+formatDuration(metrics.reading.time)}/>
        {metrics.best&&<Metric label="Top score" value={band(metrics.best.band)} note={metrics.best.name}/>}
        {(dashboard.options.tabs||dashboard.options.fullscreen)&&<Metric label="Left the test" value={metrics.flagged} note={metrics.flagged===1?'student':'students'}/>}
      </div>
      <div className="teacher-toolbar">
        <div className="teacher-segment">
          <button aria-pressed={view==='students'} onClick={()=>setView('students')}><Users size={16}/>Students</button>
          <button aria-pressed={view==='questions'} onClick={()=>setView('questions')}><BarChart3 size={16}/>Questions</button>
        </div>
        {view==='students'&&<label>Sort<Select value={order} onChange={e=>setOrder(e.target.value as typeof order)}><option value="name">Name</option><option value="score">Highest score</option><option value="progress">Progress</option></Select></label>}
        {view==='students'&&<button className="quiet-button" onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={15}/>Refresh progress</button>}
      </div>
      {view==='students'?<StudentRows attempts={sortAttempts(dashboard.attempts,order)} options={dashboard.options} onReview={setReviewAttempt}/>:<QuestionStats exam={exam}/>}
      {reviewAttempt&&<TeacherAttemptReview key={reviewAttempt.id} exam={exam} attempt={reviewAttempt} options={dashboard.options} onClose={()=>setReviewAttempt(null)}/>}
    </>}
  </section>;
}

const statusLabels:Record<ScoreRow['status'],string> = {
  correct:'Correct', incorrect:'Incorrect', blank:'Unanswered', ungraded:'Ungraded',
};

function TeacherAttemptReview({exam,attempt,options,onClose}:{
  exam:string;attempt:Attempt;options:ExamOptions;onClose:()=>void;
}) {
  const [review,setReview]=useState<AttemptReview|null>(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [skill,setSkill]=useState<Skill>('listening');
  const [allAnswers,setAllAnswers]=useState(false);
  useEffect(()=>{
    let alive=true;
    setError('');
    void api<AttemptReview>('review',{exam,attempt:attempt.id}).then(data=>{
      if(alive)setReview(data);
    }).catch(e=>{if(alive)setError(e.message);});
    return()=>{alive=false;};
  },[exam,attempt.id,retry]);

  const rows=review?.[skill].filter(row=>allAnswers||row.status!=='correct');
  return <Modal label="Student answers" className="teacher-attempt-review" onClose={onClose}>
    <div className="studio-modal-heading"><h2>{attempt.name}</h2><button className="quiet-button" onClick={onClose}>Close</button></div>
    {(options.tabs||options.fullscreen)&&<div className="teacher-student-flags teacher-review-flags">
      {options.tabs&&<ExitHistory label="Tab leaves" count={attempt.tabs} events={attempt.tabEvents}/>}
      {options.fullscreen&&<ExitHistory label="Fullscreen exits" count={attempt.fullscreen} events={attempt.fullscreenEvents}/>}
    </div>}
    {error?<p role="alert">{error} <button className="quiet-button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:
      !review?<p role="status">Loading answers…</p>:<>
        <p>Listening time: {formatDuration(review.durations?.listening)} · Reading time: {formatDuration(review.durations?.reading)}</p>
        <div className="studio-actions">
          <button className="studio-secondary" aria-pressed={skill==='listening'} onClick={()=>setSkill('listening')}>Listening</button>
          <button className="studio-secondary" aria-pressed={skill==='reading'} onClick={()=>setSkill('reading')}>Reading</button>
          <label><input type="checkbox" checked={allAnswers} onChange={e=>setAllAnswers(e.target.checked)}/> Show all answers</label>
        </div>
        {rows?.length?<div className="studio-table-wrap"><table className="studio-table">
          <thead><tr><th>Question</th><th>Student answer</th><th>Answer key</th><th>Status</th></tr></thead>
          <tbody>{rows.map(row=><tr key={row.number}>
            <th scope="row">{row.number}</th><td>{row.response||'—'}</td><td>{row.answer||'—'}</td><td>{statusLabels[row.status]}</td>
          </tr>)}</tbody>
        </table></div>:<p>All answers are correct.</p>}
      </>}
  </Modal>;
}
