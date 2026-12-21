// SCREENSHOT DEMO ONLY. Never merge this branch.
const names=['Nguyễn Minh Anh','Trần Gia Bảo','Lê Thu Hà','Phạm Đức Huy','Vũ Khánh Linh','Đặng Quốc Nam','Hoàng Mai Phương','Bùi Thanh Tâm'];
const bands=[[7,7.5],[6,6.5],[8,7.5],[5.5,6],[6.5,7]];
const attempts=names.map((name,i)=>{
  const done=i<5,b=bands[i]||[6,6];
  return {id:'s'+i,name,stage:done?'results':i===5?'reading':'listening',answered:done?40:[0,0,0,0,0,23,31,12][i],updatedAt:Date.now()-i*90000,
    tabs:[0,2,0,1,0,0,3,0][i],fullscreen:0,
    ...(done?{durations:{listening:2100+i*60,reading:3000+i*120},scores:{listening:{correct:[30,23,34,19,26][i],band:b[0]},reading:{correct:[33,26,32,21,29][i],band:b[1]}}}:{})};
});
const q=(n:number,correct:number,answer:string,wrong?:string)=>({number:n,answer,correct,incorrect:5-correct-(correct<2?1:0),blank:correct<2?1:0,...(wrong?{commonWrong:wrong,commonWrongCount:2}:{})});
const words=['library','Tuesday','45','parking','river','B','C','A','museum','12.30'];
const stats=(skill:string)=>Array.from({length:40},(_,i)=>q(i+1,[5,4,3,5,1,2,4,5,3,0][(i*7+(skill==='reading'?3:0))%10],skill==='reading'?['TRUE','FALSE','NOT GIVEN','iv','vii'][i%5]:words[i%10],[0,4,9].includes((i*7)%10)?(skill==='reading'?'NOT GIVEN':'librery'):undefined));
export function installShotDemo(){
  if(location.search.includes('shot=1'))sessionStorage.setItem('shot','1');
  if(!sessionStorage.getItem('shot'))return;
  const real=window.fetch.bind(window);
  window.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input instanceof Request?input.url:input);
    if(!url.includes('/api/teacher-exam/'))return real(input,init);
    const action=url.split('/').pop()!.split('?')[0];
    const body=init?.body?JSON.parse(String(init.body)):{};
    const reply=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
    if(action==='list')return reply({exams:[
      {id:'demo1',title:'Cambridge 18 Test 1 + Cambridge 18 Test 1',label:'Lớp 10A · Thứ Hai',createdAt:Date.now()-3600e3,students:8,submitted:5},
      {id:'demo2',title:'Cambridge 17 Test 3 + Cambridge 17 Test 4',label:'Lớp 11B',createdAt:Date.now()-4*86400e3,students:14,submitted:14},
      {id:'demo3',title:'Cambridge 16 Test 2 + Cambridge 16 Test 2',createdAt:Date.now()-9*86400e3,students:6,submitted:6}]});
    if(action==='dashboard')return reply({title:'Cambridge 18 Test 1 + Cambridge 18 Test 1',label:'Lớp 10A · Thứ Hai',createdAt:Date.now()-3600e3,options:{dictionary:false,translation:false,tabs:true,fullscreen:false},attempts});
    if(action==='questions')return reply({submitted:5,listening:stats('listening'),reading:stats('reading')});
    if(action==='review')return reply({durations:{listening:2100,reading:3000},listening:[{number:5,response:'librery',answer:'library',status:'incorrect'}],reading:[]});
    if(action==='open')return reply({title:'Cambridge 18 Test 1 + Cambridge 18 Test 1',label:'Lớp 10A · Thứ Hai',listening:sessionStorage.getItem('shotL')||'test_f467feb5-c251-407d-95c6-e38171ea1f50',reading:sessionStorage.getItem('shotR')||'test_f0160766-89be-4c44-9905-6b67c9484a79',options:{dictionary:true,translation:false,tabs:true,fullscreen:true}});
    if(action==='create')return reply({id:'demo1'});
    void body;
    return reply({ok:true});
  }) as typeof fetch;
}
