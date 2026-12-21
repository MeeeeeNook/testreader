import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {groupDiagramBatch,parseDiagramBatch,planDiagramBatch,prepareDiagramBatch} from '../src/services/readingDiagramBatch';
import {cleanLayout} from '../src/services/importer';
import type {SourceMeta,SourcePart} from '../src/services/readingPatch';

const pngBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6n0AAAAASUVORK5CYII=';
const original="<p data-sample='retain bytes'>Diagram labels</p>\n<p>Diagram not cached (one.png).</p>\n<p><span>Diagram not cached (two.jpg).</span></p>\n<p><span data-slot='s0'></span></p>";
const row={testId:'test-one',sectionId:'p0',baselineUpdatedAt:100,filename:'one.png',before:original,alt:'Seed drill outline',pngBase64,evidence:'Fixture for syntax and restoration'};
const batch=(items:unknown[])=>JSON.stringify({format:'ielts-reading-diagram-batch',version:1,items});
const meta:SourceMeta={id:'test-one',skill:'reading',updatedAt:100,sectionSummaries:[{id:'p0'},{id:'p1'}]};
const p0:SourcePart={id:'p0',index:0,title:'First',passageHtml:'<h2>First</h2>',questionHtml:original,questions:[{number:1,kind:'fill_blank'}],slots:{s0:{id:'s0',numbers:[1],type:'text',label:'',options:[]}}};
const p1:SourcePart={...p0,id:'p1',index:1,questionHtml:'Unaffected'};
const decode=async()=>({width:1,height:1});

test('batch restores reviewed diagrams in a shared test and preserves all other HTML, keys and slots',async()=>{
 const dom=new JSDOM('<!doctype html>');
 Object.assign(globalThis,{document:dom.window.document,Node:dom.window.Node});
 try{
  const prepared=await prepareDiagramBatch(parseDiagramBatch(batch([row,{...row,filename:'two.jpg',alt:'Front wheel'}])),decode);
  assert.equal(groupDiagramBatch(prepared).size,1);
  const p=planDiagramBatch(prepared,meta,[p1,p0]);
  const wanted=original.replace('<p>Diagram not cached (one.png).</p>','<img src="data:image/png;base64,'+pngBase64+'" alt="Seed drill outline">')
   .replace('<span>Diagram not cached (two.jpg).</span>','<img src="data:image/png;base64,'+pngBase64+'" alt="Front wheel">');
  assert.equal(p.questionHtml.get('p0'),wanted);
  assert.equal(p.questionHtml.size,1);
  assert.equal(p.parts[0].slots,p0.slots);
  assert.equal(p.parts[0].questions,p0.questions);
  assert.equal(p.parts[1],p1);
  assert.equal(p0.questionHtml,original);
  assert.match(cleanLayout(wanted),/data-slot="s0"/);
  assert.throws(()=>planDiagramBatch(prepared,{...meta,updatedAt:101},[p0,p1]),/changed since/);
  assert.throws(()=>planDiagramBatch(prepared,meta,[{...p0,questionHtml:p0.questionHtml+' '},p1]),/layout no longer/);
  const ambiguous=original+'<div>Diagram not cached (one.png).</div>';
  assert.throws(()=>planDiagramBatch([{...prepared[0],before:ambiguous}],meta,[{...p0,questionHtml:ambiguous}]),/exactly one/);
 }finally{dom.window.close();}
});

test('batch rejects injected layout overrides, repeats, bad base64 and mixed baseline revisions',async()=>{
 for(const item of [{...row,after:'<script>bad</script>'},{...row,pngBase64:'https://not.image/'},{...row,pngBase64:'data:image/png;base64,'+pngBase64},{...row,alt:''}]){
  assert.throws(()=>parseDiagramBatch(batch([item])),/fields|invalid/);
 }
 assert.throws(()=>parseDiagramBatch(batch([row,row])),/repeated/);
 assert.throws(()=>parseDiagramBatch(batch([row,{...row,filename:'two.jpg',baselineUpdatedAt:101}])),/one baseline revision/);
 await assert.rejects(prepareDiagramBatch(parseDiagramBatch(batch([{...row,pngBase64:Buffer.alloc(45).toString('base64')}])) ,decode),/not a PNG/);
});

test('Listening diagram format only applies to a published Listening section and leaves its audio intact',async()=>{
 const dom=new JSDOM('<!doctype html>');
 Object.assign(globalThis,{document:dom.window.document,Node:dom.window.Node});
 try{
  const listeningBatch=JSON.stringify({format:'ielts-listening-diagram-batch',version:1,items:[row]});
  assert.throws(()=>parseDiagramBatch(listeningBatch,'reading'),/reviewed Reading diagrams/);
  assert.throws(()=>parseDiagramBatch(batch([row]),'listening'),/reviewed Listening diagrams/);
  const prepared=await prepareDiagramBatch(parseDiagramBatch(listeningBatch,'listening'),decode);
  const test={...meta,skill:'listening',status:'published',sectionSummaries:[{id:'p0'},{id:'p1'},{id:'p2'},{id:'p3'}]};
  const part={...p0,audio:'https://media.example/same.mp3',audioStart:0,audioEnd:123.25,position:1};
  const sections=[part,p1,{...p1,id:'p2',index:2},{...p1,id:'p3',index:3}];
  const result=planDiagramBatch(prepared,test,sections,'listening');
  assert.match(result.questionHtml.get('p0')!,/data:image\/png;base64,/);
  assert.doesNotMatch(result.questionHtml.get('p0')!,/Diagram not cached \(one.png\)/);
  assert.match(result.questionHtml.get('p0')!,/Diagram not cached \(two.jpg\)/);
  assert.deepEqual({...result.parts[0],questionHtml:part.questionHtml},part);
  assert.equal(result.parts[3],sections[3]);
  assert.throws(()=>planDiagramBatch(prepared,{...test,status:'draft'},sections,'listening'),/Only published Listening/);
  assert.throws(()=>planDiagramBatch(prepared,{...test,deletedAt:1},sections,'listening'),/skill changed/);
  assert.throws(()=>planDiagramBatch(prepared,{...test,skill:'reading'},sections,'listening'),/skill changed/);
  assert.throws(()=>planDiagramBatch(prepared,test,sections,'reading'),/skill changed/);
  assert.throws(()=>planDiagramBatch(prepared,{...test,updatedAt:101},sections,'listening'),/changed since/);
 }finally{dom.window.close();}
});
