import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {missingReadingDiagrams,diagramPngData,replaceMissingReadingDiagram} from '../src/components/AdminDiagramRepair';
import {cleanLayout} from '../src/services/importer';
import type {EditablePart} from '../src/types';

const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6n0AAAAASUVORK5CYII=';
const file=(data:Buffer=Buffer.from(png,'base64'),name='seed-drill.png',type='image/png')=>new File([new Uint8Array(data)],name,{type});
const decode=async()=>({width:1,height:1});
const sample:EditablePart={
 id:'p0',title:'Seed Drill',passageHtml:'<p>Diagram not cached (seed-wheel.png).</p><p>A wheel drove the feed.</p>',
 questionHtml:'<p>Label the figure.</p><p><span>Diagram not cached (seed-drill.png).</span></p><p>Question 1: <span data-slot="s0"></span></p><p><em>Not a notice: Diagram not cached (other.png).</em></p>',
 slots:{s0:{id:'s0',numbers:[1],type:'text',label:'',options:[]}},
 questions:[{number:1,kind:'fill_blank',answer:'wheel',explanationHtml:'<p>Existing key.</p>'}],
};
function dom(){
 const value=new JSDOM('<!doctype html>');
 Object.assign(globalThis,{window:value.window,document:value.window.document,Node:value.window.Node});
 return value;
}

test('Admin Reading diagram repair inserts exactly one inline PNG without changing question controls or private keys',async()=>{
 const browser=dom();
 try{
  const targets=missingReadingDiagrams(sample);
  assert.deepEqual(targets.map(({field,filename})=>({field,filename})),[
   {field:'passageHtml',filename:'seed-wheel.png'},{field:'questionHtml',filename:'seed-drill.png'},
  ]);
  const src=await diagramPngData(file(),decode);
  assert.equal(src,'data:image/png;base64,'+png);
  const patch=replaceMissingReadingDiagram(sample,targets[1],src,'Seed drill showing the seed box and wheels');
  assert.equal(patch.before,sample.questionHtml);
  assert.equal(patch.after,sample.questionHtml.replace('<span>Diagram not cached (seed-drill.png).</span>',
      '<img src="'+src+'" alt="Seed drill showing the seed box and wheels">'));
  const persisted=cleanLayout(patch.after);
  assert.match(cleanLayout(persisted),/data:image\/png;base64,/);
  assert.match(persisted,/data-slot="s0"/);
  assert.equal(sample.questions[0].answer,'wheel');
  assert.equal(missingReadingDiagrams({...sample,questionHtml:persisted}).length,1);
  assert.throws(()=>replaceMissingReadingDiagram({...sample,questionHtml:'<p>Already fixed.</p>'},targets[1],src,'Description'),/notice changed/);
  assert.throws(()=>replaceMissingReadingDiagram(sample,targets[1],src,'  '),/image description/);
  assert.throws(()=>replaceMissingReadingDiagram({...sample,passageHtml:'x'.repeat(870500)},targets[1],src,'Description'),/size limit/);
 }finally{browser.window.close();}
});

test('Admin diagram input rejects oversized, renamed, malformed and undecodable images',async()=>{
 await assert.rejects(diagramPngData(file(Buffer.alloc(45*1024+1)),decode),/45 KiB/);
 await assert.rejects(diagramPngData(file(Buffer.alloc(50)),decode),/not a PNG/);
 await assert.rejects(diagramPngData(file(undefined,'seed.svg','image/png'),decode),/Choose a PNG/);
 await assert.rejects(diagramPngData(file(),async()=>{throw Error('broken') }),/could not be opened/);
 await assert.rejects(diagramPngData(file(),async()=>({width:1,height:2})),/dimensions could not be verified/);
 const big=Buffer.from(png,'base64');big.writeUInt32BE(4096,16);
 await assert.rejects(diagramPngData(file(big),decode),/2,048 pixels/);
});
