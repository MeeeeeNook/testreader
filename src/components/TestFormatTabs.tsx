import {useUiLanguage as useUiLocale} from "../services/i18n";
import {useUiLanguage as useLocale} from "../services/i18n";
import React from 'react';
import {BookOpen, Headphones} from 'lucide-react';

type Format = 'full' | 'mini' | 'build' | 'mock';
const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

// One set of tabs on every test list and builder page, so students always see where they are
// and can switch between full tests, single passages and building their own test.
export function TestFormatTabs({active, skill = 'reading', onNavigate, links}: {active: Format; skill?: string; onNavigate: (path: string) => void; links?: Partial<Record<Format, string>>}) {
 const {ui:tr}=useUiLocale();
  const {ui}=useLocale();
  const s = skill === 'listening' ? 'listening' : 'reading';
  const base: [Format, string, string][] = [
    ['full', 'Full tests', '/full-tests?skill=' + s],
    ['mini', 'Mini tests', '/practice?skill=' + s],
    ['build', 'Build a test', '/full-exam'],
  ];
  // Inside a collection the Full / Mini tabs stay in that collection.
  const tabs = base.map(([id, label, href]): [Format, string, string] => [id, label, links?.[id] || href]);
  return <nav className="format-tabs" aria-label={tr("Test type")}>{tabs.map(([id, label, href]) => {
    const current = active === id || (id === 'build' && active === 'mock');
    return <a key={id} href={href} aria-current={current ? 'page' : undefined} onClick={e => { if (plainClick(e)) { e.preventDefault(); if (!current) onNavigate(href); } }}>{ui(label)}</a>;
  })}</nav>;
}

export function SkillTabs({skill, onPick, labels}: {skill: string; onPick: (skill: 'reading' | 'listening') => void; labels?: {reading: string; listening: string}}) {
 const {ui:tr}=useUiLocale();
  const {ui}=useLocale();
  return <div className="skill-switch" role="group" aria-label={tr("Skill")}>{(['reading', 'listening'] as const).map(value =>
    <button key={value} type="button" aria-pressed={skill === value} className={skill === value ? 'active' : ''} onClick={() => onPick(value)}>
      {value === 'reading' ? <BookOpen size={18}/> : <Headphones size={18}/>}<span>{value === 'reading' ? tr("Reading") : tr("Listening")}</span>{labels && <small>{ui(labels[value])}</small>}
    </button>)}</div>;
}

export function BuildSwitch({active, onNavigate}: {active: 'build' | 'mock'; onNavigate: (path: string) => void}) {
 const {ui:tr}=useUiLocale();
  const {ui}=useLocale();
  const items: ['build' | 'mock', string, string, string][] = [
    ['build', 'Listening + Reading', 'Pick one full test of each', '/full-exam'],
    ['mock', 'Choose passages', 'Mix passages or parts from any test', '/mock'],
  ];
  return <div className="build-switch" role="group" aria-label={tr("Build a test")}>{items.map(([id, label, note, href]) =>
    <a key={id} href={href} aria-current={active === id ? 'page' : undefined} onClick={e => { if (plainClick(e)) { e.preventDefault(); if (active !== id) onNavigate(href); } }}><strong>{ui(label)}</strong><small>{ui(note)}</small></a>)}</div>;
}
