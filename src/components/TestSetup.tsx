import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import {KnownListeningFallback} from './KnownListeningFallback';
import {knownListeningExamNotice,knownListeningNotice,knownListeningPlayback} from '../services/knownListeningAudio';
import {testIntroductionPath} from '../services/testUrls.js';
import {returnLabel} from '../services/returnPath.js';
import React from 'react';
import {ShareButton} from './ShareButton';
import {setupLink} from '../services/sessionSettings';
import {TestCover} from './TestCover';
import type {AttemptRecord} from '../types';
import { BookOpen, CheckCircle2, Dumbbell, Play, ShieldCheck, SlidersHorizontal, Timer, X } from 'lucide-react';
import { Select } from './Select';
import { examMinutes } from '../services/sessionSettings';
import type { EditableTest } from '../types';

export function TestSetup({test,mode,minutes,section,onMode,onMinutes,onSection,onStart,onClose,attempts=[],backPath='/practice'}: {
  backPath?:string;
  attempts?:AttemptRecord[];
  test:EditableTest;mode:'practice'|'exam';minutes:number;section:'all'|number;
  onMode:(mode:'practice'|'exam')=>void;onMinutes:(minutes:number)=>void;onSection:(section:'all'|number)=>void;onStart:()=>void;onClose:()=>void;
}) {
 const {ui:tr}=useUiLocale();
  const {ui,vi}=useLocale();
  const selected = section === 'all' ? test : {...test,parts:[test.parts[section]],duration:test.skill==='listening'?10:test.duration};
  const limit = examMinutes(selected);
  const blocked=knownListeningPlayback(selected).blocked;
  const validPart=test.parts.findIndex(p=>!!p.audio&&!knownListeningPlayback({...test,parts:[p]}).blocked.length);
  const examBlocked=mode==='exam'&&blocked.length>0;
  return <article className={`test-setup test-introduction ${mode}`}>
    <nav className="intro-breadcrumb" aria-label={tr("Breadcrumb")}><a href={backPath} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey){e.preventDefault();onClose();}}}>{ui(returnLabel(backPath))}</a><span>/</span><span>{test.skill==='listening'?tr("Listening"):tr("Reading")}</span></nav>
    <div className="intro-overview"><TestCover id={test.id} title={test.title} image={test.coverImage} skill={test.skill}/><div><span className="portal-eyebrow">{vi?`LUYỆN IELTS · ${test.skill==='reading'?'ĐỌC':'NGHE'}`:`IELTS ${test.skill.toUpperCase()} PRACTICE`}</span><h1>{section==='all'?test.title:test.skill==='listening'?test.title+tr(" · Part ")+(section+1):test.parts[section].title}</h1><p className="intro-test-id">{tr("Test ID: ")}<span>{test.id}</span></p><div className="intro-facts"><span>{selected.parts.reduce((n,p)=>n+p.questions.length,0)}{tr(" questions")}</span><span>{limit}{tr(" minutes in test mode")}</span><span>{selected.parts.length} {test.skill==='listening'?(selected.parts.length===1?tr("part"):tr("parts")):(selected.parts.length===1?tr("passage"):tr("passages"))}</span></div><p>{tr("Practise at your own pace or take a timed test. Review your score, answers and explanations after submitting.")}</p><ShareButton path={testIntroductionPath(test,section==='all'?undefined:test.parts[section].id)} title={test.title}/></div></div>
    <div className="setup-body"><h2><SlidersHorizontal size={21}/>{tr(" Choose a mode")}</h2><div className="mode-cards">
      {(['practice','exam'] as const).map(value=><button key={value} className={`mode-card ${mode===value?'selected':''}`} aria-pressed={mode===value} onClick={()=>onMode(value)}><span className="mode-card-title">{value==='practice'?<Dumbbell/>:<Timer/>}{value==='practice'?tr("Practice mode"):tr("Exam mode")}{mode===value&&<CheckCircle2 className="mode-check"/>}</span><span>{value==='practice'?tr("Choose your time limit, pause the clock, replay audio and use the dictionary."):tr("A timed IELTS simulation. The dictionary is disabled and listening audio plays once.")}</span></button>)}
    </div>
    {test.parts.length>1&&<label className="studio-field setup-section">{tr("Test part")}<Select value={section} onChange={e=>onSection(e.target.value==='all'?'all':Number(e.target.value))}><option value="all">{tr("Complete test · ")}{test.parts.length}{tr(" parts")}</option>{test.parts.map((part,i)=><option key={part.id} value={i}>{test.skill==='listening'?tr("Part ")+(i+1):(i+1)+'. '+part.title}</option>)}</Select></label>}
    {mode==='practice'?<div className="practice-options"><h2><SlidersHorizontal size={21}/>{tr(" Practice settings")}</h2><p>{tr("Time limit")}</p><div className="time-choices">{(test.skill==='listening'?[10,20,40,0]:[15,20,60,0]).map(value=><button key={value} className={minutes===value?'selected':''} aria-pressed={minutes===value} onClick={()=>onMinutes(value)}>{value?`${value} ${ui("minutes")}`:tr("Unlimited")}</button>)}</div><div className="setup-info"><BookOpen size={24}/><div><strong>{tr("Practice tools included")}</strong><p>{tr("Look up words, highlight passages and take notes while you practise.")}</p></div></div></div>:<div className="setup-exam-notice"><ShieldCheck/><p>{tr("The timer counts down from ")}<strong>{limit}{tr(" minutes")}</strong>. {test.skill==='listening'?tr("This includes checking time. Audio plays once, and dictionary lookup is disabled until submission."):tr("The test submits automatically when time runs out. Dictionary lookup is disabled until submission.")}</p></div>}
</div>
    {blocked.length>0&&<div className="studio-callout" role="status"><p>{examBlocked?knownListeningExamNotice(blocked):knownListeningNotice(blocked)+tr(" You can still open the questions in Practice mode.")}</p><KnownListeningFallback blocked={blocked}/>{validPart>=0&&<button type="button" className="studio-secondary" onClick={()=>onSection(validPart)}>{tr("Select Part ")}{test.parts[validPart].position||validPart+1}{tr(" with audio")}</button>}</div>}
    <footer><button className="studio-secondary" onClick={onClose}>{tr("Cancel")}</button><button className="studio-primary" disabled={examBlocked} onClick={onStart}><Play size={18}/>{ui(mode==='practice'?"Start practice":"Start exam")}</button></footer>
    <section className="intro-history"><h2>{tr("Your test history")}</h2>{attempts.filter(a=>a.testId===test.id&&(section==='all'||!a.sectionIds?.length||a.sectionIds.includes(test.parts[section].id))).slice(0,5).map(a=><p key={a.id}>{new Date(a.completedAt||a.createdAt).toLocaleString(vi?'vi-VN':undefined)} · {a.mode==='exam'?tr("Test mode"):tr("Practice mode")} · {a.result.correct}/{a.result.total}</p>)}{!attempts.some(a=>a.testId===test.id)&&<p>{tr("Your completed attempts for this test will appear here.")}</p>}</section>
  </article>;
}
