import {useUiLanguage as useUiLocale} from "../services/i18n";
import React from 'react';
import {GraduationCap, LogIn} from 'lucide-react';
import type {TestMeta} from '../types';
import {TeacherExamCreate, TeacherExamDetail, TeacherExamList} from './TeacherExamPanel';

export const teacherTestsLink = (listening = '', reading = '') =>
  '/teacher-tests' + (listening || reading ? '?' + new URLSearchParams({listening, reading}) : '');

const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

interface Props {canTeach: boolean; checking?: boolean; signedIn: boolean; tests: TestMeta[]; location: string; onNavigate: (path: string) => void; onNotify: (message: string) => void}

// Teacher test mode on its own page: a list of the teacher's tests, a form for a new one, and each test's results.
export function TeacherTestsView({canTeach, checking = false, signedIn, tests, location, onNavigate, onNotify}: Props) {
 const {ui:tr}=useUiLocale();
  const params = new URL(location, 'https://ielts.local').searchParams;
  const exam = params.get('exam');
  const listening = params.get('listening') || '', reading = params.get('reading') || '';
  const creating = params.has('new') || !!listening || !!reading;
  const go = (href: string) => (e: React.MouseEvent) => { if (plainClick(e)) { e.preventDefault(); onNavigate(href); } };
  const heading = <header className="portal-page-heading catalog-heading"><div><h1>{tr("Teacher tests")}</h1><p>{tr("Give a class one Listening and one Reading test. Students open your link, type their name and start. Their progress and scores show here.")}</p></div></header>;

  if (!signedIn) return <div className="teacher-tests-page">{heading}<section className="studio-panel teacher-tests-notice"><GraduationCap size={26}/><div><h2>{tr("Sign in with your teacher account")}</h2><p>{tr("Teacher tests are only for teacher accounts.")}</p></div><a className="studio-primary" href={'/sign-in?next=' + encodeURIComponent('/teacher-tests')} onClick={go('/sign-in?next=' + encodeURIComponent('/teacher-tests'))}><LogIn size={17}/>{tr("Sign in")}</a></section></div>;
  if (!canTeach && checking) return <div className="teacher-tests-page">{heading}<p className="teacher-tests-checking" role="status">{tr("Checking your teacher account…")}</p></div>;
  if (!canTeach) return <div className="teacher-tests-page">{heading}<section className="studio-panel teacher-tests-notice"><GraduationCap size={26}/><div><h2>{tr("This page is for teachers")}</h2><p>{tr("Your account is not a teacher account yet. You can still build a test for yourself.")}</p></div><a className="studio-secondary" href="/full-exam" onClick={go('/full-exam')}>{tr("Build a test")}</a></section></div>;

  return <div className="teacher-tests-page">{heading}
    {exam ? <TeacherExamDetail key={exam} exam={exam} onNavigate={onNavigate} onNotify={onNotify}/>
      : creating ? <TeacherExamCreate tests={tests} initial={{listening, reading}} onNavigate={onNavigate} onNotify={onNotify}/>
      : <TeacherExamList onNavigate={onNavigate}/>}
  </div>;
}
