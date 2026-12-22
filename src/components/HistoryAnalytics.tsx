import {useUiLanguage as useUiLocale} from "../services/i18n";
import React, {useMemo, useState} from 'react';
import type {AttemptRecord} from '../types';
import {Select} from './Select';
import {breakdown, summarize, percent, formatDuration, progressChange, studyActivity, testSummaries, attemptTime, type Breakdown} from '../services/historyAnalytics';

function Metric({label, value, note}: {label: string; value: React.ReactNode; note?: string}) {
  return <div className="history-stat"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}
function BreakdownTable({attempts, by}: {attempts: AttemptRecord[]; by: 'type' | 'part'}) {
 const {ui:tr}=useUiLocale();
  const [order, setOrder] = useState('errors');
  const rows = useMemo(() => {
    const groups = breakdown(attempts, by);
    return order === 'rate' ? groups.sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1) || b.gradable - a.gradable) : groups;
  }, [attempts, by, order]);
  if (!rows.length) return <p className="studio-small">{tr("No question data in this selection.")}</p>;
  return <><div className="history-table-tools"><p>{tr("Missed = incorrect + blank. Ungraded questions are excluded from accuracy.")}</p><label>{tr("Rank by")}<Select aria-label={tr("Rank ") + by + tr(" statistics")} value={order} onChange={e => setOrder(e.target.value)}><option value="errors">{tr("Most questions missed")}</option><option value="rate">{tr("Highest error rate")}</option></Select></label></div><div className="table-scroll"><table className="studio-table history-breakdown"><thead><tr><th>{by === 'type' ? tr("Question type") : tr("Passage / part")}</th><th>{tr("Skill")}</th><th>{tr("Questions")}</th><th>{tr("Correct")}</th><th>{tr("Incorrect")}</th><th>{tr("Blank")}</th><th>{tr("Ungraded")}</th><th>{tr("Missed")}</th><th>{tr("Error rate")}</th><th>{tr("Accuracy")}</th></tr></thead><tbody>{rows.map(g => <tr key={g.key}><th scope="row">{g.label}<small>{g.sessions}{tr(" session")}{g.sessions !== 1 ? 's' : ''}</small></th><td>{g.skill}</td><td>{g.total}</td><td>{g.correct}</td><td>{g.incorrect}</td><td>{g.blank}</td><td>{g.ungraded}</td><td><strong>{g.errors}</strong></td><td>{percent(g.errorRate)}</td><td><span className="history-accuracy">{percent(g.accuracy)}<progress aria-label={g.label + tr(" accuracy")} value={g.correct} max={g.gradable || 1}/></span></td></tr>)}</tbody></table></div></>;
}
function FocusCard({group, skill}: {group?: Breakdown; skill: string}) {
 const {ui:tr}=useUiLocale();
  return <div className="history-focus"><small>{skill}{tr(" · biggest source of lost marks")}</small><strong>{group?.label || tr("No recorded weakness yet")}</strong><p>{group ? group.errors + tr(" missed out of ") + group.gradable + tr(" gradable questions · ") + percent(group.errorRate) + tr(" error rate. ") + group.incorrect + tr(" incorrect, ") + group.blank + tr(" blank.") : tr("Question type data and at least one missed question are needed.")}</p>{group && group.gradable < 10 && <small>{tr("Small sample — practise more before drawing conclusions.")}</small>}</div>;
}
export function HistoryAnalytics({attempts, single = false, getAttemptPath}: {attempts: AttemptRecord[]; single?: boolean; getAttemptPath?: (id: string) => string}) {
 const {ui:tr}=useUiLocale();
  const stats = useMemo(() => summarize(attempts), [attempts]);
  const activity = useMemo(() => studyActivity(attempts), [attempts]);
  const types = useMemo(() => breakdown(attempts, 'type'), [attempts]);
  const perTest = useMemo(() => single ? [] : testSummaries(attempts), [attempts, single]);
  const skills = (['reading', 'listening'] as const).filter(skill => attempts.some(a => a.skill === skill));
  const recent = [...attempts].sort((a, b) => attemptTime(a) - attemptTime(b)).slice(-12);
  if (!attempts.length) return null;
  return <div className="history-analytics">
    <section className="history-stat-grid" aria-label={single ? tr("Session statistics") : tr("History statistics")}>
      <Metric label={tr("Accuracy")} value={percent(stats.accuracy)} note={stats.correct + ' / ' + stats.gradable + ' gradable questions'}/>
      <Metric label={tr("Answered accuracy")} value={percent(stats.answeredAccuracy)} note="Correct / nonblank, gradable answers"/>
      <Metric label={tr("Completion")} value={percent(stats.completion)} note={stats.blank + ' blank · ' + stats.ungraded + ' ungraded'}/>
      <Metric label={single ? tr("Time spent") : tr("Recorded study time")} value={stats.timedSessions ? formatDuration(stats.totalSeconds) : 'Not recorded'} note={stats.timedSessions + ' / ' + stats.sessions + ' sessions timed'}/>
      {!single && <><Metric label={tr("Completed sessions")} value={stats.sessions} note={stats.uniqueTests + ' distinct test selections'}/><Metric label={tr("Average session time")} value={formatDuration(stats.averageSeconds)} note={'Median: ' + formatDuration(stats.medianSeconds)}/></>}
      <Metric label={tr("Average time / question")} value={stats.secondsPerQuestion == null ? 'Not recorded' : stats.secondsPerQuestion.toFixed(1) + 's'} note="Session time / gradable questions; not individual timing"/>
      <Metric label={tr("Question type coverage")} value={percent(stats.total ? stats.typedQuestions / stats.total : null)} note={stats.typedQuestions + ' / ' + stats.total + ' questions have a type'}/>
    </section>
    <section className="studio-panel"><div className="section-heading"><div><span className="studio-eyebrow">{tr("NEXT PRACTICE FOCUS")}</span><h2>{single ? tr("Where this attempt lost marks") : tr("Where you lose the most marks")}</h2></div></div><div className="history-focus-grid">{skills.map(skill => <FocusCard key={skill} skill={skill} group={types.find(g => g.skill === skill && g.errors > 0 && g.label !== 'Type not recorded')}/>)}</div><p className="studio-small">{tr("Ranked by total missed questions. Compare error rates and sample sizes in the table below.")}</p>
      <details open={single}><summary>{tr("Question type breakdown")}</summary><BreakdownTable attempts={attempts} by="type"/></details>
      <details open={single}><summary>{tr("Passage / part breakdown")}</summary><BreakdownTable attempts={attempts} by="part"/></details>
      {stats.typedQuestions < stats.total && <p className="history-data-note">{tr("Some older results have no question type or part labels. They remain in overall scores and appear as “not recorded” in breakdowns. New submissions save these labels automatically.")}</p>}
    </section>
    {!single && <>
      <section className="studio-panel"><div className="section-heading"><h2>{tr("Reading & Listening")}</h2><span>{tr("Separate skill estimates")}</span></div><div className="history-skill-grid">{skills.map(skill => {
        const sessions = attempts.filter(a => a.skill === skill), s = summarize(sessions), change = progressChange(sessions);
        return <article key={skill} className="history-skill-card"><h3>{skill === 'reading' ? tr("Reading") : tr("Listening")}</h3><dl><div><dt>{tr("Accuracy")}</dt><dd>{percent(s.accuracy)}</dd></div><div><dt>{tr("Average estimated band")}</dt><dd>{s.averageBand?.toFixed(1) ?? '—'}</dd></div><div><dt>{tr("Best estimated band")}</dt><dd>{s.bestBand?.toFixed(1) ?? '—'}</dd></div><div><dt>{tr("Sessions / band estimates")}</dt><dd>{s.sessions} / {s.bandSessions}</dd></div><div><dt>{tr("Recorded time")}</dt><dd>{s.timedSessions ? formatDuration(s.totalSeconds) : tr("Not recorded")}</dd></div><div><dt>{tr("Accuracy change")}</dt><dd>{change ? (change.difference > 0 ? '+' : '') + change.difference.toFixed(1) + tr(" pp") : tr("Need 2 sessions")}</dd></div></dl><p className="studio-small">{change ? tr("First ") + change.size + tr(" vs latest ") + change.size + tr(" sessions in this selection. Difficulty and repeated tests may differ.") : tr("Complete more sessions to compare progress.")}</p></article>;
      })}</div><p className="studio-small">{tr("Bands are estimates for supported, fully gradable 40-question tests. Mini-test accuracy is included; mini-test bands are not invented.")}</p></section>
      <section className="studio-panel"><div className="section-heading"><h2>{tr("Recent accuracy")}</h2><span>{tr("Latest ")}{recent.length}{tr(" sessions · oldest to newest")}</span></div><div className="history-trend" role="list" aria-label={tr("Recent accuracy by session")}>{recent.map(a => {
        const s = summarize([a]), href = getAttemptPath?.(a.id) || '/history/' + encodeURIComponent(a.id);
        return <a key={a.id} role="listitem" href={href} title={a.testTitle + ' · ' + percent(s.accuracy)}><span>{percent(s.accuracy)}</span><div><i style={{height: Math.max(s.accuracy == null ? 0 : 2, (s.accuracy || 0) * 100) + '%'}} className={a.skill}/></div><small>{new Date(attemptTime(a)).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}</small><small>{a.skill === 'reading' ? 'R' : 'L'}</small></a>;
      })}</div></section>
      <section className="studio-panel"><h2>{tr("Study habits")}</h2><div className="history-stat-grid compact"><Metric label={tr("Active study days")} value={activity.activeDays}/><Metric label={tr("Current streak")} value={activity.streak + ' days'} note="Consecutive days ending today or yesterday"/><Metric label={tr("Sessions this week")} value={activity.thisWeek} note="Week starts Monday; current selection"/><Metric label={tr("Repeat sessions")} value={stats.sessions - stats.uniqueTests} note="Sessions beyond the first per test selection"/></div></section>
      <section className="studio-panel"><h2>{tr("By test")}</h2><p className="studio-small">{tr("Full tests, mini tests and custom selections are grouped separately. Open an attempt to see its own breakdown.")}</p><div className="table-scroll"><table className="studio-table"><thead><tr><th>{tr("Test")}</th><th>{tr("Sessions")}</th><th>{tr("Accuracy")}</th><th>{tr("Recorded time")}</th><th>{tr("Most missed type")}</th><th>{tr("First → latest accuracy")}</th><th>{tr("Latest attempt")}</th></tr></thead><tbody>{perTest.map(t => <tr key={t.key}><th scope="row">{t.title}<small>{t.skill}</small></th><td>{t.summary.sessions}</td><td>{percent(t.summary.accuracy)}</td><td>{t.summary.timedSessions ? formatDuration(t.summary.totalSeconds) : tr("Not recorded")}</td><td>{t.weakest ? t.weakest.label + ' · ' + t.weakest.errors + tr(" missed") : '—'}</td><td>{t.change == null ? tr("Need 2 attempts") : (t.change > 0 ? '+' : '') + t.change.toFixed(1) + tr(" pp")}</td><td><a className="text-link" href={getAttemptPath?.(t.latest.id) || '/history/' + encodeURIComponent(t.latest.id)}>{tr("View result")}</a></td></tr>)}</tbody></table></div></section>
    </>}
  </div>;
}
