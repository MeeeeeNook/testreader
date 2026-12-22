import {useUiLanguage as useUiLocale} from "../services/i18n";
import React from 'react';
import {ShieldCheck,ArrowUpRight} from 'lucide-react';
import {TopHeader} from './TopHeader';
import {STUDENT_ORIGIN} from '../services/siteOrigins';
export function AdminPortalHeader(props:React.ComponentProps<typeof TopHeader>){
 const {ui:tr}=useUiLocale();
 return <header className="admin-portal-header"><a className="admin-portal-brand" href="/admin"><ShieldCheck size={23}/><span>IELTS Studio <strong>{tr("Admin")}</strong></span></a><div><a className="admin-student-site" href={STUDENT_ORIGIN}>{tr("Student website ")}<ArrowUpRight size={15}/></a><TopHeader {...props}/></div></header>;
}
