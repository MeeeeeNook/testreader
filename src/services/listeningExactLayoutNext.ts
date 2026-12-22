// Deterministic, owner-reviewed wording/control repairs. No user-supplied replacement data.
type Choice={value:string;label:string};
type Row={n:number;id:string;kind:'fill_blank'|'matching_names'|'multiple_choice_one';key:string;beforeLabel?:string;afterLabel?:string;options?:string[];optionAfter?:string[];newKey?:string;html?:[string,string]};
type Rule={rows:Row[]};
const slot=(id:string)=>'<span data-slot="'+id+'"></span>';
const options=(labels:string[]):Choice[]=>labels.map((label,i)=>({value:String.fromCharCode(65+i),label}));
const letters=(n:number)=>Array.from({length:n},(_,i)=>String.fromCharCode(65+i));
const q27='questions and discussion||questions - discussion||question - discussion';
const q35='heart and stomach||heart - stomach||heart-stomach';
const text=(n:number,id:string,key:string,before:string,after:string,newKey?:string):Row=>({n,id,kind:'fill_blank',key,html:[before,after],...(newKey?{newKey}:{})});
const rules:Record<string,Record<string,Rule>>={
 'test_ac01ee98-450d-415f-aff9-f17443c0a85c':{
  p2:{rows:[text(27,'s6',q27,'( plus time for 27 …….. and ……… '+slot('s6')+' ) <em>(?áp án câu 27 cách nhau là "-")</em>','( plus time for '+slot('s6')+' )')]},
  p3:{rows:[text(35,'s4',q35,'higher incidence of 35 ……… problems and ……… problems '+slot('s4')+' <em>(?áp án cách nhau là "-")</em>','higher incidence of '+slot('s4')+' problems')]}
 },
 'test_0190021d-3e97-4510-9e2b-21d0dbb5f537':{
  p2:{rows:[text(27,'s6',q27,'( plus time for 27 …….. and ………. '+slot('s6')+' )','( plus time for '+slot('s6')+' )')]},
  p3:{rows:[text(35,'s4',q35,'higher incidence of <strong>35</strong> ……… problems and ……… &nbsp;problems &nbsp;'+slot('s4'),'higher incidence of '+slot('s4')+' problems')]}
 },
 'test_5b84037b-1da3-4b2b-b4f8-c41689736eb6':{
  p0:{rows:[{n:6,id:'s5',kind:'multiple_choice_one',key:'B',beforeLabel:'What will be cleaned most thoroughly every fortnight?',afterLabel:'What will be cleaned more thoroughly every three months?',options:['the children’s room','the garage','the bathroom'],optionAfter:['the children’s room','the carpet','the bathroom']}]},
  p2:{rows:[
   {n:22,id:'s1',kind:'matching_names',key:'D',beforeLabel:'Balldown',afterLabel:'Drill Down',options:letters(7)},
   {n:27,id:'s6',kind:'multiple_choice_one',key:'B',beforeLabel:'Winchfield and Sarrowood look for information about the company’s',afterLabel:'What factor did Sam overlook for the future growth of the company?',options:['seek for cheaper suppliers','set up an overseas office','compete with major competitors']}
  ]}
 },
 'test_4d57ab55-f4c7-4d5b-bbea-6d322a95562a':{
  p3:{rows:[text(35,'s4','fire','Aristotle: Why does the sun cause sneezing while ? '+slot('s4')+' ','Aristotle: Why does the sun cause sneezing while a '+slot('s4')+' does not?')]}
 },
 'test_86a46748-bea6-43ea-9a1a-a24f6dd4534b':{
  p2:{rows:[{n:22,id:'s1',kind:'multiple_choice_one',key:'A',beforeLabel:'According to Mike and his tutor, what is the most important contribution of the intern to oral history?',afterLabel:'According to Mike and his tutor, what is the most important contribution of the internet to oral history?',options:['the permanent preservation of recordings','an increase in student interest','wide access to the interviews by the public']}]}
 },
 'test_ee663992-3373-4753-9e0f-69e24b2e5ef4':{
  p2:{rows:[text(26,'s5','2 copies','26 Prepare '+slot('s5')+' for teacher and other students.','26 Prepare '+slot('s5')+' of the report.')]},
  p3:{rows:[
   text(33,'s2','chocolate','Candy store appeals to people’s sense of '+slot('s2')+' to draw in customers','Candy store uses the smell of '+slot('s2')+' to draw in customers'),
   text(37,'s6','newspaper','Very few young people buy '+slot('s6'),'Very few young people buy a '+slot('s6')),
   text(40,'s9','parks','A good scene for a water purification commercial would be public '+slot('s9'),'A good scene for a water purification commercial would be a national '+slot('s9'),'park')
  ]}
 }
};
export const exactLayoutNextTargets:Record<string,string[]>=Object.fromEntries(Object.entries(rules).map(([id,parts])=>[id,Object.keys(parts)]));
function fail(reason:string):never{throw Error('Exact reviewed layout repair: '+reason);}
function equalOptions(actual:unknown,expected:Choice[]):boolean{
 return Array.isArray(actual)&&actual.length===expected.length&&actual.every((o,i)=>o&&Object.keys(o).sort().join(',')==='label,value'&&o.value===expected[i].value&&o.label===expected[i].label);
}
function once(h:string,before:string,after:string){
 const at=h.indexOf(before);
 if(at<0||h.indexOf(before,at+1)!==-1||before===after)fail('unique source text changed.');
 return h.slice(0,at)+after+h.slice(at+before.length);
}
const slotIds=(h:string)=>Array.from(h.matchAll(/data-slot=['"]([^'"]+)['"]/g),m=>m[1]);
export function planExactLayoutNext(testId:string,partId:string,part:any,keyData:any){
 const rule=rules[testId]?.[partId];
 if(!rule||part?.id!==partId||part.testId!==testId||keyData?.testId!==testId||typeof part.questionHtml!=='string'||!Array.isArray(part.questions)||!part.slots)fail('test, part or keys changed.');
 let html=part.questionHtml as string;
 const publicWrites:Record<string,unknown>={},privateWrites:Record<string,unknown>={};
 for(const r of rule.rows){
  const ctl=part.slots[r.id],key=keyData.keys?.[r.n],qs=part.questions.filter((q:any)=>q.number===r.n),controls=Object.values(part.slots).filter((s:any)=>Array.isArray(s?.numbers)&&s.numbers.includes(r.n));
  const type=r.kind==='fill_blank'?'text':r.kind==='matching_names'?'select':'radio';
  if(ctl?.id!==r.id||ctl.type!==type||JSON.stringify(ctl.numbers)!==JSON.stringify([r.n])||controls.length!==1||controls[0]!==ctl||
    slotIds(part.questionHtml).filter(x=>x===r.id).length!==1||qs.length!==1||qs[0].kind!==r.kind||qs[0].missing!==false||
    key?.kind!==r.kind||key.missing===true||key.answer!==r.key||ctl.label!==(r.beforeLabel??'')||!equalOptions(ctl.options,options(r.options??[])))
    fail('question, key or control changed at Q'+r.n+'.');
  if(r.html)html=once(html,...r.html);
  if(r.afterLabel!==undefined)publicWrites['slots.'+r.id+'.label']=r.afterLabel;
  if(r.optionAfter)publicWrites['slots.'+r.id+'.options']=options(r.optionAfter);
  if(r.newKey)privateWrites['keys.'+r.n+'.answer']=r.newKey;
 }
 if(JSON.stringify(slotIds(html))!==JSON.stringify(slotIds(part.questionHtml)))fail('answer control sequence changed.');
 if(html!==part.questionHtml)publicWrites.questionHtml=html;
 return {publicWrites,privateWrites};
}
