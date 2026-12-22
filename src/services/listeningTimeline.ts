import type {EditablePart,EditableTest} from '../types';
import type {ListeningTrack} from './listening';

type Clip=Pick<ListeningTrack,'start'|'end'>;

export function listeningClipEnd(clip:Clip,duration?:number) {
 const fileEnd=typeof duration==='number'&&Number.isFinite(duration)&&duration>0?duration:undefined;
 const declared=typeof clip.end==='number'&&Number.isFinite(clip.end)&&clip.end>clip.start?clip.end:undefined;
 if(fileEnd!==undefined&&declared!==undefined)return Math.max(clip.start,Math.min(fileEnd,declared));
 return Math.max(clip.start,fileEnd??declared??clip.start);
}
export function listeningSeekTime(clip:Clip,duration:number|undefined,origin:number,offset=0){
 const end=listeningClipEnd(clip,duration);
 return Math.min(end,Math.max(clip.start,(Number.isFinite(origin)?origin:clip.start)+offset));
}
export function listeningPartJumps(parts:EditablePart[],tracks:ListeningTrack[]){
 const seen=new Map<string,Set<number>>();
 const safe=new Set<number>();
 tracks.forEach((track,index)=>{
  if(!track.src.trim())return;
  const starts=seen.get(track.src)||new Set<number>();
  if(!starts.size||(track.start>0&&!starts.has(track.start)))safe.add(index);
  starts.add(track.start);seen.set(track.src,starts);
 });
 return parts.map((part,index)=>{
  const trackIndex=tracks.findIndex(t=>t.partIds[0]===part.id);
  return {id:part.id,label:'Part '+(part.position||index+1),trackIndex,available:!part.audioUnboundedShared&&trackIndex>=0&&safe.has(trackIndex)};
 });
}
export function wholeListeningTimeline(lengths:number[],knownTrackIndexes:Set<number>) {
 return lengths.length>0&&lengths.every((length,index)=>length>0&&knownTrackIndexes.has(index));
}

export function locateListeningPosition(tracks:ListeningTrack[],lengths:number[],value:number) {
 let start=0;
 for(let index=0;index<tracks.length;index++){
  const length=lengths[index]||0;
  if(value<start+length||index===tracks.length-1)return {index,time:tracks[index].start+Math.min(length,Math.max(0,value-start))};
  start+=length;
 }
 return undefined;
}

/** A Mini inherits the real next divider from its full source, not an invented quarter. */
export function listeningMiniClip(part:EditablePart,full:EditablePart[]):EditablePart {
 const related=full.filter(p=>p.audio&&p.audio===part.audio);
 if(related.length<2)return part;
 const start=Math.max(0,part.audioStart||0);
 const hasOwnEnd=Number.isFinite(part.audioEnd)&&(part.audioEnd||0)>start;
 const duplicates=related.some(p=>p.id!==part.id&&Math.max(0,p.audioStart||0)===start);
 if(hasOwnEnd)return duplicates?{...part,audioUnboundedShared:true}:part;
 const following=related.filter(p=>full.indexOf(p)>full.findIndex(x=>x.id===part.id));
 const next=following[0]?.audioStart;
 if(!duplicates&&typeof next==='number'&&Number.isFinite(next)&&next>start)return {...part,audioEnd:next};
 return duplicates||following.length?{...part,audioUnboundedShared:true}:part;
}

const vol1Test1 = 'test_029e7620-f44a-4241-a7ff-c3de138f9cb8';
const vol1Test1Part4Audio = 'https://pub-1a6e1069d8aa4ec9a74f261b176b5489.r2.dev/audio/208427bee94007dd18e6d5d12ca426d8a8d47449fb94b7e1a61428bb3da35387.mp3';

// Keep the normal check-your-answers pause; stop before the 06:14.8
// paper answer-transfer announcement. Playback only: never change the saved part.
export function learnerListeningPlaybackParts(test:Pick<EditableTest,'skill'|'sourceTestId'|'sectionIds'|'sourceSections'|'parts'>,standalonePractice:boolean):EditablePart[] {
 const part=test.parts[0];
 if(!standalonePractice||test.skill!=='listening'||test.sourceTestId!==vol1Test1||test.sectionIds?.length!==1
  ||test.sectionIds[0]!=='p3'||test.sourceSections?.length||test.parts.length!==1||part?.id!=='p3'
  ||part.audio!==vol1Test1Part4Audio||part.audioUnboundedShared||(part.audioStart??0)!==0||(part.audioEnd??0)!==0)return test.parts;
 return [{...part,audioEnd:374.5}];
}
