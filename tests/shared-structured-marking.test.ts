import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerMatches } from '../src/services/scoring';
import { textAnswerFormat } from '../src/services/structuredAnswers';
import { loadAssessment, markAssessment } from '../server/assessment';

const matches = (key: string, response: string, mode: 'structured' | 'clock' = 'structured') =>
  answerMatches(response, { answer: key, kind: 'fill_blank' }, mode);

test('keeps exact case-insensitive answers and declared alternatives', () => {
  assert.ok(answerMatches(' VENTILATION ', { answer: 'ventilation' }));
  assert.ok(matches('polymer||base material', 'BASE MATERIAL'));
  assert.ok(matches('fruit||fruits', 'fruits'));
  assert.ok(!matches('fruit', 'fruits'));
  assert.ok(!matches('fruit', 'fruut'));
  assert.ok(!matches('French-speaking', 'French speaking'));
});

test('formats an identified clock answer without guessing a decimal or AM/PM', () => {
  for (const [key, response] of [
    ['10:20', '10.20'], ['08:05', '8.05'], ['10.20', '10:20'],
    ['10.20 a.m.', '10:20 AM'], ['14:20', '14.20'],
  ]) assert.ok(matches(key, response, key === '10.20' ? 'clock' : 'structured'), `${key} / ${response}`);
  for (const [key, response] of [
    ['10.20', '10:20'], ['10:20', '10.21'], ['10:20', '10:2'],
    ['10:20', '10:20 pm'], ['10:20 am', '10.20 pm'],
    ['14:20', '2.20 pm'], ['2.20 PM', '14:20'], ['24:00', '24.00'], ['9:60', '9.60'], ['1:15:30', '1.15.30'],
  ]) assert.ok(!matches(key, response), `${key} / ${response}`);
});

test('compares unambiguous month-name dates, retaining the full date when supplied', () => {
  for (const [key, response] of [
    ['1st March', 'March 1'], ['March 1', '01 mar.'], ['12 SEPT', 'September 12th'],
    ['29 February 2024', 'February 29, 2024'], ['March 1, 2025', '1 March 2025'],
  ]) assert.ok(matches(key, response), `${key} / ${response}`);
  for (const [key, response] of [
    ['1st March', 'March 2'], ['March 1', 'April 1'], ['1 March', '01/03'],
    ['01/03', '03/01'], ['March 1, 2025', 'March 1'], ['March 1', 'March 1, 2025'],
    ['March 1', 'March 1th'], ['31 April', 'April 31'], ['29 February 2023', 'February 29, 2023'],
  ]) assert.ok(!matches(key, response), `${key} / ${response}`);
});

test('changes written amount formats without unit conversion or currency guessing', () => {
  for (const [key, response] of [
    ['1,200 kg', '1200kg'], ['1 200.50 kg', '1200.50 KG'], ['10 cm²', '10cm^2'],
    ['12.50%', '12.50 %'], ['£1,200.50', '£1200.50'], ['US$12', 'US$ 12'],
    ['1,200 USD', '1200USD'], ['22 °C', '22°C'], ['1,000 metres', '1000 metres'],
  ]) assert.ok(matches(key, response), `${key} / ${response}`);
  for (const [key, response] of [
    ['10 km', '11 km'], ['10 km', '10 m'], ['1 m', '100 cm'], ['1 year', '1 years'],
    ['2 kilograms', '2 kilogram'], ['3,000 g', '3.000 g'], ['1200 kg', '1,20 kg'],
    ['10 percent', '10percent'], ['12.50%', '12.50 per cent'], ['12 percent', '12 per cent'], ['£1,200.50', '1200.50 GBP'],
    ['US$12', '12 USD'], ['USD12', '12 USD'], ['$12', '$12.00'], ['1200.50 kg', '1200.5 KG'],
    ['$12', 'USD12'], ['$4.50', '$4.5'], ['$4.50', '4.50$'], ['US$12', 'C$12'], ['£200', '€200'], ['£200', '200'],
    ['2 L', '2 liters'], ['0012', '12'], ['10.20', '10.2'], ['12kg', 'approximately 12 kg'],
  ]) assert.ok(!matches(key, response), `${key} / ${response}`);
  assert.ok(!matches('9007199254740993 kg', '9007199254740992kg'));
});

test('only validated grouping equivalence for an isolated integer', () => {
  assert.ok(matches('1,000', '1000'));
  assert.ok(matches('1000', '1,000'));
  assert.ok(matches('3 000 100', '3000100'));
  assert.ok(matches('2,001,000', '2 001 000'));
  for (const [a, b] of [
    ['1,001', '1000'], ['1,000', '1.000'], ['1,000', '1000.0'],
    ['1,000', '1 00'], ['01000', '1,000'], ['1,000', '001000'], ['01,000', '1000'],
    ['12,34', '1234'], ['10,00', '1000'], ['1,000', '$1000'],
  ]) assert.ok(!matches(a,b), a + ' / ' + b);
  assert.ok(matches('50%||50 per cent', '50 per cent')); // An explicit keyed variant still wins.
  assert.ok(matches('£1,000||1000 GBP', '1000 GBP'));
});

test('an adjacent layout label can mark a clock without reclassifying the next decimal', () => {
  const layout = '<p><span>Departure time: <span data-slot="s0"></span></span></p>' +
    '<p>Distance in km: <span data-slot="s1"></span></p>' +
    '<p>Clock time was (local): <span data-slot="s2"></span></p>';
  assert.equal(textAnswerFormat({id:'s0'}, layout), 'clock');
  assert.equal(textAnswerFormat({id:'s1'}, layout), 'structured');
  assert.equal(textAnswerFormat({id:'s2'}, layout), 'structured');
  assert.equal(textAnswerFormat({id:'s3'}, '<p>Meet at <span data-slot="s3"></span>&nbsp;p.m.</p>'), 'clock');
  assert.equal(textAnswerFormat({id:'s4'}, '<p><span data-slot="s4"></span> kg</p><p>p.m.</p>'), 'structured');
  assert.equal(textAnswerFormat({id:'s5'}, '<p><span data-slot="s5"></span> amplitude</p>'), 'structured');
});
test('trusted marking uses defined formats only for single text slots across both skills', async () => {
  const store = {
    test: async (id: string) => ({ id, title: 'Sample', status: 'published', skill: id === 'listening' ? 'listening' : 'reading' }),
    sections: async () => [{
      id: 'p0', questions: [1, 2, 3, 4].map(number => ({ number, kind: 'fill_blank' })),
      slots: {
        clockColon: { numbers: [1], type: 'text' },
        clockDot: { numbers: [2], type: 'text', label: 'At what time does the event start?' },
        choice: { numbers: [3], type: 'select' },
        keyedDecimal: { numbers: [4], type: 'text' },
      },
    }],
    keys: async () => ({ keys: { 1: { answer: '10:20' }, 2: { answer: '10.20' }, 3: { answer: '10:20' }, 4: { answer: '10.20' } } }),
  };
  const responses = {1:'10.20', 2:'10:20', 3:'10.20', 4:'10:20'};
  const reading = await loadAssessment(store, { testId: 'reading' }, false);
  assert.deepEqual(markAssessment(reading, responses).result.rows.map(row => row.status), ['correct', 'correct', 'incorrect', 'incorrect']);
  const custom = await loadAssessment(store, { sourceSections: [{ testId: 'reading', sectionId: 'p0' }] }, false);
  assert.equal(markAssessment(custom, responses).result.correct, 2);
  const listening = await loadAssessment(store, { testId: 'listening' }, false);
  assert.equal(markAssessment(listening, responses).result.correct, 2);
  assert.equal(markAssessment(listening, {1:'10:20'}).result.correct, 1);
});

test('Listening preserves preprinted units and word limits while supporting safe key formatting', async () => {
  const texts = [
    'Meet at <span data-slot="clock"></span> p.m.',
    'Exam date <span data-slot="date"></span>',
    'Cost: <span data-slot="cost"></span>',
    'Distance: <span data-slot="units"></span>',
    'Dry weight: <span data-slot="weight"></span> kg',
    'Rate: <span data-slot="rate"></span>',
    'Pay £<span data-slot="preprinted"></span>',
  ];
  const ids = ['clock', 'date', 'cost', 'units', 'weight', 'rate', 'preprinted'];
  const answers = ['10.20', '1st March', '£1,000.50', '1,200 km', '1,000', '12.50%', '1,200'];
  const store = {
    test: async () => ({ skill: 'listening', title: 'Sample', status: 'published' }),
    sections: async () => [{
      id: 'p0', questionHtml: '<p>Write NO MORE THAN ONE WORD AND/OR A NUMBER.</p>' + texts.map(t => '<p>' + t + '</p>').join(''),
      questions: ids.map((_, i) => ({ number: i + 1, kind: 'fill_blank' })),
      slots: Object.fromEntries(ids.map((id, i) => [id, { id, numbers: [i + 1], type: 'text' }])),
    }],
    keys: async () => ({ keys: Object.fromEntries(answers.map((answer, i) => [i + 1, { answer }])) }),
  };
  const assessment = await loadAssessment(store, { testId: 'listening' }, false);
  const correct = markAssessment(assessment, {1:'10:20', 2:'March 1', 3:'£1000.50', 4:'1200km', 5:'1000', 6:'12.50 %', 7:'1200'});
  assert.equal(correct.result.correct, 7);
  const wrong = markAssessment(assessment, {1:'10:20 PM', 2:'March 1 next year', 3:'1000.50 GBP', 4:'1200 m', 5:'1000 kilograms', 6:'12.50 per cent', 7:'£1200'});
  assert.equal(wrong.result.incorrect, 7);
  assert.equal(markAssessment(assessment, {3:'€1000.50', 4:'1200 kilometres'}).result.incorrect, 2);
});

test('strict English comma formatting in an exact positive integer years-ago phrase', () => {
  assert.ok(matches('12345 years ago', '12,345 years ago'));
  assert.ok(matches('789,012 years ago', '789012 years ago'));
  assert.ok(matches('9876543 years ago||known alternative', '9,876,543 years ago'));
  assert.ok(matches('9876543 years ago||known alternative', 'known alternative'));
  for (const response of ['12 345 years ago', '12,34,5 years ago', '012,345 years ago',
    '12,346 years ago', '12,345.0 years ago', '+12,345 years ago', '-12,345 years ago',
    'about 12,345 years ago', '12,345 years', '12,345 months ago', '12,345 years earlier',
    '12,345 year ago', 'twelve thousand years ago']) {
    assert.ok(!matches('12345 years ago', response), response);
  }
  const key = { answer: '12345 years ago', kind: 'fill_blank' };
  for (const integerWords of [{maxWords:1}, {minWords:3}, {wordsOnly:true},
    {wordsOnly:true,maxWords:2}, {digitsOnly:true}, {excluded:true}]) {
    assert.ok(!answerMatches('12,345 years ago', key, {format:'structured',integerWords}));
  }
  assert.ok(matches('12345 years ago', '12345 years ago'));
  assert.ok(!answerMatches('12,345 years ago', {...key,kind:'multiple_choice_one'}, 'structured'));
  assert.ok(!matches('12345 years ago', '12,345 years ago', 'clock'));
});

test('server uses years-ago formatting in Reading and Listening text slots under existing limits', async () => {
  for (const skill of ['reading', 'listening']) {
    const testId='synthetic', questionHtml='<p>Questions 1–2</p><p>Write NO MORE THAN THREE WORDS from the passage.</p>'
      + '<p>The sample episode started <span data-slot="s0"></span>.</p>'
      + '<p>The next event happened <span data-slot="s1"></span> years ago.</p>';
    const key={kind:'fill_blank',missing:false};
    const store={
      test:async()=>({skill,title:'Synthetic',status:'published'}),
      sections:async()=>[{id:'p0',questions:[{number:1,...key},{number:2,...key}],questionHtml,
        slots:{s0:{id:'s0',numbers:[1],type:'text'},s1:{id:'s1',numbers:[2],type:'text'}}}],
      keys:async()=>({keys:{1:{answer:'12345 years ago',...key},2:{answer:'12345',...key}}})
    };
    const assessment=await loadAssessment(store,{testId},false);
    const score=(responses:Record<number,string>)=>markAssessment(assessment,responses).result;
    assert.equal(score({1:'12,345 years ago',2:'12,345'}).correct,2);
    assert.equal(score({1:'12,346 years ago',2:'12,345 years ago'}).incorrect,2);
  }
});
