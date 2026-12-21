import type {SectionSummary, TestMeta} from '../types';
import {catalogSeries} from './catalogSeries';

type CoverTest = Pick<TestMeta, 'title' | 'skill' | 'source' | 'originSource' | 'folderPath'>;

export function catalogPhoto(test: Pick<TestMeta,'coverImage'>, section: Pick<SectionSummary,'coverImage'> | null) {
 return section?.coverImage?.trim() || test.coverImage?.trim() || undefined;
}

export function catalogBanner(test: CoverTest, vi=false) {
 const title=test.title.replace(/\s+/g,' ').trim();
 const {forecast,quarter,volume,cambridge}=catalogSeries(test);
 const number=title.match(/\btest\s+(\d+)\s*$/i)?.[1];
 const skill=test.skill==='reading'?(vi?'ĐỌC':'READING'):(vi?'NGHE':'LISTENING');
 const name=number?`${vi?'Đề':'Test'} ${number}`:title;
 if(quarter)return {skill,name,collection:vi?`Forecast Quý ${quarter}`:`Forecast Q${quarter}`,palette:`forecast-${quarter}`};
 if(forecast)return {skill,name,collection:'Forecast',palette:'forecast'};
 if(volume)return {skill,name,collection:`Vol. ${volume}`,palette:`volume-${(Number(volume)-1)%3+1}`};
 if(cambridge)return {skill,name,collection:`Cambridge ${cambridge}`,palette:`cambridge-${Number(cambridge)%3+1}`};
 return {skill,name,collection:vi?'Bộ đề IELTS':'IELTS Practice',palette:'practice'};
}
