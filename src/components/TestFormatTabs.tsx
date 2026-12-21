import React from 'react';
import {BookOpen, Headphones} from 'lucide-react';

type Format = 'full' | 'mini' | 'build' | 'mock';
const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

// One set of tabs on every test list and builder page, so students always see where they are
// and can switch between full tests, single passages and building their own test.
export function TestFormatTabs({active, skill = 'reading', onNavigate, links}: {active: Format; skill?: string; onNavigate: (path: string) => void; links?: Partial<Record<Format, string>>}) {
  const s = skill === 'listening' ? 'listening' : 'reading';
  const base: [Format, string, string][] = [
    ['full', 'Full tests', '/full-tests?skill=' + s],
    ['mini', 'Mini tests', '/practice?skill=' + s],
    ['build', 'Build a test', '/full-exam'],
  ];
  // Inside a collection the Full / Mini tabs stay in that collection.
  const tabs = base.map(([id, label, href]): [Format, string, string] => [id, label, links?.[id] || href]);
  return <nav className="format-tabs" aria-label="Test type">{tabs.map(([id, label, href]) => {
    const current = active === id || (id === 'build' && active === 'mock');
    return <a key={id} href={href} aria-current={current ? 'page' : undefined} onClick={e => { if (plainClick(e)) { e.preventDefault(); if (!current) onNavigate(href); } }}>{label}</a>;
  })}</nav>;
}

export function SkillTabs({skill, onPick, labels}: {skill: string; onPick: (skill: 'reading' | 'listening') => void; labels?: {reading: string; listening: string}}) {
  return <div className="skill-switch" role="group" aria-label="Skill">{(['reading', 'listening'] as const).map(value =>
    <button key={value} type="button" aria-pressed={skill === value} className={skill === value ? 'active' : ''} onClick={() => onPick(value)}>
      {value === 'reading' ? <BookOpen size={18}/> : <Headphones size={18}/>}<span>{value === 'reading' ? 'Reading' : 'Listening'}</span>{labels && <small>{labels[value]}</small>}
    </button>)}</div>;
}

export function BuildSwitch({active, onNavigate}: {active: 'build' | 'mock'; onNavigate: (path: string) => void}) {
  const items: ['build' | 'mock', string, string, string][] = [
    ['build', 'Listening + Reading', 'Pick one full test of each', '/full-exam'],
    ['mock', 'Choose passages', 'Mix passages or parts from any test', '/mock'],
  ];
  return <div className="build-switch" role="group" aria-label="Build a test">{items.map(([id, label, note, href]) =>
    <a key={id} href={href} aria-current={active === id ? 'page' : undefined} onClick={e => { if (plainClick(e)) { e.preventDefault(); if (active !== id) onNavigate(href); } }}><strong>{label}</strong><small>{note}</small></a>)}</div>;
}
