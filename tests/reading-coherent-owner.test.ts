import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadCoherentReading,planCoherentReading,type CoherentReadingTest} from '../src/services/readingCoherentOwner';
import {structuralMapHash as sha} from '../src/services/listeningStructuralMaps';
test('raw text and unapproved synthetic packet are rejected before use',async()=>{
 await assert.rejects(loadCoherentReading('{"format":"ielts-reading-coherent-owner-v1","tests":[]}'),/exact approved local/);
});
async function fixture(){
 const names=['p0','p1','p2'];
 const summary=names.map((id,index)=>({id,index,title:id,coverImage:'/keep.webp',questions:index===2?14:13,kinds:['summary']}));
 const meta={id:'sample',skill:'reading',status:'published',updatedAt:7,questions:40,sectionSummaries:summary};
 const parts=new Map<string,any>(), keyDoc={testId:'sample',keys:{} as Record<string,any>};
 const spec:CoherentReadingTest={testId:'sample',revision:7,title:'Synthetic',parts:[]};
 const canonical=(value:any):string=>Array.isArray(value)?'['+value.map(canonical).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}':JSON.stringify(value);
 for(const s of summary){
  const first=[1,14,27][s.index],ns=Array.from({length:s.questions},(_,i)=>first+i), slotKey=(n:number)=>'q'+n;
  const questionHtml='<p>Synthetic</p>'+ns.map(n=>'<span data-slot="'+slotKey(n)+'"></span>').join('');
  const passageHtml='<p>Unchanged synthetic passage</p>';
  const slots=Object.fromEntries(ns.map(n=>[slotKey(n),{id:slotKey(n),numbers:[n],type:'text',options:[]}]));
  const questions=ns.map(number=>({number,missing:false,kind:'fill_blank'}));
  const keys=Object.fromEntries(ns.map(n=>[String(n),{kind:'fill_blank',answer:'sample',missing:false,referenceQuote:'',explanationHtml:'<p>An explanation.</p>'}]));
  Object.assign(keyDoc.keys,keys);
  parts.set(s.id,{id:s.id,index:s.index,title:s.title,testId:meta.id,questionHtml,passageHtml,slots,questions,audio:'keep'});
  spec.parts.push({sectionId:s.id,beforeLayoutSha:await sha(canonical({questionHtml,passageHtml,slots,questions})),beforeKeysSha:await sha(canonical(keys)),publicWrites:{questionHtml:questionHtml.replace('Synthetic','Updated')},keyWrites:{[first]:{answer:'new'}},source:'Synthetic fixture'});
 }
 return {meta,parts,keyDoc,spec};
}
test('guarded three-part plan preserves non-target attributes and rejects any local stale part or key',async()=>{
 const {meta,parts,keyDoc,spec}=await fixture();
 const run=(m=meta,p=parts,k=keyDoc)=>planCoherentReading(spec,m,p,k);
 const result=await run();
 assert.equal(result.parts.length,3);assert.equal(result.parts.flatMap(p=>p.questions).length,40);
 assert.deepEqual([...result.sectionWrites.values()].map(x=>Object.keys(x)),[['questionHtml'],['questionHtml'],['questionHtml']]);
 assert.deepEqual(Object.keys(result.privateWrites),['keys.1.answer','keys.14.answer','keys.27.answer']);
 assert.ok(result.summaries.every(s=>s.coverImage==='/keep.webp'));
 assert.ok(result.parts.every(s=>s.audio==='keep'));
 await assert.rejects(run({...meta,updatedAt:8}),/revision/);
 const stale=new Map(parts);stale.set('p1',{...parts.get('p1'),passageHtml:'Stale'});
 await assert.rejects(run(meta,stale),/Exact questions/);
 const changed=structuredClone(keyDoc);changed.keys[40].answer='stale';
 await assert.rejects(run(meta,parts,changed),/private keys changed/);
 spec.parts[2].publicWrites.questionHtml='<p>Missing every control</p>';
 await assert.rejects(run(),/visible answer control/);
});
