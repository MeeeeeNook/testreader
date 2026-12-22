import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {KnownListeningFallback} from '../src/components/KnownListeningFallback';
import {knownListeningFallbackLinks} from '../src/services/knownListeningAudio';

const cam=[
 'test_f870738c-722c-4af9-b0fb-7184b894bd4d',
 'test_6e1086eb-267d-46dd-ae1e-484f1f1c1b35',
 'test_99c33455-e08d-4fcc-850a-8ee85057a25b',
 'test_ab94ffc4-46b9-4475-b911-e1f7d58efdb1',
];
const vol5Id='test_d2e72025-b3d5-4900-bee8-e8b483262572';
const unrelated={sourceTestId:'other',position:2};
const official=(number:number,part:number)=>({title:'Cambridge IELTS 17 Listening Test '+number+' · Part '+part,url:'https://www.cambridge.org/ELT_IELTS17_t'+number+'_audio'+part,source:'Cambridge'});
test('only the twelve verified Cambridge 17 source parts produce exact publisher audio links, with duplicates removed',()=>{
 const range=[...cam.flatMap(sourceTestId=>[2,3,4].map(position=>({sourceTestId,position}))),{sourceTestId:cam[0],position:2},unrelated,{}];
 assert.deepEqual(knownListeningFallbackLinks(range),[1,2,3,4].flatMap(number=>[2,3,4].map(part=>official(number,part))));
 assert.deepEqual(knownListeningFallbackLinks([unrelated,{},...cam.map(sourceTestId=>({sourceTestId,position:1})),{sourceTestId:cam[0]}]),[]);
});
test('exact source section takes priority over a derived exam display position',()=>{
 assert.deepEqual(knownListeningFallbackLinks([{sourceTestId:cam[2],sourceSectionId:'p3',position:1}]),[official(3,4)]);
 assert.deepEqual(knownListeningFallbackLinks([{sourceTestId:cam[2],sourceSectionId:'p0',position:2},{sourceTestId:cam[2],sourceSectionId:'unknown',position:2}]),[]);
});
test('Cambridge 17 fallback is only a deliberate external publisher link, with exact part and no embedded media',()=>{
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked:[{sourceTestId:cam[1],position:3}]}));
 assert.match(html,/href="https:\/\/www\.cambridge\.org\/ELT_IELTS17_t2_audio3" target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/Part 3 on Cambridge \(official audio\)/);
 assert.doesNotMatch(html,/Engnovate|Part 1 is still available here|<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
 assert.equal(renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked:[]})),'');
});

test('only the known-missing Vol 5 Test 4 Part 2 gets its external practice link',()=>{
 const sourceTestId=vol5Id;
 assert.deepEqual(knownListeningFallbackLinks([1,3,4].map(position=>({sourceTestId,position}))),[]);
 const blocked=[{sourceTestId,position:2},{sourceTestId,position:2}];
 const url='https://engnovate.com/ielts-listening-tests/ielts-vol-5-academic-listening-test-4/#ielts-listening-part-announcement-2';
 assert.deepEqual(knownListeningFallbackLinks(blocked),[{title:'IELTS Vol 5 Academic Listening Test 4 · Part 2',url,source:'Engnovate'}]);
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked}));
 assert.ok(html.includes('href="'+url+'" target="_blank" rel="noopener noreferrer"'));
 assert.match(html,/Engnovate \(external practice\)/);
 assert.match(html,/select Part 2 if it does not open automatically/);
 assert.doesNotMatch(html,/<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
});

test('only the known-wrong Cambridge 18 Test 2 Part 4 offers its exact official audio',()=>{
 const sourceTestId='test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113';
 assert.deepEqual(knownListeningFallbackLinks([1,2,3].map(position=>({sourceTestId,position}))),[]);
 const blocked=[{sourceTestId,position:4},{sourceTestId,position:4}];
 const url='https://www.cambridge.org/ELT_IELTS18_t2_audio4';
 assert.deepEqual(knownListeningFallbackLinks(blocked),[{title:'Cambridge IELTS 18 Listening Test 2 · Part 4',url,source:'Cambridge'}]);
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked}));
 assert.ok(html.includes('href="'+url+'" target="_blank" rel="noopener noreferrer"'));
 assert.match(html,/Part 4 on Cambridge \(official audio\)/);
 assert.doesNotMatch(html,/<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
});
