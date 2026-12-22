import {useUiLanguage as useUiLocale} from "../services/i18n";
import React from 'react';
import {PracticeCatalog} from './PracticeCatalog';
import {folderLocation,type LibraryFolder} from '../services/folders';
import type {TestMeta,UserProfile,AttemptRecord} from '../types';
export function FolderPage({id,folders,tests,profile,attempts,location,onNavigate,loadSummary,loading=false}:{id:string;folders:LibraryFolder[];tests:TestMeta[];profile:UserProfile;attempts:AttemptRecord[];location:string;onNavigate:(path:string)=>void;loading?:boolean;loadSummary?:(test:TestMeta)=>Promise<Partial<TestMeta>>}) {
 const {ui:tr}=useUiLocale();
 const folder=folders.find(item=>(item.id===id||item.aliases?.includes(id))&&folderLocation(item.id,folders));
 if(!folder)return <div className="portal-empty"><h1>{loading?tr("Opening collection…"):tr("Folder unavailable")}</h1><p>{loading?tr("Loading the library."):tr("This folder may have been moved or removed.")}</p><a href="/practice">{tr("Browse the library")}</a></div>;
 const full=new URL(location,'https://studio.local').searchParams.get('view')==='full';
 return <PracticeCatalog tests={tests} folders={folders} folder={folder} full={full} profile={profile} attempts={attempts} location={location} onNavigate={onNavigate} loadSummary={loadSummary}/>;
}
