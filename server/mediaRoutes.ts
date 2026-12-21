import {R2_IMAGE_NAME,R2_IMAGE_ROUTE} from '../src/services/r2ImagePath';
import type {Express,Request,Response} from 'express';
import {readR2Config,prepareR2Upload,checkR2,MediaStorageError} from './r2Storage';
export function registerMediaRoutes(app:Express,authorize:(request:Request)=>Promise<unknown>,firebaseBucket:()=>any){
 const fail=(res:Response,error:unknown)=>{const code=(error as any)?.code,status=(error as any)?.status;if(error instanceof MediaStorageError)return res.status(error.status).json({code:error.code,error:'['+error.code+'] '+error.message});if(status===401||status===403)return res.status(status).json({error:(error as Error).message});return res.status(503).json({code:'MEDIA_STORAGE_UNAVAILABLE',error:'Storage connection check failed. Check server credentials and the storage configuration.'})};
 app.get(R2_IMAGE_ROUTE+':name',(req,res)=>{
  const name=req.params.name;
  if(!R2_IMAGE_NAME.test(name))return res.sendStatus(404);
  try{
   const config=readR2Config();
   if(!config)return res.sendStatus(404);
   // The destination is configured by the host, not taken from the request.
   return res.set('Cache-Control','public, max-age=3600, s-maxage=86400').redirect(302,config.publicUrl+'/images/'+name);
  }catch(error){return fail(res,error)}
 });
 app.post('/api/admin/media/config',async(req,res)=>{try{await authorize(req);const config=readR2Config();res.json({provider:config?'r2':'firebase',ready:!!config,message:config?'Cloudflare R2 is configured.':'R2 is not configured. Firebase Storage is currently used.'})}catch(error){fail(res,error)}});
 app.post('/api/admin/media/check',async(req,res)=>{try{await authorize(req);const config=readR2Config();if(config){res.json(await checkR2(config));return}
 try{let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([firebaseBucket().getMetadata(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new MediaStorageError('FIREBASE_STORAGE_TIMEOUT','Firebase bucket check timed out. Check whether Storage is enabled and the configured bucket exists.')),15000);timer.unref?.()})]);}finally{clearTimeout(timer)}res.json({provider:'firebase',ready:true,message:'Firebase bucket exists and the server can access it. A browser-only upload failure can still indicate CORS, App Check or Storage rules.'})}
 catch(error){const code=(error as any)?.code;if(code===404)throw new MediaStorageError('FIREBASE_BUCKET_NOT_FOUND','The configured Firebase Storage bucket does not exist. Enable Storage with a valid bucket, or configure Cloudflare R2.');if(code===403)throw new MediaStorageError('FIREBASE_STORAGE_ACCESS_DENIED','The server cannot access this Firebase bucket. Check IAM, enabled Storage and the billing plan.');throw error}
 }catch(error){fail(res,error)}});
 app.post('/api/admin/media/prepare',async(req,res)=>{try{await authorize(req);const config=readR2Config();if(!config){res.json({provider:'firebase'});return}res.json(await prepareR2Upload(config,req.body))}catch(error){fail(res,error)}});
}
