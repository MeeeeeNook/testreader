export const q3Test12TranscriptMove = {
 testId:'test_77983061-5023-4e3a-a003-843e7281c42d',
 to:'p1',
 from:'p2',
 verifiedRecordingSha:{
  p1:'360f83d809144fc14bdde8bd3e26933326271803a7e13073dd2064f098bcbc02',
  p2:'f63ea60f02b7ccd48f3ee24fc17cbdea76afadb04e2f51968cf6a6cb3f0b2725',
 },
 sentence:'Whereas today we use plaster and paint or wallpaper, the Iron Age people had a mixture of clay, cow dung and straw, which they daubed all over the inside and outside to give the house a smooth finish.',
 destinationAnchor:'The final part of the process is the daubing, which in effect is like modern day plastering.',
 sourceNext:'You will hear two business students called Emma and Nick',
} as const;

export function moveQ3Test12TranscriptSentence(part2:string,part3:string) {
 const {sentence,destinationAnchor,sourceNext}=q3Test12TranscriptMove;
 const p2=part2.indexOf(destinationAnchor), p3=part3.indexOf(sentence);
 const destinationEnd=p2+destinationAnchor.length;
 if(p2<0||part2.indexOf(destinationAnchor,p2+1)!==-1||part2.includes(sentence)||part2.lastIndexOf('<',p2)>part2.lastIndexOf('>',p2)
  ||!/^<\/(?:span|p)>/.test(part2.slice(destinationEnd))
  ||p3<0||part3.indexOf(sentence,p3+1)!==-1||(p3>0&&part3[p3-1]!=='>')
  ||!part3.startsWith(sentence+' '+sourceNext,p3))throw Error('The exact Test 12 transcript anchors do not match, or the sentence has already moved.');
 return {
  part2:part2.slice(0,destinationEnd)+' '+sentence+part2.slice(destinationEnd),
  part3:part3.slice(0,p3)+part3.slice(p3+sentence.length+1),
 };
}
