import {UiLanguageSwitch} from "../services/i18n";
import {useUiLanguage as useUiLocale} from "../services/i18n";
import {fullTestMenu,folderLink} from '../services/folders';
import {defaultWebsiteUI,type WebsiteUI} from '../services/websiteUI';
import React,{useState,useEffect,useRef} from 'react';
import {BookOpen,Menu,ChevronDown,X,History,BookMarked,Folder,Settings2,Layers,GraduationCap} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {UserProfile,TestMeta} from '../types';
import {TopHeader} from './TopHeader';
export function PortalHeader({route,user,profile,role,onNavigate,onUpdateProfile,onOpenProfileModal,tests=[],settings=defaultWebsiteUI}:{route:string;user:User|null;profile:UserProfile;role:'admin'|'student'|'teacher';onNavigate:(path:string)=>void;onUpdateProfile:(value:Partial<UserProfile>)=>void;onOpenProfileModal:()=>void;tests?:TestMeta[];settings?:WebsiteUI}){
 const {ui:tr}=useUiLocale();
 const [expanded,setExpanded]=useState(false);
 const menuButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{setExpanded(false)},[route]);
 useEffect(()=>{if(!expanded)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setExpanded(false);menuButton.current?.focus()}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[expanded]);
 const link=(e:React.MouseEvent,path:string)=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();setExpanded(false);e.currentTarget.closest('details')?.removeAttribute('open');onNavigate(path);}};
 return <header className="portal-header"><a className="portal-brand" href="/" onClick={e=>link(e,'/')}><span><BookOpen size={25}/></span>IELTS<span className="brand-word">studio</span><span className="brand-dot">.</span></a><button ref={menuButton} className="portal-menu-button" aria-label={tr("Navigation")} aria-controls="portal-main-navigation" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?<X/>:<Menu/>}</button><nav id="portal-main-navigation" className={'portal-navigation '+(expanded?'is-open':'')} aria-label={tr("Main navigation")}><a href="/full-tests?skill=reading" aria-current={route==='full'?'page':undefined} onClick={e=>link(e,'/full-tests?skill=reading')}>{tr("Full tests")}</a><a href="/practice?skill=reading" aria-current={['library','practice'].includes(route)?'page':undefined} onClick={e=>link(e,'/practice?skill=reading')}>{tr("Mini tests")}</a><a href="/full-exam" aria-current={['full-exam','mock'].includes(route)?'page':undefined} onClick={e=>link(e,'/full-exam')}>{tr("Build a test")}</a><a href="/history" aria-current={route==='progress'?'page':undefined} onClick={e=>link(e,'/history')}><History size={16}/>{tr("Test history")}</a><a href="/vocabulary" aria-current={route==='vocabulary'?'page':undefined} onClick={e=>link(e,'/vocabulary')}><BookMarked size={16}/>{tr("Vocabulary")}</a>{(role==='teacher'||role==='admin')&&<a href="/teacher-tests" aria-current={route==='teacher-tests'?'page':undefined} onClick={e=>link(e,'/teacher-tests')}><GraduationCap size={16}/>{tr("Teacher tests")}</a>}<div className="portal-mobile-language"><UiLanguageSwitch/></div></nav><TopHeader crumb="" user={user} profile={profile} role={role} onUpdateProfile={onUpdateProfile} onOpenProfileModal={onOpenProfileModal} onNavigate={onNavigate}/></header>;
}
