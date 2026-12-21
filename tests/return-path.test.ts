import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberBrowse, returnPath, catalogueFor, returnLabel} from '../src/services/returnPath.js';

const memory = () => { const m = new Map<string, string>(); return {getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v)}; };

test('Back from a full test returns to the full test list, never the passage list', () => {
  const s = memory();
  assert.equal(returnPath('reading', false, s), '/full-tests?skill=reading');
  rememberBrowse('/practice?skill=reading', s);
  assert.equal(returnPath('reading', false, s), '/full-tests?skill=reading');
  rememberBrowse('/full-tests?skill=reading&collection=Forecast%20Q2', s);
  assert.equal(returnPath('reading', false, s), '/full-tests?skill=reading&collection=Forecast%20Q2');
});

test('Back from a passage returns to the list the student browsed', () => {
  const s = memory();
  assert.equal(returnPath('listening', true, s), '/practice?skill=listening');
  rememberBrowse('/practice?skill=listening&page=3', s);
  assert.equal(returnPath('listening', true, s), '/practice?skill=listening&page=3');
  rememberBrowse('/full-tests?skill=listening', s);
  assert.equal(returnPath('listening', true, s), '/practice?skill=listening');
  rememberBrowse('/history', s);
  assert.equal(returnPath('listening', true, s), '/history');
});

test('Test pages are not remembered as a place to go back to', () => {
  const s = memory();
  rememberBrowse('/tests/abc', s);
  rememberBrowse('/', s);
  assert.equal(returnPath('reading', false, s), catalogueFor('reading', false));
  assert.equal(returnLabel('/full-tests?skill=reading'), 'Full tests');
  assert.equal(returnLabel('/practice'), 'Mini tests');
});
