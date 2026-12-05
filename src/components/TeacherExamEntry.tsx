import React,{useEffect,useRef,useState} from 'react';
import {requestJson} from '../services/apiRequest';

interface ExamOptions {dictionary:boolean;translation:boolean;tabs:boolean;fullscreen:boolean}
interface Assignment {listening:string;reading:string;options:ExamOptions}
export interface TeacherExamStart extends Assignment {secret:string}
interface EntryProps {exam:string;onStart:(info:TeacherExamStart)=>void}
interface Participant {name:string;secret:string}
const keyFor=(exam:string)=>'ielts:teacher-exam:participant:'+exam;
function readParticipant(exam:string):Participant|null {
  try {
    const item=JSON.parse(sessionStorage.getItem(keyFor(exam))||'null');
    return item?.name&&typeof item.name==='string'&&/^[a-f0-9-]{36}$/.test(item.secret)?item:null;
  } catch {return null;}
}

export function TeacherExamEntry(props:EntryProps) {
  return <EntryForm key={props.exam} {...props}/>;
}

function EntryForm({exam,onStart}:EntryProps) {
  const [assignment,setAssignment]=useState<(Assignment&{title:string})|null>(null);
  const [retry,setRetry]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [participant,setParticipant]=useState(()=>readParticipant(exam));
  const [skipFullscreen,setSkipFullscreen]=useState(false);
  const nameField=useRef<HTMLInputElement>(null),submitting=useRef(false),alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    let cancelled=false;
    void requestJson<Assignment&{title:string}>('/api/teacher-exam/open',{exam},()=>null)
      .then(value=>{if(!cancelled)setAssignment(value);})
      .catch(e=>{if(!cancelled)setError(e.message);});
    return ()=>{cancelled=true;alive.current=false;};
  },[exam,retry]);

  async function start(e:React.FormEvent) {
    e.preventDefault();
    const name=participant?.name||nameField.current?.value.trim();
    if(!name||!assignment||submitting.current)return;
    submitting.current=true;
    setBusy(true);
    setError('');
    try {
      if(assignment.options.fullscreen&&!skipFullscreen&&!document.fullscreenElement) {
        try {await document.documentElement.requestFullscreen();}
        catch {
          setSkipFullscreen(true);
          setError('Full screen is unavailable in this browser. You can still start your test.');
          return;
        }
      }
      const next=participant||{name,secret:crypto.randomUUID()};
      // Keep the same secret on a retry if the server accepted a join but its response was lost.
      sessionStorage.setItem(keyFor(exam),JSON.stringify(next));
      if(!alive.current)return;
      setParticipant(next);
      await requestJson('/api/teacher-exam/join',{exam,...next},()=>null);
      if(alive.current)onStart({...assignment,secret:next.secret});
    } catch(e) {if(alive.current)setError(e instanceof Error?e.message:'Could not start this test. Please retry.');}
    finally {submitting.current=false;if(alive.current)setBusy(false);}
  }

  return <section className="studio-panel full-exam-entry">
    <h1>{assignment?.title||'Assigned full test'}</h1>
    {error&&<p className="studio-callout" role="alert">{error}</p>}
    {!assignment?(error?<button className="studio-secondary" onClick={()=>{setError('');setRetry(n=>n+1);}}>Retry</button>:<p role="status">Opening your test…</p>):<form onSubmit={start}>
      <p>Listening · 40 minutes &nbsp; / &nbsp; Reading · 60 minutes</p>
      {participant?<p>Student: <strong>{participant.name}</strong></p>:<label>Your name <input ref={nameField} name="studentName" autoComplete="name" maxLength={100} required pattern=".*\S.*" autoFocus/></label>}
      <div className="studio-actions">
        <button type="submit" className="studio-primary" disabled={busy}>{busy?'Preparing…':skipFullscreen?'Continue without full screen':participant?'Continue test':'Start test'}</button>
        {participant&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>{sessionStorage.removeItem(keyFor(exam));setParticipant(null);setError('');setSkipFullscreen(false);}}>Start as a different student</button>}
      </div>
    </form>}
  </section>;
}
