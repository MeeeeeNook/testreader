/** Deliberately bounded English cardinals: no names, fuzzy spelling, signs, units or decimals. */
export type IntegerWordPolicy={excluded?:boolean;digitsOnly?:boolean;wordsOnly?:boolean;maxWords?:number;minWords?:number;numberAllowed?:boolean};

const small=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function underHundred(value:string):number|null {
 const n=small.indexOf(value);
 if(n>=0)return n;
 const m=/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?$/.exec(value);
 return m?tens.indexOf(m[1])*10+(m[2]?small.indexOf(m[2]):0):null;
}
export function wordsNumber(value:string):number|null {
 const m=/^(one|two|three|four|five|six|seven|eight|nine) hundred(?: (?:and )?([a-z]+(?:[ -][a-z]+)?))?$/.exec(value);
 if(!m)return underHundred(value);
 if(!m[2])return small.indexOf(m[1])*100;
 const rest=underHundred(m[2]);
 return rest!==null&&rest>0?small.indexOf(m[1])*100+rest:null;
}
const integer=/^(?:0|[1-9][0-9]{0,2})$/;
export function equivalentIntegerWords(value:string,answer:string,policy:IntegerWordPolicy={}):boolean {
 if(policy.excluded)return false;
 const valueIsDigit=integer.test(value),answerIsDigit=integer.test(answer);
 // This is digit ↔ word equivalence, not another number/quantity/identifier normalizer.
 if(valueIsDigit===answerIsDigit||valueIsDigit&&policy.wordsOnly||!valueIsDigit&&policy.digitsOnly)return false;
 if(!valueIsDigit){
  const length=value.split(' ').length;
  if((policy.maxWords!==undefined&&length>policy.maxWords)||(policy.minWords!==undefined&&length<policy.minWords))return false;
 }
 const digits=valueIsDigit?value:answer, words=valueIsDigit?answer:value;
 return wordsNumber(words)===Number(digits);
}
const block=/<\/?(?:p|td|th|li|div|br|tr|h[1-6])\b[^>]*>/gi;
function plain(s:string){
 return s.replace(/<[^>]*>/g,' ').replace(/<[^>]*$/,' ')
  .replace(/&(?:nbsp|#0*160|#x0*a0|#32);/gi,' ').replace(/&(?:amp|#0*38);/gi,'&')
  .replace(/\s+/g,' ').trim();
}
const protectedLabel=/(?:\b(?:post\s*code|postal\s+code|zip\s*code|pass\s*code|pin|telephone|mobile\s+number|phone(?:\s+number)?|e[ -]?mail|isbn|iban|username|password|surname|initials|identifier|serial|date(?:\s+of\s+birth)?|year\s+(?:of\b|born\b)|(?:[a-z]+\s+)?name|street\s+address|postal\s+address|home\s+address|address|reference(?:\s+(?:number|code|no\.?))?|ref\.?\s*(?:no\.?|number|code)|(?:id|booking|reservation|registration|passport|membership|student|candidate|account|house|room|gate|extension|locker|ticket|flight|seat|route|model|product|order|licen[cs]e|license\s+plate|building)\s+(?:number|no\.?|code|id))\b)/i;
const endsAsIdentifier=/\b(?:room|postcode|zip|label|serial|candidate id|reference|number\s+on\s+(?:the\s+)?(?:card|tag|form|ticket)|year|code)\s*[:#-]?$/i;
const spellings=['one','two','three','four','five','six','seven','eight','nine','ten'];
function rules(instructions:string):IntegerWordPolicy {
 const policy:IntegerWordPolicy={};
 if(/\b(?:write|choose|select)\s+(?:the\s+correct\s+)?(?:one\s+|two\s+|three\s+)?letters?\b/i.test(instructions))policy.excluded=true;
 const word=/\b(no more than\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|[1-9]|10)\s+words?/i.exec(instructions);
 if(word)policy.maxWords=/^\d+$/.test(word[2])?Number(word[2]):spellings.indexOf(word[2].toLowerCase())+1;
 const numberAllowed=/\b(?:and\s*\/\s*or|and|or|plus)\s+(?:a|one|[1-9])?\s*(?:numbers?|digits?|figures?|numerals?)\b/i.test(instructions);
 if(numberAllowed)policy.numberAllowed=true;
 if(word&&!numberAllowed&&(/\bwords?\s+only\b/i.test(instructions)||word[1])){
  policy.wordsOnly=true;
  if(!word[1]&&policy.maxWords!==undefined)policy.minWords=policy.maxWords;
 }
 if(/(?:\b(?:digits?|figures?|numerals?)(?:\s+only|,?\s+(?:not|rather than)\s+words)\b|\bonly\s+(?:digits?|figures?|numerals?)\b|\b(?:write|give|enter|use)\b[^.!?]{0,45}\b(?:in|using)\s+(?:digits|figures|numerals)\b|\bdo not\s+(?:spell|write)[^.!?]{0,24}\b(?:out|words)\b)/i.test(instructions))policy.digitsOnly=true;
 if(/(?:\bin\s+words\s+only\b|\bwords\s+only\b|\bdo not\s+use\s+digits\b)/i.test(instructions)&&!numberAllowed)policy.wordsOnly=true;
 return policy;
}
/** Read the nearest explicit instruction and the label of this blank, not labels beside neighbouring slots. */
export function integerWordPolicy(slot:{id?:string;label?:string},questionHtml?:string):IntegerWordPolicy{
 const label=slot.label||'';
 let before='',after='',upstream='';
 if(slot.id&&/^[\w-]+$/.test(slot.id)&&questionHtml){
  const pattern=new RegExp('data-slot\\s*=\\s*["\']'+slot.id+'["\']');
  const match=pattern.exec(questionHtml);
  if(match){
   upstream=questionHtml.slice(0,match.index);
   const precedingBlock=upstream.slice(-340).split(block).pop()||'';
   const previousSlot=precedingBlock.lastIndexOf('data-slot');
   before=plain(previousSlot<0?precedingBlock:precedingBlock.slice(precedingBlock.indexOf('>',previousSlot)+1));
   // A table prompt may put a field label in a different cell of the same row.
   if(!before){
    const rowStart=upstream.lastIndexOf('<tr');
    if(rowStart>upstream.lastIndexOf('</tr')&&!/data-slot/i.test(upstream.slice(rowStart))){
     before=plain(upstream.slice(rowStart).slice(-260));
    }
   }
   // Do not consume a second blank's label or markup in the current label.
   const tail=questionHtml.slice(match.index+match[0].length);
   const start=tail.indexOf('>');
   if(start>=0){
    const rest=tail.slice(start+1,start+160).split(block)[0];
    const nextSlot=rest.indexOf('data-slot');
    after=plain(nextSlot<0?rest:rest.slice(0,nextSlot));
   }
  }
 }
 const excluded=protectedLabel.test(label)||protectedLabel.test(before)||
    endsAsIdentifier.test(before)||endsAsIdentifier.test(label)||/^(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(after.toLowerCase())||/^(?:is (?:the )?(?:passcode|postal code)|(?:is )?the (?:reference|code)\b)/i.test(after);
 // Each group can carry a new limit; stop using an older limit at a later question heading.
 let instruction='';
 for(const row of upstream.split(block).map(plain)){
  if(/^questions?\s*\d+(?:\s*[–—-]\s*\d+|\s+and\s+\d+)?\b/i.test(row)){
   instruction='';
   const guide=row.search(/\b(?:write|enter|give|use|choose|select)\b/i);
   if(guide!==-1&&/\b(?:words?|numbers?|figures?|digits?|numerals?|letters?)\b/i.test(row.slice(guide)))instruction=row.slice(guide);
  }else if(/\b(?:write|enter|give|use|choose|select)\b[^.!?]{0,120}\b(?:words?|numbers?|digits?|figures?|numerals?|letters?)\b/i.test(row)){
   instruction=row;
  }
 }
 const route=rules(instruction), local=/\b(?:write|enter|give|use|only|using|in)\b/i.test(label)?rules(label):{};
 return {...route,...local,...(excluded?{excluded:true}:{})};
}
