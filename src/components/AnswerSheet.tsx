import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import React,{useState} from 'react';
import {Flag,Check,ArrowRight} from 'lucide-react';
import {Modal} from './Modal';
import type {EditablePart,ScoreResult} from '../types';
export function AnswerSheet({parts,skill,responses,flags,result,keys,onClose,onJump}:{parts:EditablePart[];skill:'reading'|'listening';responses:Record<string,string>;flags:number[];result:ScoreResult|null;keys:Record<number,any>;onClose:()=>void;onJump:(number:number)=>void}){
 const {ui:tr}=useUiLocale();
 const {ui}=useLocale();
 const [filter,setFilter]=useState('all'),numbers=parts.flatMap(p=>p.questions.map(q=>q.number));
 const answered=numbers.filter(n=>responses[n]?.trim()).length;
 return <Modal className="answer-sheet-dialog" label={tr("Answer sheet")} onClose={onClose}><header className="answer-sheet-header"><div><span className="studio-eyebrow">{result?tr("YOUR ANSWERS"):tr("SESSION OVERVIEW")}</span><h2>{tr("Answer sheet")}</h2><p>{tr("Review your progress across all ")}{parts.length} {skill==='listening'?tr("parts"):tr("passages")}.</p></div><button className="quiet-button" aria-label={tr("Close answer sheet")} onClick={onClose}>×</button></header>
 <div className="answer-sheet-counts"><div><strong>{answered} / {numbers.length}</strong><span>{tr("Answered")}</span></div><div><strong>{numbers.length-answered}</strong><span>{tr("Unanswered")}</span></div><div><strong>{flags.length}</strong><span>{tr("Flagged")}</span></div></div>
 <nav className="answer-sheet-filters" aria-label={tr("Filter answers")}>{['all','unanswered','flagged',...(result?['incorrect']:[])].map(value=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{ui(value[0].toUpperCase()+value.slice(1))}</button>)}</nav>
 <div className="answer-sheet-parts">{parts.map((part,i)=><section key={part.id}><header><h3>{skill==='listening'?tr("Part"):tr("Passage")} {part.position||i+1}{skill==='reading'?' · '+part.title:''}</h3><span>{part.questions.filter(q=>responses[q.number]?.trim()).length} / {part.questions.length}{tr(" answered")}</span></header><div className="answer-sheet-grid">{part.questions.filter(q=>filter==='all'||filter==='unanswered'&&!responses[q.number]?.trim()||filter==='flagged'&&flags.includes(q.number)||filter==='incorrect'&&result?.rows.find(r=>r.number===q.number)?.status==='incorrect').map(q=>{const row=result?.rows.find(r=>r.number===q.number),flagged=flags.includes(q.number),accepted=keys[q.number]?.answer||row?.answer;return <button className={'answer-sheet-cell '+(row?.status||(responses[q.number]?.trim()?'answered':'empty'))} key={q.number} onClick={()=>onJump(q.number)} aria-label={ui("Go to question")+" "+q.number}><span className="answer-cell-number">Q{q.number}{flagged&&<Flag size={12}/ >}{row?.status==='correct'&&<Check size={13}/>}</span><strong>{responses[q.number]?.trim()||tr("Empty")}</strong>{result&&<small>{row?.status==='correct'?tr("Correct"):accepted?tr("Answer: ")+accepted.split('||').join(' / '):tr("Not graded")}</small>}</button>})}</div></section>)}</div>
 <footer><button className="studio-secondary" onClick={onClose}>{tr("Back to ")}{ui(result?'review':'test')} <ArrowRight size={15}/></button></footer></Modal>;
}
