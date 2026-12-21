import {collection,getDocsFromServer} from 'firebase/firestore';
import {auth,db} from '../firebase';
import type {TestMeta} from '../types';
import {roleForIdentity} from './access';
import {sectionSearchDocs,type SearchPart} from './adminContentSearch';

const TTL=5*60*1000, MAX_ENTRIES=250, MAX_BYTES=8*1024*1024;
export function createOwnerSearchLoader() {
  type Doc=ReturnType<typeof sectionSearchDocs>[number];
  let bytes=0, owner='';
  const cache=new Map<string,{docs:Doc[];expires:number;bytes:number}>();
  const reset=()=>{cache.clear();bytes=0;owner='';};
  const evict=(key:string)=>{const old=cache.get(key);if(old){bytes-=old.bytes;cache.delete(key);}};
  function checkOwner(expected?:string) {
    const user=auth.currentUser;
    if(!user||roleForIdentity(user)!=='admin'||(expected&&user.uid!==expected)){reset();throw Error('Verified owner access is required.');}
    return user.uid;
  }
  return {
    ownerId:checkOwner,
    async load(test:TestMeta,signal:AbortSignal,expectedOwner:string,forceFresh=false){
      if(signal.aborted)throw Error('Search canceled.');
      const uid=checkOwner(expectedOwner);
      if(owner&&owner!==uid)reset();
      owner=uid;
      if(!/^[-\w]{1,128}$/.test(test.id))throw Error('Invalid test.');
      const key=test.id+':'+test.updatedAt,prior=cache.get(key),now=Date.now();
      for(const [k,v] of cache)if(v.expires<=now||k.startsWith(test.id+':')&&k!==key)evict(k);
      if(!forceFresh&&prior&&prior.expires>now){
        cache.delete(key);cache.set(key,prior);
        return {docs:prior.docs,reused:true};
      }
      // Exact owner-authorized public-content collection. Never call getTestComplete() or touch test_keys.
      const result=await getDocsFromServer(collection(db,'tests',test.id,'sections'));
      checkOwner(uid);
      if(signal.aborted)throw Error('Search canceled.');
      const ids=new Set(result.docs.map(item=>item.id));
      const partial=result.docs.length!==test.passages||Boolean(test.sectionSummaries?.some(part=>!ids.has(part.id)));

      const parts=result.docs.map(item=>({...item.data(),id:item.id} as SearchPart)).sort((a,b)=>(a.index??0)-(b.index??0)||a.id.localeCompare(b.id,undefined,{numeric:true}));
      const docs=parts.flatMap(sectionSearchDocs),size=new TextEncoder().encode(JSON.stringify(docs)).byteLength;
      if(!partial&&Number.isFinite(test.updatedAt)&&size<=MAX_BYTES){
        evict(key);
        while(cache.size&&(cache.size>=MAX_ENTRIES||bytes+size>MAX_BYTES))evict(cache.keys().next().value!);
        cache.set(key,{docs,expires:Date.now()+TTL,bytes:size});bytes+=size;
      }
      return {docs,reused:false,partial};
    },
    clear:reset,
  };
}
