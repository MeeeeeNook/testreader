// Second exact owner-reviewed packet; the previous packet/rules remain intact.
type Choice={value:string;label:string};
type Rule={numbers:number[];id:string;kind:'fill_blank'|'multiple_choice_one'|'multiple_choice_many'|'matching_names';keys:string[];label:string;afterLabel?:string;options:string[];afterOptions?:string[];html?:[string,string];transcript?:[string,string]};
const slot=(id:string)=>'<span data-slot="'+id+'"></span>';
const text=(n:number,id:string,key:string,before:string,after:string,transcript?:[string,string]):Rule=>({numbers:[n],id,kind:'fill_blank',keys:[key],label:'',options:[],html:[before,after],...(transcript?{transcript}:{})});
const science=(before:string):Rule=>({numbers:[24],id:'s3',kind:'multiple_choice_one',keys:['B'],label:'What did the Professor think about the Science Faculty?',options:["quick response to students' queries",before,'has a comprehensive website'],afterOptions:["quick response to students' queries",'is disorganised','has a comprehensive website']});
const volcano=(dot=false):Rule=>({numbers:[23],id:'s2',kind:'multiple_choice_one',keys:['A'],label:'About Mount Fago, a volcano in Mexico or the USA, the man thinks',options:['they should not use inaccurate information in the presentation','they should use another example','it does not matter where the volcano is'].map(x=>x+(dot?'.':'')),afterOptions:['listing two locations is not very scientific, but neither location has been confirmed.','they should use another example'+(dot?'.':''),'it does not matter where the volcano is'+(dot?'.':'')]});
const charity:Rule={numbers:[15],id:'s4',kind:'matching_names',keys:['B'],label:'They participate in charity events',afterLabel:'They donate some of their profits to local charities.',options:['A','B','C']};
const rules:Record<string,Record<string,Rule[]>>={
 'test_7aeb45b3-9819-4715-afac-b6cbebb3bf31':{
  p2:[science('has an unclear timetable for students')],
  p3:[text(34,'s3','sleep','Leatherbacks can '+slot('s3')+' in the water for several hours due to their size of lungs.','Leatherbacks can dive to great depths and even '+slot('s3')+' for long periods of time.')]
 },
 'test_3b10d080-1af3-490a-bed5-096168a82fe2':{
  p3:[text(35,'s4','bacteria','In the 1970s, '+slot('s4')+' were probably carried to the island.','By about 1970, the number of '+slot('s4')+' species had risen to 35.',['<span>(35) bacteria</span> species declined rapidly to 35','<span>(35) bacteria</span> species increased rapidly to 35'])]
 },
 'test_3756cb20-89d0-46f5-b5c2-e5fef4ec9e6b':{
  p0:[text(2,'s1','02079460385||0207 9460 385','Complete the form below. Write <strong>ONE WORD ONLY</strong> for each answer.','Complete the form below. Write <strong>ONE WORD AND/OR A NUMBER</strong> for each answer.')],
  p2:[science('has a unclear timetable for students')]
 },
 'test_c742fe45-7c64-40e5-884b-5d9cdfd2a847':{
  p2:[text(24,'s3','interviews','There is no need to '+slot('s3')+' lots of people.','There is no need to conduct lots of '+slot('s3')+'.')],
  p3:[text(37,'s6','newspaper','Very few young people buy '+slot('s6'),'Very few young people buy a '+slot('s6'))]
 },
 'test_a415eba3-95f9-4b63-a410-9a7c8ed59b3d':{
  p2:[{numbers:[24,25],id:'s3',kind:'multiple_choice_many',keys:['C','E'],label:'Which TWO types of interviewees do Greg and Syria choose to do the survey?',options:[' A. professors','B. companies',' C. university students','D. local residents','E. local residents'],afterOptions:[' A. professors','B. companies',' C. university students','D. administrative staff','E. local residents']}]
 },
 'test_9d563976-f786-4508-b3e2-1552bdf10275':{p2:[volcano()]},
 'test_cbb70a06-aa73-4efe-9b9b-bff5e5909148':{
  p2:[{numbers:[22],id:'s1',kind:'multiple_choice_one',keys:['A'],label:'Why does the man think they should avoid including the pictures of the first volcano in the presentation?',options:['They are not attractive.','The time is limited.','People have never heard of it.'],afterOptions:['They may be upsetting.','The time is limited.','People have never heard of it.']},volcano(true)],
  p3:[text(40,'s9','new competitors','Smaller flocks because of&nbsp;<br>'+slot('s9')+' arrival of &nbsp;in recent years','Smaller flocks because of the arrival of '+slot('s9')+' in recent years')]
 },
 'test_8526f4b1-ef29-41f3-ae03-6b3f920aa571':{p1:[charity]},
 'test_40d5d97c-6608-4317-9c88-27e275e8ca65':{p1:[charity]},
 'test_3ea0fb57-16bd-42aa-9065-9e0f834a2c40':{
  p1:[{numbers:[20],id:'s9',kind:'multiple_choice_one',keys:['A'],label:'Before your application, you need',afterLabel:'Before you go, you need',options:['to take a health check','to attend the workshop','to meet people with whom you will work']}]
 }
};
export const exactLayoutWave2Targets:Record<string,string[]>=Object.fromEntries(Object.entries(rules).map(([id,parts])=>[id,Object.keys(parts)]));
function fail(reason:string):never{throw Error('Exact second layout repair: '+reason);}
const choices=(labels:string[]):Choice[]=>labels.map((label,i)=>({value:String.fromCharCode(65+i),label}));
function exactChoices(actual:unknown,expected:Choice[]):boolean{
 return Array.isArray(actual)&&actual.length===expected.length&&actual.every((o,i)=>o&&Object.keys(o).sort().join(',')==='label,value'&&o.value===expected[i].value&&o.label===expected[i].label);
}
function once(h:string,before:string,after:string){
 const at=h.indexOf(before);
 if(at<0||h.indexOf(before,at+1)!==-1||before===after)fail('unique source text changed.');
 return h.slice(0,at)+after+h.slice(at+before.length);
}
const slotIds=(h:string)=>Array.from(h.matchAll(/data-slot=['"]([^'"]+)['"]/g),m=>m[1]);
export function planExactLayoutWave2(testId:string,partId:string,part:any,keyData:any){
 const rule=rules[testId]?.[partId];
 if(!rule||part?.id!==partId||part.testId!==testId||keyData?.testId!==testId||typeof part.questionHtml!=='string'||!Array.isArray(part.questions)||!part.slots)fail('test, part or keys changed.');
 let html=part.questionHtml as string;
 const beforeTranscript=keyData.transcripts?.[partId];
 let transcript=beforeTranscript;
 const publicWrites:Record<string,unknown>={},privateWrites:Record<string,unknown>={};
 for(const r of rule){
  const ctl=part.slots[r.id],type=r.kind==='fill_blank'?'text':r.kind==='multiple_choice_many'?'multi':r.kind==='matching_names'?'select':'radio';
  if(ctl?.id!==r.id||ctl.type!==type||JSON.stringify(ctl.numbers)!==JSON.stringify(r.numbers)||
    slotIds(part.questionHtml).filter(x=>x===r.id).length!==1||ctl.label!==r.label||!exactChoices(ctl.options,choices(r.options)))fail('question control changed at '+r.numbers.join('/')+'.');
  for(let i=0;i<r.numbers.length;i++){
   const n=r.numbers[i],key=keyData.keys?.[n],qs=part.questions.filter((q:any)=>q.number===n),controls=Object.values(part.slots).filter((s:any)=>Array.isArray(s?.numbers)&&s.numbers.includes(n));
   if(controls.length!==1||controls[0]!==ctl||qs.length!==1||qs[0].kind!==r.kind||qs[0].missing!==false||
    key?.kind!==r.kind||key.missing===true||key.answer!==r.keys[i])fail('question or key changed at Q'+n+'.');
  }
  if(r.html)html=once(html,...r.html);
  if(r.afterLabel!==undefined)publicWrites['slots.'+r.id+'.label']=r.afterLabel;
  if(r.afterOptions)publicWrites['slots.'+r.id+'.options']=choices(r.afterOptions);
  if(r.transcript){
   if(typeof transcript!=='string')fail('missing exact private transcript.');
   transcript=once(transcript,...r.transcript);
  }
 }
 if(JSON.stringify(slotIds(html))!==JSON.stringify(slotIds(part.questionHtml)))fail('answer control sequence changed.');
 if(html!==part.questionHtml)publicWrites.questionHtml=html;
 if(transcript!==beforeTranscript)privateWrites['transcripts.'+partId]=transcript;
 return {publicWrites,privateWrites};
}
