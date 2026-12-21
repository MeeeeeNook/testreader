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
