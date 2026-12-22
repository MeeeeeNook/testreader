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
test('only four verified Cambridge 17 test IDs produce exact plain practice links, with duplicates removed',()=>{
 const range=[...cam.map(sourceTestId=>({sourceTestId})),{sourceTestId:cam[0]},unrelated,{}];
 assert.deepEqual(knownListeningFallbackLinks(range),[1,2,3,4].map(number=>({title:'Cambridge IELTS 17 Listening Test '+number,url:'https://engnovate.com/ielts-listening-tests/cambridge-ielts-17-academic-listening-test-'+number+'/'})));
 assert.deepEqual(knownListeningFallbackLinks([unrelated,{}]),[]);
});
test('Cambridge 17 fallback is only a deliberate external link and does not embed media or leak referrer',()=>{
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked:[{sourceTestId:cam[1]}]}));
 assert.match(html,/href="https:\/\/engnovate\.com\/ielts-listening-tests\/cambridge-ielts-17-academic-listening-test-2\/" target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/Part 1 is still available here/);
 assert.doesNotMatch(html,/<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
 assert.equal(renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked:[]})),'');
});

test('only the known-missing Vol 5 Test 4 Part 2 gets its external practice link',()=>{
 const sourceTestId=vol5Id;
 assert.deepEqual(knownListeningFallbackLinks([1,3,4].map(position=>({sourceTestId,position}))),[]);
 const blocked=[{sourceTestId,position:2},{sourceTestId,position:2}];
 assert.deepEqual(knownListeningFallbackLinks(blocked),[{title:'IELTS Vol 5 Academic Listening Test 4 · Part 2',url:'https://engnovate.com/ielts-listening-tests/ielts-vol-5-academic-listening-test-4/'}]);
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked}));
 assert.ok(html.includes('href="https://engnovate.com/ielts-listening-tests/ielts-vol-5-academic-listening-test-4/" target="_blank" rel="noopener noreferrer"'));
 assert.doesNotMatch(html,/<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
});

test('only the known-wrong Cambridge 18 Test 2 Part 4 offers its exact external practice page',()=>{
 const sourceTestId='test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113';
 assert.deepEqual(knownListeningFallbackLinks([1,2,3].map(position=>({sourceTestId,position}))),[]);
 const blocked=[{sourceTestId,position:4},{sourceTestId,position:4}];
 const url='https://engnovate.com/ielts-listening-tests/cambridge-ielts-18-academic-listening-test-2/';
 assert.deepEqual(knownListeningFallbackLinks(blocked),[{title:'Cambridge IELTS 18 Listening Test 2 · Part 4',url}]);
 const html=renderToStaticMarkup(React.createElement(KnownListeningFallback,{blocked}));
 assert.ok(html.includes('href="'+url+'" target="_blank" rel="noopener noreferrer"'));
 assert.doesNotMatch(html,/<(?:iframe|audio|video|img|script)\b|preload|preconnect|\bsrc=/);
});
