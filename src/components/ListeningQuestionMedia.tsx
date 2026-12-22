import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useState,type CSSProperties} from 'react';
import {Maximize,Minus,Plus,X} from 'lucide-react';
import {Modal} from './Modal';

export type ListeningImage={src:string;alt:string};
function pictureOnly(cell:HTMLElement){
 return !!cell.querySelector('img')&&!cell.querySelector('[data-slot],table')&&!cell.textContent?.trim();
}
// Upgrade presentational wrappers only, after sanitizing. Original response nodes
// stay in document order and keep the same React portal targets.
export function enhanceListeningQuestionLayout(root:HTMLElement){
 for(const [index,table] of [...root.querySelectorAll<HTMLTableElement>('table')].entries()){
  const rows=[...table.querySelectorAll('tr')].filter(row=>row.closest('table')===table);
  const cells=(rows.length?[...rows[0].children].filter(e=>e.matches('td')):[]) as HTMLElement[];
  const filler=rows.slice(1);
  const inert=(row:HTMLElement)=>!row.textContent?.trim()&&!row.querySelector('img,svg,table,[data-slot],a,button,input,select,textarea,video,audio,th,[rowspan],[colspan]');
  if(!table.querySelector('caption,thead,tfoot,th,table,[rowspan],[colspan]')&&cells.length===2&&cells.some(pictureOnly)&&cells.some(c=>!!c.querySelector('[data-slot]'))&&filler.every(inert)){
   table.classList.add('listening-map-layout');
   table.setAttribute('role','presentation');
   for(const row of filler)row.classList.add('listening-map-empty-row');
   continue;
  }
  if(table.parentElement?.classList.contains('listening-table-scroll'))continue;
  const frame=table.ownerDocument.createElement('div');
  frame.className='listening-table-scroll';frame.tabIndex=0;
  frame.setAttribute('role','region');
  frame.setAttribute('aria-label',table.querySelector('caption')?.textContent?.trim()||'Question table '+(index+1)+' (scroll horizontally if needed)');
  table.replaceWith(frame);frame.append(table);
  if(table.querySelector('td:nth-child(3),th:nth-child(3)')){
   const hint=table.ownerDocument.createElement('p');hint.className='listening-table-scroll-hint';hint.textContent='Swipe or scroll to see all columns';
   frame.before(hint);
  }
 }
 for(const img of root.querySelectorAll<HTMLImageElement>('img')){
  if(!img.getAttribute('src')||img.closest('button,a,[data-slot]'))continue;
  const inline=img.ownerDocument.createElement('button');
  inline.type='button';inline.className='listening-diagram-trigger';inline.dataset.diagramTrigger='';
  inline.setAttribute('aria-label','Enlarge '+(img.alt.trim()||'question image'));
  inline.setAttribute('aria-haspopup','dialog');
  const caption=img.ownerDocument.createElement('span');
  caption.className='listening-diagram-zoom-label';caption.setAttribute('aria-hidden','true');caption.textContent='Enlarge image';
  img.replaceWith(inline);inline.append(img,caption);
 }
}
const levels=[1,1.35,1.75,2.25,3];
export function ListeningDiagramDialog({image,onClose}:{image:ListeningImage;onClose:()=>void}) {
 const {ui:tr}=useUiLocale();
 const [zoom,setZoom]=useState(0);
 return <Modal className="listening-diagram-dialog" label={tr("Enlarged question image")} onClose={onClose}>
  <header className="listening-diagram-header">
   <h2>{tr("Question image")}</h2>
   <button type="button" className="listening-viewer-button" aria-label={tr("Close enlarged image")} onClick={onClose}><X size={19}/></button>
  </header>
  <div className="listening-diagram-actions" aria-label={tr("Image zoom controls")}>
   <button type="button" className="listening-viewer-button" aria-label={tr("Zoom out")} disabled={!zoom} onClick={()=>setZoom(z=>Math.max(0,z-1))}><Minus size={18}/></button>
   <output aria-live="polite">{Math.round(levels[zoom]*100)}%</output>
   <button type="button" className="listening-viewer-button" aria-label={tr("Zoom in")} disabled={zoom===levels.length-1} onClick={()=>setZoom(z=>Math.min(levels.length-1,z+1))}><Plus size={18}/></button>
   <button type="button" className="listening-viewer-button listening-viewer-fit" onClick={()=>setZoom(0)}><Maximize size={16}/>{tr(" Fit")}</button>
  </div>
  <div className="listening-diagram-pan" tabIndex={0} aria-label={tr("Question image, scroll to pan after zooming")} style={{'--diagram-zoom':levels[zoom]} as CSSProperties}>
   <img src={image.src} alt={image.alt}/>
  </div>
 </Modal>;
}
