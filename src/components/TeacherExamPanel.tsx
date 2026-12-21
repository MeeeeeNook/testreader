import React, {useEffect, useState} from 'react';
import {Copy, GraduationCap} from 'lucide-react';
import {auth} from '../firebase';
import {requestJson} from '../services/apiRequest';
import {shareTest} from '../services/shareTest';
import {Modal} from './Modal';
import {formatDuration} from '../services/historyAnalytics';
import type {ScoreRow} from '../services/scoring';
import {Select} from './Select';

interface ExamOptions {dictionary:boolean; translation:boolean; tabs:boolean; fullscreen:boolean}
interface Exam {id:string; title:string; createdAt:number}
interface Score {correct:number; band:number|null}
type Durations = {listening:number;reading:number};
interface AttemptReview {durations:Durations|null;listening:ScoreRow[];reading:ScoreRow[]}
interface Attempt {
  id:string; name:string; stage:'listening'|'reading'|'results'; answered:number; updatedAt:number;
  durations?:Durations; tabs:number; fullscreen:number; scores?:{listening:Score; reading:Score};
}
interface Dashboard {attempts:Attempt[]; options:ExamOptions}
interface Props {listening:string; reading:string; onNotify:(message:string)=>void; open?:boolean}
const optionLabels:Record<keyof ExamOptions,string>={
  dictionary:'Allow dictionary',translation:'Allow translation',
  tabs:'Record tab leaves',fullscreen:'Record fullscreen exits',
};
const api=<T,>(action:string, body:unknown={})=>requestJson<T>('/api/teacher-exam/'+action, body, ()=>auth.currentUser);

function AttemptResults({attempts,options,onReview}:Dashboard&{onReview:(attempt:Attempt)=>void}) {
  if(!attempts.length)return <p>No students have joined yet.</p>;
  return <div className="studio-table-wrap"><table className="studio-table">
    <thead><tr><th>Student</th><th>Progress</th><th>Listening</th><th>Reading</th>
      {options?.tabs&&<th>Tab leaves</th>}{options?.fullscreen&&<th>Fullscreen exits</th>}<th>Time spent</th><th>Last update</th><th>Review</th></tr></thead>
    <tbody>{attempts.map(a=><tr key={a.id}>
      <th scope="row">{a.name}</th>
      <td>{a.stage==='results'?'Submitted':(a.stage==='listening'?'Listening':'Reading')+' · '+a.answered+'/40 answered'}</td>
      {(['listening','reading'] as const).map(skill=>{
        const score=a.scores?.[skill];
        return <td key={skill}>{score?<>{score.correct}/40{score.band!=null&&' · Band '+score.band.toFixed(1)}</>:'—'}</td>;
      })}
      {options?.tabs&&<td>{a.tabs}</td>}{options?.fullscreen&&<td>{a.fullscreen}</td>}
      <td>{a.stage==='results'?formatDuration(a.durations&&a.durations.listening+a.durations.reading):'—'}</td>
      <td><time dateTime={new Date(a.updatedAt).toISOString()}>{new Date(a.updatedAt).toLocaleString()}</time></td>
      <td>{a.stage==='results'&&<button className="studio-secondary" onClick={()=>onReview(a)}>View answers</button>}</td>
    </tr>)}</tbody>
  </table></div>;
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
  const [skill,setSkill]=useState<'listening'|'reading'>('listening');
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
    {(options.tabs||options.fullscreen)&&<div className="studio-actions">
      {options.tabs&&<span>Tab leaves: {attempt.tabs}</span>}
      {options.fullscreen&&<span>Fullscreen exits: {attempt.fullscreen}</span>}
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

export function TeacherExamPanel({listening,reading,onNotify,open=false}:Props) {
  const [toggled,setExpanded]=useState(false);
  const expanded=open||toggled;
  const [options,setOptions]=useState<ExamOptions>({dictionary:false,translation:false,tabs:false,fullscreen:false});
  const [exams,setExams]=useState<Exam[]>([]), [selected,setSelected]=useState('');
  const [listRevision,setListRevision]=useState(0),[refresh,setRefresh]=useState(0);
  const [creating,setCreating]=useState(false),[creationError,setCreationError]=useState('');
  const [listError,setListError]=useState(''),[dashboardError,setDashboardError]=useState('');
  const [reviewAttempt,setReviewAttempt]=useState<Attempt|null>(null);
  const [dashboard,setDashboard]=useState<Dashboard|null>(null);

  useEffect(()=>{
    if(!expanded)return;
    let alive=true;
    setListError('');
    api<{exams:Exam[]}>('list').then(data=>{
      if(!alive)return;
      setExams(data.exams);
      setSelected(current=>data.exams.some(e=>e.id===current)?current:data.exams[0]?.id||'');
    }).catch(e=>{if(alive)setListError(e.message);});
    return ()=>{alive=false;};
  },[expanded,listRevision]);

  useEffect(()=>{
    if(!expanded||!selected)return;
    let alive=true, timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try {
        if(document.visibilityState!=='hidden'){
          const next=await api<Dashboard>('dashboard',{exam:selected});
          if(alive){setDashboard(next);setDashboardError('');}
        }
      } catch(e){if(alive)setDashboardError((e as Error).message);}
      finally{if(alive)timer=setTimeout(poll,15000);}
    };
    void poll();
    return ()=>{alive=false;clearTimeout(timer);};
  },[expanded,selected,refresh]);

  const select=(id:string)=>{setReviewAttempt(null);setDashboard(null);setDashboardError('');setSelected(id);};
  const create=async()=>{
    setCreating(true);setCreationError('');
    try{
      const {id}=await api<{id:string}>('create',{listening,reading,options});
      select(id);
      setExams(current=>[{id,title:'New full test',createdAt:Date.now()},...current]);
      setListRevision(n=>n+1);
      onNotify('Teacher test link created.');
    }catch(e){setCreationError((e as Error).message);}
    finally{setCreating(false);}
  };
  return <section className="studio-panel" aria-label="Teacher test mode">
    {!open&&<button type="button" className="studio-secondary" aria-expanded={expanded} aria-controls="teacher-exam-controls" onClick={()=>setExpanded(!expanded)}>
      <GraduationCap size={18}/> Teacher test mode
    </button>}
    {expanded&&<div id="teacher-exam-controls">
      <h2>Assign this full test</h2><p>Choose a Listening and a Reading test above. Students enter their name when they open the link.</p>
      <div className="studio-form-grid">{(Object.keys(optionLabels) as (keyof ExamOptions)[]).map(key=><label key={key}>
        <input type="checkbox" checked={options[key]} onChange={e=>setOptions({...options,[key]:e.target.checked})}/> {optionLabels[key]}
      </label>)}</div>
      <div className="studio-actions"><button className="studio-primary" disabled={creating||!listening||!reading} onClick={()=>void create()}>{creating?'Creating…':'Create student link'}</button></div>
      {creationError&&<p role="alert">{creationError}</p>}
      <h2>Teacher dashboard</h2>
      {listError&&<p role="alert">{listError} <button className="quiet-button" onClick={()=>setListRevision(n=>n+1)}>Retry loading tests</button></p>}
      {exams.length>0&&<label className="studio-field">Assigned test<Select value={selected} onChange={e=>select(e.target.value)}>
        {exams.map(e=><option key={e.id} value={e.id}>{e.title} · {new Date(e.createdAt).toLocaleString()}</option>)}
      </Select></label>}
      {selected&&<>
        <div className="studio-actions"><button className="studio-secondary" onClick={()=>void shareTest('/full-exam?'+new URLSearchParams({exam:selected}),'IELTS full test').then(onNotify).catch(e=>onNotify(e.message))}>
          <Copy size={16}/> Copy student link</button><button className="quiet-button" onClick={()=>setRefresh(n=>n+1)}>Refresh progress</button></div>
        {dashboardError&&<p role="alert">{dashboardError}</p>}
        {reviewAttempt&&dashboard&&<TeacherAttemptReview key={selected+reviewAttempt.id} exam={selected} attempt={reviewAttempt} options={dashboard.options} onClose={()=>setReviewAttempt(null)}/>}
        {dashboard?<AttemptResults {...dashboard} onReview={setReviewAttempt}/>:!dashboardError&&<p role="status">Loading progress…</p>}
      </>}
    </div>}
  </section>;
}
