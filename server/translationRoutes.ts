import type {Express} from 'express';

const byteLimit=500;
const defaultMonth=150_000;
const defaultDay=15_000;
const dailyRequests=300;
const quotaMessage='Translation has reached the site’s usage limit. Try again later.';
const unavailableMessage='Google Translate is unavailable. Please retry.';

type Reserve=(characters:number)=>Promise<boolean>;
type Dependencies={key:()=>string;reserve:Reserve;fetch?:typeof fetch};

export function translationBudget(env:NodeJS.ProcessEnv=process.env){
 const bounded=(raw:string|undefined,fallback:number,max:number)=>{const n=Number(raw||fallback);return Number.isSafeInteger(n)&&n>0?Math.min(n,max):fallback};
 const month=bounded(env.IELTS_TRANSLATE_MONTHLY_CHARS,defaultMonth,500_000);
 return {month,day:Math.min(month,bounded(env.IELTS_TRANSLATE_DAILY_CHARS,defaultDay,month))};
}

/** Global, durable, conservative reservation across server instances; store counts only. */
export async function reserveTranslationBudget(db:any,characters:number,now=new Date(),limits=translationBudget()){
 if(!Number.isSafeInteger(characters)||characters<1||characters>byteLimit)return false;
 const iso=now.toISOString(),day=iso.slice(0,10),month=iso.slice(0,7);
 const ref=db.doc('translation_usage/'+month);
 return db.runTransaction(async(tx:any)=>{
  const snap=await tx.get(ref),data=snap.data()||{};
  const valid=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
  if((data.monthCount!==undefined&&!valid(data.monthCount))||(data.dayCount!==undefined&&!valid(data.dayCount))||(data.dayRequests!==undefined&&!valid(data.dayRequests)))return false;
  const monthCount=Number(data.monthCount||0),dayCount=data.day===day?Number(data.dayCount||0):0,dayRequests=data.day===day?Number(data.dayRequests||0):0;
  if(monthCount+characters>limits.month||dayCount+characters>limits.day||dayRequests>=dailyRequests)return false;
  tx.set(ref,{monthCount:monthCount+characters,day,dayCount:dayCount+characters,dayRequests:dayRequests+1});
  return true;
 });
}

export function registerTranslationRoutes(app:Express,deps:Dependencies){
 // No external request and no disclosure of the key when discovering the provider.
 app.get('/api/translation/provider',(_req,res)=>res.set('Cache-Control','no-store').json({provider:deps.key().trim()?'google':'mymemory'}));
 app.post('/api/translation',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const key=deps.key().trim();
  if(!key)return res.status(503).json({error:unavailableMessage});
  if(!req.is('application/json'))return res.status(415).json({error:'Send text as JSON.'});
  const text=req.body?.text;
  if(typeof text!=='string'||!text.trim()||new TextEncoder().encode(text).length>byteLimit)return res.status(400).json({error:'Select a shorter passage to translate.'});
  const characters=Array.from(text).length;
  try{
   // Reserve before the billable call and never retry a provider request automatically.
   if(!await deps.reserve(characters))return res.status(429).json({error:quotaMessage});
  }catch{return res.status(503).json({error:'Translation quota could not be checked. Please retry.'});}
  try{
   const request=deps.fetch??((...args:Parameters<typeof fetch>)=>globalThis.fetch(...args));
   const response=await request('https://translation.googleapis.com/language/translate/v2',{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({q:text,source:'en',target:'vi',format:'text'}),signal:AbortSignal.timeout(10000),redirect:'error',
   });
   if(response.status===429)return res.status(429).json({error:'Translation provider has reached its free quota. Try again later.'});
   if(!response.ok)return res.status(503).json({error:unavailableMessage});
   const data=await response.json();
   const result=data?.data?.translations?.[0]?.translatedText;
   if(typeof result!=='string'||!result.trim()||result.length>4000)return res.status(503).json({error:unavailableMessage});
   // Response is plain text rendered by React, never injected as HTML.
   return res.json({translation:result,provider:'google'});
  }catch{return res.status(503).json({error:unavailableMessage});}
 });
}
