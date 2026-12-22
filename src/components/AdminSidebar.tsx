import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import React, {useEffect, useState} from 'react';
import {BookOpen,LayoutDashboard,Folder,Files,Upload,Users,Flag,Archive,Trash2,ArrowUpRight,Search,Menu,X,Palette,GraduationCap} from 'lucide-react';
import {Modal} from './Modal';
import {adminSearch} from '../services/adminTools';
import {STUDENT_ORIGIN} from '../services/siteOrigins';
import type {TestMeta,UserProfile} from '../types';
const groups: {label:string;items:[string,string,typeof Files][]}[]=[{label:'Workspace',items:[['/admin','Overview',LayoutDashboard],['/admin/tests','Test library',Files],['/admin/search','Search test content',Search],['/admin/folders','Folders',Folder],['/admin/upload','Import tests',Upload]]},{label:'People & content',items:[['/admin/students','Students',Users],['/admin/teachers','Teachers',GraduationCap],['/admin/reports','Content reports',Flag],['/admin/website-ui','Website design',Palette]]},{label:'Storage',items:[['/admin/archive','Archive',Archive],['/admin/trash','Trash',Trash2]]}];
export function AdminSidebar({location,onNavigate,tests=[],learners=[],reportCount=0}:{location:string;onNavigate:(path:string)=>void;tests?:TestMeta[];learners?:UserProfile[];reportCount?:number}){
 const {ui:tr}=useUiLocale();
 const {ui}=useLocale();
 const path=location.split('?')[0].replace(/\/$/,'');
 const [open,setOpen]=useState(false),[searchOpen,setSearchOpen]=useState(false),[query,setQuery]=useState('');
 useEffect(()=>{setOpen(false);setSearchOpen(false)},[location]);
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearchOpen(v=>!v)}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[]);
 const link=(e:React.MouseEvent,url:string)=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();setSearchOpen(false);onNavigate(url)}};
 const matches=adminSearch(tests,learners,query);
 const pages=groups.flatMap(g=>g.items).filter(([,label])=>!query.trim()||(label.toLowerCase().includes(query.trim().toLowerCase())||ui(label).toLowerCase().includes(query.trim().toLowerCase())));
 return <aside className="admin-sidebar admin-sidebar-v2">
 <div className="admin-brand"><BookOpen size={16} aria-hidden="true"/><strong>{tr("Workspace")}</strong></div>
 <div className="admin-nav-tools"><button className="admin-search-trigger" onClick={()=>{setQuery('');setSearchOpen(true)}}><Search size={17}/><span>{tr("Search admin")}</span><kbd>Ctrl K</kbd></button><button className="admin-mobile-toggle" aria-label={tr("Toggle navigation")} aria-expanded={open} aria-controls="admin-navigation" onClick={()=>setOpen(!open)}>{open?<X size={20}/>:<Menu size={20}/>}</button></div>
 <nav id="admin-navigation" className={open?'is-open':''} aria-label={tr("Admin navigation")}>{groups.map(g=><section key={g.label}><h2>{ui(g.label)}</h2>{g.items.map(([url,label,Icon])=>{const active=path===url||(url==='/admin'&&path==='/admin/overview')||(url==='/admin/tests'&&/^\/admin\/(new|tests\/)/.test(path))||(url==='/admin/students'&&path.startsWith(url+'/'));return <a key={url} href={url} aria-current={active?'page':undefined} onClick={e=>link(e,url)}><Icon size={18}/><span>{ui(label)}</span>{url==='/admin/reports'&&reportCount>0&&<b className="admin-nav-count">{reportCount}</b>}</a>})}</section>)}</nav>
 <a className="admin-exit" href={STUDENT_ORIGIN} target="_blank" rel="noopener noreferrer">{tr("Open student website ")}<ArrowUpRight size={16}/></a>
 {searchOpen&&<Modal label={tr("Search admin workspace")} className="admin-command" onClose={()=>setSearchOpen(false)}><div className="admin-command-heading"><h2>{tr("Quick find")}</h2><button onClick={()=>setSearchOpen(false)} aria-label={tr("Close search")}><X size={20}/></button></div><label className="studio-field">{tr("Search pages, tests or students")}<input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Test title, student name or email…")}/></label><div className="admin-command-results">{pages.length>0&&<h3>{tr("Pages")}</h3>}{pages.map(([url,label,Icon])=><a key={url} href={url} onClick={e=>link(e,url)}><Icon size={18}/><span>{ui(label)}</span><ArrowUpRight size={15}/></a>)}{matches.length>0&&<h3>{tr("Tests & students")}</h3>}{matches.map(m=><a key={m.id} href={m.href} onClick={e=>link(e,m.href)}><span><strong>{m.title}</strong><small>{m.detail}</small></span><ArrowUpRight size={15}/></a>)}{!pages.length&&!matches.length&&<p className="studio-empty">{tr("No matches. Try a shorter name or test title.")}</p>}</div><p className="studio-small">{tr("Searches loaded records. Use Tab to choose a result and Enter to open it.")}</p></Modal>}
 </aside>;
}
