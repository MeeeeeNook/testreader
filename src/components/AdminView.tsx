import {useUiLanguage as useUiLocale} from "../services/i18n";
import {AdminCoverAssignmentPanel} from "./AdminCoverAssignmentPanel";
import {ListeningRepairPanel} from "./ListeningRepairPanel";
import {ReadingRepairPanel} from "./ReadingRepairPanel";
import {AdminDashboard} from './AdminDashboard';
import {downloadCsv} from '../services/adminTools';
import {startLibraryDrag} from '../services/libraryDrag';
import {PaginatedTable} from './PaginatedTable';
import {MediaStorageStatus} from './MediaStorageStatus';
import {StorageOverview} from "./StorageOverview";
import {Select} from "./Select";
import {FolderPicker} from "./FolderPicker";
import {folderOptions,folderLocation,testInFolder,type LibraryFolder} from "../services/folders";
import {FolderManager} from "./FolderManager";
import {Plus,Upload,Search,Ellipsis,SlidersHorizontal} from "lucide-react";
import {catalogIssues} from "../services/testAudit";
import { compareTests, sortOptions } from "../services/catalog";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import React, { useState, useRef, useEffect } from "react";
import { TestMeta, ContentReport, UserProfile } from "../types";

interface AdminViewProps {
  section?: string;
  location?: string;
  folders?: LibraryFolder[];
  onFolderChange?: (folders:LibraryFolder[])=>Promise<void>;
  onDeleteFolders?: (folderIds:string[],trashTests:boolean)=>Promise<void>;
  onNavigate?: (path:string)=>void;
  tests: TestMeta[];
  reports: ContentReport[];
  learners: UserProfile[];
  adminUid: string;
  onUploadFiles: (files: File[],skill?:'reading'|'listening') => Promise<void>;
  onNewTest: () => void;
  onPermanentDelete?: (ids:string[])=>Promise<void>;
  onDeleteTest: (id: string) => Promise<void>;
  onRestoreTest: (id: string) => Promise<void>;
  onSetCollection: (ids: string[], collection: string) => Promise<void>;
  onRenameTest?: (id:string,title:string) => Promise<void>;
  onCopyTests?:(ids:string[],folderId:string,registry?:LibraryFolder[])=>Promise<void>;
  onDuplicateTest?: (id:string) => Promise<void>;
  onExportSelected?: (ids:string[]) => Promise<void>;
  onRefreshTitles?: (ids: string[]) => Promise<void>;
  onSetStatus: (ids: string[], status: "published" | "draft") => Promise<void>;
  onViewStudents: () => void;
  onEditTest: (testId: string) => void;
  onExportTest: (testId: string) => void;
  onArchiveToggle: (testId: string) => Promise<void> | void;
  onExportBank: () => void;
  onReadingRepairsApplied?: () => Promise<void>;
  onOpenUpload: (skill?:'reading'|'listening') => void;
  onToggleReportStatus: (report: ContentReport) => Promise<void>;
  onToggleLearnerStatus: (
    targetUserId: string,
    newStatus: "active" | "suspended",
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  section="tests",location="",onNavigate,onDeleteFolders,folders=[],onFolderChange,
  tests,
  reports,
  learners,
  adminUid,
  onUploadFiles,
  onNewTest,
  onDeleteTest,onPermanentDelete,
  onRestoreTest,
  onSetCollection,
  onRefreshTitles,
  onRenameTest, onDuplicateTest, onCopyTests, onExportSelected,
  onSetStatus,
  onViewStudents,
  onEditTest,
  onExportTest,
  onArchiveToggle,
  onExportBank, onReadingRepairsApplied,
  onOpenUpload,
  onToggleReportStatus,
  onToggleLearnerStatus,
  onNotify,
}) => {
 const {ui:tr}=useUiLocale();
  const folderInput = useRef<HTMLInputElement>(null);
  const tab=section==='folders'?'tests':section;
  const go=(path:string)=>onNavigate?.(path);
  const [search, setSearch] = useState("");
  const [reportFilter, setReportFilter] = useState<"all" | "open" | "resolved">(
    "open",
  );

  const [purgeIds,setPurgeIds]=useState<string[]>([]);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [sort, setSort] = useState("title");
  const [collectionFilter, setCollectionFilter] = useState("");
  const [collection, setCollection] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [skillFilter,setSkillFilter]=useState('');
  const [uploadSkill,setUploadSkill]=useState<'reading'|'listening'>('reading');
  const [statusFilter,setStatusFilter]=useState(()=>new URLSearchParams(location.split('?')[1]||'').get('status')||'');
  const [qualityFilter,setQualityFilter]=useState(()=>new URLSearchParams(location.split('?')[1]||'').get('quality')==='review');
  const [compact,setCompact]=useState(true);
  const [reportSearch,setReportSearch]=useState("");
  const [reportCategory,setReportCategory]=useState("");
  const [renameTest,setRenameTest]=useState<TestMeta|null>(null);
  const [newTitle,setNewTitle]=useState('');
  const [recursive, setRecursive] = useState(section!=='folders');
  useEffect(()=>{setSelected([]);},[tab,search,collectionFilter,skillFilter,statusFilter,qualityFilter,recursive]);
  useEffect(()=>{if(section==='folders'){setSkillFilter('');setRecursive(false);}},[section]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      setSelected([]);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const trashedTests = tests.filter((t) => t.deletedAt);
  const activeTests = tests.filter(
    (t) => t.status !== "archived" && !t.deletedAt,
  );
  const archivedTests = tests.filter(
    (t) => t.status === "archived" && !t.deletedAt,
  );

  const filteredTests = (
    tab === "trash"
      ? trashedTests
      : tab === "archive"
        ? archivedTests
        : activeTests
  )
    .filter((t) => {
      if (skillFilter && t.skill !== skillFilter) return false;
      if (statusFilter && t.status !== statusFilter) return false;
      if (qualityFilter && !catalogIssues(t).length) return false;
      if (section==='folders'&&!recursive&&!collectionFilter&&folderLocation(t.folderId,folders))return false;
      if (!testInFolder(t,collectionFilter,folders,recursive)) return false;
      if (!search) return true;
      const q = search.trim().toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        (t.source || '').toLowerCase().includes(q) ||
        (t.passageTitles || []).some(title=>title.toLowerCase().includes(q)) ||
        folderLocation(t.folderId,folders).toLowerCase().includes(q)
      );
    })
    .sort((a, b) => compareTests({...a,source:folderLocation(a.folderId,folders)},{...b,source:folderLocation(b.folderId,folders)},sort));


  const visibleTests=filteredTests;
  const matchingIds=new Set(filteredTests.map(test=>test.id));
  const selectedIds=selected.filter(id=>matchingIds.has(id));
  const allSelected=filteredTests.length>0&&selectedIds.length===filteredTests.length;
  const filterActive=Boolean(search||skillFilter||statusFilter||qualityFilter||collectionFilter);
  const showTools=section==='tests'||section==='archive'||section==='trash'||section==='folders';

  const filteredReports = reports.filter(r => (reportFilter==='all'||r.status===reportFilter) && (!reportCategory||r.category===reportCategory) && (r.testTitle+' '+r.message+' '+r.category).toLowerCase().includes(reportSearch.trim().toLowerCase())).sort((a,b)=>b.createdAt-a.createdAt);
  const clearFilters=()=>{setSearch('');setSkillFilter('');setStatusFilter('');setQualityFilter(false);setCollectionFilter('');};
  const exportCatalog=()=>downloadCsv('test-catalog.csv',[['Title','Skill','Status','Folder','Questions','Parts','Updated','Warnings'],...filteredTests.map(t=>[t.title,t.skill,t.status,folderLocation(t.folderId,folders),t.questions,t.passages,new Date(t.updatedAt).toISOString(),catalogIssues(t).join('; ')])]);

  const renderTestList=()=> <section aria-label={tr("Tests")} className={"admin-library-index folder-tests-content "+(compact?"admin-density-compact":"")}>
    {section==='folders'&&<h2 className="folder-tests-heading">{tr("Tests ")}{collectionFilter==='unfiled'?tr("without a folder"):collectionFilter?'in '+(folders.find(f=>f.id===collectionFilter)?.name||tr("this folder")):tr("at this level")}</h2>}
    {selectedIds.length===0 ? <div className="admin-index-controls">
      {tab==='tests'&&<div className="admin-index-views" aria-label={tr("Status filters")}>
        {[['','All tests'],['published','Published'],['draft','Drafts']].map(([value,label])=>
          <button type="button" key={label} aria-pressed={statusFilter===value&&!qualityFilter} onClick={()=>{setStatusFilter(value);setQualityFilter(false)}}>{label}</button>)}
        <button type="button" aria-pressed={qualityFilter} onClick={()=>{setQualityFilter(v=>!v);setStatusFilter('')}}>{tr("Needs review")}</button>
      </div>}
      <div className="admin-index-toolbar">
        <label className="admin-index-search"><Search size={16} aria-hidden="true"/><input type="search" aria-label={tr("Search tests")} placeholder={tr("Search tests…")} value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="admin-index-filters">
          <Select searchable={false} aria-label={tr("Skill")} value={skillFilter} onChange={e=>setSkillFilter(e.target.value)}><option value="">{tr("All skills")}</option><option value="reading">{tr("Reading")}</option><option value="listening">{tr("Listening")}</option></Select>
          {section!=='folders'?<Select aria-label={tr("Folder")} value={collectionFilter} onChange={e=>setCollectionFilter(e.target.value)}><option value="">{tr("All folders")}</option><option value="unfiled">{tr("Unfiled")}</option>{folderOptions(folders).map(f=><option key={f.id} value={f.id}>{f.path}</option>)}</Select>:<label className="admin-index-recursive"><input type="checkbox" checked={recursive} onChange={e=>setRecursive(e.target.checked)}/>{tr("Include subfolders")}</label>}
          <Select searchable={false} aria-label={tr("Sort tests")} value={sort} onChange={e=>setSort(e.target.value)}>{sortOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</Select>
          <details className="admin-index-options" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}>
            <summary title={tr("View and export options")} aria-label={tr("View and export options")}><SlidersHorizontal size={16} aria-hidden="true"/></summary>
            <div onClick={e=>{if((e.target as HTMLElement).closest('button'))e.currentTarget.parentElement?.removeAttribute('open');}}>
              <button type="button" onClick={()=>setCompact(v=>!v)}>{compact?tr("Show passage titles"):tr("Hide passage titles")}</button>
              <button type="button" disabled={!filteredTests.length} onClick={exportCatalog}>{tr("Export filtered CSV")}</button>
              <button type="button" onClick={onExportBank}>{tr("Export entire bank (JSON)")}</button>
              <button type="button" onClick={onViewStudents}>{tr("View student attempts")}</button>
            </div>
          </details>
        </div>
      </div>
      <div className="admin-index-count"><span role="status">{filteredTests.length} {filteredTests.length===1?tr("test"):tr("tests")}</span>{filterActive&&<button type="button" className="studio-quiet" onClick={clearFilters}>{tr("Reset filters")}</button>}</div>
    </div> : <div className="admin-index-bulk" aria-label={tr("Bulk actions")}>
      <div className="admin-index-selection">
        <strong role="status">{allSelected?tr("All ")+selectedIds.length+tr(" results selected"):selectedIds.length+tr(" selected")}</strong>
        {!allSelected&&<button type="button" className="studio-quiet" disabled={busy} onClick={()=>setSelected(filteredTests.map(t=>t.id))}>{tr("Select all ")}{filteredTests.length}{tr(" results")}</button>}
        <button type="button" className="studio-quiet" disabled={busy} onClick={()=>setSelected([])}>{tr("Clear selection")}</button>
      </div>
      <div className="admin-index-bulk-actions">
        {tab!=='trash'&&<>
          <FolderPicker folders={folders} value={collection} onChange={setCollection} label={tr("Destination folder")}/>
          <button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(()=>onSetCollection(selectedIds,collection))}>{tr("Move to folder")}</button>
          <button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(()=>onSetStatus(selectedIds,'published'))}>{tr("Publish")}</button>
          <button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(()=>onSetStatus(selectedIds,'draft'))}>{tr("Make draft")}</button>
        </>}
        {tab==='trash'&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(async()=>{for(const id of selectedIds)await onRestoreTest(id)})}>{tr("Restore selected")}</button>}
        {onExportSelected&&<button type="button" className="studio-secondary" disabled={busy} onClick={()=>void run(()=>onExportSelected(selectedIds))}>{tr("Export selected")}</button>}
        {tab==='trash'?<button type="button" className="studio-quiet studio-danger" disabled={busy||!onPermanentDelete} onClick={()=>setPurgeIds(selectedIds)}>{tr("Delete permanently")}</button>:<button type="button" className="studio-quiet studio-danger" disabled={busy} onClick={()=>setDeleteIds(selectedIds)}>{tr("Move to Trash")}</button>}
      </div>
    </div>}
          {filteredTests.length === 0 ? (
            <div className="studio-empty">
              {tab === "archive"
                ? tr("No archived tests.")
                : filterActive?tr("No tests match the current filters."):tr("No tests in this view.")}
            </div>
          ) : (
            <div className="studio-table-wrap">
              <PaginatedTable key={[search,skillFilter,statusFilter,qualityFilter,collectionFilter,sort,tab].join(":")} className="studio-table">
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox" aria-label={tr("Select all filtered tests (all pages)")} title={tr("Select all filtered tests (all pages)")}
                        ref={input=>{if(input)input.indeterminate=selectedIds.length>0&&!allSelected;}}
                        checked={allSelected} onChange={e=>setSelected(e.target.checked?filteredTests.map(t=>t.id):[])}/>
                    </th>
                    <th scope="col">{tr("Test")}</th>
                    <th scope="col" className="admin-index-secondary-col">{tr("Skill")}</th>
                    <th scope="col" className="admin-index-secondary-col">{tr("Content")}</th>
                    <th scope="col">{tr("Status")}</th>
                    <th scope="col" className="admin-index-actions-col"><span className="admin-index-sr">{tr("Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTests.map((t) => (
                    <tr key={t.id} draggable={section==='folders'&&!busy&&!t.deletedAt} onDragStart={e=>startLibraryDrag(e.dataTransfer,{kind:'tests',ids:selected.includes(t.id)?selected:[t.id]})}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${t.title}`}
                          checked={selected.includes(t.id)}
                          onChange={(e) =>
                            setSelected((prev) =>
                              e.target.checked
                                ? [...prev, t.id]
                                : prev.filter((id) => id !== t.id),
                            )
                          }
                        />
                      </td>
                      <td className="admin-index-title-cell">
                        {t.deletedAt?<strong>{t.title}</strong>:<a className="admin-test-link" href={'/admin/tests/'+encodeURIComponent(t.id)} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0){e.preventDefault();onEditTest(t.id)}}}>{t.title}</a>}
                        {t.passageTitles?.length ? <ul className="admin-passage-list">{t.passageTitles.map((title,i)=><li key={i}>{title}</li>)}</ul>:null}
                        {catalogIssues(t).map(issue=><span className="admin-quality-tag" key={issue}>{issue}</span>)}
                        <div className="admin-index-row-meta">{folderLocation(t.folderId,folders)||tr("Unfiled")}<span className="admin-index-mobile-meta"> · {t.skill==='reading'?tr("Reading"):tr("Listening")} · {t.questions} Q</span></div>
                      </td>
                      <td className="admin-index-secondary-col admin-index-skill">{t.skill}</td>
                      <td className="admin-index-secondary-col">
                        {t.passages} {t.passages===1?tr("part"):tr("parts")} · {t.questions} Q
                      </td>
                      <td>
                        <span
                          className={"admin-status "+t.status}
                          style={{ textTransform: "capitalize" }}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="admin-index-actions-col">
                        {selectedIds.length===0&&<details className="admin-file-menu admin-index-row-menu" name="admin-test-row-actions" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary aria-label={tr("Actions for ")+t.title} title={tr("Actions for ")+t.title}><Ellipsis size={18} aria-hidden="true"/></summary><div onClick={e=>{if((e.target as HTMLElement).closest('button'))e.currentTarget.parentElement?.removeAttribute('open');}}>
                          <button
                            className="studio-quiet"
                            disabled={Boolean(t.deletedAt) || busy}
                            onClick={() => onEditTest(t.id)}
                          >{tr("Edit")}</button>
                          {onRenameTest&&!t.deletedAt&&<button className="studio-quiet" disabled={busy} onClick={()=>{setRenameTest(t);setNewTitle(t.title);}}>{tr("Rename")}</button>}
                          {onDuplicateTest&&!t.deletedAt&&<button className="studio-quiet" disabled={busy} onClick={()=>void run(()=>onDuplicateTest(t.id))}>{tr("Duplicate draft")}</button>}
                          <button
                            className="studio-quiet"
                            onClick={() => onExportTest(t.id)}
                          >{tr("Export")}</button>
                          <button
                            className="studio-quiet studio-danger"
                            disabled={busy}
                            onClick={() => {
                              if (tab === "trash")
                                void run(() => onRestoreTest(t.id));
                              else setDeleteIds([t.id]);
                            }}
                          >
                            {tab === "trash"
                              ? tr("Restore deleted test")
                              : tr("Delete")}
                          </button>
                          <button
                            className="studio-quiet"
                            disabled={Boolean(t.deletedAt) || busy}
                            hidden={tab === "trash"}
                            onClick={() => void run(async () => { await onArchiveToggle(t.id); })}
                          >
                            {t.status === "archived" ? tr("Restore as draft") : tr("Archive")}
                          </button>
                        </div></details>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </PaginatedTable>
            </div>
          )}</section>;

  return (
    <div className="admin-page" style={{ paddingBottom: "40px" }}>
      {renameTest && <dialog open className="studio-modal admin-rename-dialog" aria-label={tr("Rename test")}><form onSubmit={e=>{e.preventDefault();if(!newTitle.trim()||!onRenameTest)return;const id=renameTest.id;void run(async()=>{await onRenameTest(id,newTitle.trim());setRenameTest(null);});}}><h2>{tr("Rename test")}</h2><input aria-label={tr("New test title")} value={newTitle} onChange={e=>setNewTitle(e.target.value)} required maxLength={250}/><div className="studio-actions"><button type="button" className="studio-secondary" onClick={()=>setRenameTest(null)}>{tr("Cancel")}</button><button className="studio-primary" disabled={busy}>{tr("Save title")}</button></div></form></dialog>}
      {purgeIds.length>0&&<ConfirmActionDialog title={tr("Permanently delete tests?")} confirmLabel={tr("Delete permanently")} onCancel={()=>setPurgeIds([])} onConfirm={()=>{const ids=purgeIds;setPurgeIds([]);void run(async()=>{await onPermanentDelete?.(ids);setSelected([])})}}>{purgeIds.length}{tr(" tests, their answer keys and unused audio/images will be deleted permanently. Files shared with other tests are kept. This cannot be undone.")}</ConfirmActionDialog>}
      {tab==='trash'&&<section className="trash-actions studio-panel"><div><h2>{tr("Free up storage")}</h2><p>{tr("Permanently remove deleted tests and media no other test uses.")}</p></div><button className="studio-secondary studio-danger" disabled={busy||!trashedTests.length||!onPermanentDelete} onClick={()=>setPurgeIds(trashedTests.map(t=>t.id))}>{tr("Empty Trash (")}{trashedTests.length})</button></section>}
      {deleteIds.length > 0 && (
        <ConfirmActionDialog
          title={tr("Move tests to Trash?")}
          confirmLabel={tr("Move to Trash")}
          onCancel={() => setDeleteIds([])}
          onConfirm={() => {
            const ids = deleteIds;
            setDeleteIds([]);
            void run(async () => {
              for (const id of ids) await onDeleteTest(id);
            });
          }}
        >
          {deleteIds.length}{tr(" test(s) will be removed from the library. You can restore them from Trash.")}</ConfirmActionDialog>
      )}
      <div className={"studio-page-head "+(showTools?"admin-index-page-head":"")}>
        <div>
          <h1 className="studio-heading">{{overview:"Overview",tests:"Test library",folders:"Folders",upload:"Upload & Import",reports:"Content reports",users:"Students",archive:"Archive",trash:"Trash"}[section]||tr("Admin Studio")}</h1>
          <p className="studio-lead">
            {{overview:"Your library, content and learner progress in one place.",tests:"",folders:"Choose a source or book on the left. Rename or move any folder using its row actions. Reading and Listening live together.",upload:"Choose files or drag them here to preview. Nothing is imported until you confirm.",reports:"Review and resolve content issues reported by learners.",users:"Manage learner accounts and review their attempts.",archive:"Archived tests are hidden from learners. Restore as a draft to review before publishing again.",trash:"Restore tests or permanently delete them to free storage."}[section]}
          </p>
        </div>

        {(section==='overview'||section==='tests'||section==='upload')&&<div className="studio-actions">
          {section!=='upload'&&<button className="studio-primary" onClick={onNewTest}>
            <Plus size={16}/>{tr(" New test")}</button>}
          {section==='tests'&&<button className="studio-secondary" onClick={()=>go('/admin/upload')}><Upload size={16}/>{tr(" Import")}</button>}
          {section!=='tests'&&<><button className="studio-secondary" onClick={()=>onOpenUpload('reading')}>
            <Upload size={16}/>{tr(" Upload Reading")}</button><button className="studio-secondary" onClick={()=>onOpenUpload('listening')}><Upload size={16}/>{tr(" Upload Listening")}</button></>}
        </div>}
      </div>

      {section === "upload" && <><MediaStorageStatus/><div className="collection-view-tabs" aria-label={tr("Upload skill")}>{(['reading','listening'] as const).map(skill=><button key={skill} aria-pressed={uploadSkill===skill} className={uploadSkill===skill?'active':''} onClick={()=>setUploadSkill(skill)}>{tr("Upload ")}{skill==='reading'?tr("Reading"):tr("Listening")}</button>)}</div><section
        className="admin-dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void onUploadFiles(Array.from(e.dataTransfer.files),uploadSkill);
        }}
      >
        <strong>{tr("Drop ")}{uploadSkill==='reading'?tr("Reading"):tr("Listening")}{tr(" ZIP, HTML, or JSON tests here")}</strong>
        <p>
          {uploadSkill==='listening'?tr("Include the audio files inside the ZIP. Review recordings and transcripts before importing."):tr("Include the passages, questions and diagrams. Review the test before importing.")}
        </p>
        <button
          className="studio-secondary"
          onClick={() => folderInput.current?.click()}
        >{tr("Upload ")}{uploadSkill==='reading'?tr("Reading"):tr("Listening")}{tr(" folder")}</button>
        <input
          ref={(e) => {
            folderInput.current = e;
            if (e) e.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void onUploadFiles(Array.from(e.target.files),uploadSkill);
            e.target.value = "";
          }}
        />
      </section></>}
      {section === "overview" && <><AdminDashboard tests={tests} learners={learners} reports={reports} onNavigate={go} onReview={()=>go('/admin/tests?quality=review')}/><details className="admin-storage-details"><summary>{tr("Storage & usage")}</summary><StorageOverview tests={tests}/></details></>}
      {section === "upload" && <section className="studio-panel"><h2>{tr("Before you import")}</h2><ol><li>{tr("Choose ZIP, HTML, JSON files or a folder.")}</li><li>{tr("Review tests, passages, questions and warnings.")}</li><li>{tr("Select tests, adjust names, destination and status.")}</li><li>{tr("Confirm to upload images and save tests.")}</li></ol><p>{tr("Tests import as drafts by default. Select Published in the preview only when they are ready for learners.")}</p></section>}
      {/* Test Bank & Archive Tab */}
      {(tab === "tests" || tab === "archive" || tab === "trash") && (
        <div className={"studio-panel "+(section!=='folders'?'admin-index-panel':'')}>
          {section === "folders" && <FolderManager tests={tests} folders={folders} value={collectionFilter} skill={skillFilter==='listening'?'listening':'reading'} onSkillChange={skill=>{setSkillFilter(skill);setCollectionFilter('');setSelected([]);}} onOpen={id=>{setCollectionFilter(id);setSelected([]);}} onChange={onFolderChange} onMoveTests={onSetCollection} onCopyTests={onCopyTests} selectedTests={selected} onClearTests={()=>setSelected([])} onDelete={onDeleteFolders|| (async()=>{throw new Error("Folder saving unavailable.");})}>{renderTestList()}</FolderManager>}
          {section!=="folders"&&renderTestList()}
          {section==="tests"&&<ReadingRepairPanel onApplied={onReadingRepairsApplied}/>}
          {section==="tests"&&<ListeningRepairPanel onApplied={onReadingRepairsApplied}/>}
          {section==="tests"&&<AdminCoverAssignmentPanel onApplied={onReadingRepairsApplied}/>}
        </div>
      )}

      {/* Content Reports Tab */}
      {tab === "reports" && (
        <div className="studio-panel">
          <div className="studio-heading-line" style={{ marginBottom: "16px" }}>
            <h3 style={{ margin: 0 }}>{tr("Student Content Reports")}</h3>
            <Select
              className="studio-select"
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value as any)}
            >
              <option value="all">{tr("All Reports")}</option>
              <option value="open">{tr("Open Issues Only")}</option>
              <option value="resolved">{tr("Resolved")}</option>
            </Select>
          </div>

          <div className="admin-filters"><label>{tr("Search reports")}<input value={reportSearch} onChange={e=>setReportSearch(e.target.value)} placeholder={tr("Test title, message or category")}/></label><label>{tr("Category")}<select value={reportCategory} onChange={e=>setReportCategory(e.target.value)}><option value="">{tr("All categories")}</option>{[...new Set(reports.map(r=>r.category))].sort().map(v=><option key={v}>{v}</option>)}</select></label><span role="status">{filteredReports.length}{tr(" reports")}</span><button className="studio-secondary" disabled={!filteredReports.length} onClick={()=>downloadCsv('content-reports.csv',[['Test','Question','Category','Message','Status','Created'],...filteredReports.map(r=>[r.testTitle,r.question,r.category,r.message,r.status,new Date(r.createdAt).toISOString()])])}>{tr("Export CSV")}</button></div>
          {filteredReports.length === 0 ? (
            <div className="studio-empty">{tr("No content reports matching filter.")}</div>
          ) : (
            <div style={{ display: "grid", gap: "14px" }}>
              {filteredReports.map((report) => (
                <article key={report.id} className="study-note">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      className="studio-tag"
                      style={{ textTransform: "uppercase" }}
                    >
                      {report.status}
                    </span>
                    <span className="studio-small">
                      {new Date(report.createdAt).toLocaleString()}{tr(" · Category:")}{" "}
                      {report.category}
                    </span>
                  </div>

                  <h4 style={{ margin: "8px 0 4px", fontSize: "15px" }}>
                    {report.testTitle}{tr(" — Question ")}{report.question || tr("General")}
                  </h4>

                  <p
                    style={{
                      margin: "0 0 12px",
                      fontSize: "13px",
                      color: "var(--studio-ink)",
                    }}
                  >
                    "{report.message}"
                  </p>

                  <button className="studio-secondary" disabled={!tests.some(t=>t.id===report.testId&&!t.deletedAt)} onClick={()=>onEditTest(report.testId)}>{tr("Open test editor")}</button>
                  <button
                    className="studio-quiet"
                    disabled={busy}
                    onClick={() => void run(()=>onToggleReportStatus(report))}
                  >
                    {report.status === "resolved"
                      ? tr("Reopen Issue")
                      : tr("Mark as Resolved")}
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Learners Management Tab */}
      {tab === "users" && (
        <div className="studio-panel">
          <div className="studio-heading-line">
            <h3 style={{ margin: 0 }}>{tr("Learner Accounts & Suspension")}</h3>
            <button className="studio-primary" onClick={onViewStudents}>{tr("View attempts and scores →")}</button>
          </div>
          <p className="studio-small" style={{ margin: "6px 0 16px" }}>{tr("Manage registered student accounts. Real suspension is enforced via Firestore security rules and backend server gates to prevent unauthorized access.")}</p>

          {learners.length === 0 ? (
            <div className="studio-empty">{tr("No registered learner profiles found yet.")}</div>
          ) : (
            <div className="studio-table-wrap">
              <PaginatedTable className="studio-table">
                <thead>
                  <tr>
                    <th>{tr("Learner Name")}</th>
                    <th>Email</th>
                    <th>{tr("Target Band")}</th><th>{tr("Created")}</th>
                    <th>{tr("Status")}</th>
                    <th>{tr("Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {learners.map((learner) => (
                    <tr key={learner.id}>
                      <td>
                        <strong>{learner.name || "Anonymous Learner"}</strong>
                        <br />
                        <span className="studio-small">{learner.id}</span>
                      </td>
                      <td>{learner.email}</td>
                      <td>{learner.target}</td><td>{learner.createdAt?new Date(learner.createdAt).toLocaleString():tr("Not recorded")}</td>
                      <td>
                        <span
                          className={`studio-tag ${
                            learner.status === "suspended"
                              ? "studio-danger"
                              : ""
                          }`}
                        >
                          {learner.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <button className="studio-quiet" onClick={()=>go("/admin/students/"+encodeURIComponent(learner.id))}>{tr("Manage account")}</button>
                        {learner.id !== adminUid ? (
                          <button
                            className={`studio-quiet ${
                              learner.status === "suspended"
                                ? ""
                                : "studio-danger"
                            }`}
                            onClick={async () => {
                              const newStatus =
                                learner.status === "suspended"
                                  ? "active"
                                  : "suspended";
                              await onToggleLearnerStatus(
                                learner.id,
                                newStatus,
                              );
                              onNotify(`Learner account ${newStatus}.`);
                            }}
                          >
                            {learner.status === "suspended"
                              ? tr("Activate Account")
                              : tr("Suspend Account")}
                          </button>
                        ) : (
                          <span className="studio-small">{tr("Current Admin")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </PaginatedTable>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

