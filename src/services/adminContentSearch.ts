import type {TestMeta} from '../types';

export type SearchScope='reading'|'listening'|'all';
export type SearchPart = {id:string;title?:string;index?:number;position?:number;passageHtml?:unknown;questionHtml?:unknown;slots?:unknown};
export type SearchField='Test title'|'Section title'|'Passage'|'Question text'|'Question label'|'Choice text';
export type SearchHit={field:SearchField;snippet:string;partId?:string;partTitle?:string;partNumber?:number};
export type SearchMatch={id:string;title:string;skill:TestMeta['skill'];status:string;hits:SearchHit[]};
type SearchDoc={field:SearchField;text:string;partId?:string;partTitle?:string;partNumber?:number};
export type SearchProgress={total:number;processed:number;succeeded:number;failures:number;reused:number};
export type SearchReport={progress:SearchProgress;matches:SearchMatch[];failed:{id:string;title:string}[];canceled:boolean};
type SearchLoader=(test:TestMeta,signal:AbortSignal)=>Promise<{docs:SearchDoc[];reused:boolean;partial?:boolean}>;

// Parse content in a never-mounted template. Its image/link/script elements are never installed in the page.
const OMIT='script,style,noscript,template,iframe,object,embed,[hidden],[aria-hidden="true"],.result-explain,.true-answer,.collapse-explain,.btn-explain-group,.answer-key,.answer-tag,.solution-answer,.explanation-card,.explanation,[data-answer-key],[data-explanation]';
const BLOCK='address,article,aside,blockquote,br,dd,div,dl,dt,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,li,main,nav,ol,p,pre,section,table,td,th,tr,ul';
const cleanText=(value:string)=>value.replace(/\s+/g,' ').trim();
export function searchableVisibleText(html:unknown):string {
  if(typeof html!=='string'||!html)return '';
  const canvas=document.createElement('template');
  canvas.innerHTML=html;
  canvas.content.querySelectorAll(OMIT).forEach(n=>n.remove());
  canvas.content.querySelectorAll('[data-slot]').forEach(n=>n.replaceChildren());
  let out='';
  const add=(node:Node)=>{
    if(node.nodeType===3){out+=node.nodeValue??'';return;}
    if(node.nodeType!==1&&node.nodeType!==11)return;
    const el=node as HTMLElement;
    if(el.style?.display==='none'||el.style?.visibility==='hidden')return;
    const block=el.matches?.(BLOCK);
    if(block)out+=' ';
    for(const child of node.childNodes)add(child);
    if(block)out+=' ';
  };
  add(canvas.content);
  return cleanText(out);
}
const plain=(v:unknown)=>typeof v==='string'?cleanText(v):'';
const row=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
export function sectionSearchDocs(part:SearchPart): SearchDoc[] {
  const title=plain(part.title),number=(typeof part.position==='number'&&part.position>0)?part.position:(typeof part.index==='number'&&part.index>=0)?part.index+1:undefined;
  const base={partId:part.id,partTitle:title,partNumber:number}, docs:SearchDoc[]=[];
  const push=(field:SearchField,text:string)=>{if(text)docs.push({...base,field,text});};
  push('Section title',title);
  push('Passage',searchableVisibleText(part.passageHtml));
  push('Question text',searchableVisibleText(part.questionHtml));
  if(row(part.slots)){
    // These are rendered prompts and choice labels. Never index internal values, private keys, or explanations.
    for(const item of Object.values(part.slots)){
      if(!row(item))continue;
      push('Question label',plain(item.label));
      if(Array.isArray(item.options))for(const choice of item.options)if(row(choice))push('Choice text',plain(choice.label));
    }
  }
  return docs;
}
export function testsInSearchScope(tests:TestMeta[],scope:SearchScope):TestMeta[] {
  const seen=new Set<string>();
  return tests.filter(t=>{
    if(!t||typeof t.id!=='string'||!/^[-\w]{1,128}$/.test(t.id)||(t.skill!=='reading'&&t.skill!=='listening')||(scope!=='all'&&t.skill!==scope)||seen.has(t.id))return false;
    seen.add(t.id);return true;
  });
}
const hitFor=(doc:SearchDoc,folded:string):SearchHit|null=>{
  const {text,...rest}=doc, i=text.toLowerCase().indexOf(folded);
  if(i<0)return null;
  const first=Math.max(0,i-50),last=Math.min(text.length,i+folded.length+65);
  return {...rest,snippet:(first?'…':'')+text.slice(first,last)+(last<text.length?'…':'')};
};
export function adminEditorResultPath(id:string,sectionId?:string) {
  return '/admin/tests/'+encodeURIComponent(id)+(sectionId?'?part='+encodeURIComponent(sectionId):'');
}
export function initialEditorPartIndex(parts:{id:string}[],id?:string) {
  return Math.max(0,id?parts.findIndex(p=>p.id===id):0);
}
export async function scanAdminContent(tests:TestMeta[],scope:SearchScope,query:string,load:SearchLoader,signal:AbortSignal,
  onProgress?:(p:SearchProgress)=>void):Promise<SearchReport> {
  const targets=testsInSearchScope(tests,scope),folded=cleanText(query).toLowerCase();
  if(!folded)throw Error('Enter a test title or phrase to search.');
  const matches=new Map<string,SearchMatch>(),failed:SearchReport['failed']=[];
  const progress={total:targets.length,processed:0,succeeded:0,failures:0,reused:0};
  const add=(t:TestMeta,hits:SearchHit[])=>{
    if(!hits.length)return;
    const prior=matches.get(t.id);
    if(prior){prior.hits.push(...hits);return;}
    matches.set(t.id,{id:t.id,title:t.title,skill:t.skill,status:t.deletedAt?'Trash':t.status,hits});
  };
  for(const t of targets){
    const hit=hitFor({field:'Test title',text:plain(t.title)},folded);
    if(hit)add(t,[hit]);
  }
  let next=0;
  onProgress?.({...progress});
  const worker=async()=>{
    while(!signal.aborted){
      const t=targets[next++];
      if(!t)return;
      try {
        const {docs,reused,partial}=await load(t,signal);
        if(signal.aborted)return;
        const distinct=new Set<string>();
        const hits=docs.flatMap(d=>{
          const h=hitFor(d,folded),key=[h?.partId,h?.field,h?.snippet].join('\u0000');
          if(!h||distinct.has(key))return [];
          distinct.add(key);return [h];
        });
        add(t,hits);
        if(partial){failed.push({id:t.id,title:t.title});progress.failures++;}
        else progress.succeeded++;
        if(reused)progress.reused++;
      }catch{
        if(signal.aborted)return;
        failed.push({id:t.id,title:t.title});progress.failures++;
      }
      progress.processed++;
      onProgress?.({...progress});
    }
  };
  await Promise.all(Array.from({length:Math.min(4,targets.length)},worker));
  const sort=(a:{title:string;id:string},b:{title:string;id:string})=>a.title.localeCompare(b.title,undefined,{numeric:true})||a.id.localeCompare(b.id);
  return {progress,matches:[...matches.values()].sort(sort),failed:failed.sort(sort),canceled:signal.aborted};
}
