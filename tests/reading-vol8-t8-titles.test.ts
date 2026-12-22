import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planReadingVol8T8Titles,readingVol8T8TitlePacket as p} from '../src/services/readingVol8T8Titles';

function snapshot(){
 const summaries=p.changes.map(c=>({id:c.sectionId,index:c.index,title:c.before,questions:13,kinds:['summary']}));
 const meta={id:p.testId,slug:String(p.slug),status:'published',skill:'reading',updatedAt:p.updatedAt,contentHash:'untouched',sectionSummaries:[...summaries,{id:'p2',index:2,title:'The origin of language',questions:14,kinds:['true_false']}],passageTitles:[...p.changes.map(c=>c.before),'The origin of language']};
 const sections=new Map<string,{id:string;testId:string;index:number;title:string;passageHtml:string}>(p.changes.map(c=>[c.sectionId,{id:c.sectionId,index:c.index,title:c.before,testId:p.testId,passageHtml:'keep body'}]));
 return {meta,sections};
}
test('title-only plan changes both exact titles and preserves passage identity, kinds, body and counts',()=>{
 const {meta,sections}=snapshot();const before=structuredClone(meta);
 const plan=planReadingVol8T8Titles(meta,sections);
 assert.deepEqual(Object.keys(plan.metadata),['passageTitles','sectionSummaries']);
 assert.deepEqual(plan.metadata.passageTitles,['Jethro Tull (1674-1741)','The internal body clock','The origin of language']);
 assert.deepEqual(plan.metadata.sectionSummaries.map(s=>({...s,title:''})),meta.sectionSummaries.map(s=>({...s,title:''})));
 assert.deepEqual(plan.sectionUpdates,p.changes.map(c=>({sectionId:c.sectionId,title:c.after})));
 assert.deepEqual(meta,before);assert.equal(sections.get('p0')?.passageHtml,'keep body');
});
test('rejects stale, wrong identity, inexact array and wrong section before computing any writes',()=>{
 for(const mutate of [
   (x:ReturnType<typeof snapshot>)=>x.meta.updatedAt++,
   (x:ReturnType<typeof snapshot>)=>x.meta.slug='different',
   (x:ReturnType<typeof snapshot>)=>x.meta.passageTitles[1]='different',
   (x:ReturnType<typeof snapshot>)=>x.meta.sectionSummaries[1].title='different',
   (x:ReturnType<typeof snapshot>)=>x.meta.sectionSummaries[2].index=1,
   (x:ReturnType<typeof snapshot>)=>x.sections.get('p0')!.title='different',
   (x:ReturnType<typeof snapshot>)=>x.sections.get('p1')!.index=2,
 ]){const x=snapshot();mutate(x);assert.throws(()=>planReadingVol8T8Titles(x.meta,x.sections),/Nothing was updated/);}
});
