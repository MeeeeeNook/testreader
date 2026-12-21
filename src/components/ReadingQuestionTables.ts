// Only enhance Reading question data tables; leave layouts, maps and passage
// tables untouched. Move the table as one node so answer portals retain identity.
export function containReadingQuestionTables(root:HTMLElement){
 for(const [index,table] of [...root.querySelectorAll<HTMLTableElement>('table')].entries()){
  if(table.parentElement?.classList.contains('reading-question-table-scroll')||table.matches('table table')||table.querySelector('table,img')||!table.querySelector('[data-slot]'))continue;
  const rows=[...table.querySelectorAll('tr')];
  const cols=rows.map(row=>[...row.children].filter(cell=>cell.matches('th,td')).reduce((n,c)=>n+Math.max(1,Math.min(20,Number(c.getAttribute('colspan'))||1)),0));
  if(!cols.some(c=>c>=3)||rows.length<2)continue;
  const frame=table.ownerDocument.createElement('div');
  frame.className='reading-question-table-scroll';frame.tabIndex=0;
  frame.setAttribute('role','region');
  frame.setAttribute('aria-label',table.querySelector('caption')?.textContent?.trim()||'Reading question table '+(index+1)+' (scroll horizontally if needed)');
  table.replaceWith(frame);frame.append(table);
 }
}
