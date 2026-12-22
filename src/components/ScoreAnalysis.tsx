import {useUiLanguage as useUiLocale} from "../services/i18n";
import React from 'react';
import type {ScoreResult} from '../types';
import {scoreInsights} from '../services/scoring';
export function ScoreAnalysis({result,skill}:{result:ScoreResult;skill:'reading'|'listening'}){
 const {ui:tr}=useUiLocale();
 const data=scoreInsights(result,skill);
 return <details className="score-analysis"><summary>{tr("How this estimate is calculated")}</summary><p>{tr("Each correct answer earns one mark. Blank and incorrect answers earn zero. We convert a complete, fully marked 40-question test using the ")}{skill==='listening'?tr("Listening"):tr("Academic Reading")}{tr(" raw-score table. Partial tests and tests with missing keys receive a raw score only.")}</p><dl><div><dt>{tr("Accuracy")}</dt><dd>{data.accuracy===null?'—':(data.accuracy*100).toFixed(1)+'%'}</dd></div><div><dt>{tr("Answer completion")}</dt><dd>{data.completion===null?'—':(data.completion*100).toFixed(1)+'%'}</dd></div>{data.nextBand&&<div><dt>{tr("Next estimated band ")}{data.nextBand.band.toFixed(1)}</dt><dd>{data.nextBand.needed}{tr(" more correct answer(s)")}</dd></div>}</dl><p>{tr("Band thresholds can vary slightly between official test versions. Time, playback speed, and practice mode do not change the raw-score conversion. This is a practice estimate, not an official IELTS result.")}</p><a href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail" target="_blank" rel="noreferrer">{tr("IELTS scoring explanation")}</a></details>;
}
