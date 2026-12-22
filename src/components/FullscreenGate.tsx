import {useUiLanguage as useUiLocale} from "../services/i18n";
import React,{useEffect,useRef,useState} from 'react';
import {Maximize} from 'lucide-react';
import {canFullscreen,enterFullscreen,isFullscreen,onFullscreenChange} from '../services/fullscreen';

// When a teacher requires full screen, the test stays blurred and can't be used
// until the student is in full screen. Timers keep running underneath.
// Browsers with no page full screen (iPhone Safari) are let through.
// Render it as a direct child of the test session: while locked it blurs and
// disables its sibling elements, so the session's own layout is untouched.
export function FullscreenGate({required}:{required:boolean}){
 const {ui:tr}=useUiLocale();
  const [full,setFull]=useState(()=>isFullscreen());
  const [error,setError]=useState('');
  const card=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!required)return;setFull(isFullscreen());return onFullscreenChange(()=>{setFull(isFullscreen());setError('');});},[required]);
  const locked=required&&!full&&canFullscreen();
  useEffect(()=>{
    const parent=card.current?.parentElement;
    if(!locked||!parent)return;
    const siblings=[...parent.children].filter((el):el is HTMLElement=>el!==card.current&&el instanceof HTMLElement);
    const before=siblings.map(el=>el.inert);
    parent.classList.add('fullscreen-locked');
    siblings.forEach(el=>{el.inert=true;});
    return()=>{parent.classList.remove('fullscreen-locked');siblings.forEach((el,i)=>{el.inert=before[i];});};
  });
  if(!locked)return null;
  return <div ref={card} className="fullscreen-gate-card" role="alertdialog" aria-labelledby="fullscreen-gate-title" aria-describedby="fullscreen-gate-text">
    <Maximize size={30} aria-hidden/>
    <h2 id="fullscreen-gate-title">{tr("Full screen is required")}</h2>
    <p id="fullscreen-gate-text">{tr("Your teacher asks you to take this test in full screen. The timer keeps running, so turn on full screen to continue.")}</p>
    <button type="button" className="studio-primary" autoFocus onClick={()=>void enterFullscreen().catch(()=>setError('Your browser blocked full screen. Try the button again.'))}><Maximize size={18} aria-hidden/>{tr("Go full screen")}</button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
