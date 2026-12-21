import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
const {window}=parseHTML('<html><body></body></html>');Object.assign(globalThis,{window,document:window.document});
const {collapseBlankParagraphs}=await import('../src/services/blankParagraphs');
const {isShortChoice}=await import('../src/components/QuestionLayout');
test('blank spacer paragraphs are dropped but content and answer slots stay',()=>{
 const html=collapseBlankParagraphs('<p>One</p><p> </p><p><br></p><p>&nbsp;</p><p><strong></strong></p><p><strong>Kept</strong></p><p><span data-slot="s1"></span></p><p><img src="x.png"></p><p>Two</p>');
 assert.equal((html.match(/<p/g)||[]).length,5);assert.match(html,/data-slot="s1"/);assert.match(html,/x\.png/);
});
test('True/False/Not Given lists become tap chips, long lists stay dropdowns',()=>{
 assert.equal(isShortChoice([{value:'TRUE',label:'TRUE'},{value:'FALSE',label:'FALSE'},{value:'NOT GIVEN',label:'NOT GIVEN'}]),true);
 assert.equal(isShortChoice('ABCDEFG'.split('').map(v=>({value:v,label:v}))),false);
 assert.equal(isShortChoice([{value:'A',label:'A very long heading text here'},{value:'B',label:'B'}]),false);
});
