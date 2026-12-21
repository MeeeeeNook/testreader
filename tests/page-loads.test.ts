import {test} from 'node:test';
import assert from 'node:assert/strict';
import {needsFullLoad} from '../src/services/browserHistory.js';
test('switching between unrelated areas uses a normal page load',()=>{
 assert.equal(needsFullLoad('/practice?skill=reading','/history'),true);
 assert.equal(needsFullLoad('/','/practice'),true);
 assert.equal(needsFullLoad('/vocabulary','/admin'),true);
});
test('filters, catalogue browsing, tests and admin stay client-side',()=>{
 assert.equal(needsFullLoad('/practice?skill=reading','/practice?skill=listening'),false);
 assert.equal(needsFullLoad('/practice','/full-tests?skill=reading'),false);
 assert.equal(needsFullLoad('/practice','/folders/abc'),false);
 assert.equal(needsFullLoad('/practice','/tests/a-story/sections/p0'),false);
 assert.equal(needsFullLoad('/tests/x/take/s1','/practice'),false);
 assert.equal(needsFullLoad('/admin/tests','/admin/tests/t1'),false);
 assert.equal(needsFullLoad('/admin','/admin/students'),false);
});
