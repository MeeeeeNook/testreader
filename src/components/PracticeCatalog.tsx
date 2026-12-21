import {ShareButton} from './ShareButton';
import {testIntroductionPath} from '../services/testUrls.js';
import {folderLink,folderLocation,folderDescription,folderSkills,foldersForSkill,testInFolder,type LibraryFolder} from "../services/folders";
import {TestCover} from "./TestCover";
import {catalogBanner, catalogPhoto} from '../services/catalogArt';
import {comparePracticeSeries} from '../services/catalogSeries';
import {TestFormatTabs,SkillTabs} from "./TestFormatTabs";
import {setupLink} from "../services/sessionSettings";
import {Select} from "./Select";
import {testLink} from "../services/testLinks";
import React, {useEffect, useRef, useState} from 'react';
import {needsCatalogRepair} from '../services/catalogRepair';
import {isGenericPassageTitle} from '../services/passageTitle';
import { BookOpen, Headphones, Search, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import type { TestMeta, UserProfile, AttemptRecord } from '../types';
import { catalogSections, questionTypesForSkill, answerPath, matchesSource } from '../services/portal';
import { compareTests, allFolderPaths, sortOptions } from '../services/catalog';
export function PracticeCatalog({tests,profile,attempts,full=false,category='',folders=[],folder,location,onNavigate,loadSummary,loading=false}:{loading?:boolean;tests:TestMeta[];profile:UserProfile;attempts:AttemptRecord[];full?:boolean;category?:string;folders?:LibraryFolder[];folder?:LibraryFolder;location:string;onNavigate:(path:string,replace?:boolean)=>void;loadSummary?:(test:TestMeta)=>Promise<Partial<TestMeta>>}) {
 const [filtersOpen,setFiltersOpen]=useState(false);
 const vi=false, params=new URL(location,'https://studio.local').searchParams;
 const skill=params.get('skill')==='listening'?'listening':params.get('skill')==='reading'||!full?'reading':'all', q=params.get('q')||'', source=folder?folderLocation(folder.id,folders):params.get('source')||'', order=params.get('sort')||'series', part=params.get('part')||'', kinds=(params.get('types')||'').split(',').filter(k=>questionTypesForSkill(skill).some(([value])=>value===k)), done=params.get('done')||'';
 const scopedFolders=folders.filter(f=>!f.deletedAt&&folderLocation(f.id,folders));
 const children=scopedFolders.filter(f=>(f.parentId||null)===(folder?.id||null)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
 const collectionLink=(id?:string)=>{const next=new URLSearchParams(params);next.delete('page');next.delete('source');if(skill!=='all')next.set('skill',skill);if(id)next.set('view',full?'full':'practice');else next.delete('view');const base=id?folderLink(id):full?'/full-tests':'/practice';return base+(next.size?'?'+next:'');};
 const path=folder?folderLink(folder.id):full?`/full-tests${category?'/'+category:''}`:'/practice';
 const update=(values:Record<string,string>)=>{const next=new URLSearchParams(params);Object.entries(values).forEach(([k,v])=>v?next.set(k,v):next.delete(k));if(!('page' in values))next.delete('page');onNavigate(path+(next.size?'?'+next:''));};
 const [repairs,setRepairs]=useState<Record<string,Partial<TestMeta>>>({});
 const [repairError,setRepairError]=useState('');
 const [retry,setRetry]=useState(0);
 const attempted=useRef(new Set<string>());
 const repairedTests=tests.map(t=>{
  const repair=repairs[t.id];
  if(!repair?.sectionSummaries)return {...t,...repair};
  const photos=new Map(t.sectionSummaries?.map(section=>[section.id,section.coverImage]));
  return {...t,...repair,sectionSummaries:repair.sectionSummaries.map(section=>({...section,coverImage:photos.get(section.id)??section.coverImage}))};
 });
 const repairKey=tests.map(t=>`${t.id}:${t.updatedAt}`).join('|');
 useEffect(()=>{
  if(full||!loadSummary)return;
  let alive=true,finished=false;
  const missing=tests.filter(t=>t.status==='published'&&(skill==='all'||t.skill===skill)&&needsCatalogRepair({...t,...repairs[t.id]})&&!attempted.current.has(`${t.id}:${t.updatedAt}`)).slice(0,8);
  missing.forEach(t=>attempted.current.add(`${t.id}:${t.updatedAt}`));
  if(missing.length)void Promise.all(missing.map(async t=>{
    try {return [t.id,await loadSummary(t)] as const;}
    catch {if(alive)setRepairError(vi?'Chưa tải được tên một số bài. Vui lòng thử lại.':'Some passage titles could not load. Please retry.');return null;}
  })).then(results=>{finished=true;if(alive)setRepairs(previous=>({...previous,...Object.fromEntries(results.filter((r):r is NonNullable<typeof r>=>r!==null))}));});
  return ()=>{alive=false;if(!finished)missing.forEach(t=>attempted.current.delete(`${t.id}:${t.updatedAt}`));};
 },[repairKey,skill,full,Object.keys(repairs).length,retry]);
 const bank=repairedTests.filter(t=>t.status==='published'&&(skill==='all'||t.skill===skill)&&matchesSource(t.originSource||t.source,category));
 const sorted=bank.filter(t=>(!folder||testInFolder(t,folder.id,folders))&&(!source||!!folder||t.source===source||t.source.startsWith(source+' / '))&&(!done||(done==='yes')===attempts.some(a=>a.testId===t.id))).sort((a,b)=>order==='series'?comparePracticeSeries(a,b):compareTests(a,b,order));
 const cards=sorted.flatMap<{test:TestMeta;section:ReturnType<typeof catalogSections>[number]|null}>(test=>full?(test.passages===(test.skill==='reading'?3:4)?[{test,section:null}]:[]):(order==='series'?[...catalogSections(test)].sort((a,b)=>a.index-b.index):catalogSections(test)).map(section=>({test,section}))).filter(({test,section})=>(full?(!part&&!kinds.length||catalogSections(test).some(candidate=>(!part||String(candidate.index+1)===part)&&(!kinds.length||kinds.some(kind=>candidate.kinds.includes(kind))))):(!part||String((section?.index??-1)+1)===part)&&(!kinds.length||kinds.some(kind=>section?.kinds.includes(kind))))&&(!q||`${test.title} ${test.source} ${section?.title||''}`.toLowerCase().includes(q.toLowerCase())));
 const pages=Math.max(1,Math.ceil(cards.length/12)), page=Math.max(0,Math.min(pages-1,Number(params.get('page'))||0));
 const go=(e:React.MouseEvent,url:string)=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onNavigate(url);}};
 return <div className="practice-page">{!folder&&<TestFormatTabs active={full?'full':'mini'} skill={skill} onNavigate={onNavigate}/>}<div className="portal-page-heading catalog-heading"><div><h1>{folder?folder.name:full?(skill==='listening'?'Listening full tests':skill==='reading'?'Reading full tests':'Full tests'):(skill==='listening'?'Listening mini tests':'Reading mini tests')}</h1><p>{folder?folderDescription({...folder,path:source},skill==='all'?undefined:skill):full?(skill==='listening'?'Four parts, 40 questions, about 40 minutes.':skill==='reading'?'Three passages, 40 questions, 60 minutes.':'Complete tests with 3 reading passages or 4 listening parts.'):(skill==='listening'?'One listening part at a time.':'One reading passage at a time.')}</p></div></div>
 {!folder&&skill!=='all'&&<SkillTabs skill={skill} onPick={value=>update({skill:value,part:'',types:''})}/>}
 {folder&&<div className="collection-view-tabs" aria-label="Collection view"><button className={full?'active':''} onClick={()=>update({view:'full',part:'',types:''})}>Full tests</button><button className={!full?'active':''} onClick={()=>update({view:'practice'})}>{skill==='reading'?'Individual passages':skill==='listening'?'Individual parts':'Individual passages / parts'}</button></div>}

 
 <section className="catalog-folders" aria-label="Test collections"><div className="catalog-folder-grid">{folder&&<button type="button" className="catalog-folder-link catalog-collection-back" aria-label={'Back to '+(scopedFolders.find(item=>item.id===folder.parentId)?.name||'all tests')} onClick={()=>onNavigate(collectionLink(folder.parentId||undefined))}>Back</button>}{children.map(child=><button key={child.id} type="button" className="catalog-folder-link catalog-collection-option" onClick={()=>onNavigate(collectionLink(child.id))}>{child.name}</button>)}<button type="button" className="catalog-folder-link catalog-collection-all" aria-pressed={!folder} onClick={()=>onNavigate(collectionLink())}>All</button></div></section>

 {repairError&&<p role="alert" className="studio-callout">{repairError}<button onClick={()=>{attempted.current.clear();setRepairError('');setRetry(value=>value+1);}}>Retry</button></p>}
 <div className={"catalog-layout "+(filtersOpen?"filters-expanded":"")}><aside id="student-catalog-filters" className="catalog-filter-panel"><h2><SlidersHorizontal size={17}/>{vi?'Bộ lọc':'Filters'}<button onClick={()=>onNavigate(path+'?skill='+skill+(folder?'&view='+(full?'full':'practice'):''))}>{vi?'Xóa':'Reset'}</button></h2>
 {skill!=='all'&&<fieldset><legend>{skill==='reading'?'Passage':'Part'}</legend><Select aria-label="Passage or section" value={part} onChange={e=>update({part:e.target.value})}><option value="">{vi?'Tất cả':skill==='reading'?'All passages':'All parts'}</option>{Array.from({length:skill==='reading'?3:4},(_,i)=><option key={i} value={i+1}>{skill==='reading'?'Passage':'Part'} {i+1}</option>)}</Select></fieldset>}
 {skill!=='all'&&<fieldset><legend>{vi?'Dạng câu hỏi':'Question type'}</legend>{questionTypesForSkill(skill).map(([value,label])=><label key={value}><input type="checkbox" checked={kinds.includes(value)} onChange={e=>update({types:(e.target.checked?[...kinds,value]:kinds.filter(k=>k!==value)).join(',')})}/>{label}</label>)}</fieldset>}
 <fieldset><legend>{vi?'Lịch sử':'My progress'}</legend><Select aria-label="Attempt filter" value={done} onChange={e=>update({done:e.target.value})}><option value="">{vi?'Tất cả':'All'}</option><option value="yes">{vi?'Đã làm':'Attempted'}</option><option value="no">{vi?'Chưa làm':'Not attempted'}</option></Select></fieldset>
 </aside><section className="catalog-results"><div className="catalog-result-tools"><form key={q} onSubmit={e=>{e.preventDefault();update({q:String(new FormData(e.currentTarget).get('q')||'')});}}><Search size={18}/><input name="q" aria-label="Search tests" defaultValue={q} placeholder={vi?'Tìm tên bài, tên đề…':'Search a passage or test…'}/><button type="submit">{vi?'Tìm':'Search'}</button></form><button className="student-filter-toggle" aria-expanded={filtersOpen} aria-controls="student-catalog-filters" onClick={()=>setFiltersOpen(v=>!v)}><SlidersHorizontal size={18}/><span>{filtersOpen?'Hide filters':'Filters'}</span>{(kinds.length||part||done)&&<b className="filter-dot" aria-label="Filters applied"/>}</button><Select aria-label="Sort tests" value={order} onChange={e=>update({sort:e.target.value})}><option value="series">{vi?'Thứ tự bộ đề':'Series order'}</option>{sortOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</Select></div><div className="student-filter-chips" aria-label="Applied filters">{q&&<button onClick={()=>update({q:''})}>Search: {q} ×</button>}{part&&<button onClick={()=>update({part:''})}>Part {part} ×</button>}{done&&<button onClick={()=>update({done:''})}>{done==='yes'?'Attempted':'Not attempted'} ×</button>}{kinds.map(kind=><button key={kind} onClick={()=>update({types:kinds.filter(k=>k!==kind).join(',')})}>{questionTypesForSkill(skill).find(([value])=>value===kind)?.[1]} ×</button>)}</div><div className="catalog-count" role="status">{loading&&!cards.length?<span>Loading tests…</span>:<><strong>{cards.length}</strong> {full?'tests':skill==='all'?'passages & parts':skill==='reading'?'passages':'parts'}{category&&<span> · {category.toUpperCase()}</span>}</>}</div>
 <div className="practice-card-grid">{cards.slice(page*12,page*12+12).map(({test,section})=>{const unresolved=test.skill==='reading'&&section&&isGenericPassageTitle(section.title), title=unresolved?(repairs[test.id]?(vi?'Bài đọc chưa có tên':'Untitled passage'):(vi?'Đang tải tên bài…':'Loading passage title…')):test.skill==='listening'&&section?test.title+' · Part '+(section.index+1):section?.title||test.title, href=testIntroductionPath(test,section?.id), banner=full?catalogBanner(test,vi):null, displayNumber=banner?.name.match(/^(?:Test|Đề) (\d+)$/i)?.[1];return <article className={`practice-card${banner?' practice-card-full':''}`} key={test.id+':'+section?.id}><div className={`practice-card-art ${test.skill}${banner?' practice-full-banner':''}`} data-palette={banner?.palette}>
 {banner?<div className="practice-full-banner-labels" aria-hidden="true"><div className="practice-full-banner-meta"><span>{banner.skill}</span><span>{banner.collection}</span></div>{displayNumber?<strong className="practice-banner-number"><span className="practice-banner-test-word">{vi?'Đề':'Test'}</span><span className="practice-banner-test-number">{displayNumber}</span></strong>:<strong>{banner.name}</strong>}</div>:<><span className="passage-badge">{`${test.skill==='reading'?'PASSAGE':'PART'} ${(section?.index||0)+1}`}</span><TestCover id={section?`${test.id}:${section.id}`:test.id} title={title} image={catalogPhoto(test,section)} skill={test.skill}/></>}
 <div className="thumbnail-share"><ShareButton compact path={href} title={title}/></div></div><div className="practice-card-content"><div className="card-source">{test.source}</div><h2><a href={href} onClick={e=>go(e,href)}>{title}</a></h2><p>{section?(section.questions?`${section.questions} questions`:''):`${test.passages} ${test.skill==='reading'?'passages':'parts'} · ${test.questions} questions`}{section?'':` · ${test.duration} min`}</p><div className="practice-card-footer"><a href={href} onClick={e=>go(e,href)}>{vi?'Làm bài':'Start test'} <ArrowUpRight size={15}/></a><a href={testLink(test,section,true)}>{vi?'Đáp án':'Answers'}</a></div></div></article>})}</div>
 {loading&&!cards.length&&<div className="practice-card-grid catalog-skeleton" aria-hidden="true">{Array.from({length:6},(_,i)=><div key={i} className="practice-card skeleton-card"><i/><b/><b/></div>)}</div>}{!loading&&!cards.length&&<div className="portal-empty"><BookOpen size={35}/><h2>{vi?'Chưa có bài phù hợp':'No matching tests'}</h2><p>Try a broader search or clear your filters.</p><button className="studio-secondary" onClick={()=>update({q:'',part:'',types:'',done:''})}>Clear search and filters</button></div>}
 {pages>1&&<nav className="portal-pagination" aria-label="Catalog pages"><button aria-label="Previous page" disabled={!page} onClick={()=>update({page:String(page-1)})}>←</button><span>{page+1} / {pages}</span><button aria-label="Next page" disabled={page>=pages-1} onClick={()=>update({page:String(page+1)})}>→</button></nav>}
 </section></div></div>;
}

