import {useUiLanguage as useUiLocale} from "../services/i18n";
import React, {useMemo, useState} from 'react';
import {BookOpen, Check, Headphones, Search} from 'lucide-react';
import type {TestMeta} from '../types';
import {isFullExamTest} from '../services/fullExam';
import {catalogSeries, comparePracticeSeries} from '../services/catalogSeries';
import {folderPath} from '../services/catalog';

export interface PickRow {key: string; label: string; series: string; listening?: TestMeta; reading?: TestMeta}
export interface PickSeries {name: string; rows: PickRow[]}

function seriesName(test: TestMeta) {
  const s = catalogSeries(test);
  if (s.forecast) return 'Forecast' + (s.quarter ? ' Q' + s.quarter : '');
  if (s.cambridge) return 'Cambridge ' + s.cambridge;
  if (s.volume) return 'Vol ' + s.volume;
  return folderPath(test.folderPath || '').split(' / ')[0] || 'Other tests';
}

/** Puts the Listening and Reading tests of the same book and number on one row, so a teacher can take both in one tap. */
export function groupFullTests(tests: TestMeta[]): PickSeries[] {
  const series = new Map<string, Map<string, PickRow>>();
  for (const test of [...tests].sort(comparePracticeSeries)) {
    const skill = isFullExamTest(test, 'listening') ? 'listening' : isFullExamTest(test, 'reading') ? 'reading' : null;
    if (!skill) continue;
    const name = seriesName(test), number = catalogSeries(test).testNumber;
    const rows = series.get(name) || new Map<string, PickRow>();
    let key = number ? 'Test ' + number : test.title;
    if (rows.get(key)?.[skill]) key = test.title + ' · ' + test.id;
    const row = rows.get(key) || {key: name + '|' + key, label: number && !key.includes(' · ') ? 'Test ' + number : test.title, series: name};
    row[skill] = test;
    rows.set(key, row);
    series.set(name, rows);
  }
  return [...series].map(([name, rows]) => ({name, rows: [...rows.values()]}));
}

interface Props {tests: TestMeta[]; listening: string; reading: string; onChange: (pick: {listening: string; reading: string}) => void}

export function TeacherTestPicker({tests, listening, reading, onChange}: Props) {
 const {ui:tr}=useUiLocale();
  const groups = useMemo(() => groupFullTests(tests), [tests]);
  const [query, setQuery] = useState('');
  const chosenSeries = groups.find(g => g.rows.some(r => r.listening?.id === listening || r.reading?.id === reading))?.name;
  const [series, setSeries] = useState(chosenSeries || groups[0]?.name || '');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = words.length
    ? groups.flatMap(g => g.rows).filter(r => {
      const text = [r.series, r.label, r.listening?.title, r.reading?.title, r.listening?.folderPath, r.reading?.folderPath].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    })
    : groups.find(g => g.name === series)?.rows || [];
  const find = (id: string) => tests.find(t => t.id === id);
  const pickRow = (row: PickRow) => onChange({listening: row.listening?.id || listening, reading: row.reading?.id || reading});

  if (!groups.length) return <p>{tr("No complete Listening or Reading tests are published yet.")}</p>;
  return <div className="teacher-pick">
    <label className="teacher-pick-search"><Search size={18} aria-hidden/><input type="search" aria-label={tr("Search tests")} placeholder={tr("Search, e.g. Cambridge 18 Test 2")} value={query} onChange={e => setQuery(e.target.value)}/></label>
    {!words.length && <div className="teacher-pick-series" aria-label={tr("Book or series")}>{groups.map(g =>
      <button type="button" key={g.name} aria-pressed={g.name === series} onClick={() => setSeries(g.name)}>{g.name}</button>)}</div>}
    {rows.length ? <ul className="teacher-pick-rows">{rows.map(row => {
      const both = !!row.listening && !!row.reading;
      const whole = (!row.listening || row.listening.id === listening) && (!row.reading || row.reading.id === reading);
      return <li key={row.key} className={whole ? 'chosen' : ''}>
        <button type="button" className="teacher-pick-row" aria-pressed={whole} onClick={() => pickRow(row)}>
          <span>{whole ? <Check size={18}/> : null}<strong>{words.length ? row.series + ' · ' + row.label : row.label}</strong></span>
          <small>{both ? tr("Listening + Reading") : row.listening ? tr("Listening only") : tr("Reading only")}</small>
        </button>
        <div className="teacher-pick-skills">
          <button type="button" disabled={!row.listening} aria-pressed={!!row.listening && row.listening.id === listening} aria-label={tr("Listening · ") + row.series + ' ' + row.label} onClick={() => onChange({listening: row.listening!.id, reading})}><Headphones size={16}/>{tr("Listening")}</button>
          <button type="button" disabled={!row.reading} aria-pressed={!!row.reading && row.reading.id === reading} aria-label={tr("Reading · ") + row.series + ' ' + row.label} onClick={() => onChange({listening, reading: row.reading!.id})}><BookOpen size={16}/>{tr("Reading")}</button>
        </div>
      </li>;
    })}</ul> : <p className="teacher-pick-empty">{tr("No tests match “")}{query}”.</p>}
    <dl className="teacher-pick-chosen">
      <div><dt><Headphones size={16}/>{tr(" Listening")}</dt><dd>{find(listening)?.title || tr("Not chosen yet")}</dd></div>
      <div><dt><BookOpen size={16}/>{tr(" Reading")}</dt><dd>{find(reading)?.title || tr("Not chosen yet")}</dd></div>
    </dl>
  </div>;
}
