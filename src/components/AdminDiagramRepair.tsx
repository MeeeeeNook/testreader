import {useUiLanguage as useUiLocale} from "../services/i18n";
import React,{useEffect,useRef,useState} from 'react';
import type {EditablePart} from '../types';

const MAX_PNG_BYTES=45*1024;
const MAX_EDGE=2048;
const MAX_SECTION_BYTES=850*1024;
const pngSignature=[137,80,78,71,13,10,26,10];
type Field='passageHtml'|'questionHtml';
type DiagramTarget={field:Field;index:number;filename:string};
type DiagramPatch={partId:string;field:Field;before:string;after:string};
const fieldLabel:Record<Field,string>={passageHtml:'Passage',questionHtml:'Questions'};
const missingPattern=/^Diagram not cached \(([^\r\n]+)\)\.$/;

function placeholders(html:string){
 const template=document.createElement('template');
 template.innerHTML=html;
 const matches=Array.from(template.content.querySelectorAll('p,span,div'))
  .filter(node=>!node.children.length&&!node.hasAttribute('data-slot'))
  .flatMap(node=>{
   const filename=missingPattern.exec(node.textContent?.trim()||'')?.[1];
   return filename?[{node,filename}]:[];
  });
 return {template,matches};
}

export function missingReadingDiagrams(part:Pick<EditablePart,'passageHtml'|'questionHtml'>):DiagramTarget[]{
 return (['passageHtml','questionHtml'] as const).flatMap(field=>
  placeholders(part[field]).matches.map(({filename},index)=>({field,index,filename})));
}

async function decodePng(file:File):Promise<{width:number;height:number}>{
 if(typeof createImageBitmap==='function'){
  const image=await createImageBitmap(file);
  try{return {width:image.width,height:image.height};}finally{image.close();}
 }
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();
  image.src=url;
  await image.decode();
  return {width:image.naturalWidth,height:image.naturalHeight};
 }finally{URL.revokeObjectURL(url);}
}

export async function diagramPngData(file:File,decode=decodePng):Promise<string>{
 if(file.size<33||file.size>MAX_PNG_BYTES||(!/\.png$/i.test(file.name)||file.type&&file.type!=='image/png')){
  throw Error('Choose a PNG file no larger than 45 KiB.');
 }
 const buffer=await file.arrayBuffer(), bytes=new Uint8Array(buffer), header=new DataView(buffer);
 if(!pngSignature.every((b,i)=>bytes[i]===b)||header.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=='IHDR'){
  throw Error('This file is not a PNG.');
 }
 const width=header.getUint32(16),height=header.getUint32(20);
 if(!width||!height||width>MAX_EDGE||height>MAX_EDGE)throw Error('Use a PNG no larger than 2,048 pixels on either edge.');
 let size;
 try{size=await decode(file);}catch{throw Error('This PNG could not be opened. Re-export the original image as PNG.');}
 if(size.width!==width||size.height!==height)throw Error('The PNG dimensions could not be verified.');
 let binary='';
 for(const byte of bytes)binary+=String.fromCharCode(byte);
 return 'data:image/png;base64,'+btoa(binary);
}

export function replaceMissingReadingDiagram(part:EditablePart,target:DiagramTarget,src:string,description:string,preserveSourceBytes=false):DiagramPatch{
 const alt=description.trim();
 if(!alt||alt.length>160||/[\x00-\x1f\x7f]/.test(alt))throw Error('Enter a short image description (1–160 characters).');
 if(!/^data:image\/png;base64,[a-zA-Z0-9+/]+={0,2}$/.test(src)||src.length>MAX_PNG_BYTES*4/3+22){
  throw Error('The replacement must be a verified PNG.');
 }
 const before=part[target.field],{template,matches}=placeholders(before);
 const old=matches[target.index];
 if(!old||old.filename!==target.filename)throw Error('The original diagram notice changed. Select it again.');
 const image=document.createElement('img');
 image.setAttribute('src',src);
 image.setAttribute('alt',alt);
 const originalMarkup=old.node.outerHTML;
 const index=before.indexOf(originalMarkup);
 if(preserveSourceBytes&&(index<0||before.lastIndexOf(originalMarkup)!==index)){
  throw Error('The original diagram notice cannot be replaced without reformatting other content.');
 }
 old.node.replaceWith(image);
 const after=preserveSourceBytes
  ? before.slice(0,index)+image.outerHTML+before.slice(index+originalMarkup.length)
  : template.innerHTML;
 const publicPart={...part,[target.field]:after,questions:part.questions.map(({number,kind,missing})=>({number,kind,missing}))};
 if(new TextEncoder().encode(JSON.stringify(publicPart)).length>MAX_SECTION_BYTES){
  throw Error('This section is too close to the database size limit. Use a smaller PNG.');
 }
 return {partId:part.id,field:target.field,before,after};
}

export function AdminDiagramRepair({part,onReplace}:{part:EditablePart;onReplace:(patch:DiagramPatch)=>void}){
 const {ui:tr}=useUiLocale();
 const targets=missingReadingDiagrams(part);
 const [targetIndex,setTargetIndex]=useState(0);
 const [file,setFile]=useState<File|null>(null);
 const [alt,setAlt]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [fileVersion,setFileVersion]=useState(0);
 const activeIndex=Math.min(targetIndex,targets.length-1);
 const target=targets[activeIndex];
 const latest=useRef(part);
 latest.current=part;
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
 if(!targets.length&&!notice)return null;
 return <section className="studio-callout" aria-label={tr("Replace missing diagram")}>
  <h4>{tr("Replace missing diagram")}</h4>
  {notice&&<p role="status">{notice}</p>}
  {target&&<form onSubmit={async event=>{
   event.preventDefault();
   if(!file||busy)return;
   const initial=part;
   setBusy(true);setError('');setNotice('');
   try{
    const src=await diagramPngData(file);
    if(!mounted.current)return;
    const current=latest.current;
    if(current.id!==initial.id||current[target.field]!==initial[target.field]){
     throw Error('The section changed while the file was opening. Choose the diagram again.');
    }
    onReplace(replaceMissingReadingDiagram(current,target,src,alt));
    setFile(null);setAlt('');setTargetIndex(0);setFileVersion(v=>v+1);
    setNotice('Diagram added to this draft. Use Save Draft or Publish to keep it.');
   }catch(failure){if(mounted.current)setError((failure as Error).message);}
   finally{if(mounted.current)setBusy(false);}
  }}>
   {targets.length>1?<label className="studio-field">{tr("Missing diagram")}<select value={activeIndex} disabled={busy} onChange={e=>{setTargetIndex(Number(e.target.value));setFile(null);setAlt('');setFileVersion(v=>v+1);setError('');}}>
     {targets.map((t,i)=><option key={t.field+':'+t.index} value={i}>{fieldLabel[t.field]} · {t.filename}{targets.some((other,j)=>j!==i&&other.field===t.field&&other.filename===t.filename)?' ('+(t.index+1)+')':''}</option>)}
    </select>
   </label>:<p>{fieldLabel[target.field]} · {target.filename}</p>}
   <label className="studio-field">{tr("PNG file (up to 45 KiB)")}<input key={fileVersion} type="file" accept="image/png,.png" disabled={busy} required onChange={e=>{setFile(e.currentTarget.files?.[0]??null);setError('');}}/>
   </label>
   <label className="studio-field">{tr("Image description")}<input value={alt} maxLength={160} required disabled={busy} placeholder={tr("Describe the diagram without giving away answers")} onChange={e=>setAlt(e.target.value)}/>
   </label>
   {error&&<p role="alert">{error}</p>}
   <button type="submit" className="studio-secondary" disabled={busy||!file||!alt.trim()}>{busy?tr("Checking PNG…"):tr("Replace in draft")}</button>
  </form>}
 </section>;
}
