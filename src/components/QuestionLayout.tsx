import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import {containReadingQuestionTables} from './ReadingQuestionTables';
import {enhanceListeningQuestionLayout,ListeningDiagramDialog,type ListeningImage} from './ListeningQuestionMedia';
import {Select} from "./Select";
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanLayout } from '../services/importer';
import { collapseBlankParagraphs } from '../services/blankParagraphs';
import { EditablePart, TestSlot } from '../types';

// True/False/Not Given and Yes/No/Not Given style lists are easier to tap as chips than to open as a dropdown.
export function isShortChoice(options: { value: string; label: string }[]) {
  return options.length > 1 && options.length <= 4 && options.every(o => o.label.length <= 12);
}

export function AnswerControl({ slot, part, responses, showAnswers, disabled, onChange, onMultiChange }: {
  slot: TestSlot; part: EditablePart; responses: Record<string, string>; showAnswers: boolean; disabled: boolean;
  onChange: (number: number, value: string) => void;
  onMultiChange: (numbers: number[], value: string, checked: boolean) => void;
}) {
 const {ui:tr}=useUiLocale();
  const {ui}=useLocale();
  const n = slot.numbers[0];
  const answer = slot.numbers.map(number => part.questions.find(q => q.number === number)?.answer).filter(Boolean).join(' / ');
  const id = `answer-${part.id}-${slot.id}`;
  const badge = showAnswers && answer ? <span className="answer-tag" style={{ display: 'inline-block' }}>{tr("Answer: ")}{answer.split('||').join(' / ')}</span> : null;
  if (slot.type === 'text' || slot.type === 'select') {
    return <span className="fill-field" data-q-anchor={n}>
      <label htmlFor={id}>{n}{slot.label ? `. ${slot.label}` : ''}</label>{' '}
      {slot.type === 'text' ? <input id={id} className="fill-input" type="text" autoComplete="off" spellCheck={false}
        aria-label={`${ui("Answer for question")} ${n}`} placeholder={tr("Your answer")} disabled={disabled}
        value={responses[n] || ''} onChange={e => onChange(n, e.target.value)} /> :
        isShortChoice(slot.options) ? <span className="choice-chips" role="radiogroup" id={id} aria-label={`${ui("Answer for question")} ${n}`} aria-disabled={disabled || undefined}>
          {slot.options.map(o => <button type="button" key={o.value} role="radio" aria-checked={responses[n] === o.value} disabled={disabled}
            className={responses[n] === o.value ? 'is-chosen' : ''} onClick={() => onChange(n, responses[n] === o.value ? '' : o.value)}>{o.label}</button>)}
        </span> :
        <Select searchable={false} id={id} className="question-select" aria-label={`${ui("Answer for question")} ${n}`} disabled={disabled}
          value={responses[n] || ''} onChange={e => onChange(n, e.target.value)}>
          <option value="">{tr("Choose…")}</option>{slot.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>}{badge}
    </span>;
  }
  const selected = slot.numbers.map(number => responses[number]).filter(Boolean);
  return <fieldset className="question-row" data-q-anchor={slot.numbers.join(',')} disabled={disabled}>
    <legend><span className="q-number">{slot.numbers.join('–')}</span>{slot.label || `Choose ${slot.numbers.length} option(s)`}</legend>
    <div className="options">{slot.options.map(o => <label key={o.value} className="option-row">
      <input type={slot.type === 'multi' ? 'checkbox' : 'radio'} name={id} value={o.value}
        checked={slot.type === 'multi' ? selected.includes(o.value) : responses[n] === o.value}
        onChange={e => slot.type === 'multi' ? onMultiChange(slot.numbers, o.value, e.target.checked) : onChange(n, o.value)} />
      <span className="option-letter">{o.value}</span><span>{o.label}</span>
    </label>)}</div>{badge}
  </fieldset>;
}

// React owns the controls; source HTML supplies only sanitized layout placeholders.
export function QuestionLayout({ html, renderSlot, listeningMedia=false,readingTables=false }: { html: string; renderSlot: (id: string) => React.ReactNode;listeningMedia?:boolean;readingTables?:boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const safeHtml = useMemo(() => collapseBlankParagraphs(cleanLayout(html)), [html]);
  const sourceMarkup=useMemo(()=>({__html:safeHtml}),[safeHtml]);
  const [enlarged,setEnlarged]=useState<ListeningImage|null>(null);
  const [targets, setTargets] = useState<{ id: string; element: HTMLElement }[]>([]);
  useLayoutEffect(() => {
    const element=root.current;
    const pane=element?.closest('.questions-pane');
    const workspace=pane?.closest('.app');
    const loc=element?.ownerDocument.defaultView?.location;
    const adminPreview=loc?.hostname==='admin.ielts.vungocmanhcuong.id.vn'||/^\/admin(?:\/|$)/.test(loc?.pathname||'');
    const inLearnerQuestions=!!workspace&&!adminPreview;
    const audioMode=listeningMedia||(inLearnerQuestions&&workspace!.classList.contains('listening-workspace'));
    const textMode=readingTables||(inLearnerQuestions&&!workspace!.classList.contains('listening-workspace'));
    element?.classList.toggle('listening-question-media',!!audioMode);
    if(audioMode&&element)enhanceListeningQuestionLayout(element);
    if(textMode&&element)containReadingQuestionTables(element);
    setEnlarged(null);
    const placeholders = element?.querySelectorAll<HTMLElement>('[data-slot]');
    setTargets(Array.from<HTMLElement>(placeholders || [])
      .map(element => ({ id: element.dataset.slot!, element })));
  }, [safeHtml,listeningMedia,readingTables]);
  return <><div ref={root} dangerouslySetInnerHTML={sourceMarkup} onClick={event=>{
    if(!event.currentTarget.classList.contains('listening-question-media'))return;
    const trigger=(event.target as Element)?.closest?.<HTMLButtonElement>('button[data-diagram-trigger]');
    if(!trigger||!event.currentTarget.contains(trigger))return;
    const image=trigger.querySelector('img'),src=image?.getAttribute('src');
    if(!src||!image)return;
    trigger.focus({preventScroll:true});
    setEnlarged({src,alt:image.alt||'Question image'});
  }}/>
    {enlarged&&createPortal(<ListeningDiagramDialog image={enlarged} onClose={()=>setEnlarged(null)}/>,document.body)}
    {targets.map(({ id, element }, i) => createPortal(renderSlot(id), element, `${id}-${i}`))}</>;
}

