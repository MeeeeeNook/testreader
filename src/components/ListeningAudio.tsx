import {useUiLanguage as useUiLocale} from "../services/i18n";
import {KnownListeningFallback} from './KnownListeningFallback';
import {knownListeningNotice,playableKnownListeningParts} from '../services/knownListeningAudio';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Play,Pause,RotateCcw,ChevronLeft,ChevronRight} from 'lucide-react';
import type {EditablePart} from '../types';
import {listeningTracks} from '../services/listening';
import {listeningClipEnd,listeningPartJumps,listeningSeekTime,locateListeningPosition,wholeListeningTimeline} from '../services/listeningTimeline';
export const playbackSpeeds=[.8,.85,.9,.95,1,1.05,1.1,1.15,1.2,1.25];
export const audioTime=(s:number)=>Math.floor(Math.max(0,s)/60)+':'+String(Math.floor(Math.max(0,s)%60)).padStart(2,'0');
const emptySources:Record<string,string>={};
type ListeningAudioProps={parts?:EditablePart[];src?:string;exam:boolean;stopSignal?:number;disabled?:boolean;sources?:Record<string,string>;volume?:number;speedIndex?:number;onSpeedChange?:(index:number)=>void;bufferedOnly?:boolean};
export function ListeningAudio(props:ListeningAudioProps){
 const playback=useMemo(()=>playableKnownListeningParts(props.parts),[props.parts]);
 if(!props.exam&&playback.warning.length)return <AffectedListeningAudio {...props} playback={playback}/>;
 return <ListeningAudioPlayer {...props}/>;
}
function AffectedListeningAudio({playback,...props}:ListeningAudioProps&{playback:ReturnType<typeof playableKnownListeningParts>}){
 const {ui:tr}=useUiLocale();
 const anchor=useRef<HTMLSpanElement>(null);
 const [selected,setSelected]=useState(0);
 // Practice workspace owns question navigation; observe only its existing
 // accessibility state and only when this exact test has known bad audio.
 useLayoutEffect(()=>{
  const tabs=anchor.current?.closest('.app.listening-workspace')?.querySelector('nav.reader-passage-tabs');
  if(!tabs)return;
  const sync=()=>{
   const index=Array.from(tabs.querySelectorAll(':scope > button[aria-pressed]')).findIndex(button=>button.getAttribute('aria-pressed')==='true');
   if(index>=0)setSelected(index);
  };
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(tabs,{attributes:true,subtree:true,attributeFilter:['aria-pressed']});
  return()=>observer.disconnect();
 },[]);
 const selectedPart=props.parts?.[selected];
 const missing=selectedPart&&!selectedPart.audio&&
  playback.warning.find(issue=>issue.position===(selectedPart.position||selected+1));
 return <><span ref={anchor} hidden/>{missing?<div className="studio-callout">
  <p role="status">{knownListeningNotice([missing])}{tr(" You can still review the questions.")}{playback.parts?.some(part=>Boolean(part.audio))?tr(" Choose a different question tab to access its recording."):''}</p>
  <KnownListeningFallback blocked={[missing]}/>
 </div>:<ListeningAudioPlayer {...props}/>}</>;
}
function ListeningAudioPlayer({parts,src,exam,stopSignal=0,disabled=false,sources=emptySources,volume=.8,speedIndex,onSpeedChange,bufferedOnly=false}:ListeningAudioProps){
 const {ui:tr}=useUiLocale();
 const playback=useMemo(()=>playableKnownListeningParts(parts),[parts]);
 const tracks=useMemo(()=>listeningTracks(playback.parts||[{id:'audio',title:'Recording',audio:src,passageHtml:'',questionHtml:'',slots:{},questions:[]}]),[playback.parts,src]);
 const audio=useRef<HTMLAudioElement>(null),resume=useRef(false),pendingSeek=useRef<number|null>(null),advancing=useRef(false),generation=useRef(0);
 const loadedIndex=useRef<number|null>(null),loadedSource=useRef<string|undefined>(undefined),pendingIndex=useRef<number|null>(null),manualEnd=useRef(false);
 const gesture=useRef<{direction:number;scope:number;origin:number;at:number;finished:boolean}|null>(null);
 const pointer=useRef<string>('');
 const [index,setIndex]=useState(0),[playing,setPlaying]=useState(false),[started,setStarted]=useState(false),[complete,setComplete]=useState(false),[error,setError]=useState(''),[current,setCurrent]=useState(0),[durations,setDurations]=useState<Record<string,number>>({}),[speed,setSpeed]=useState(4);
 const track=tracks[index],rate=playbackSpeeds[speedIndex??speed];
 const jumpParts=useMemo(()=>playback.parts?listeningPartJumps(playback.parts,tracks):[],[playback.parts,tracks]);
 const lengths=tracks.map(t=>listeningClipEnd(t,durations[t.src])-t.start);
 const whole=wholeListeningTimeline(lengths,new Set(parts?jumpParts.filter(p=>p.available).map(p=>p.trackIndex):[0]));
 const length=lengths[index]||0,offset=whole?lengths.slice(0,index).reduce((a,b)=>a+b,0):0;
 const total=whole?lengths.reduce((a,b)=>a+b,0):length;
 const position=offset+Math.min(length,Math.max(0,current-(track?.start||0)));
 const partTimingUnverified=jumpParts.some(p=>!p.available);
 const canSeek=!exam&&!disabled&&length>0;
 const source=(url:string)=>sources[url]||(bufferedOnly?undefined:url);
 const changeSpeed=(value:number)=>{setSpeed(value);onSpeedChange?.(value)};
 const graph=useRef<{context:AudioContext;gain:GainNode;source:MediaElementAudioSourceNode}|null>(null);
 const applyVolume=()=>{const el=audio.current;if(!el)return;const level=Math.max(0,Math.min(1,volume));if(graph.current){el.volume=1;graph.current.gain.gain.value=level/.8}else el.volume=Math.min(1,level/.8)};
 useEffect(()=>{applyVolume()},[volume,index]);
 useEffect(()=>()=>{if(graph.current){graph.current.source.disconnect();graph.current.gain.disconnect();void graph.current.context.close();graph.current=null}},[]);
 const enableGain=async()=>{const el=audio.current;if(!el)return;const Context=window.AudioContext||(window as any).webkitAudioContext;if(!graph.current&&Context){const context=new Context();try{const input=context.createMediaElementSource(el),gain=context.createGain();input.connect(gain);gain.connect(context.destination);graph.current={context,source:input,gain}}catch{void context.close()}}applyVolume();if(graph.current?.context.state==='suspended')await graph.current.context.resume()};
 const pause=()=>{generation.current++;resume.current=false;audio.current?.pause();setPlaying(false)};
 useEffect(()=>{pause()},[stopSignal,disabled,exam]);
 useEffect(()=>{const element=audio.current;return()=>{generation.current++;resume.current=false;element?.pause();element?.removeAttribute('src');element?.load()}},[]);
 useEffect(()=>{
  advancing.current=false;setError('');const el=audio.current;
  const target=pendingSeek.current??track?.start??0;
  setCurrent(target);
  if(el&&track&&loadedIndex.current!==null&&loadedSource.current===source(track.src)){
   loadedIndex.current=index;pendingIndex.current=null;pendingSeek.current=null;
   el.currentTime=listeningSeekTime(track,Number.isFinite(el.duration)?el.duration:undefined,target);
   if(resume.current&&el.paused&&!manualEnd.current){resume.current=false;void play()}
  }else{
   loadedIndex.current=null;loadedSource.current=undefined;el?.load();
  }
 },[index,track?.src,sources[track?.src||'']]);
 useEffect(()=>{if(audio.current)audio.current.playbackRate=rate},[rate,index]);
 useEffect(()=>{
  const elements=[...new Set(tracks.map(t=>t.src).filter(Boolean))].map(url=>{const el=document.createElement('audio');el.preload='metadata';el.onloadedmetadata=()=>{if(Number.isFinite(el.duration))setDurations(d=>({...d,[url]:el.duration}))};const urlSource=source(url);if(urlSource)el.src=urlSource;return el});
  return()=>elements.forEach(el=>{el.onloadedmetadata=null;el.removeAttribute('src');el.load()});
 },[tracks,sources]);
 const play=async()=>{if(disabled||!audio.current||!track?.src)return;const request=++generation.current;try{await enableGain();if(request!==generation.current||!audio.current)return;await audio.current.play();if(request===generation.current)setError('')}catch{if(request===generation.current)setError('Audio could not start. Press play to retry.')}};
 const cursor=(at=pendingIndex.current??index)=>pendingSeek.current??(loadedIndex.current===at?audio.current?.currentTime:undefined)??tracks[at]?.start??0;
 const coordinate=()=>{
  const i=pendingIndex.current??index, t=tracks[i];
  const point=cursor(i);
  return whole?lengths.slice(0,i).reduce((a,b)=>a+b,0)+Math.max(0,point-(t?.start||0)):point;
 };
 const moveTo=(nextIndex:number,time:number)=>{
  if(exam||disabled)return;
  const nextTrack=tracks[nextIndex];if(!nextTrack?.src)return;
  const duration=durations[nextTrack.src];
  const target=listeningSeekTime(nextTrack,duration,time),limit=listeningClipEnd(nextTrack,duration);
  manualEnd.current=limit>nextTrack.start&&target>=limit;
  if(!manualEnd.current)setComplete(false);
  if(manualEnd.current)pause();
  if(nextIndex===index&&loadedIndex.current===index&&audio.current){
   audio.current.currentTime=target;pendingIndex.current=null;pendingSeek.current=null;
  }else{
   if(!manualEnd.current&&nextIndex!==index)resume.current=resume.current||playing||!!(audio.current&&!audio.current.paused);
   pendingSeek.current=target;pendingIndex.current=nextIndex;
   if(nextIndex!==index)setIndex(nextIndex);
  }
  setCurrent(target);
 };
 const step=(direction:number,distance:number,origin=coordinate())=>{
  if(!canSeek)return;
  if(!whole){moveTo(index,origin+direction*distance);return}
  const target=locateListeningPosition(tracks,lengths,origin+direction*distance);
  if(target)moveTo(target.index,target.time);
 };
 const jump=(nextIndex:number,time:number)=>{
  gesture.current=null;moveTo(nextIndex,time);
 };
 const next=()=>{
  if(advancing.current||manualEnd.current||pendingIndex.current!==null)return;
  advancing.current=true;gesture.current=null;
  if(index+1<tracks.length){
   resume.current=true;pendingSeek.current=tracks[index+1].start;pendingIndex.current=index+1;setIndex(i=>i+1);
  }else{setComplete(true);pause()}
 };
 const seek=(value:number)=>{
  gesture.current=null;
  if(!canSeek)return;
  if(!whole){moveTo(index,(track?.start||0)+value);return}
  const target=locateListeningPosition(tracks,lengths,value);
  if(target)moveTo(target.index,target.time);
 };
 const buttonSeek=(direction:number,e:React.MouseEvent<HTMLButtonElement>)=>{
  if(!canSeek)return;
  const scope=whole?-1:index, now=performance.now(), g=gesture.current;
  const double=e.detail===2||(e.detail===1&&pointer.current==='touch'&&!!g&&now-g.at<=300);
  if(double&&g&&g.direction===direction&&g.scope===scope&&!g.finished){
   g.finished=true;step(direction,15,g.origin);return;
  }
  if(e.detail===2&&g?.finished)return;
  const origin=coordinate();
  gesture.current=e.detail>0?{direction,scope,origin,at:now,finished:false}:null;
  step(direction,5,origin);
 };
 const doubleSeek=(direction:number)=>{
  if(!canSeek)return;
  const g=gesture.current;
  // Some touch browsers emit two click events but no dblclick. If they do emit it,
  // don't apply the same 15-second gesture a second time.
  if(g&&g.direction===direction&&g.scope===(whole?-1:index)){if(!g.finished){g.finished=true;step(direction,15,g.origin)}}
  gesture.current=null;pointer.current='';
 };
 const keyboardSeek=(e:React.KeyboardEvent<HTMLElement>)=>{
  if(!parts||!canSeek||e.defaultPrevented||e.nativeEvent.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
     (e.key!=='ArrowLeft'&&e.key!=='ArrowRight'))return;
  const target=e.target as HTMLElement;
  if(!e.currentTarget.contains(target)||target.closest('textarea,select,[contenteditable]:not([contenteditable="false"]),[role="combobox"],[role="listbox"]')||
     (target.tagName==='INPUT'&&!target.matches('[data-listening-position]')))return;
  e.preventDefault();
  e.stopPropagation();
  gesture.current=null;
  step(e.key==='ArrowLeft'?-1:1,5);
 };
 const toggle=()=>{
  if(playing){pause();return}
  if((manualEnd.current||complete)&&audio.current&&track&&!exam){manualEnd.current=false;audio.current.currentTime=track.start;setCurrent(track.start)}
  void play();
 };
 const blocked=playback.warning.length>0;
 const warning=blocked?<div className="studio-callout"><p role="status">{knownListeningNotice(playback.warning)}{tr(" You can still review the questions")}{playback.parts?.length?tr(" and play the other parts"):''}.</p><KnownListeningFallback blocked={playback.warning}/></div>:null;
 if(!track?.src)return warning||<p role="alert">{tr("No recording is assigned to ")}{track?.label||tr("this test")}{tr(". Please report this test.")}</p>;
 return <>{warning}<section className={`listening-player compact-audio${parts?' learner-listening-audio':''}`} aria-label={tr("Listening audio player")} onKeyDownCapture={keyboardSeek}>
  <audio ref={audio} crossOrigin="anonymous" src={source(track.src)} preload="auto" playsInline
   onLoadedMetadata={()=>{const el=audio.current;if(!el)return;if(Number.isFinite(el.duration))setDurations(d=>({...d,[track.src]:el.duration}));el.playbackRate=rate;applyVolume();loadedIndex.current=index;loadedSource.current=source(track.src);pendingIndex.current=null;const duration=Number.isFinite(el.duration)?el.duration:undefined;el.currentTime=listeningSeekTime(track,duration,pendingSeek.current??track.start);pendingSeek.current=null;setCurrent(el.currentTime)}}
   onCanPlay={()=>{if(resume.current&&!disabled){resume.current=false;void play()}}}
   onPlay={()=>{advancing.current=false;setPlaying(true);setStarted(true);setComplete(false)}} onPause={()=>setPlaying(false)}
   onTimeUpdate={()=>{const el=audio.current;if(!el||loadedIndex.current!==index||pendingIndex.current!==null)return;setCurrent(el.currentTime);if(track.end&&el.currentTime>=track.end&&!manualEnd.current){el.pause();next()}}}
   onEnded={next} onError={()=>{pause();setError('Recording unavailable. Check your connection, then retry.')}}/>
  <button type="button" className="reader-icon audio-toggle" disabled={disabled||(exam&&started&&(playing||complete)&&!error)} aria-label={playing?tr("Pause recording"):tr("Play recording")} title={exam&&started&&playing?tr("Test mode: continuous playback"):playing?tr("Pause"):tr("Play")} onClick={toggle}>{error?<RotateCcw size={18}/>:playing?<Pause size={18}/>:<Play size={18}/>}</button>
  <span className="audio-part-label" title={track.name}>{track.label}</span>
  <span className="audio-time">{audioTime(position)} / {audioTime(total)}</span>
  {parts&&!exam&&<div className="audio-seek-buttons" aria-label={tr("Seek recording")}>
   <button type="button" className="reader-icon" disabled={!canSeek} aria-label={tr("Back 5 seconds")} title={tr("Back 5 seconds · Double-click for 15")} onPointerDown={e=>{pointer.current=e.pointerType}} onClick={e=>buttonSeek(-1,e)} onDoubleClick={()=>doubleSeek(-1)}><ChevronLeft size={14} aria-hidden="true"/>5s</button>
   <button type="button" className="reader-icon" disabled={!canSeek} aria-label={tr("Forward 5 seconds")} title={tr("Forward 5 seconds · Double-click for 15")} onPointerDown={e=>{pointer.current=e.pointerType}} onClick={e=>buttonSeek(1,e)} onDoubleClick={()=>doubleSeek(1)}>5s<ChevronRight size={14} aria-hidden="true"/></button>
  </div>}
  <div className="audio-timeline"><input aria-label={tr("Recording position")} aria-valuetext={audioTime(position)+' of '+audioTime(total)} {...(parts?{'data-listening-position':''}:{})} type="range" min={0} max={total||1} step={.1} value={Math.min(position,total||1)} disabled={!canSeek} onChange={e=>seek(Number(e.target.value))}/>
   {whole&&lengths.length>1&&<div className="audio-verified-ticks" aria-hidden="true">{lengths.slice(0,-1).map((_,i)=><span key={i} style={{left:(lengths.slice(0,i+1).reduce((a,b)=>a+b,0)/total*100)+'%'}}/>)}</div>}
  </div>
  <label className="audio-speed"><span>{rate.toFixed(2).replace(/0$/,'')}×</span><input aria-label={tr("Playback speed")} aria-valuetext={rate+' times'} type="range" min={0} max={playbackSpeeds.length-1} step={1} value={speedIndex??speed} disabled={exam||disabled} onInput={e=>changeSpeed(Number(e.currentTarget.value))} onChange={e=>changeSpeed(Number(e.target.value))}/></label>
  {!!jumpParts.length&&<div className="audio-part-navigation" aria-label={tr("Listening parts")}>
   {jumpParts.map(p=><button type="button" key={p.id} aria-label={tr("Jump to ")+p.label} aria-current={index===p.trackIndex?'step':undefined} disabled={exam||disabled||!p.available}
    title={p.available?(whole?p.label+' · '+audioTime(lengths.slice(0,p.trackIndex).reduce((a,b)=>a+b,0)):p.label):tr("No verified recording start for this part")}
    onClick={()=>{if(p.available)jump(p.trackIndex,tracks[p.trackIndex].start)}}>{p.label}</button>)}
   {partTimingUnverified&&!exam&&<small>{tr("Parts without separate recordings or verified start times can’t be selected.")}</small>}
  </div>}
  {error&&<p className="audio-error" role="alert">{error}<button onClick={()=>{audio.current?.load();void play()}}>{tr("Retry")}</button></p>}
 </section></>;
}
