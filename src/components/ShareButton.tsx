import {useUiLanguage as useUiLocale} from "../services/i18n";
import React,{useState} from 'react';
import {Share2} from 'lucide-react';
import {shareTest} from '../services/shareTest';
export function ShareButton({path,title,compact=false}:{path:string;title:string;compact?:boolean}){
 const {ui:tr}=useUiLocale();
 const [message,setMessage]=useState('');
 return <span className="share-test"><button className={compact?'reader-icon share-button share-button-compact':'studio-secondary share-button'} title={tr("Share test introduction")} aria-label={tr("Share test introduction")} type="button" onClick={event=>{event.stopPropagation();void shareTest(path,title).then(setMessage).catch(e=>setMessage(e.message))}}><Share2 size={18}/>{!compact&&tr("Share test")}</button>{message&&<span role="status" className="share-message" onClick={()=>setMessage('')}>{message}</span>}</span>;
}
