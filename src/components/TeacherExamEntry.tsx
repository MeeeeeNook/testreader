import {useUiLanguage as useUiLocale} from "../services/i18n";
import {canFullscreen,enterFullscreen,isFullscreen} from '../services/fullscreen';
import React,{useEffect,useRef,useState} from 'react';
import {BookOpen, Headphones, Languages, BookA, EyeOff, Maximize, Check, X} from 'lucide-react';
import {requestJson} from '../services/apiRequest';

interface ExamOptions {dictionary:boolean;translation:boolean;tabs:boolean;fullscreen:boolean}
interface Assignment {listening:string;reading:string;options:ExamOptions}
export interface TeacherExamStart extends Assignment {secret:string;name:string}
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
 const {ui:tr}=useUiLocale();
  const [assignment,setAssignment]=useState<(Assignment&{title:string;label?:string})|null>(null);
  const [retry,setRetry]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [participant,setParticipant]=useState(()=>readParticipant(exam));
  const [skipFullscreen,setSkipFullscreen]=useState(false);
  const nameField=useRef<HTMLInputElement>(null),submitting=useRef(false),alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    let cancelled=false;
    void requestJson<Assignment&{title:string;label?:string}>('/api/teacher-exam/open',{exam},()=>null)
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
      if(assignment.options.fullscreen&&!skipFullscreen&&canFullscreen()&&!isFullscreen()) {
        try {await enterFullscreen();}
        catch {
          setSkipFullscreen(true);
          setError('Your browser blocked full screen. You can start now, and the test will ask you to turn on full screen.');
          return;
        }
      }
      const next=participant||{name,secret:crypto.randomUUID()};
      // Keep the same secret on a retry if the server accepted a join but its response was lost.
      sessionStorage.setItem(keyFor(exam),JSON.stringify(next));
      if(!alive.current)return;
      setParticipant(next);
      await requestJson('/api/teacher-exam/join',{exam,...next},()=>null);
      if(alive.current)onStart({...assignment,secret:next.secret,name:next.name});
    } catch(e) {if(alive.current)setError(e instanceof Error?e.message:'Could not start this test. Please retry.');}
    finally {submitting.current=false;if(alive.current)setBusy(false);}
  }

  const o=assignment?.options;
  const rules=o?[
    {on:o.dictionary,icon:<BookA size={18}/>,text:o.dictionary?'Dictionary is on: tap a word to see its meaning.':'Dictionary is off for this test.'},
    {on:o.translation,icon:<Languages size={18}/>,text:o.translation?'Translation is on.':'Translation is off for this test.'},
    ...(o.tabs?[{on:false,icon:<EyeOff size={18}/>,text:'Your teacher sees when you leave this tab, including the time of each exit. Stay on this page until you submit.'}]:[]),
    ...(o.fullscreen?[{on:false,icon:<Maximize size={18}/>,text:canFullscreen()?'Full screen is required. The test is blurred until you are in full screen, and your teacher sees when you leave it, including the time of each exit.':'Your teacher asks for full screen, but this browser can\'t use it. You can still take the test here.'}]:[]),
  ]:[];
  return <section className="studio-panel full-exam-entry teacher-entry">
    <span className="portal-eyebrow">{assignment?.label?tr("Test from your teacher · ")+assignment.label:tr("Test from your teacher")}</span>
    <h1>{assignment?.title||tr("Assigned full test")}</h1>
    {error&&<p className="studio-callout" role="alert">{error}</p>}
    {!assignment?(error?<button className="studio-secondary" onClick={()=>{setError('');setRetry(n=>n+1);}}>{tr("Retry")}</button>:<p role="status">{tr("Opening your test…")}</p>):<form onSubmit={start}>
      <ol className="teacher-entry-steps">
        <li><Headphones size={20}/><span><strong>{tr("1 · Listening")}</strong><small>{tr("4 parts · 40 questions · 40 minutes")}</small></span></li>
        <li><BookOpen size={20}/><span><strong>{tr("2 · Reading")}</strong><small>{tr("3 passages · 40 questions · 60 minutes")}</small></span></li>
      </ol>
      <ul className="teacher-entry-rules">{rules.map(rule=><li key={rule.text} className={rule.on?'on':''}>{rule.icon}<span>{rule.text}</span></li>)}
        <li>{<Check size={18}/>}<span>{tr("Your answers are saved in this tab. If the page reloads, open the same link and continue.")}</span></li>
        <li>{<X size={18}/>}<span>{tr("Listening can't be reopened once you move on to Reading.")}</span></li>
      </ul>
      {participant?<p className="teacher-entry-name">{tr("Student: ")}<strong>{participant.name}</strong></p>:<label>{tr("Your name ")}<input ref={nameField} name="studentName" autoComplete="name" maxLength={100} required pattern=".*\S.*" autoFocus placeholder={tr("Full name, so your teacher knows it's you")}/></label>}
      <div className="studio-actions">
        <button type="submit" className="studio-primary" disabled={busy}>{busy?tr("Preparing…"):participant?tr("Continue test"):tr("Start test")}</button>
        {participant&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>{sessionStorage.removeItem(keyFor(exam));setParticipant(null);setError('');setSkipFullscreen(false);}}>{tr("Start as a different student")}</button>}
      </div>
      <p className="teacher-entry-tip">{tr("Use headphones. The audio loads fully before the Listening timer starts.")}</p>
    </form>}
  </section>;
}
