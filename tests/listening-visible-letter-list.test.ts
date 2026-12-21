import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {cleanLayout} from '../src/services/importer';
test('literal lettered paragraphs survive the actual sanitizer, while an HTML list type alone does not',()=>{
 const dom=new JSDOM('');
 const previousNode=Object.getOwnPropertyDescriptor(globalThis,'Node'),previousDoc=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'Node',{value:dom.window.Node,configurable:true});
 Object.defineProperty(globalThis,'document',{value:dom.window.document,configurable:true});
 try{
  const slot='<span data-slot="synthetic"></span>';
  const before=cleanLayout('<ol type="A"><li>Example one</li><li>Example two</li></ol>'+slot);
  const after=cleanLayout('<p><strong>A.</strong> Example one</p><p><strong>B.</strong> Example two</p>'+slot);
  assert.match(before,/<ol><li>Example one<\/li><li>Example two<\/li><\/ol>/);
  assert.match(after,/<p><strong>A\.<\/strong> Example one<\/p><p><strong>B\.<\/strong> Example two<\/p>/);
  assert.ok(before.endsWith(slot)&&after.endsWith(slot));
 }finally{
  if(previousNode)Object.defineProperty(globalThis,'Node',previousNode);else Reflect.deleteProperty(globalThis,'Node');
  if(previousDoc)Object.defineProperty(globalThis,'document',previousDoc);else Reflect.deleteProperty(globalThis,'document');
  dom.window.close();
 }
});

test('three separately reviewed intrinsic label waves pin 22 distinct tests and 24 unique sections',async()=>{
 const {intrinsicListeningLabelPins}=await import('../src/services/listeningIntrinsicLabelPins');
 const all=Object.entries(intrinsicListeningLabelPins);
 assert.equal(all.length,4);
 const groups=all.filter(([,scope])=>Object.keys(scope).length>2);
 const held=all.find(([,scope])=>Object.keys(scope).length===2);
 assert.ok(held&&Object.values(held[1]).every(parts=>parts.length===1&&parts[0]==='p1'));
 assert.equal(groups.length,3);
 assert.ok(groups.every(([digest,scope])=>/^[0-9a-f]{64}$/.test(digest)&&Object.keys(scope).length>=7&&Object.keys(scope).length<=8));
 const ids=groups.flatMap(([,scope])=>Object.keys(scope));
 assert.equal(ids.length,22);assert.equal(new Set(ids).size,22);
 const parts=groups.flatMap(([,scope])=>Object.values(scope).flat());
 assert.equal(parts.length,24);assert.ok(parts.every(p=>/^p[123]$/.test(p)));
});
