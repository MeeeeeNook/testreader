import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogSeries,comparePracticeSeries} from '../src/services/catalogSeries';

const t=(title:string, folderPath?:string)=>({id:title,title,source:'opaque',folderPath});
test('keep all numbered Forecast tests in quarter order rather than wrapping at test 10',()=>{
 const one=Array.from({length:20},(_,i)=>t(`Forecast Reading Quý 1 - Test ${i+1}`));
 const two=[t('Q2 Test 1'),t('Forecast Listening Quarter 2 - Test 2'),t('Forecast Listening q2 - Test 11')];
 const three=[t('Test 1','Forecast / Quý 3')];
 const four=[t('Forecast Reading Q4 – Đề 2')];
 const expected=[...one,...two,...three,...four];
 assert.deepEqual([...expected].reverse().sort(comparePracticeSeries),expected);
 assert.equal(catalogSeries(four[0]).testNumber,'2');
});
test('Cambridge and VOL use edition then test; named standalone remains alphabetical',()=>{
 const titles=['Cambridge 9 Academic Test 11','Cam10 Listening Test 2','IELTS 16 Academic Reading Test 1','IELTS 16 Academic Reading Test 12','Reading Vol 2 Test 4','Reading Vol 10 Test 2','A named standalone Test 50','Zebra migration'];
 assert.deepEqual(titles.map(title=>t(title)).reverse().sort(comparePracticeSeries).map(x=>x.title),titles);
});
