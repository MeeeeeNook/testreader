import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {enhanceListeningQuestionLayout} from '../src/components/ListeningQuestionMedia';

test('a Listening two-cell map gets one keyboard/touch button and stacked layout without replacing the answer slot',()=>{
 const {document}=parseHTML('<div id="target"><table><tbody><tr><td><img src="/diagram.png" alt="Park"></td><td><span data-slot="s7"></span></td></tr></tbody></table></div>');
 const root=document.getElementById('target')!,slot=root.querySelector('[data-slot]');
 enhanceListeningQuestionLayout(root);enhanceListeningQuestionLayout(root);
 assert.equal(root.querySelectorAll('.listening-map-layout[role="presentation"]').length,1);
 assert.equal(root.querySelectorAll('button[data-diagram-trigger]').length,1);
 assert.equal(root.querySelector('button')!.getAttribute('aria-label'),'Enlarge Park');
 assert.equal(root.querySelector('[data-slot]'),slot);
});
test('real table gets a localized scroll region and keeps exact labels, input position and reading order',()=>{
 const {document}=parseHTML('<div id="target"><table><caption>Important buildings</caption><tbody><tr><th>Buildings</th><th>Where</th><th>Notes</th></tr><tr><td>Roman Baths</td><td>central area</td><td>A Roman <span data-slot="s9"></span> was found</td></tr></tbody></table></div>');
 const root=document.getElementById('target')!,table=root.querySelector('table'),old=table?.innerHTML;
 enhanceListeningQuestionLayout(root);
 const scroll=root.querySelector('.listening-table-scroll');
 assert.equal(scroll?.getAttribute('role'),'region');
 assert.equal(scroll?.getAttribute('aria-label'),'Important buildings');
 assert.equal(scroll?.getAttribute('tabindex'),'0');
 assert.equal(table?.innerHTML,old);
});
test('Stevenson single picture/controls row may have inert filler; another real row or merged cell prevents flattening',()=>{
 const old='<tr><td><img alt="Stevenson" src="/map.png"></td><td><span data-slot="s4"></span></td></tr>';
 const filler='<tr><td>&nbsp;</td><td><p>  </p></td></tr>';
 const authored='<tr><td>Actual directions</td><td><span data-slot="s5"></span></td></tr>';
 const {document}=parseHTML('<div id="target"><table><tbody>'+old+filler+'</tbody></table><table><tbody>'+old+authored+'</tbody></table><table><tbody>'+old+filler.replace('<td>','<td colspan="2">')+'</tbody></table></div>');
 const root=document.getElementById('target')!,slots=[...root.querySelectorAll('[data-slot]')];
 enhanceListeningQuestionLayout(root);
 const tables=[...root.querySelectorAll('table')];
 assert.equal(tables[0].classList.contains('listening-map-layout'),true);
 assert.equal(tables[0].querySelectorAll('.listening-map-empty-row').length,1);
 assert.equal(tables[1].classList.contains('listening-map-layout'),false);
 assert.equal(tables[2].classList.contains('listening-map-layout'),false);
 assert.deepEqual([...root.querySelectorAll('[data-slot]')],slots);
});
