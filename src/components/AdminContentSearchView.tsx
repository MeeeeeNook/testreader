import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useEffect,useRef,useState,type FormEvent,type MouseEvent} from 'react';
import {Search} from 'lucide-react';
import type {TestMeta} from '../types';
import {adminEditorResultPath,scanAdminContent,testsInSearchScope,type SearchProgress,type SearchReport,type SearchScope} from '../services/adminContentSearch';
import {createOwnerSearchLoader} from '../services/adminContentSearchClient';
import './admin-content-search.css';

const PAGE_SIZE=15;
type Props={tests:TestMeta[];catalogReady:boolean;catalogIssue?:string;onNavigate:(path:string)=>void};
export default function AdminContentSearchView({tests,catalogReady,catalogIssue,onNavigate}:Props){
 const {ui:tr}=useUiLocale();
 const [query,setQuery]=useState(''),[scope,setScope]=useState<SearchScope>('reading'),[fresh,setFresh]=useState(false);
 const [progress,setProgress]=useState<SearchProgress|null>(null),[report,setReport]=useState<SearchReport|null>(null),[error,setError]=useState('');
 const [stopping,setStopping]=useState(false),[running,setRunning]=useState(false),[page,setPage]=useState(0),[submitted,setSubmitted]=useState('');
 const active=useRef<AbortController|null>(null);
 const cache=useRef<ReturnType<typeof createOwnerSearchLoader>|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;cache.current?.clear();cache.current=null;},[]);
 const shown=testsInSearchScope(tests,scope).length;
 const run=async(e:FormEvent)=>{
   e.preventDefault();
   if(active.current||!catalogReady)return;
   const phrase=query.trim();
   if(!phrase){setError('Enter a phrase to search.');return;}
   const search=new AbortController();active.current=search;
   const loader=cache.current??=createOwnerSearchLoader();
   setRunning(true);setStopping(false);setReport(null);setProgress(null);setError('');setPage(0);setSubmitted(phrase);
   try {
     const owner=loader.ownerId();
     const next=await scanAdminContent(tests,scope,phrase,(test,signal)=>loader.load(test,signal,owner,fresh),search.signal,
      p=>{if(active.current===search)setProgress(p);});
     if(active.current===search)setReport(next);
   }catch(e){if(active.current===search)setError(e instanceof Error?e.message:'Search could not be completed.');}
   finally{if(active.current===search){active.current=null;setRunning(false);setStopping(false);}}
 };
 const link=(e:MouseEvent<HTMLAnchorElement>,href:string)=>{
   if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){e.preventDefault();onNavigate(href);}
 };
 const pages=Math.max(1,Math.ceil((report?.matches.length??0)/PAGE_SIZE));
 return <section className="admin-content-search">
  <header className="studio-page-head"><div><span className="studio-eyebrow">{tr("TEST LIBRARY")}</span><h1 className="studio-heading">{tr("Search test content")}</h1>
   <p className="studio-lead">{tr("Find an exact phrase in titles, passages, question text, and choices. Search is not case-sensitive.")}</p></div></header>
  <section className="studio-panel">
   <form onSubmit={e=>void run(e)} aria-label={tr("Search test content")}>
    <div className="admin-content-search-form">
     <label className="studio-field">{tr("Phrase")}<input type="search" value={query} onChange={e=>setQuery(e.target.value)} disabled={running}
       placeholder={tr("Example: Diagram not cached")} aria-describedby="admin-content-search-note"/></label>
     <label className="studio-field">{tr("Skill")}<select value={scope} onChange={e=>setScope(e.target.value as SearchScope)} disabled={running}>
       <option value="reading">{tr("Reading")}</option><option value="listening">{tr("Listening")}</option><option value="all">{tr("All tests")}</option>
     </select></label>
     <button className="studio-primary" disabled={running||!catalogReady||!query.trim()} type="submit"><Search size={16}/>{tr(" Search")}</button>
     {running&&<button className="studio-secondary" type="button" disabled={stopping} onClick={()=>{setStopping(true);active.current?.abort();}}>{tr("Cancel")}</button>}
    </div>
    <label className="admin-content-search-fresh"><input type="checkbox" checked={fresh} onChange={e=>setFresh(e.target.checked)} disabled={running}/>{tr(" Re-read recently checked tests")}</label>
   </form>
   <p className="studio-small" id="admin-content-search-note">{catalogReady?shown+tr(" tests in this scope"):tr("Loading the existing test list…")}{tr(". Starts only when you press Search or Enter.")}</p>
   <details className="admin-content-search-help"><summary>{tr("What is searched?")}</summary>
    <p className="studio-small">{tr("Includes drafts, Archive and Trash. Does not search solutions, explanations, images, audio, student records, or private Listening transcripts. Recent section text can be reused for five minutes.")}</p>
   </details>
   {catalogIssue&&<p className="studio-callout" role="alert">{tr("The catalog is incomplete. This search can only cover tests that were loaded. Refresh the Admin page to retry the catalog.")}</p>}
   {error&&<p className="studio-callout" role="alert">{error}</p>}
   {running&&progress&&<div className="admin-content-search-progress"><progress aria-label={tr("Test content search progress")} max={progress.total||1} value={progress.processed}/><span role="status">{stopping?tr("Stopping after current reads…"):tr("Checked ")+progress.processed+tr(" of ")+progress.total+tr(" tests")}</span></div>}
  </section>
  {report&&<section className="studio-panel admin-content-search-results" aria-label={tr("Content search results")}>
   <div className="admin-section-heading"><div><h2>{tr("Search results")}</h2><p role="status">{report.matches.length} {report.matches.length===1?tr("test"):tr("tests")}{tr(" matched “")}{submitted}”.</p></div></div>
   <p className="studio-small">{tr("Checked ")}{report.progress.total}{tr(" catalog titles and ")}{report.progress.succeeded}{tr(" of ")}{report.progress.total}{tr(" tests’ section content")}{report.progress.reused?tr("; reused ")+report.progress.reused+tr(" recent section reads"):''}.</p>
   {(report.canceled||report.failed.length>0||catalogIssue)&&<p className="studio-callout">{report.canceled?tr("Search canceled. "):''}{report.failed.length?report.failed.length+(report.failed.length===1?tr(" test"):tr(" tests"))+tr(" could not be fully checked. "):''}{tr("Results are partial. Missing a match does not rule out unverified test content.")}</p>}
   {!!report.failed.length&&<details><summary>{tr("Tests that could not be fully checked")}</summary><ul>{report.failed.map(t=><li key={t.id}>{t.title||t.id}</li>)}</ul></details>}
   {!report.matches.length&&<p>{tr("No matches in the content checked.")}</p>}
   <ol start={page*PAGE_SIZE+1} className="admin-content-search-list">
    {report.matches.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(t=>{
      const editor=adminEditorResultPath(t.id);
      return <li key={t.id}>
       <h3>{t.status==='Trash'?t.title:<a href={editor} onClick={e=>link(e,editor)}>{t.title}</a>}</h3>
       <p className="studio-small">{t.skill==='reading'?tr("Reading"):tr("Listening")} · {t.status}{t.status==='Trash'?tr(" · Restore it to edit"):''}</p>
       <ul>{t.hits.map((hit,i)=>{
        const url=hit.partId?adminEditorResultPath(t.id,hit.partId):editor;
        const section=hit.partId? (t.skill==='reading'?'Passage':'Part')+(hit.partNumber?' '+hit.partNumber:'')+(hit.partTitle?' · '+hit.partTitle:'') : '';
        return <li key={i}>
         <span className="studio-small">{hit.field}{section?' · ':''}{section&&(t.status==='Trash'?section:<a href={url} onClick={e=>link(e,url)}>{section}</a>)}</span>
         <p>{hit.snippet}</p>
        </li>;
       })}</ul>
      </li>;
    })}
   </ol>
   {pages>1&&<nav className="admin-content-search-pagination" aria-label={tr("Search result pages")}>
    <button type="button" className="studio-secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>{tr("Previous")}</button>
    <span aria-live="polite">{tr("Page ")}{page+1}{tr(" of ")}{pages}</span>
    <button type="button" className="studio-secondary" disabled={page+1>=pages} onClick={()=>setPage(p=>p+1)}>{tr("Next")}</button>
   </nav>}
  </section>}
 </section>;
}
