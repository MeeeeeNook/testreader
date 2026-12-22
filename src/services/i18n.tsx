import React,{createContext,useCallback,useContext,useEffect,useMemo,useState} from 'react';
import {VI_MESSAGES} from './i18nMessages';
export type UiLanguage='en'|'vi';
const KEY='ielts-studio:ui-language';
const COOKIE='ielts_ui_lang';
const parentDomain='ielts.vungocmanhcuong.id.vn';
function languageValue(value:unknown):UiLanguage|null{return value==='vi'||value==='en'?value:null;}
export function initialUiLanguage():UiLanguage{
 if(typeof document!=='undefined'){
   try{const value=document.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.split('=')[1];const lang=languageValue(value);if(lang)return lang;}catch{}
 }
 if(typeof localStorage!=='undefined'){try{return languageValue(localStorage.getItem(KEY))??'en'}catch{}}
 return 'en';
}
export function rememberUiLanguage(language:UiLanguage){
 try{localStorage.setItem(KEY,language)}catch{}
 // Only the validated two-letter locale is shared between the student and admin domains.
 if(typeof document!=='undefined'&&typeof location!=='undefined'&&(location.hostname===parentDomain||location.hostname.endsWith('.'+parentDomain))){
   try{document.cookie=COOKIE+'='+language+'; Domain=.'+parentDomain+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure'}catch{}
 }
}
export function translateUi(language:UiLanguage,text:string):string{
 if(language!=='vi'||!text)return text;
 const trimmed=text.trim(),translated=Object.hasOwn(VI_MESSAGES,trimmed)?VI_MESSAGES[trimmed]:undefined;
 return translated===undefined?text:text.slice(0,text.indexOf(trimmed))+translated+text.slice(text.indexOf(trimmed)+trimmed.length);
}
interface UiI18n{language:UiLanguage;vi:boolean;ui:(text:string)=>string;setLanguage:(language:UiLanguage)=>void}
export const UiContext=createContext<UiI18n>({language:'en',vi:false,ui:text=>text,setLanguage:()=>{}});
export function UiLanguageProvider({children}:{children:React.ReactNode}){
 const [language,updateLanguage]=useState<UiLanguage>(initialUiLanguage);
 const setLanguage=useCallback((next:UiLanguage)=>{rememberUiLanguage(next);updateLanguage(next)},[]);
 useEffect(()=>{document.documentElement.lang=language},[language]);
 useEffect(()=>{
   const sync=()=>{updateLanguage(initialUiLanguage())};
   const storage=(event:StorageEvent)=>{if(event.key===KEY)sync()};
   window.addEventListener('storage',storage);window.addEventListener('focus',sync);
   return()=>{window.removeEventListener('storage',storage);window.removeEventListener('focus',sync)};
 },[]);
 const ui=useCallback((text:string)=>translateUi(language,text),[language]);
 const context=useMemo(()=>({language,vi:language==='vi',ui,setLanguage}),[language,ui,setLanguage]);
 return <UiContext.Provider value={context}>{children}</UiContext.Provider>;
}
export function useUiLanguage(){return useContext(UiContext);}
export function UiLanguageSwitch({compact=false}:{compact?:boolean}){
 const {language,setLanguage}=useUiLanguage();
 const next=language==='en'?'vi':'en';
 const label=next==='vi'?'Chuyển sang tiếng Việt (Switch to Vietnamese)':'Switch to English (Chuyển sang tiếng Anh)';
 return <button type="button" className={'ui-language-switch'+(compact?' compact':'')} aria-label={label} title={label} onClick={()=>setLanguage(next)}><span aria-hidden="true">{language==='en'?'EN':'VI'}</span><span className="ui-language-divider" aria-hidden="true">/</span><span aria-hidden="true">{next==='vi'?'VI':'EN'}</span></button>;
}
