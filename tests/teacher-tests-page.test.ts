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
import {TeacherExamPanel} from '../src/components/TeacherExamPanel';

const props = {tests: [], location: '/teacher-tests', onNavigate: () => {}, onNotify: () => {}};

test('teacher tests have their own page and link', () => {
  assert.deepEqual(parseRoute('/teacher-tests'), {name: 'teacher-tests'});
  assert.equal(teacherTestsLink(), '/teacher-tests');
  assert.equal(teacherTestsLink('l1', 'r1'), '/teacher-tests?listening=l1&reading=r1');
});

test('teacher tests page opens the controls straight away for teachers and explains itself to others', () => {
  const teacher = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: true, signedIn: true}));
  assert.match(teacher, /Choose the tests/);
  assert.match(teacher, /Create student link/);
  assert.doesNotMatch(teacher, /aria-controls="teacher-exam-controls"/);
  const student = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: false, signedIn: true}));
  assert.match(student, /This page is for teachers/);
  assert.doesNotMatch(student, /Create student link/);
  const guest = renderToStaticMarkup(React.createElement(TeacherTestsView, {...props, canTeach: false, signedIn: false}));
  assert.match(guest, /href="\/sign-in\?next=%2Fteacher-tests"/);
  const folded = renderToStaticMarkup(React.createElement(TeacherExamPanel, {listening: '', reading: '', onNotify: () => {}}));
  assert.match(folded, /aria-expanded="false"/);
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
