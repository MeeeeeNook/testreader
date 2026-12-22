import {useUiLanguage as useUiLocale} from "../services/i18n";
import {KnownListeningFallback} from './KnownListeningFallback';
import {knownListeningExamNotice,knownListeningNotice,knownListeningPlayback,type KnownListeningBlock} from '../services/knownListeningAudio';
import {TestFormatTabs,BuildSwitch} from './TestFormatTabs';
import React,{useState,useEffect} from 'react';
import {teacherTestsLink} from './TeacherTestsView';
import {TeacherExamEntry,type TeacherExamStart} from './TeacherExamEntry';
import {useTeacherExamProgress} from '../services/useTeacherExamProgress';
import {FullExamSession} from './FullExamSession';
import {FullscreenGate} from './FullscreenGate';
import {exitFullscreen} from '../services/fullscreen';
import {ArrowRight,Headphones,BookOpen,Link as LinkIcon,Clock,CheckCircle2,GraduationCap} from 'lucide-react';
import type {EditableTest,TestMeta,UserProfile,VocabularyItem,AttemptRecord} from '../types';
import {firestoreAdapter} from '../services/firestoreAdapter';
import {auth} from '../firebase';
import {requestJson} from '../services/apiRequest';
import {fullExamLink,fullExamStorageKey,readFullExamDraft,isFullExamTest,type FullExamDraft,type StageSubmission} from '../services/fullExam';
import {createId} from '../services/ids';
import {saveAttempt} from '../services/localHistory.js';
import {shareTest} from '../services/shareTest';
import {cleanLayout} from '../services/importer';
import {QuestionLayout,AnswerControl} from './QuestionLayout';
import {Select} from './Select';
import {TestWorkspace} from './TestWorkspace';
import {ListeningAudio} from './ListeningAudio';
interface Props {catalogLoaded?:boolean;canManageTeacherExams?:boolean;tests:TestMeta[];profile:UserProfile;location:string;onNavigate:(path:string)=>void;onNotify:(message:string)=>void;onSaveVocabulary:(word:Partial<VocabularyItem>)=>Promise<void>;onHistorySaved:()=>void}
type AssignedExam = TeacherExamStart & {exam:string};
export function FullExamView(props:Props){
 const exam=new URL(props.location,'https://ielts.local').searchParams.get('exam');
 const [assignment,setAssignment]=useState<AssignedExam|null>(null);
 if(exam!==null&&assignment?.exam!==exam){
   return <TeacherExamEntry exam={exam} onStart={info=>setAssignment({...info,exam})}/>;
 }
 return <FullExamRunner {...props} assignment={exam!==null?assignment:null} onLeaveAssignment={()=>setAssignment(null)}/>;
}
function FullExamRunner({tests,catalogLoaded=true,profile,location,onNavigate,onNotify,onSaveVocabulary,onHistorySaved,canManageTeacherExams,assignment,onLeaveAssignment}:Props&{assignment:AssignedExam|null;onLeaveAssignment:()=>void}){
 const {ui:tr}=useUiLocale();
 const params=new URL(location,'https://ielts.local').searchParams;
 const [listening,setListening]=useState(params.get('listening')||''),[reading,setReading]=useState(params.get('reading')||'');
 const storage=assignment?sessionStorage:localStorage;
 const scope=assignment?[profile.id,assignment.exam,assignment.secret].join(':'):profile.id;
 const [draft,setDraft]=useState<FullExamDraft|null>(()=>readFullExamDraft(storage,scope));
 const [active,setActive]=useState(false),[definitions,setDefinitions]=useState<{listening:EditableTest;reading:EditableTest}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [blockedAudio,setBlockedAudio]=useState<KnownListeningBlock[]>([]);
 const [review,setReview]=useState<'listening'|'reading'|null>(null);
 const [running,setRunning]=useState(false);
 const progress=useTeacherExamProgress(assignment,active?draft?.stage||null:null);
 const owner=profile.id;
 const persist=(next:FullExamDraft)=>{if((auth.currentUser?.uid||'guest')!==owner)throw Error('Your account changed. Reopen this full test.');storage.setItem(fullExamStorageKey(scope),JSON.stringify(next));setDraft(next)};
 const load=async(next:FullExamDraft)=>{
  setBusy(true);setError('');setBlockedAudio([]);try{
   if((auth.currentUser?.uid||'guest')!==owner)throw Error('Your account changed. Reopen this full test.');
   const [l,r]=await Promise.all([firestoreAdapter.getTestComplete(next.listening),firestoreAdapter.getTestComplete(next.reading)]);
   for(const t of [l,r]){if(t.status!=='published'||t.parts.length!==(t.skill==='listening'?4:3)||t.parts.reduce((n,p)=>n+p.questions.length,0)!==40)throw Error('A selected test is incomplete or unavailable. Choose another test.');if(next.testVersions?.[t.id]&&next.testVersions[t.id]!==t.updatedAt)throw Error('This test was edited since you started. Start a new full test to use the latest questions.');}
   if(l.skill!=='listening'||r.skill!=='reading')throw Error('Choose Listening first and Reading second.');
   if(next.stage==='listening'){const blocked=knownListeningPlayback(l).blocked;if(blocked.length){setBlockedAudio(blocked);throw Error(knownListeningExamNotice(blocked));}}
   const ready={...next,testVersions:{[l.id]:l.updatedAt,[r.id]:r.updatedAt}};persist(ready);setDefinitions({listening:l,reading:r});setActive(true);
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 };
 useEffect(()=>{
  if(assignment?.options.fullscreen&&draft?.stage==='results')exitFullscreen();
 },[assignment,draft?.stage]);
 const startAssigned=()=>{
  if(!assignment)return;
  const saved=readFullExamDraft(storage,scope);
  void load(saved?.listening===assignment.listening&&saved.reading===assignment.reading?saved:{
    version:1,id:createId(),listening:assignment.listening,reading:assignment.reading,stage:'listening'
  });
 };
 useEffect(()=>{startAssigned()},[assignment]);
 const complete=async(submission:StageSubmission)=>{
  if(!draft||!definitions)throw Error('Your full test could not be found.');
  if(assignment)await progress.flush();
  if(draft.stage==='listening'){persist({...draft,listeningAnswers:submission,stage:'reading'});setRunning(false);window.scrollTo({top:0});return;}
  if(!draft.listeningAnswers)throw Error('Complete Listening before Reading.');
  const pending={...draft,readingAnswers:submission};persist(pending);
  const results=assignment?await requestJson('/api/teacher-exam/finish',{
    exam:assignment.exam,secret:assignment.secret,listening:draft.listeningAnswers.responses,reading:submission.responses,
    durations:{listening:draft.listeningAnswers.elapsedSeconds,reading:submission.elapsedSeconds}
  },()=>auth.currentUser):await requestJson<any>('/api/full-exam/submit',{listening:{testId:draft.listening,responses:draft.listeningAnswers.responses},reading:{testId:draft.reading,responses:submission.responses}},()=>auth.currentUser);
  if((auth.currentUser?.uid||'guest')!==owner)throw Error('Your account changed. Sign in again to save these results.');
  // Stable attempt IDs make retrying the final submission safe for history.
  const attemptIds=['listening','reading'].map(skill=>'full_'+draft.id+'_'+skill);
  for(const [i,skill]of (['listening','reading'] as const).entries()){
   const answers=skill==='listening'?draft.listeningAnswers:submission,test=definitions[skill];
   const record:AttemptRecord={id:attemptIds[i],owner,testId:test.id,testTitle:test.title+' · Full test',skill,mode:'exam',createdAt:submission.completedAt,startedAt:answers.startedAt,completedAt:submission.completedAt,elapsedSeconds:answers.elapsedSeconds,responses:answers.responses,result:results[skill].result,band:results[skill].band,fullExamId:draft.id};
   if(owner!=='guest')saveAttempt(localStorage,owner,record);
  }
  persist({...pending,stage:'results',results,attemptIds});setRunning(false);onHistorySaved();window.dispatchEvent(new Event('study-history-change'));window.scrollTo({top:0});
 };
 const [linkedTests,setLinkedTests]=useState<TestMeta[]>([]),[linksLoading,setLinksLoading]=useState(false),[linkError,setLinkError]=useState('');
 const linkListening=params.get('listening'),linkReading=params.get('reading');
 const missingListening=linkListening&&!tests.some(t=>t.id===linkListening)?linkListening:null;
 const missingReading=linkReading&&!tests.some(t=>t.id===linkReading)?linkReading:null;
 useEffect(()=>{
  let alive=true;
  const ids=[...new Set([missingListening,missingReading].filter((id):id is string=>!!id))];
  setLinkError('');
  if(!ids.length){setLinkedTests([]);setLinksLoading(false);return;}
  // App's public catalogue already supplies published metadata for most links.
  // Wait for it before trying the fallback and avoid redundant Firestore reads.
  setLinksLoading(true);
  if(!catalogLoaded)return;
  void Promise.all(ids.map(async id=>{
   const meta=await firestoreAdapter.get('tests',id);
   if(!meta||meta.deletedAt||meta.status!=='published')throw Error('A linked test is unavailable. It may have been removed or unpublished.');
   return {...meta,id} as TestMeta;
  })).then(items=>{if(alive)setLinkedTests(items)}).catch(e=>{if(alive)setLinkError(e instanceof Error?e.message:'Could not load a linked test. Please retry.')}).finally(()=>{if(alive)setLinksLoading(false)});
  return()=>{alive=false};
 },[missingListening,missingReading,catalogLoaded]);
 const bank=[...new Map([...linkedTests,...tests].map(test=>[test.id,test])).values()];
 const listeningTests=bank.filter(t=>isFullExamTest(t,'listening')),readingTests=bank.filter(t=>isFullExamTest(t,'reading'));

 if(active&&draft&&definitions&&draft.stage!=='results')return <FullExamSession><FullscreenGate required={Boolean(assignment?.options.fullscreen)}/>{assignment&&progress.warning&&<div className="teacher-exam-warning studio-callout" role="alert">
   <span>{progress.warning}</span>
   <button className="quiet-button" onClick={progress.dismissWarning}>{tr("Dismiss")}</button>
 </div>}{assignment&&progress.offline&&<div className="teacher-exam-warning studio-callout" role="status">{tr("No connection. Your answers are saved here and will reach your teacher when you are back online.")}</div>}{draft.stage==='reading'&&!running?<section className="full-exam-transition studio-panel"><CheckCircle2 size={35}/><h1>{tr("Listening complete.")}</h1><p>{tr("Your answers are saved. Next: ")}{definitions.reading.title}{tr(". You have 60 minutes for Reading.")}</p><button className="studio-primary" onClick={()=>setRunning(true)}>{tr("Start Reading ")}<ArrowRight size={17}/></button></section>:<TestWorkspace key={draft.id+draft.stage} test={definitions[draft.stage]} sessionId={'full_'+draft.id+'_'+draft.stage} profile={profile} mode="exam" initialDurationMinutes={draft.stage==='listening'?40:60} onSessionActive={setRunning} onHistorySaved={onHistorySaved} onReturnToLibrary={()=>{if(assignment&&!window.confirm("Leave this test? You can resume from the same tab."))return;setActive(false);setRunning(false);if(assignment)onLeaveAssignment()}} onSaveVocabulary={onSaveVocabulary} onNotify={onNotify} teacherOptions={assignment?.options} onAnswered={assignment?progress.onAnswered:undefined} onStageComplete={complete} stageLabel={draft.stage==='listening'?'Finish Listening and continue to Reading?':'Submit Listening and Reading?'}/>}</FullExamSession>;
 if(active&&draft?.stage==='results'&&draft.results&&definitions)return <section className="full-exam-results"><span className="portal-eyebrow">{tr("FULL TEST COMPLETE")}</span><h1>{tr("Two skills. One finished challenge.")}</h1><p>{assignment?tr("Your answers have been sent to your teacher.")+(owner==='guest'?'':tr(" They are also saved to your history.")):owner==='guest'?tr("Your results are available here. Sign in to save future test results to your history."):tr("Your Listening and Reading results are saved to your history.")}</p><div className="full-exam-result-grid">{(['listening','reading'] as const).map(skill=>{const result=draft.results[skill];return <article className="studio-panel" key={skill}><h2>{skill==='listening'?tr("Listening"):tr("Reading")}</h2><strong className="full-exam-band">{result.band==null?'—':result.band.toFixed(1)}</strong><p>{result.result.correct} / {result.result.total}{tr(" correct · estimated band")}</p><button className="studio-secondary" onClick={()=>setReview(review===skill?null:skill)}>{tr("Review ")}{skill}</button></article>})}</div><p>{tr("These are practice estimates for two skills, not an overall four-skill IELTS band.")}</p>{review&&<FullExamReview key={review} test={definitions[review]} answers={(review==='listening'?draft.listeningAnswers:draft.readingAnswers)!.responses} assessment={draft.results[review]}/>}<div className="studio-actions">{!assignment&&<button className="studio-secondary" onClick={()=>{setActive(false);setReview(null)}}>{tr("Create another full test")}</button>}{(!assignment||owner!=='guest')&&<button className="studio-primary" onClick={()=>onNavigate('/history')}>{tr("View history")}</button>}</div></section>;
 if(assignment)return <section className="studio-panel full-exam-transition">{error?<><p role="alert">{error}</p><button className="studio-primary" onClick={startAssigned} disabled={busy}>{tr("Retry loading test")}</button></>:<p role="status">{tr("Preparing your full test…")}</p>}</section>;
 return <div className="full-exam-page"><TestFormatTabs active="build" onNavigate={onNavigate}/><header className="portal-page-heading catalog-heading"><div><h1>{tr("Build a test")}</h1><p>{tr("Listening first, then Reading. You get both scores at the end.")}</p></div></header><BuildSwitch active="build" onNavigate={onNavigate}/><div className="full-exam-builder"><section className="studio-panel"><div className="full-exam-choice"><Headphones size={25}/><div><h2>{tr("01 · Listening")}</h2><p>{tr("4 parts · 40 questions · 40 minutes")}</p></div></div><label>{tr("Choose Listening test")}<Select aria-label={tr("Full exam listening test")} value={listening} onChange={e=>setListening(e.target.value)}><option value="">{tr("Select a full Listening test")}</option>{listeningTests.map(t=><option key={t.id} value={t.id}>{t.title} · {t.folderPath||t.source}</option>)}</Select></label><div className="full-exam-choice"><BookOpen size={25}/><div><h2>{tr("02 · Reading")}</h2><p>{tr("3 passages · 40 questions · 60 minutes")}</p></div></div><label>{tr("Choose Reading test")}<Select aria-label={tr("Full exam reading test")} value={reading} onChange={e=>setReading(e.target.value)}><option value="">{tr("Select a full Reading test")}</option>{readingTests.map(t=><option key={t.id} value={t.id}>{t.title} · {t.folderPath||t.source}</option>)}</Select></label></section><aside className="studio-panel full-exam-summary"><Clock size={28}/><h2>{tr("100 minutes.")}<br/>{tr("One focused session.")}</h2><p>{tr("Each skill has its own timer. Listening cannot be revisited once you continue to Reading. A timer reaching zero submits that skill automatically.")}</p><p>{tr("Audio downloads fully before the Listening timer starts. Your answers are saved on this device.")}</p><button className="studio-primary" disabled={busy||linksLoading||!listeningTests.some(t=>t.id===listening)||!readingTests.some(t=>t.id===reading)} onClick={()=>void load({version:1,id:createId(),listening,reading,stage:'listening'})}>{linksLoading?tr("Loading linked tests…"):busy?tr("Preparing…"):tr("Start full test")}<ArrowRight size={17}/></button><button className="studio-secondary" disabled={!listening||!reading} onClick={()=>void shareTest(fullExamLink(listening,reading),'IELTS Listening + Reading full test').then(onNotify).catch(e=>setError(e.message))}><LinkIcon size={17}/>{tr("Copy test link")}</button></aside></div>{canManageTeacherExams&&<a className="studio-panel teacher-tests-link" href={teacherTestsLink(listening,reading)} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onNavigate(teacherTestsLink(listening,reading));}}}><GraduationCap size={20}/><span><strong>{tr("Give this test to a class")}</strong><small>{tr("Teacher tests has student links and live progress.")}</small></span><ArrowRight size={17}/></a>} {(error||linkError)&&<div className="studio-callout"><p role="alert">{error||linkError}</p><KnownListeningFallback blocked={blockedAudio}/></div>}{draft&&<section className="studio-panel full-exam-resume"><h2>{draft.stage==='results'?tr("Last full test results"):tr("Continue your full test")}</h2><p>{tests.find(t=>t.id===draft.listening)?.title||tr("Listening")} → {tests.find(t=>t.id===draft.reading)?.title||tr("Reading")}</p><button className="studio-secondary" disabled={busy} onClick={()=>void load(draft)}>{draft.stage==='results'?tr("Open results"):tr("Resume ")+draft.stage}</button></section>}</div>;
}
function FullExamReview({test,answers,assessment}:{test:EditableTest;answers:Record<string|number,string>;assessment:any}){
 const {ui:tr}=useUiLocale();
 const [index,setIndex]=useState(0);const part=test.parts[index];
 const audioPlan=knownListeningPlayback(test);
 const reviewed={...part,passageHtml:assessment.transcripts?.[part.id]??part.passageHtml,questions:part.questions.map(q=>({...q,...assessment.keys[q.number]}))};
 const control=(id:string)=>reviewed.slots[id]?<AnswerControl slot={reviewed.slots[id]} part={reviewed} responses={answers} showAnswers disabled onChange={()=>{}} onMultiChange={()=>{}}/>:null;
 return <section className="studio-panel full-exam-review"><h2>{tr("Review ")}{test.title}</h2>{audioPlan.blocked.length>0&&<div className="studio-callout"><p role="status">{knownListeningNotice(audioPlan.blocked)}</p><KnownListeningFallback blocked={audioPlan.blocked}/></div>}{test.skill==='listening'&&audioPlan.parts.length>0&&<ListeningAudio parts={audioPlan.parts} exam={false}/>}<nav className="collection-view-tabs">{test.parts.map((p,i)=><button key={p.id} className={i===index?'active':''} onClick={()=>{setIndex(i)}}>{test.skill==='listening'?tr("Part"):tr("Passage")} {i+1}</button>)}</nav><div className="full-exam-review-columns"><article><h3>{test.skill==='listening'?tr("Transcript"):tr("Passage")}</h3><div dangerouslySetInnerHTML={{__html:cleanLayout(reviewed.passageHtml)}}/></article><article><h3>{tr("Questions & answers")}</h3><QuestionLayout html={part.questionHtml} renderSlot={control} listeningMedia={test.skill==='listening'} readingTables={test.skill==='reading'}/>{Object.values(part.slots).filter(slot=>!part.questionHtml.includes('data-slot="'+slot.id+'"')&&!part.questionHtml.includes("data-slot='"+slot.id+"'")).map(slot=><div key={slot.id}>{control(slot.id)}</div>)}<h3>{tr("Explanations")}</h3>{reviewed.questions.map(q=><div key={q.number}><strong>{q.number}. {assessment.result.rows.find((r:any)=>r.number===q.number)?.status}</strong><div dangerouslySetInnerHTML={{__html:cleanLayout(q.explanationHtml||'')}}/></div>)}</article></div></section>;
}
