import {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {mergeTeacherExitEvents,parseTeacherExitEvents,type TeacherExitEvent} from './teacherExitEvents';

type Skill = 'listening' | 'reading';
type Session = {
  exam: string;
  secret: string;
  options: {tabs: boolean; fullscreen: boolean};
};
type Progress = {
  stage: Skill;
  answered: number;
  tabs: number;
  fullscreen: number;
  sequence: number;
  tabEvents?: TeacherExitEvent[];
  fullscreenEvents?: TeacherExitEvent[];
};
type Reporter = {
  onAnswered: (count: number) => void;
  flush: () => Promise<void>;
};

function readProgress(key: string): Progress | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (value && ['listening', 'reading'].includes(value.stage) &&
      [value.answered, value.tabs, value.fullscreen, value.sequence].every(n => Number.isSafeInteger(n) && n >= 0) &&
      value.answered <= 40) return value;
  } catch { /* In-memory reporting also works when browser storage is unavailable. */ }
}

/** Keeps cumulative counts and bounded exit history for enabled monitoring. The server ignores stale sequences and closed attempts. */
export function useTeacherExamProgress(session: Session | null, stage: Skill | 'results' | null) {
  const current = useRef<Reporter | null>(null);
  const [warning,setWarning] = useState('');
  // True while progress can't reach the teacher; answers stay safe in this tab either way.
  const [offline,setOffline] = useState(false);
  const dismissWarning = useCallback(()=>setWarning(''),[]);
  const exam = session?.exam, secret = session?.secret;
  const trackTabs = session?.options.tabs, trackFullscreen = session?.options.fullscreen;

  useLayoutEffect(() => {
    if (!exam || !secret || !stage || stage === 'results') return;
    const storageKey = 'ielts:teacher-exam:progress:' + exam + ':' + secret;
    const saved = readProgress(storageKey);
    let snapshot: Progress = {
      stage, answered: saved?.stage === stage ? saved.answered : 0,
      tabs: trackTabs ? saved?.tabs || 0 : 0, fullscreen: trackFullscreen ? saved?.fullscreen || 0 : 0,
      sequence: saved?.sequence || 0,
      ...(trackTabs?{tabEvents:parseTeacherExitEvents(saved?.tabEvents,saved?.tabs||0)||[]}:{}),
      ...(trackFullscreen?{fullscreenEvents:parseTeacherExitEvents(saved?.fullscreenEvents,saved?.fullscreen||0)||[]}:{}),
    };
    let acknowledged = 0;
    const pending = new Map<number, Promise<void>>();
    const update = (changes: Partial<Progress>) => {
      snapshot = {...snapshot, ...changes, sequence: Math.max(Date.now(), snapshot.sequence + 1)};
      try {sessionStorage.setItem(storageKey, JSON.stringify(snapshot));} catch { /* Use memory. */ }
    };
    const flush = () => {
      const {sequence} = snapshot;
      if (acknowledged >= sequence) return Promise.resolve();
      const active = pending.get(sequence);
      if (active) return active;
      const request = fetch('/api/teacher-exam/progress', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, keepalive: true,
        body: JSON.stringify({exam, secret, ...snapshot}), signal: AbortSignal.timeout(15000),
      }).then(response => {
        if (!response.ok) throw Error('Could not sync test progress.');
        acknowledged = Math.max(acknowledged, sequence);
        setOffline(false);
      }).catch(error => {setOffline(true); throw error;}).finally(() => pending.delete(sequence));
      pending.set(sequence, request);
      return request;
    };
    // A failed write stays dirty and is retried on the next tick or reconnect.
    const sync = () => {void flush().catch(() => {});};
    current.current = {
      flush,
      onAnswered: count => {
        if (Number.isInteger(count) && count >= 0 && count <= 40 && count !== snapshot.answered) update({answered: count});
      },
    };

    let returnedToTab = false;
    let exitedFullscreen = false;
    const showWarning = () => {
      if (returnedToTab && exitedFullscreen) setWarning('You left the test tab and exited full screen.');
      else if (returnedToTab) setWarning('You left the test tab. Stay on this page until you submit.');
      else if (exitedFullscreen) setWarning('You exited full screen. Return to full screen to continue.');
      returnedToTab = false;
      exitedFullscreen = false;
    };
    let hidden = document.visibilityState === 'hidden';
    const visibility = () => {
      const next = document.visibilityState === 'hidden';
      if (trackTabs && next && !hidden) {
        returnedToTab = true;
        const index=snapshot.tabs+1;
        update({tabs:index,tabEvents:mergeTeacherExitEvents(snapshot.tabEvents||[],[{index,at:Date.now(),stage}])});
        sync();
      }
      if (!next && hidden) showWarning();
      hidden = next;
    };
    const fullscreenElement = () => document.fullscreenElement || (document as Document & {webkitFullscreenElement?: Element}).webkitFullscreenElement;
    let fullscreen = Boolean(fullscreenElement());
    const fullscreenChange = () => {
      const next = Boolean(fullscreenElement());
      if (!next && fullscreen) {
        exitedFullscreen = true;
        const index=snapshot.fullscreen+1;
        update({fullscreen:index,fullscreenEvents:mergeTeacherExitEvents(snapshot.fullscreenEvents||[],[{index,at:Date.now(),stage}])});
        sync();
        if (!hidden) showWarning();
      }
      fullscreen = next;
    };
    if (trackTabs||trackFullscreen) document.addEventListener('visibilitychange', visibility);
    if (trackFullscreen) {
      document.addEventListener('fullscreenchange', fullscreenChange);
      document.addEventListener('webkitfullscreenchange', fullscreenChange);
    }
    update({});
    sync();
    const timer = window.setInterval(sync, 5000);
    window.addEventListener('online', sync);
    window.addEventListener('pagehide', sync);
    const confirmLeave = (event:BeforeUnloadEvent) => {event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',confirmLeave);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('pagehide', sync);
      window.removeEventListener('beforeunload',confirmLeave);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', fullscreenChange);
      document.removeEventListener('webkitfullscreenchange', fullscreenChange);
      sync();
      current.current = null;
    };
  }, [exam, secret, stage, trackTabs, trackFullscreen]);

  const onAnswered = useCallback((count: number) => current.current?.onAnswered(count), []);
  const flush = useCallback(() => current.current?.flush() ?? Promise.resolve(), []);
  return {onAnswered, flush, warning, dismissWarning, offline};
}
