import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {containReadingQuestionTables} from '../src/components/ReadingQuestionTables';
test('only Reading multi-column response tables get a local keyboard scroll region; nothing is reflowed or replicated',()=>{
 const {document}=parseHTML('<div id="root"><table><caption>Product comparison</caption><tbody><tr><td colspan="4">Prompt</td></tr><tr><td>1</td><td>2</td><td>3</td><td><span data-slot="s1"></span></td></tr></tbody></table><table><tbody><tr><td>Prompt</td><td><span data-slot="s2"></span></td></tr><tr><td>Prompt</td><td>Option</td></tr></tbody></table><table><tbody><tr><td>A</td><td>B</td><td>C</td></tr><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table></div>');
 const root=document.getElementById('root')!, authored=root.querySelector('table')!, old=authored.innerHTML, controls=[...root.querySelectorAll('[data-slot]')];
 containReadingQuestionTables(root);containReadingQuestionTables(root);
 const regions=[...root.querySelectorAll('.reading-question-table-scroll')];
 assert.equal(regions.length,1);
 assert.equal(regions[0].getAttribute('tabindex'),'0');
 assert.equal(regions[0].getAttribute('aria-label'),'Product comparison');
 assert.equal(regions[0].querySelector('table'),authored);
 assert.equal(authored.innerHTML,old);
 assert.deepEqual([...root.querySelectorAll('[data-slot]')],controls);
});
