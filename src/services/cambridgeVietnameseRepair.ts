export type TranslationEdit={before:string;after:string};
export type TranslationTarget={testId:string;sectionId:'p0';edits:TranslationEdit[]};
const targetIds=new Set([
 'test_99c33455-e08d-4fcc-850a-8ee85057a25b',
 'test_ab94ffc4-46b9-4475-b911-e1f7d58efdb1',
 'test_e854284c-4782-4bd9-a1d5-49a46ad0081b',
 'test_bb17a9c6-b38d-4f19-9e92-bb9db7b0b113',
 'test_4c6b8d9a-6923-4b46-89dc-e0de6ba6e883',
 'test_7060fac7-c8f3-449f-9d03-0f22e51a208b',
]);
export const validVietnameseTarget=(testId:string,sectionId:string)=>sectionId==='p0'&&targetIds.has(testId);
const corruption=/(?:\p{L}\?+\p{L}|\?\?|(?:^|\s)\?\p{L})/u;
const vietnamese=/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu;
// Short, unambiguously damaged source fragments verified for these editions.
const knownDamaged=new Set(['Uhm nh?.','Không quá t?','&nbsp;c?ng th?','T?t.','???c ch?','???c r?i.','???c r?i.<br>','M?t gi? m??i l?m.','T?m bi?t.','C?ng ?n.','&nbsp;c?m ?n nhi?u','&nbsp;b?n, lo?i b?&nbsp;','Alo, Breda t? Wayside Camera Club xin nghe.','Xin l?i?']);
const isDamaged=(s:string)=>knownDamaged.has(s)||(corruption.test(s)&&vietnamese.test(s));
const allowedFormatting=/<(?:br\s*\/?\s*|\/?strong)>/gi;
const bare=(s:string)=>s.replace(allowedFormatting,'');
const breaks=(s:string)=>JSON.stringify(s.match(allowedFormatting)??[]);
const exactKeys=(o:object,k:string)=>Object.keys(o).sort().join(',')===k;
export function validateTranslationEdits(value:unknown):TranslationEdit[]{
 if(!Array.isArray(value)||value.length<1||value.length>100)throw Error('Expected 1–100 reviewed Vietnamese lines.');
 const seen=new Set<string>();
 return value.map(e=>{
  if(!e||typeof e!=='object'||!exactKeys(e,'after,before')||typeof e.before!=='string'||typeof e.after!=='string'||
    [e.before,e.after].some(s=>!s.trim()||s.length>4000||/[<>\x00-\x08\x0b-\x1f\x7f]/.test(bare(s)))||
    /&(?!(?:amp|quot|apos|nbsp|#39);)/.test(e.after)||breaks(e.before)!==breaks(e.after)||
    !isDamaged(e.before)||!vietnamese.test(e.after)||corruption.test(e.after)||
    e.before===e.after||seen.has(e.before))throw Error('Expected unique corrupted Vietnamese source lines and plain reviewed replacements.');
  seen.add(e.before);return {before:e.before,after:e.after};
 });
}
export function parseVietnameseReview(raw:string):TranslationTarget[]{
 if(raw.length>256000)throw Error('Vietnamese review JSON is too large.');
 const rows=JSON.parse(raw),testIds=new Set<string>();
 if(!Array.isArray(rows)||rows.length<1||rows.length>6)throw Error('Expected 1–6 Cambridge Part 1 targets.');
 return rows.map(row=>{
  if(!row||typeof row!=='object'||!exactKeys(row,'edits,sectionId,testId')||
     !validVietnameseTarget(row.testId,row.sectionId)||testIds.has(row.testId))throw Error('Invalid or duplicate Cambridge Part 1 target.');
  testIds.add(row.testId);return {testId:row.testId,sectionId:'p0',edits:validateTranslationEdits(row.edits)};
 });
}
export function repairVietnameseEmphasis(source:string,edits:TranslationEdit[]):string{
 const rows=new Map(validateTranslationEdits(edits).map(x=>[x.before,x.after]));
 const seen=new Set<string>();
 const result=source.replace(/<!--[^]*?-->|<(?:script|style)\b[^>]*>[^]*?<\/(?:script|style)\s*>|(<em>)([^]*?)(<\/em>)/gi,(tag,open,inner,close)=>{
  if(!open||!rows.has(inner))return tag;
  if(seen.has(inner))throw Error('A reviewed Vietnamese line is duplicated in the stored transcript.');
  seen.add(inner);return open+rows.get(inner)+close;
 });
 if(seen.size!==rows.size)throw Error('A reviewed Vietnamese line no longer exactly matches its <em> span.');
 return result;
}
