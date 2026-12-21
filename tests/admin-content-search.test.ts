import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {adminEditorResultPath,initialEditorPartIndex,scanAdminContent,searchableVisibleText,sectionSearchDocs} from '../src/services/adminContentSearch';
import {parseRoute} from '../src/services/browserHistory.js';
import type {TestMeta} from '../src/types';
function testRow(i:number,opts:Partial<TestMeta>={}):TestMeta{
 return {id:'test_'+i,title:'Test '+i,skill:'reading',status:'published',source:'fixture',access:'free',duration:60,passages:1,questions:13,createdAt:1,updatedAt:1,...opts};
}
const browser=new JSDOM('');Object.assign(globalThis,{document:browser.window.document});
test('indexes normalized visible passage and question content plus labels/options, not solutions or HTML',()=>{
 const visible=searchableVisibleText('<p>A <strong>strange</strong><em>ly</em> broad scene.</p><p>Diagram not cached</p><span hidden>Hide me</span><b style="display:none">hidden style</b><script>secret</script><em aria-hidden="true">hidden aria</em><div data-slot="p0">source placeholder secret</div><div class="result-explain">answer details</div><span>safe &amp; sound</span>');
 assert.equal(visible,'A strangely broad scene. Diagram not cached safe & sound');
 const docs=sectionSearchDocs({id:'p0',title:'Passage',index:0,questionHtml:'<p>Choose a phrase.</p><p>Diagram not cached</p>',slots:{s1:{label:'A plausible prompt',correct:'private',options:[{label:'An actual choice',value:'private choice id',answer:'private'}]}},...{answer:'private'}});
 assert.deepEqual(docs.map(d=>d.text),['Passage','Choose a phrase. Diagram not cached','A plausible prompt','An actual choice']);
 assert.ok(docs.every(d=>d.partId==='p0'&&d.partNumber===1));
});
test('literal, case-insensitive search returns all matching records, honors skill and reports partial content',async()=>{
 const tests=[...Array.from({length:32},(_,i)=>testRow(i,{title:'Red [plant] '+i})),testRow(44,{skill:'listening',title:'[plant] listening'})];
 const seen:string[]=[];
 const result=await scanAdminContent(tests,'reading',' [PLANT] ',async(t)=>{
  seen.push(t.id);
  if(t.id==='test_2')throw Error('read failure');
  return {docs:sectionSearchDocs({id:'px',title:'Choices',index:1,questionHtml:'<p>Does the [Plant] grow?</p>'}),reused:t.id==='test_0',partial:t.id==='test_3'};
 },new AbortController().signal);
 assert.equal(seen.length,32);
 assert.equal(result.matches.length,32);      // render pagination never truncates the scan
 assert.deepEqual(result.failed.map(r=>r.id),['test_2','test_3']);
 assert.equal(result.matches.find(m=>m.id==='test_3')?.hits[1].partId,'px');
 assert.deepEqual(result.progress,{total:32,processed:32,succeeded:30,failures:2,reused:1});
});
test('never launches more than four content reads or queues new reads after Cancel',async()=>{
 const tests=Array.from({length:20},(_,i)=>testRow(i,{title:'Title '+i}));
 const cancel=new AbortController();
 const open:(()=>void)[]=[];let active=0;let high=0;
 const reportPromise=scanAdminContent(tests,'all','Title',async()=>{
   active++;high=Math.max(active,high);
   await new Promise<void>(resolve=>open.push(resolve));
   active--;return {docs:[],reused:false};
 },cancel.signal);
 assert.equal(high,4);
 cancel.abort();open.forEach(resolve=>resolve());
 const report=await reportPromise;
 assert.equal(open.length,4);
 assert.equal(report.progress.processed,0);
 assert.equal(report.matches.length,20);     // metadata titles are already available; content coverage is zero
 assert.equal(report.canceled,true);
});
test('Admin-only route and passage deep links preserve normal editor selection fallback',()=>{
 assert.deepEqual(parseRoute('/admin/search'),{name:'admin',section:'search'});
 assert.equal(adminEditorResultPath('test_a','p2'),'/admin/tests/test_a?part=p2');
 assert.equal(initialEditorPartIndex([{id:'p0'},{id:'p1'}],'p1'),1);
 assert.equal(initialEditorPartIndex([{id:'p0'}],'unknown'),0);
});
test('no searching on mount/input and only current-owner exact sections are loaded',async()=>{
 const view=readFileSync(new URL('../src/components/AdminContentSearchView.tsx',import.meta.url),'utf8');
 const client=readFileSync(new URL('../src/services/adminContentSearchClient.ts',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 assert.match(view,/useEffect\(\(\)=>\(\)=>\{active\.current\?\.abort\(\);/);
 assert.match(view,/<form onSubmit=\{e=>void run\(e\)\}/);
 assert.match(view,/onChange=\{e=>setQuery\(e\.target\.value\)\}/);
 assert.match(client,/getDocsFromServer\(collection\(db,'tests',test\.id,'sections'\)\)/);
 assert.doesNotMatch(client,/collection\([^\n]+(?:'users'|'test_keys')/);
 assert.match(app,/page\.section === "search" && userRole === "admin"/);
 const {createOwnerSearchLoader}=await import('../src/services/adminContentSearchClient');
 assert.throws(()=>createOwnerSearchLoader().ownerId(),/Verified owner access/);
});
