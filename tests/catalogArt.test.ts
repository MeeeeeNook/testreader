import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogBanner,catalogPhoto} from '../src/services/catalogArt';

const reading={title:'Forecast Reading Quý 2 - Test 2',skill:'reading' as const,source:'opaque folder'};
test('Forecast banners keep the short test name, skill, and each distinct quarter',()=>{
 const banners=[1,2,3,4].map(n=>catalogBanner({...reading,title:`Forecast Reading Quý ${n} - Test 2`}));
 assert.deepEqual(banners.map(b=>b.palette),['forecast-1','forecast-2','forecast-3','forecast-4']);
 assert.deepEqual(banners[1],{skill:'READING',name:'Test 2',collection:'Forecast Q2',palette:'forecast-2'});
 assert.deepEqual(catalogBanner({...reading,skill:'listening'},true),{skill:'NGHE',name:'Đề 2',collection:'Forecast Quý 2',palette:'forecast-2'});
});
test('Cambridge and Vol banners extract the edition without exposing opaque folders',()=>{
 assert.equal(catalogBanner({...reading,title:'IELTS 19 Academic Reading Test 1'}).collection,'Cambridge 19');
 assert.equal(catalogBanner({...reading,title:'Listening Vol 8  Test 4',skill:'listening'}).collection,'Vol. 8');
 assert.equal(catalogBanner({...reading,title:'Teacher practice set'}).name,'Teacher practice set');
});
test('mini artwork prefers the explicit section photo, with legacy fallback only',()=>{
 assert.equal(catalogPhoto({coverImage:'/book.webp'},{coverImage:' /passage.webp '}),'/passage.webp');
 assert.equal(catalogPhoto({coverImage:'/book.webp'},{coverImage:' '}),'/book.webp');
 assert.equal(catalogPhoto({},null),undefined);
});
