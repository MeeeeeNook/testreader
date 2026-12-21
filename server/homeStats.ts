import {isHomeOwner} from './homeOwner';
import type {Express} from 'express';

// Số liệu nhanh cho menu trên trang chủ vungocmanhcuong.id.vn. Chỉ đọc; chỉ chủ trang chính đã đăng nhập.
// Không trả bài làm, đáp án hay email; chỉ tên học sinh, điểm và thời điểm.
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:(v&&typeof (v as any).toMillis==='function'?(v as any).toMillis():null);

export function registerHomeStats(app:Express,backend:()=>{db:any},storage:()=>string){
 app.get('/api/home-stats',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!(await isHomeOwner(req.headers.authorization))){res.status(401).json({error:'Không có quyền.'});return;}
  try{
   const {db}=backend();
   const [usersSnap,testsCount,published]=await Promise.all([
    db.collection('users').limit(500).get(),
    db.collection('tests').count().get(),
    db.collection('tests').where('status','==','published').count().get().catch(()=>null)
   ]);
   const students=await Promise.all(usersSnap.docs.map(async(doc:any)=>{
    const u=doc.data()||{};
    const last=await doc.ref.collection('attempts').orderBy('createdAt','desc').limit(1).get().catch(()=>null);
    const a=last&&!last.empty?last.docs[0].data():null;
    return {
     id:doc.id,
     name:String(u.name||'').slice(0,80)||'Chưa đặt tên',
     joined:num(u.createdAt),
     status:u.status==='suspended'?'suspended':'active',
     last:a?{at:num(a.createdAt),band:typeof a.band==='number'?a.band:null,correct:a.result?.correct??null,total:a.result?.gradable??a.result?.total??null,test:String(a.testTitle||'').slice(0,120),skill:a.skill||null,mode:a.mode||null}:null
    };
   }));
   students.sort((x,y)=>(y.last?.at||0)-(x.last?.at||0));
   const lastData=students.reduce((m,s)=>Math.max(m,s.last?.at||0),0)||null;
   res.json({
    site:'ielts',
    storage:storage(),
    users:usersSnap.size,
    tests:testsCount.data().count,
    published:published?published.data().count:null,
    recent:students.filter(s=>s.last?.at).slice(0,8).map(s=>({name:s.name,at:s.last!.at})),
    students,
    lastData,
    version:(process.env.VERCEL_GIT_COMMIT_MESSAGE||'').split('\n')[0].slice(0,120)||null
   });
  }catch(e){console.error('home-stats',e);res.status(500).json({error:'Không đọc được số liệu.'});}
 });
}
