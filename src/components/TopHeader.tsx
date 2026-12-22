import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import {UiLanguageSwitch} from "../services/i18n";
import React,{useEffect,useRef,useState} from 'react';
import {ChevronDown,LogIn,LogOut,Settings,History,BookMarked,ShieldCheck,X,UserRound} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {UserProfile} from '../types';
import {logout} from '../services/auth';
interface Props {crumb:string;user:User|null;profile:UserProfile;role:'admin'|'student'|'teacher';onUpdateProfile:(updates:Partial<UserProfile>)=>void;onOpenProfileModal:()=>void;onNavigate?:(path:string)=>void}
export function TopHeader({crumb,user,role,onOpenProfileModal,onNavigate}:Props){
 const {ui:tr}=useUiLocale();
 const {ui}=useLocale();
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const signInPath='/sign-in?next='+encodeURIComponent(typeof window==='undefined'||!window.location?'/practice':window.location.pathname+window.location.search);
 const photo=user?.photoURL||user?.providerData?.find(provider=>provider.providerId==='google.com')?.photoURL;
 const [failedPhoto,setFailedPhoto]=useState('');
 const container=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!container.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};},[open]);
 const links=[['/history','My history',History],['/vocabulary','Vocabulary',BookMarked],['/settings','Settings',Settings],...(role!=='student'?[['/admin','Admin workspace',ShieldCheck] as const]:[])] as const;
 return <div className="account-tools" ref={container}><UiLanguageSwitch/>{crumb&&<span className="account-crumb">{crumb}</span>}{user&&role!=='student'&&<a className="admin-shortcut studio-secondary" href="/admin" title={tr("Admin workspace")} onClick={e=>{if(onNavigate&&!e.metaKey&&!e.ctrlKey){e.preventDefault();onNavigate('/admin');}}}><ShieldCheck size={17}/><span>{tr("Admin")}</span></a>}{user?<button ref={trigger} className="account-trigger" aria-label={tr("Account menu")} aria-expanded={open} aria-controls="account-menu" onClick={()=>setOpen(v=>!v)}><span className="account-initials">{photo&&photo!==failedPhoto?<img className="google-avatar" src={photo} alt={tr("Google account avatar")} referrerPolicy="no-referrer" onError={()=>setFailedPhoto(photo)}/>:<UserRound size={19}/>}</span><span className="account-name">{user.displayName?.split(' ')[0]||tr("Account")}</span><ChevronDown size={15}/></button>:<a className="studio-primary sign-in-button" href={signInPath} onClick={e=>{if(onNavigate&&!e.metaKey&&!e.ctrlKey){e.preventDefault();onNavigate(signInPath);}}}><LogIn size={17}/>{tr("Sign in")}</a>}
 {error&&<div className="auth-error" role="alert">{error}<button aria-label={tr("Dismiss sign-in error")} onClick={()=>setError('')}><X size={16}/></button></div>}
 {open&&user&&<div className="account-menu" id="account-menu"><div className="account-menu-heading"><strong>{user.displayName||tr("Learner")}</strong><small>{user.email}</small><span>{role==='admin'?tr("Library owner"):role==='teacher'?tr("Teacher"):tr("Student")}</span></div><button onClick={()=>{setOpen(false);onOpenProfileModal();}}><UserRound size={17}/>{tr("Study profile")}</button>{links.map(([href,label,Icon])=><a key={href} href={href} onClick={e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&onNavigate){e.preventDefault();setOpen(false);onNavigate(href);}}}><Icon size={17}/>{ui(label)}</a>)}<button className="account-sign-out" disabled={busy} onClick={async()=>{setBusy(true);try{await logout();setOpen(false);}catch{setError('Could not sign out. Please retry.');}finally{setBusy(false);}}}><LogOut size={17}/>{tr("Sign out")}</button></div>}</div>;
}

