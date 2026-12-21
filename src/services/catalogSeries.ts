import type {TestMeta} from '../types';

type SeriesFields = Pick<TestMeta,'id'|'title'|'source'|'originSource'|'folderPath'>;
const natural = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').replace(/\s+/g,' ').trim();

export function catalogSeries(test: Pick<SeriesFields,'title'|'source'|'originSource'|'folderPath'>) {
 const title=normalize(test.title);
 const info=[title,test.originSource,test.folderPath,test.source].filter(Boolean).map(v=>normalize(v!)).join(' / ');
 const inferredQuarter=title.match(/^(?:q(?:uy|uarter)?)\s*0?([1-4])\b\s*[-–—:]?\s*(?:test|de)\b/i)?.[1];
 const forecast=/\bforecast\b/i.test(info)||!!inferredQuarter;
 const quarter=forecast?inferredQuarter||info.match(/\b(?:q(?:uy|uarter)?)\s*[-:]?\s*0?([1-4])\b/i)?.[1]:undefined;
 const volume=info.match(/\bvol(?:ume)?\.?\s*(\d+)\b/i)?.[1];
 const cambridge=info.match(/\b(?:cambridge(?:\s+ielts)?|cam|ielts)\s*(\d+)(?=\s|$)/i)?.[1];
 const testNumber=title.match(/\b(?:test|de(?:\s+thi)?)\s*[-:#]?\s*(\d+)\b/i)?.[1];
 return {forecast,quarter,volume,cambridge,testNumber};
}

export function comparePracticeSeries(a: SeriesFields,b: SeriesFields) {
 const key=(t:SeriesFields)=>{
  const s=catalogSeries(t);
  const rank=s.forecast?0:s.cambridge?1:s.volume?2:3;
  const edition=s.forecast?s.quarter:s.cambridge||s.volume;
  return {rank,edition:edition?Number(edition):999999,number:s.testNumber?Number(s.testNumber):999999};
 };
 const x=key(a), y=key(b);
 // Standalone titles stay alphabetic rather than turning unrelated digits into a series.
 return x.rank-y.rank || (x.rank<3?(x.edition-y.edition||x.number-y.number):0) ||
   natural.compare(a.title,b.title) || natural.compare(a.source,b.source) || a.id.localeCompare(b.id);
}
