import type {ImportProgressCallback} from './importProgress';
import {contentHash,mediaDigests,newImportIdentity} from "./importIdentity";
import {collectFiles,importJsonTests,jsonParts,toEditable,extractTitle} from './importer';
import type {EditableTest} from '../types';
import {assignImportedAudio,audioReferences,isListeningSource} from './listening';
export interface ImportCandidate {test:EditableTest;name:string;match?:{title:string;folder:string}}
export interface ImportMedia {name:string;url:string;blob:Blob;archive?:string;assetPath?:string}
export interface ImportPlan {skill?:'reading'|'listening';mismatchedCandidates?:ImportCandidate[];mismatchErrors?:string[];candidates:ImportCandidate[];images:ImportMedia[];recordings?:ImportMedia[];errors:string[]}
function localImageAssets(images: ImportMedia[], sourcePath: string, archive?: string): Record<string,string> {
 const scoped = images.filter(image=>image.archive===archive);
 const directory = sourcePath.replace(/\\/g,'/').split('/').slice(0,-1);
 const groups = new Map<string,string[]>();
 function add(key: string, url: string) {
  const values = groups.get(key)||[];
  if(!values.includes(url))values.push(url);
  groups.set(key,values);
 }
 // Exact source-relative paths outrank archive-relative paths, which outrank
 // a unique basename. Ambiguous names never select the last uploaded image.
 const ranks = [new Map<string,string[]>(),new Map<string,string[]>()];
 for(const image of scoped){
  const path = (image.assetPath||image.name).replace(/\\/g,'/');
  add(image.name,image.url);
  const parts = path.split('/');
  let common=0;
  while(common<directory.length&&directory[common]===parts[common])common++;
  const relative = '../'.repeat(directory.length-common)+parts.slice(common).join('/');
  [relative,path].forEach((key,i)=>{const choices=ranks[i].get(key)||[];if(!choices.includes(image.url))choices.push(image.url);ranks[i].set(key,choices);});
 }
 const result: Record<string,string> = Object.create(null);
 for(const rank of [groups,ranks[1],ranks[0]])for(const [path,urls] of rank)result[path]=urls.length===1?urls[0]:'';
 return result;
}
// Parsing is entirely local: this function never writes tests or uploads media.
export async function prepareImport(files:File[],skill?:'reading'|'listening',onProgress?:ImportProgressCallback):Promise<ImportPlan> {
 const plan:ImportPlan={...(skill?{skill}:{}),candidates:[],images:[],recordings:[],errors:[]};
 try {
  const parsed=await collectFiles(files.filter(f=>!/\.json$/i.test(f.name)),onProgress);
  plan.images=parsed.images;plan.recordings=parsed.recordings;plan.errors.push(...parsed.errors);
  for(const file of files.filter(f=>/\.json$/i.test(f.name))) {
   try {plan.candidates.push(...importJsonTests(await file.text(),file.name,localImageAssets(plan.images,file.webkitRelativePath||file.name)).map(test=>({test,name:file.name})));}
   catch(e){plan.errors.push(`${file.name}: ${e instanceof Error?e.message:String(e)}`);}
  }
  for(const [index,c] of parsed.candidates.entries()) {
   onProgress?.({phase:'parse',label:'Preparing test preview',percent:40+40*index/Math.max(1,parsed.candidates.length),detail:c.name});
   await new Promise(resolve=>setTimeout(resolve,0));
   try {
    const scopedImages=localImageAssets(plan.images,c.assetPath,c.archive);
    if(/\.json$/i.test(c.name))plan.candidates.push(...importJsonTests(c.source,c.name,scopedImages).map(test=>({test,name:c.name})));
    else {
     const segments=c.name.split('/');
     const source=segments.length>1?segments.slice(0,-1).filter(s=>!/\.zip$/i.test(s)).join(' / ')||segments[0].replace(/\.zip$/i,''):'Imported collection';
     const listening=isListeningSource(c.source),title=extractTitle(c.source,c.name);
     let test=toEditable({title,parts:jsonParts(c.source)},{source,skill:listening?'listening':'reading'},scopedImages);
     if(listening){
       test={...test,title,parts:test.parts.map((part,index)=>{const numbers=part.questions.map(q=>q.number);const position=numbers.length?Math.floor((Math.min(...numbers)-1)/10)+1:part.position||index+1;return {...part,position,title:`Part ${position}`}})};
       const recordings=(plan.recordings||[]).filter(m=>!m.archive||m.archive===c.archive).map((m,i)=>({id:'recording-'+i,name:m.name,url:m.url,size:m.blob.size}));
       test=assignImportedAudio(test,recordings,audioReferences(c.source));
     }
     plan.candidates.push({test,name:c.name});
    }
   }catch(e){plan.errors.push(`${c.name}: ${e instanceof Error?e.message:String(e)}`);}
  }
  if(skill)plan.candidates=plan.candidates.filter(candidate=>{if(candidate.test.skill===skill)return true;const message=`${candidate.name}: this is a ${candidate.test.skill==='listening'?'Listening':'Reading'} test. Use Upload ${candidate.test.skill==='listening'?'Listening':'Reading'} instead.`;(plan.mismatchedCandidates||=[]).push(candidate);(plan.mismatchErrors||=[]).push(message);plan.errors.push(message);return false;});
  plan.candidates.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const media=await mediaDigests([...plan.images,...(plan.recordings||[])],(done,total)=>onProgress?.({phase:'verify',label:'Checking media files',percent:80+15*done/Math.max(1,total)}));
  for(const candidate of [...plan.candidates,...(plan.mismatchedCandidates||[])])candidate.test=newImportIdentity(candidate.test,await contentHash(candidate.test,media));
  onProgress?.({phase:'verify',label:'Preview ready',percent:100});
  return plan;
 }catch(e){disposeImport(plan);throw e;}
}
export function disposeImport(plan:ImportPlan){[...plan.images,...(plan.recordings||[])].forEach(i=>URL.revokeObjectURL(i.url));}
export function replaceImportAssets(test:EditableTest,assets:Map<string,string>):EditableTest {
 // Include image references in explanations and option labels, not only passage HTML.
 return JSON.parse(JSON.stringify(test,(_key,value)=>{
  if(typeof value!=='string')return value;
  for(const [from,to]of assets)value=value.split(from).join(to);
  return value;
 }));
}


export function switchImportSkill(plan:ImportPlan):ImportPlan{
 const candidates=plan.mismatchedCandidates||[];if(!candidates.length)throw new Error('No tests for the other skill were detected.');
 const skill=candidates[0].test.skill;if(candidates.some(c=>c.test.skill!==skill))throw new Error('Choose one test skill per import batch.');
 const warnings=new Set(plan.mismatchErrors||[]);
 return {...plan,skill,candidates:[...candidates].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})),mismatchedCandidates:undefined,mismatchErrors:undefined,errors:plan.errors.filter(e=>!warnings.has(e))};
}
