import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {loadStructuralMapsPacket,planStructuralMaps,structuralMapHash,type StructuralMapCase} from '../src/services/listeningStructuralMaps';
const before='<p>Diagram not cached (fixture.png).</p><div><span data-slot="s0"></span></div>';
const after='<p>Diagram not cached (fixture.png).</p><p>1. Train station <span data-slot="s0"></span></p>';
const s0={id:'s0',label:'Train station',numbers:[1],options:[{label:'A',value:'A'},{label:'B',value:'B'}],type:'select'};
const live={id:'p1',testId:'fixture',title:'Part 2',index:1,questionHtml:before,passageHtml:'',questions:[{kind:'matching_names',missing:false,number:1}],slots:{s0},audio:'unchanged'};
const meta={id:'fixture',status:'published',skill:'listening',sectionSummaries:[{id:'p1',index:1,title:'Part 2'}],updatedAt:50};
const keys={testId:'fixture',keys:{'1':{answer:'A',explanationHtml:'<p>Existing</p>'},'2':{answer:'unrelated'}}};
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD50AAAAASUVORK5CYII=';
async function fixture(){
 const structureDigest=await structuralMapHash(JSON.stringify({questions:live.questions,slots:live.slots}));
 const c:StructuralMapCase={title:'fixture',testId:'fixture',sectionId:'p1',sectionTitle:'Part 2',sectionIndex:1,filename:'fixture.png',alt:'Map with unnamed locations A and B',pngDigest:'fixture',src,structureDigest,variants:[{before,after}],keys:[{number:1,field:'answer',before:'A',after:'B'}],evidence:'fixture'};
 return c;
}
test('fixed-packet loader rejects arbitrary markup or keys before image decoding',async()=>{
 let decoded=false;
 const mocked=async()=>{decoded=true;return {width:1,height:1};};
 await assert.rejects(()=>loadStructuralMapsPacket(JSON.stringify({format:'ielts-listening-reviewed-maps',version:1,revisions:{fixture:50},approvedPacket:'[]'}),mocked),/not the exact approved/);
 assert.equal(decoded,false);
});
test('approved exact map patches only its markup and intended answer field and fails closed on drifts',async()=>{
 const {document}=parseHTML('<html><body></body></html>');
 Object.assign(globalThis,{document});
 const c={...await fixture(),src};
 const plan=(part:unknown=live,privateKeys:unknown=keys,rev=50,change=c)=>planStructuralMaps([change],rev,'fixture',meta,new Map([['p1',part]]),privateKeys);
 const valid=await plan();
 assert.equal(valid.patches.size,1);
 assert.match(valid.patches.get('p1')!,/<img .*alt="Map with unnamed locations A and B"/);
 assert.match(valid.patches.get('p1')!,/1\. Train station <span data-slot="s0"><\/span>/);
 assert.deepEqual(valid.keyChanges,[{number:1,field:'answer',before:'A',after:'B'}]);
 assert.equal(keys.keys['2'].answer,'unrelated');assert.equal(live.audio,'unchanged');
 await assert.rejects(()=>plan({...live,questionHtml:before+' changed'}),/full question markup/);
 await assert.rejects(()=>plan({...live,slots:{s0:{...s0,options:[{label:'C',value:'C'}]}}}),/slot shape or options/);
 await assert.rejects(()=>plan(live,{...keys,keys:{'1':{answer:'C'}}}),/Exact private answer/);
 await assert.rejects(()=>plan(live,keys,51),/metadata revision/);
 await assert.rejects(()=>plan(live,keys,50,{...c,variants:[{before,after:after.replace('s0','s9')}]}),/controls must stay/);
});
