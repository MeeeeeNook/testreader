import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdirSync, rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseRoute} from '../src/services/browserHistory.js';
import {TeacherTestsView, teacherTestsLink} from '../src/components/TeacherTestsView';
import {examMetrics, sortAttempts} from '../src/components/TeacherExamPanel';
import {groupFullTests} from '../src/components/TeacherTestPicker';

const props = {tests: [], location: '/teacher-tests', onNavigate: () => {}, onNotify: () => {}};

test('teacher tests have their own page and link', () => {
  assert.deepEqual(parseRoute('/teacher-tests'), {name: 'teacher-tests'});
  assert.equal(teacherTestsLink(), '/teacher-tests');
  assert.equal(teacherTestsLink('l1', 'r1'), '/teacher-tests?listening=l1&reading=r1');
});

test('teacher tests page lists tests first, has a new-test form, and explains itself to others', () => {
  const teacher = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: true, signedIn: true}));
  assert.match(teacher, /Your tests/);
  assert.match(teacher, /href="\/teacher-tests\?new=1"/);
  const create = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, location: '/teacher-tests?new=1', canTeach: true, signedIn: true}));
  assert.match(create, /Choose the test/);
  assert.match(create, /Class or group/);
  assert.match(create, /Create student link/);
  const detail = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, location: '/teacher-tests?exam=abc', canTeach: true, signedIn: true}));
  assert.match(detail, /Copy student link/);
  const student = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: false, signedIn: true}));
  assert.match(student, /This page is for teachers/);
  assert.doesNotMatch(student, /Create student link|Your tests/);
  const checking = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: false, checking: true, signedIn: true}));
  assert.match(checking, /Checking your teacher account/);
  assert.doesNotMatch(checking, /not a teacher account/);
  const guest = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: false, signedIn: false}));
  assert.match(guest, /href="\/sign-in\?next=%2Fteacher-tests"/);
});

const full = (id: string, title: string, skill: 'listening' | 'reading', folderPath = '') =>
  ({id, title, skill, folderPath, source: '', status: 'published', passages: skill === 'listening' ? 4 : 3, questions: 40} as any);

test('the picker puts Listening and Reading of the same book and number on one row', () => {
  const groups = groupFullTests([
    full('r2', 'Cambridge 18 Test 2', 'reading'), full('l1', 'Cambridge 18 Test 1', 'listening'),
    full('r1', 'Cambridge 18 Test 1', 'reading'), full('v', 'Vol 3 Test 1', 'listening'),
    full('x', 'Mock exam', 'reading', 'School tests / Term 1'), {...full('bad', 'Cambridge 18 Test 3', 'reading'), questions: 13},
  ]);
  assert.deepEqual(groups.map(g => g.name), ['Cambridge 18', 'Vol 3', 'School tests']);
  const cam = groups[0].rows;
  assert.deepEqual(cam.map(r => [r.label, r.listening?.id, r.reading?.id]), [['Test 1', 'l1', 'r1'], ['Test 2', undefined, 'r2']]);
});

test('class figures count only submitted tests and rank students', () => {
  const base = {updatedAt: 1, tabs: 0, fullscreen: 0, answered: 40};
  const attempts: any[] = [
    {...base, id: 'a', name: 'Mai', stage: 'results', durations: {listening: 1800, reading: 3000}, scores: {listening: {correct: 30, band: 7}, reading: {correct: 34, band: 7.5}}},
    {...base, id: 'b', name: 'An', stage: 'results', durations: {listening: 2000, reading: 3400}, scores: {listening: {correct: 20, band: 5.5}, reading: {correct: 24, band: 6}}, tabs: 2},
    {...base, id: 'c', name: 'Binh', stage: 'reading', answered: 12},
  ];
  const m = examMetrics(attempts);
  assert.deepEqual([m.joined, m.submitted, m.working, m.flagged], [3, 2, 1, 1]);
  assert.equal(m.listening.band, 6.25);
  assert.equal(m.reading.correct, 29);
  assert.equal(m.listening.time, 1900);
  assert.deepEqual(m.best, {name: 'Mai', band: 7.25});
  assert.deepEqual(sortAttempts(attempts, 'score').map(a => a.name), ['Mai', 'An', 'Binh']);
  assert.deepEqual(sortAttempts(attempts, 'name').map(a => a.name), ['An', 'Binh', 'Mai']);
  assert.deepEqual(sortAttempts(attempts, 'progress').map(a => a.name), ['An', 'Mai', 'Binh']);
});

test('header shows Teacher tests only to teachers and the admin', async () => {
  mkdirSync('node_modules/.cache', {recursive: true});
  const output = resolve('node_modules/.cache/teacher-header.cjs');
  await build({entryPoints: ['src/components/PortalHeader.tsx'], outfile: output, bundle: true, platform: 'node', format: 'cjs', packages: 'external', plugins: [{name: 'stub-auth', setup(b) { b.onResolve({filter: /services\/auth$/}, () => ({path: 'auth', namespace: 'stub'})); b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'export async function logout(){}'})); }}]});
  const {PortalHeader} = createRequire(import.meta.url)(output);
  rmSync(output);
  const profile: any = {id: 'p', name: 'P', email: '', target: 7, fontSize: 18, weeklyGoal: 3, language: 'en', theme: 'light', favorites: [], status: 'active'};
  const header = (role: string) => renderToStaticMarkup(React.createElement(PortalHeader, {route: 'teacher-tests', user: null, profile, role, tests: [], onNavigate: () => {}, onUpdateProfile: () => {}, onOpenProfileModal: () => {}}));
  assert.match(header('teacher'), /href="\/teacher-tests" aria-current="page"/);
  assert.match(header('admin'), /Teacher tests/);
  assert.doesNotMatch(header('student'), /Teacher tests/);
});
