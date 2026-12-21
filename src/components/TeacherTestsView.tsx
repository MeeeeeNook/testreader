import React, {useState} from 'react';
import {BookOpen, GraduationCap, Headphones, LogIn} from 'lucide-react';
import type {TestMeta} from '../types';
import {isFullExamTest} from '../services/fullExam';
import {TeacherExamPanel} from './TeacherExamPanel';
import {Select} from './Select';

export const teacherTestsLink = (listening = '', reading = '') =>
  '/teacher-tests' + (listening || reading ? '?' + new URLSearchParams({listening, reading}) : '');

const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

interface Props {canTeach: boolean; signedIn: boolean; tests: TestMeta[]; location: string; onNavigate: (path: string) => void; onNotify: (message: string) => void}

// Teacher test mode on its own page, so teachers no longer dig for it under Build a test.
export function TeacherTestsView({canTeach, signedIn, tests, location, onNavigate, onNotify}: Props) {
  const params = new URL(location, 'https://ielts.local').searchParams;
  const [listening, setListening] = useState(params.get('listening') || '');
  const [reading, setReading] = useState(params.get('reading') || '');
  const go = (href: string) => (e: React.MouseEvent) => { if (plainClick(e)) { e.preventDefault(); onNavigate(href); } };
  const listeningTests = tests.filter(t => isFullExamTest(t, 'listening'));
  const readingTests = tests.filter(t => isFullExamTest(t, 'reading'));
  const heading = <header className="portal-page-heading catalog-heading"><div><h1>Teacher tests</h1><p>Give a class one Listening and one Reading test. Students open your link, type their name and start. Their progress and scores show here.</p></div></header>;

  if (!signedIn) return <div className="teacher-tests-page">{heading}<section className="studio-panel teacher-tests-notice"><GraduationCap size={26}/><div><h2>Sign in with your teacher account</h2><p>Teacher tests are only for teacher accounts.</p></div><a className="studio-primary" href={'/sign-in?next=' + encodeURIComponent('/teacher-tests')} onClick={go('/sign-in?next=' + encodeURIComponent('/teacher-tests'))}><LogIn size={17}/>Sign in</a></section></div>;
  if (!canTeach) return <div className="teacher-tests-page">{heading}<section className="studio-panel teacher-tests-notice"><GraduationCap size={26}/><div><h2>This page is for teachers</h2><p>Your account is not a teacher account yet. You can still build a test for yourself.</p></div><a className="studio-secondary" href="/full-exam" onClick={go('/full-exam')}>Build a test</a></section></div>;

  return <div className="teacher-tests-page">{heading}
    <section className="studio-panel teacher-tests-pick" aria-label="Choose the tests">
      <h2>Choose the tests</h2>
      <label><span><Headphones size={18}/> Listening</span><Select aria-label="Teacher test listening" value={listening} onChange={e => setListening(e.target.value)}><option value="">Select a full Listening test</option>{listeningTests.map(t => <option key={t.id} value={t.id}>{t.title} · {t.folderPath || t.source}</option>)}</Select></label>
      <label><span><BookOpen size={18}/> Reading</span><Select aria-label="Teacher test reading" value={reading} onChange={e => setReading(e.target.value)}><option value="">Select a full Reading test</option>{readingTests.map(t => <option key={t.id} value={t.id}>{t.title} · {t.folderPath || t.source}</option>)}</Select></label>
    </section>
    <TeacherExamPanel open listening={listening} reading={reading} onNotify={onNotify}/>
  </div>;
}
