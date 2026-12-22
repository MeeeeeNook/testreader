import {useUiLanguage as useUiLocale} from "../services/i18n";
import {downloadCsv,studentDirectory} from '../services/adminTools';
import {HistoryAnalytics} from './HistoryAnalytics';
import {ConfirmActionDialog} from './ConfirmActionDialog';
import {PaginatedTable} from './PaginatedTable';
import {Modal} from './Modal';
import {auth} from '../firebase';
import {requestJson} from '../services/apiRequest';
import React, { useEffect, useRef, useState } from "react";
import type { AttemptRecord, UserProfile } from "../types";
import { mergeAttempts } from "../services/localHistory.js";
import { firestoreAdapter } from "../services/firestoreAdapter";
import { ProgressView } from "./ProgressView";
interface Props {
  learners: UserProfile[];
  onToggleStatus:(uid:string,status:"active"|"suspended")=>Promise<void>;
  onDeleted:(uid:string)=>void;
  studentId?: string;
  attemptId?: string;
  review?: boolean;
  onNavigate: (path: string) => void;
}
export function StudentsView({
  learners, onToggleStatus,onDeleted,
  studentId,
  attemptId,
  review,
  onNavigate,
}: Props) {
 const {ui:tr}=useUiLocale();
  const [search, setSearch] = useState("");
  const [sort,setSort]=useState('newest'),[upcoming,setUpcoming]=useState(false),[confirmStatus,setConfirmStatus]=useState(false);
  const [historySearch,setHistorySearch]=useState(''),[historySkill,setHistorySkill]=useState(''),[historyMode,setHistoryMode]=useState('');


  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [hasMore, setHasMore] = useState(false);
  const cursor = useRef<{createdAt:number;id:string} | undefined>(undefined);
  const active = useRef(studentId);
  active.current = studentId;
  const student = learners.find((l) => l.id === studentId);
  const load = async (reset = false) => {
    if (!studentId) return;
    const uid = studentId;
    setLoading(true);
    setError("");
    try {
      const page = await firestoreAdapter.listStudentAttempts(
        uid,
        reset ? undefined : cursor.current,
      );
      if (active.current !== uid) return;
      setAttempts((previous) =>
        reset
          ? mergeAttempts(
              page.attempts,
              previous.filter((a) => a.id === attemptId),
            )
          : mergeAttempts(previous, page.attempts),
      );
      cursor.current = page.cursor||undefined;
      setHasMore(page.hasMore);
    } catch (e) {
      if (active.current === uid)
        setError(
          e instanceof Error ? e.message : "Could not load student attempts.",
        );
    } finally {
      if (active.current === uid) setLoading(false);
    }
  };
  useEffect(() => {
    setAttempts([]);
    cursor.current = undefined;
    setHasMore(false);
    if (studentId) void load(true);
  }, [studentId]);
  const root = "/admin/students";
  useEffect(() => {
    if (!studentId || !attemptId) return;
    let alive = true;
    void firestoreAdapter
      .getStudentAttempt(studentId, attemptId)
      .then((record) => {
        if (alive && record)
          setAttempts((previous) => [
            ...previous.filter((a) => a.id !== record.id),
            record as AttemptRecord,
          ]);
      })
      .catch((e) => {
        if (alive)
          setError(
            e instanceof Error ? e.message : "Could not load this result.",
          );
      });
    return () => {
      alive = false;
    };
  }, [studentId, attemptId]);

  const [account,setAccount]=useState<any>(null),[accountError,setAccountError]=useState(''),[accountRetry,setAccountRetry]=useState(0),[actionBusy,setActionBusy]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[confirmEmail,setConfirmEmail]=useState(''),[statusFilter,setStatusFilter]=useState('');
  useEffect(()=>{setConfirmStatus(false);setConfirmDelete(false);setConfirmEmail('');setHistorySearch('');setHistorySkill('');setHistoryMode('');},[studentId]);
  useEffect(()=>{setAccount(null);setAccountError('');if(!studentId)return;let alive=true;void requestJson('/api/admin/student-details',{targetUserId:studentId},()=>auth.currentUser).then(data=>{if(alive)setAccount(data)}).catch(e=>{if(alive)setAccountError(e.message)});return()=>{alive=false}},[studentId,accountRetry]);
  const date=(value?:number)=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not recorded';
  const duration=(value?:number)=>Number.isFinite(value)?Math.floor(value!/60)+'m '+Math.floor(value!%60)+'s':'Not recorded';
  const mode=(value:unknown)=>value==='exam'?'Test':value==='practice'?'Practice':'Not recorded';
  const protectedAccount=studentId===auth.currentUser?.uid||student?.email==='manhcuong2006ht@gmail.com';
  const action=async(task:()=>Promise<void>)=>{setActionBusy(true);setAccountError('');try{await task()}catch(e){setAccountError((e as Error).message)}finally{setActionBusy(false)}};
  const shownAttempts=attempts.filter(a=>(!historySkill||a.skill===historySkill)&&(!historyMode||a.mode===historyMode)&&a.testTitle.toLowerCase().includes(historySearch.trim().toLowerCase()));
  const followLink=(e:React.MouseEvent,href:string)=>{if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onNavigate(href)}};
  if(studentId)return <section className="students-page student-admin-detail">
   <button className="text-link" onClick={()=>onNavigate(root)}>{tr("← All students")}</button>
   <header className="studio-page-head"><div><span className="studio-eyebrow">{tr("STUDENT ADMINISTRATION")}</span><h1 className="studio-heading">{student?.name||account?.email||tr("Student account")}</h1><p>{student?.email||account?.email||studentId}</p></div><button className="studio-secondary" disabled={loading} onClick={()=>{void load(true);setAccountRetry(i=>i+1)}}>{tr("Refresh")}</button></header>
   {accountError&&<p role="alert" className="studio-callout">{accountError}</p>}
   <section className="studio-panel"><div className="studio-heading-line"><h2>{tr("Account details")}</h2><span className="studio-tag">{student?.status||tr("Unknown status")}</span></div><dl className="student-detail-grid"><div><dt>{tr("Account created")}</dt><dd>{date(account?.createdAt||student?.createdAt)}</dd></div><div><dt>{tr("Last sign-in")}</dt><dd>{date(account?.lastSignInAt)}</dd></div><div><dt>{tr("Email verified")}</dt><dd>{account?account.emailVerified?tr("Yes"):tr("No"):tr("Loading…")}</dd></div><div><dt>{tr("Sign-in provider")}</dt><dd>{account?.providers?.join(', ')||tr("Loading…")}</dd></div><div><dt>{tr("Target band")}</dt><dd>{student?.target??tr("Not set")}</dd></div><div><dt>{tr("Exam date")}</dt><dd>{student?.examDate||tr("Not set")}</dd></div><div><dt>{tr("Profile updated")}</dt><dd>{date(student?.updatedAt)}</dd></div><div><dt>{tr("Account ID")}</dt><dd>{studentId}</dd></div></dl>
   {!protectedAccount&&<div className="studio-actions"><button disabled={actionBusy} className="studio-secondary" onClick={()=>setConfirmStatus(true)}>{student?.status==='suspended'?tr("Activate account"):tr("Suspend account")}</button><button disabled={actionBusy||!account?.email} className="studio-secondary studio-danger" onClick={()=>{setConfirmEmail('');setConfirmDelete(true)}}>{tr("Delete account")}</button></div>}</section>
   {confirmStatus&&<ConfirmActionDialog title={student?.status==='suspended'?tr("Activate account?"):tr("Suspend account?")} confirmLabel={student?.status==='suspended'?tr("Activate account"):tr("Suspend account")} onCancel={()=>setConfirmStatus(false)} onConfirm={()=>{setConfirmStatus(false);void action(()=>onToggleStatus(studentId,student?.status==='suspended'?'active':'suspended'))}}>{tr("This changes access for ")}{student?.email||account?.email}{tr(". Saved attempts are kept.")}</ConfirmActionDialog>}
   {confirmDelete&&<Modal label={tr("Delete student account")} onClose={()=>{if(!actionBusy)setConfirmDelete(false)}}><h2>{tr("Delete this account permanently?")}</h2><p>{tr("This removes the sign-in account, saved test history and vocabulary. A minimal access block is kept to prevent an old session from recreating the account. This cannot be undone.")}</p><label className="studio-field">{tr("Type ")}{account?.email}{tr(" to confirm")}<input autoComplete="off" value={confirmEmail} onChange={e=>setConfirmEmail(e.target.value)}/></label><div className="studio-actions"><button disabled={actionBusy} onClick={()=>setConfirmDelete(false)} className="studio-secondary">{tr("Cancel")}</button><button className="studio-primary" disabled={actionBusy||confirmEmail!==account?.email} onClick={()=>void action(async()=>{await requestJson('/api/admin/student-delete',{targetUserId:studentId,confirmEmail},()=>auth.currentUser);setConfirmDelete(false);onDeleted(studentId);onNavigate(root)})}>{actionBusy?tr("Deleting…"):tr("Permanently delete")}</button></div>{accountError&&<p role="alert">{accountError}</p>}</Modal>}
   {error&&<p role="alert">{error}<button onClick={()=>void load(true)}>{tr("Retry history")}</button></p>}
   {attemptId?<ProgressView attempts={attempts} profile={student||{id:studentId,email:'',name:'Student',target:7,language:'en',theme:'light',fontSize:18,favorites:[],status:'active'}} selectedAttemptId={attemptId} review={review} readOnly getAttemptPath={id=>root+'/'+encodeURIComponent(studentId)+'/attempts/'+encodeURIComponent(id)} onSelectAttempt={id=>onNavigate(root+'/'+encodeURIComponent(studentId)+'/attempts/'+encodeURIComponent(id))} onBack={()=>onNavigate(root+'/'+encodeURIComponent(studentId))} onOpenProfileModal={()=>{}} onReopenAttempt={a=>onNavigate('/tests/'+encodeURIComponent(a.testId))}/>:<section className="studio-panel"><div className="admin-section-heading"><div><h2>{tr("Synced test history")}</h2><p className="studio-small">{attempts.length}{tr(" sessions loaded")}{hasMore?tr(" · Older sessions available"):''}</p></div><button className="studio-secondary" disabled={!shownAttempts.length} onClick={()=>downloadCsv('student-attempts.csv',[['Test','Skill','Mode','Completed','Correct','Gradable','Band','Time (seconds)'],...shownAttempts.map(a=>[a.testTitle,a.skill,a.mode,date(a.completedAt||a.createdAt),a.result.correct,a.result.gradable,a.band,a.elapsedSeconds])])}>{tr("Export filtered CSV")}</button></div>
   <div className="admin-filters"><label>{tr("Find a session")}<input value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder={tr("Test title")}/></label><label>{tr("Skill")}<select value={historySkill} onChange={e=>setHistorySkill(e.target.value)}><option value="">{tr("All skills")}</option><option value="reading">{tr("Reading")}</option><option value="listening">{tr("Listening")}</option></select></label><label>{tr("Mode")}<select value={historyMode} onChange={e=>setHistoryMode(e.target.value)}><option value="">{tr("All modes")}</option><option value="exam">{tr("Test")}</option><option value="practice">{tr("Practice")}</option></select></label></div>
   <details className="admin-student-analytics"><summary>{tr("Performance insights · ")}{shownAttempts.length}{tr(" matching sessions")}</summary><p className="studio-small">{tr("Based on loaded, filtered sessions only. Load older sessions below for a fuller picture.")}</p><HistoryAnalytics attempts={shownAttempts} getAttemptPath={id=>root+'/'+encodeURIComponent(studentId)+'/attempts/'+encodeURIComponent(id)}/></details>
   <PaginatedTable key={[studentId,historySearch,historySkill,historyMode].join(':')}><thead><tr><th>{tr("Completed")}</th><th>{tr("Test")}</th><th>{tr("Skill")}</th><th>{tr("Mode")}</th><th>{tr("Time spent")}</th><th>{tr("Score")}</th><th>{tr("Band")}</th><th>{tr("Actions")}</th></tr></thead><tbody>{shownAttempts.map(a=><tr key={a.id}><td>{date(a.completedAt||a.createdAt)}</td><td>{a.testTitle}</td><td>{a.skill}</td><td>{mode(a.mode)}</td><td>{duration(a.elapsedSeconds)}</td><td>{a.result.correct}/{a.result.gradable}<small className="studio-small" style={{display:'block'}}>{a.serverVerified?tr("Server verified"):tr("Legacy · not verified")}</small></td><td>{a.band?.toFixed(1)??'—'}</td><td><a className="admin-test-link" href={root+'/'+encodeURIComponent(studentId)+'/attempts/'+encodeURIComponent(a.id)+'?view=review'} target="_blank" rel="noopener noreferrer">{tr("Review answers ↗")}</a></td></tr>)}</tbody></PaginatedTable>{loading&&<p role="status">{tr("Loading history…")}</p>}{hasMore&&<button disabled={loading} className="studio-secondary" onClick={()=>void load()}>{tr("Load older sessions")}</button>}<p className="studio-small">{tr("Only sessions saved to this account are shown.")}</p></section>}
  </section>;
  const visible=studentDirectory(learners,search,statusFilter,sort,upcoming);
  const live=learners.filter(l=>!l.deletedAt);
  return <section className="students-page">
    <header className="studio-page-head"><div><span className="studio-eyebrow">{tr("PEOPLE & PROGRESS")}</span><h1 className="studio-heading">{tr("Students")}</h1><p className="studio-lead">{tr("Find a learner, review progress and manage account access.")}</p></div><button className="studio-secondary" disabled={!visible.length} onClick={()=>downloadCsv('students.csv',[['Name','Email','Status','Target band','Exam date','Created'],...visible.map(l=>[l.name,l.email,l.status,l.target,l.examDate,date(l.createdAt)])])}>{tr("Export filtered CSV")}</button></header>
    <div className="admin-metrics"><div><span>{tr("Total students")}</span><strong>{live.length}</strong><small>{tr("Registered accounts")}</small></div><div><span>{tr("Active")}</span><strong>{live.filter(l=>l.status==='active').length}</strong><small>{tr("Can access their learning account")}</small></div><div><span>{tr("Suspended")}</span><strong>{live.filter(l=>l.status==='suspended').length}</strong><small>{tr("Access currently paused")}</small></div><div><span>{tr("Exams coming up")}</span><strong>{studentDirectory(live,'','','newest',true).length}</strong><small>{tr("Within the next 30 days")}</small></div></div>
    <section className="studio-panel">
    <div className="admin-student-filters"><label>{tr("Find a student")}<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr("Name, email or account ID")}/></label><label>{tr("Account status")}<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">{tr("All accounts")}</option><option value="active">{tr("Active")}</option><option value="suspended">{tr("Suspended")}</option></select></label><label>{tr("Sort by")}<select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">{tr("Newest accounts")}</option><option value="name">{tr("Name A–Z")}</option><option value="updated">{tr("Recently updated")}</option><option value="target">{tr("Highest target band")}</option></select></label></div>
    <div className="admin-list-tools"><label><input type="checkbox" checked={upcoming} onChange={e=>setUpcoming(e.target.checked)}/>{tr(" Exam in next 30 days")}</label><span role="status">{visible.length}{tr(" students")}</span><button className="studio-quiet" onClick={()=>{setSearch('');setStatusFilter('');setUpcoming(false);setSort('newest')}}>{tr("Reset filters")}</button></div>
    <PaginatedTable key={[search,statusFilter,sort,upcoming].join(':')}><thead><tr><th>{tr("Student")}</th><th>{tr("Target band")}</th><th>{tr("Exam date")}</th><th>{tr("Status")}</th><th>{tr("Joined")}</th><th>{tr("Actions")}</th></tr></thead><tbody>{visible.map(l=><tr key={l.id}><td><a className="admin-person" href={root+'/'+encodeURIComponent(l.id)} onClick={e=>followLink(e,root+'/'+encodeURIComponent(l.id))}><span className="admin-avatar">{(l.name||l.email||'?').slice(0,2).toUpperCase()}</span><span><strong>{l.name||tr("Unnamed student")}</strong><small>{l.email}</small></span></a></td><td><strong>{l.target||tr("Not set")}</strong></td><td>{l.examDate||tr("Not set")}</td><td><span className={'admin-status '+l.status}>{l.status}</span></td><td>{l.createdAt?new Date(l.createdAt).toLocaleDateString():tr("Not recorded")}</td><td><a className="admin-test-link" href={root+'/'+encodeURIComponent(l.id)} onClick={e=>followLink(e,root+'/'+encodeURIComponent(l.id))}>{tr("View profile →")}</a></td></tr>)}</tbody></PaginatedTable>
    {!visible.length&&<div className="studio-empty"><h3>{tr("No students found")}</h3><p>{tr("Try another name, email or filter.")}</p></div>}</section>
  </section>;
}
