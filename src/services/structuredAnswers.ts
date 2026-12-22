import {equivalentIntegerWords,integerWordPolicy,wordsNumber,type IntegerWordPolicy} from './cardinalAnswers';

/** Compare well-defined formats, not meanings or similarly spelt words. */
type Clock = { hour: number; minute: number; meridiem?: 'a' | 'p' };

function parseClock(s: string): Clock | null {
  const m = /^(\d{1,2})[:.](\d{2})(?: ?([ap])\.?m\.?)?$/.exec(s);
  if (!m) return null;
  const hour = Number(m[1]), minute = Number(m[2]), meridiem = m[3] as Clock['meridiem'];
  if (hour > 23 || minute > 59 || (meridiem && (hour < 1 || hour > 12))) return null;
  return { hour, minute, meridiem };
}

function equivalentClock(value: string, answer: string, clockHint: boolean): boolean {
  // A dot by itself does not tell us whether the source key is a time or a decimal.
  if (!clockHint && !answer.includes(':') && !/[ap]\.?m\.?$/.test(answer)) return false;
  const a = parseClock(answer), b = parseClock(value);
  if (!a || !b || a.minute !== b.minute) return false;
  // Do not add or remove AM/PM: it can already be printed beside the blank.
  return a.hour === b.hour && a.meridiem === b.meridiem;
}

const months = [
  ['january','jan'], ['february','feb'], ['march','mar'], ['april','apr'], ['may'],
  ['june','jun'], ['july','jul'], ['august','aug'], ['september','sep','sept'],
  ['october','oct'], ['november','nov'], ['december','dec'],
];

function dateSignature(s: string): string | null {
  // No numeric-only dates or guessing a missing year.
  const day = '(\\d{1,2})(st|nd|rd|th)?';
  const month = '([a-z]+)\\.?';
  const year = '(?:(?:, ?| )(\\d{4}))?';
  const d = new RegExp('^' + day + ' ' + month + year + '$').exec(s);
  const m = d ? null : new RegExp('^' + month + ' ' + day + year + '$').exec(s);
  const [, digits, suffix, monthName, y] = d || (m ? ['', m[2], m[3], m[1], m[4]] : []);
  if (!digits || !monthName) return null;
  const monthNumber = months.findIndex(names => names.includes(monthName));
  if (monthNumber < 0) return null;
  const n = Number(digits);
  const expectedSuffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' :
    ({1:'st', 2:'nd', 3:'rd'} as Record<number, string>)[n % 10] || 'th';
  if (suffix && suffix !== expectedSuffix) return null;
  const numericYear = y ? Number(y) : null;
  if (numericYear === 0) return null;
  const leap = numericYear === null || (numericYear % 4 === 0 && (numericYear % 100 !== 0 || numericYear % 400 === 0));
  const dayLimit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNumber];
  if (n < 1 || n > dayLimit) return null;
  return `${monthNumber}:${n}:${y || ''}`;
}

const numberPattern = '[+−-]?(?:\\d{1,3}(?:,\\d{3})+|\\d{1,3}(?: \\d{3})+|\\d+)(?:\\.\\d+)?';
function numberSignature(s: string): string {
  // Preserve signs, leading zeros and decimal precision. Only remove validated grouping.
  return s.replace(/[ ,]/g, '').replace(/^−/, '-');
}

function groupedIntegerMatches(value: string, answer: string): boolean {
  const grouped = /^[+−-]?[1-9]\d{0,2}(?:(?:,\d{3})+|(?: \d{3})+)$/;
  const plain = /^[+−-]?[1-9]\d{3,}$/;
  if (!grouped.test(value) && !grouped.test(answer)) return false;
  return (grouped.test(value) || plain.test(value)) && (grouped.test(answer) || plain.test(answer))
    && numberSignature(value) === numberSignature(answer);
}

// An IELTS passage can write a strict thousands separator in an exact
// age phrase. Commas are internal to the single number; space grouping,
// signs, decimals and other suffixes are intentionally not generalized.
const yearsAgo = /^([1-9]\d{3,}|[1-9]\d{0,2}(?:,\d{3})+) years ago$/;
function groupedYearsAgoMatches(value: string, answer: string, policy?: IntegerWordPolicy): boolean {
  if (policy?.excluded || policy?.digitsOnly || (policy?.maxWords ?? 2) < 2 || (policy?.minWords ?? 0) > 2) return false;
  // A general three-word transcription limit still permits the exact stored
  // digit phrase, while an all-words or shorter words-only instruction does not.
  if (policy?.wordsOnly && (policy?.maxWords ?? 0) < 3) return false;
  const entered = yearsAgo.exec(value)?.[1], stored = yearsAgo.exec(answer)?.[1];
  return !!entered && !!stored && (entered.includes(',') || stored.includes(','))
    && entered.replace(/,/g, '') === stored.replace(/,/g, '');
}

const compactUnits = new Set([
  'mm','cm','m','km','m2','m3','km2','cm2','cm3','mg','g','kg','t','ml','l','dl','cl',
  'mph','km/h','m/s','°c','°f','%',
]);
const units = new Set([
  ...compactUnits, 'percent','per cent',
  'millimetre','millimetres','centimetre','centimetres','metre','metres','kilometre','kilometres',
  'millimeter','millimeters','centimeter','centimeters','meter','meters','kilometer','kilometers',
  'gram','grams','kilogram','kilograms','tonne','tonnes','litre','litres','liter','liters',
  'inch','inches','foot','feet','yard','yards','mile','miles','ounce','ounces','pound','pounds',
  'second','seconds','minute','minutes','hour','hours','day','days','week','weeks','month','months','year','years',
]);
const currencyCodes = '(usd|gbp|eur|aud|cad|nzd|jpy|cny|vnd)';
const currencyPrefix = '(\\$|£|€|¥|₫|(?:us|au|ca|nz|a|c)\\$|' + currencyCodes.slice(1,-1) + ')';
function quantitySignature(s: string): string | null {
  const before = new RegExp('^' + currencyPrefix + ' ?(' + numberPattern + ')$').exec(s);
  const after = before ? null : new RegExp('^(' + numberPattern + ') ?' + currencyCodes + '$').exec(s);
  if (before || after) {
    const [unit, amount] = before ? [before[1], before[2]] : [after![2], after![1]];
    // Decimal currency amounts must contain two decimal places. A symbol is
    // always a prefix; an unambiguous written code may appear after the number.
    if (amount.includes('.') && !/\.\d{2}$/.test(amount)) return null;
    return `currency:${before ? "prefix" : "suffix"}:${unit}:${numberSignature(amount)}`;
  }
  const measured = new RegExp('^(' + numberPattern + ')( ?)([a-z°%][a-z0-9°%/^ ]*)$').exec(s);
  if (!measured) return null;
  const unit = measured[3].replace(/^(°) (?=[cf]$)/, '$1').replace(/^([a-z]{1,2})\^([23])$/, '$1$2');
  if (!units.has(unit) || (!measured[2] && !compactUnits.has(unit))) return null;
  // Keep the keyed unit verbatim, including its spelling and word count.
  return `measure:${unit}:${numberSignature(measured[1])}`;
}

/** Only these added equivalences use the new explicit number allowance.
 * One number expression + the allowed number of ordinary unit words; extra
 * tokens cannot be smuggled into the number or unit.
 */
function allowsNumberAndUnit(policy:IntegerWordPolicy|undefined,unitWords:number,numberWords=1){
 return !!policy?.numberAllowed&&!policy.excluded&&!policy.digitsOnly&&!policy.wordsOnly
   &&(policy.maxWords===undefined||unitWords<=policy.maxWords&&numberWords+unitWords<=policy.maxWords+1)
   &&(policy.minWords===undefined||unitWords>=policy.minWords);
}
function integerQuantity(s:string){
 const digit=/^(0|[1-9][0-9]{0,2})( ?)([a-z°%][a-z0-9°%/^ ]*)$/.exec(s);
 if(digit){
  const unit=digit[3];
  return units.has(unit)&&(!!digit[2]||compactUnits.has(unit))?{amount:Number(digit[1]),unit,spoken:false,numberWords:1}:null;
 }
 // Match only a complete, recognized cardinal expression followed by a
 // complete known unit, retaining the exact unit spelling/number.
 for(const unit of units){
  if(!s.endsWith(' '+unit))continue;
  const words=s.slice(0,-unit.length-1),amount=wordsNumber(words);
  if(amount!==null)return {amount,unit,spoken:true,numberWords:words.split(' ').length};
 }
 return null;
}
function equivalentIntegerQuantity(value:string,answer:string,policy?:IntegerWordPolicy){
 const a=integerQuantity(answer),b=integerQuantity(value);
 return !!a&&!!b&&a.spoken!==b.spoken&&a.unit===b.unit&&a.amount===b.amount
   &&allowsNumberAndUnit(policy,b.unit.split(' ').length,b.numberWords);
}
function gbpAmount(s:string){
 const prefix=new RegExp('^£ ?('+numberPattern+')$').exec(s);
 const words=prefix?null:new RegExp('^('+numberPattern+') (pound|pounds)$').exec(s);
 const amount=prefix?.[1]??words?.[1];
 if(!amount||(amount.includes('.')&&!/\.\d{2}$/.test(amount)))return null;
 const signature=numberSignature(amount);
 if(words&&((/^[+−-]?1(?:\.00)?$/.test(signature))!==(words[2]==='pound')))return null;
 return {amount:signature,symbol:!!prefix};
}
function equivalentPounds(value:string,answer:string,moneyHint:boolean,policy?:IntegerWordPolicy){
 if(!moneyHint||!allowsNumberAndUnit(policy,1))return false;
 const a=gbpAmount(answer),b=gbpAmount(value);
 return !!a&&!!b&&a.symbol!==b.symbol&&a.amount===b.amount;
}

/** Called after exact source-variant and option-label checks, for a Reading or Listening text slot only. */
export function structuredAnswerMatches(value: string, answer: string, clockHint = false, integerWords?:IntegerWordPolicy,moneyHint = false): boolean {
  if (equivalentClock(value, answer, clockHint)) return true;
  const date = dateSignature(answer);
  if (date !== null) return date === dateSignature(value);
  if(!clockHint&&(equivalentPounds(value,answer,moneyHint,integerWords)||equivalentIntegerQuantity(value,answer,integerWords)))return true;
  const quantity = quantitySignature(answer);
  return quantity !== null ? quantity === quantitySignature(value) : groupedIntegerMatches(value, answer) ||
    (!clockHint&&(groupedYearsAgoMatches(value,answer,integerWords)||equivalentIntegerWords(value,answer,integerWords)));
}

/** Use only unmistakable wording, not generic mentions of a time or duration. */
export function isClockPrompt(label: string | undefined): boolean {
  return /\b(?:at what time|time of day|clock time|(?:arrival|departure) time|time of (?:arrival|departure))\b/i.test(label || '')||/\b(?:book|schedule) (?:an? |the )?appointment at\s*:?\s*$/i.test(label||'');
}

/** A trusted inline label may be stored in the question layout instead of in the slot. */
export function textAnswerFormat(slot: { id?: string; label?: string }, questionHtml?: string): 'structured' | 'clock' {
  if (isClockPrompt(slot.label)) return 'clock';
  // Restrict the hint to words immediately before this question's placeholder.
  // A clock mentioned elsewhere in the group must not reclassify a decimal.
  if (slot.id && /^[a-z0-9_-]+$/i.test(slot.id) && questionHtml) {
    const placeholder = new RegExp('data-slot\\s*=\\s*["\']' + slot.id + '["\']').exec(questionHtml);
    if (placeholder) {
      const prefix = questionHtml.slice(Math.max(0, placeholder.index - 300), placeholder.index)
        .split(/<\/?(?:p|td|th|li|div|br)\b[^>]*>/i).pop() || '';
      const text = prefix.replace(/<[^>]*>/g, ' ').replace(/<[^>]*$/, ' ').replace(/&nbsp;/gi, ' ').trim();
      if (/\b(?:arrival time|departure time|time of (?:arrival|departure)|clock time|time of day|(?:book|schedule) (?:an? |the )?appointment at)(?:\s*(?::|[-–]|is))?$/i.test(text)) return 'clock';
      // Preprinted AM/PM is evidence this blank expects a clock, not permission
      // for an extra suffix. equivalentClock still requires the keyed meridiem.
      const fromAttribute = questionHtml.slice(placeholder.index + placeholder[0].length);
      const endOfTag = fromAttribute.indexOf('>');
      if (endOfTag >= 0) {
        const suffix = fromAttribute.slice(endOfTag + 1, endOfTag + 130)
          .split(/<\/?(?:p|td|th|li|div|br)\b[^>]*>/i)[0]
          .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
        if (/^(?:[ap]\.?m\.?)(?![a-z0-9])/i.test(suffix)) return 'clock';
      }
    }
  }
  return 'structured';
}


// Only local wording or the latest explicit standalone form subsection may
// identify money. A weight in pounds must never be accepted as £.
function moneyPrompt(slot:{id?:string;label?:string},html?:string){
 const cue=/\b(?:costs?|prices?|fees?|fares?|charges?|payment|deposit|budget|rent|salary|wages?|amount payable)\b/i;
 const weight=/\b(?:weight|weighs?|weighed|mass|heavy|load)\b/i;
 const label=slot.label||'';
 if(weight.test(label))return false;
 if(cue.test(label))return true;
 if(!slot.id||!html||!/^[\w-]+$/.test(slot.id))return false;
 const match=new RegExp('data-slot\\s*=\\s*["\']'+slot.id+'["\']').exec(html);
 if(!match)return false;
 const pre=html.slice(0,match.index);
 const local=pre.slice(-300).split(/<\/?(?:p|td|th|li|div|br)\b[^>]*>/i).pop()||'';
 const plain=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/<[^>]*$/,' ').replace(/&nbsp;/gi,' ').trim();
 const tailAfterAttribute=html.slice(match.index+match[0].length);
 const endTag=tailAfterAttribute.indexOf('>');
 const after=endTag<0?'':plain(tailAfterAttribute.slice(endTag+1,endTag+160).split(/<\/?(?:p|td|th|li|div|br)\b[^>]*>/i)[0]);
 if(weight.test(plain(local))||weight.test(after))return false;
 if(cue.test(plain(local)))return true;
 // Only an immediately preceding bold-only paragraph heading qualifies;
 // a later heading or group/instruction terminates the previous context.
 const headings=Array.from(pre.matchAll(/<p\b[^>]*>\s*(?:<span\b[^>]*>\s*)?<strong>([^<>]+)<\/strong>\s*(?:<\/span>\s*)?<\/p>/gi));
 const heading=headings.at(-1);
 if(!heading||pre.slice((heading.index??0)+heading[0].length).length>1200)return false;
 const tail=pre.slice((heading.index??0)+heading[0].length);
 if(/\b(?:questions?\s+\d+|write\s+(?:no more than|one|two|three))\b/i.test(plain(tail)))return false;
 return cue.test(plain(heading[1]))&&!weight.test(plain(heading[1]));
}
export type TextAnswerContext={format:'structured'|'clock';integerWords:IntegerWordPolicy;moneyHint?:boolean};
export type StructuredAnswerFormat='structured'|'clock'|TextAnswerContext;

/** Identical trusted text-slot selection for live grading and local editor previews. */
export function assessmentTextFormats(
 slots: {id?:string;type:string;numbers:number[];label?:string}[],
 questionHtml?:string,
 numberMap?:ReadonlyMap<number,number>,
 questions?:{number:number;kind?:string}[],
):Map<number,TextAnswerContext> {
 const counts=new Map<number,number>();
 for(const s of slots)for(const n of s.numbers)counts.set(n,(counts.get(n)||0)+1);
 const kinds=new Map(questions?.map(q=>[q.number,q.kind]));
 const formats=new Map<number,TextAnswerContext>();
 for(const s of slots){
  if(s.type!=='text'||s.numbers.length!==1||counts.get(s.numbers[0])!==1)continue;
  const n=numberMap?numberMap.get(s.numbers[0]):s.numbers[0];
  if(n!==undefined){
   const integerWords=integerWordPolicy(s,questionHtml);
   if(/^(?:matching|heading|multiple_choice|true_false|yes_no|map|diagram)/.test(kinds.get(s.numbers[0])||''))integerWords.excluded=true;
   formats.set(n,{format:textAnswerFormat(s,questionHtml),integerWords,...(moneyPrompt(s,questionHtml)?{moneyHint:true}:{})});
  }
 }
 return formats;
}
