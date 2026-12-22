export const isGenericPassageTitle = (value = '') => !value.trim() || /^(?:(?:ielts|academic|reading|listening)\s+)*(?:passage|part|section)\s*(?:\/\s*(?:part|section))?\s*(?:\d+|[ivx]+)?\s*[:.\-]?$/i.test(value.trim());
const cleanTitle=(value:string)=>value.replace(/\s+/g,' ').trim();
const usefulTitle=(value:string)=>{
  const text=cleanTitle(value);
  return text.length>2&&text.length<=200&&!isGenericPassageTitle(text)&&
    !/^(?:read the|you should spend|questions?\s*\d|answer questions|reading passage|complete the|choose the)/i.test(text);
};
/**
 * A small class of source exports places a bold title and italic subtitle(s)
 * in the same centered paragraph separated by direct <br> elements.
 * textContent concatenates the lines without separators. Only recognize this
 * exact markup shape, not arbitrary punctuation, lengths or text guesses.
 */
function headedTitle(el:Element):string|undefined{
  if(el.tagName.toLowerCase()!=='p'||
    !(el.getAttribute('align')?.toLowerCase()==='center'||/(?:^|;)\s*text-align\s*:\s*center\s*(?:;|$)/i.test(el.getAttribute('style')||'')))return;
  const lines:Node[][]=[[]];
  for(const child of Array.from(el.childNodes)){
    if(child.nodeType===1&&(child as Element).tagName.toLowerCase()==='br')lines.push([]);
    else lines.at(-1)!.push(child);
  }
  if(lines.length<2||lines.length>4)return;
  const isStyled=(node:Node,tags:Set<string>,inStyle=false):boolean=>{
    if(node.nodeType===3)return !node.textContent?.trim()||inStyle;
    if(node.nodeType!==1)return false;
    const tag=(node as Element).tagName.toLowerCase();
    if(!['span','strong','b','em','i'].includes(tag))return false;
    return Array.from(node.childNodes).every(child=>isStyled(child,tags,inStyle||tags.has(tag)));
  };
  const text=lines.map(line=>cleanTitle(line.map(n=>n.textContent||'').join('')));
  if(text.some(t=>!t)||!usefulTitle(text[0])||
     !lines[0].every(node=>isStyled(node,new Set(['strong','b'])))||
     lines.slice(1).some(line=>!line.every(node=>isStyled(node,new Set(['em','i'])))))return;
  return text[0];
}
export function passageTitle(html: string, saved = '', index = 0): string {
  const savedText=cleanTitle(saved);
  // Previously useful saved titles avoided DOM parsing entirely. Retain that
  // fast path unless an early centered paragraph could have produced this
  // specific title/subtitle concatenation.
  if(usefulTitle(savedText)){
    const early=html.slice(0,8000);
    const possible=Array.from(early.matchAll(/<p\b[^>]*(?:text-align\s*:\s*center|align\s*=\s*["']center["'])[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>/gi))
      .some(m=>/<br\b/i.test(m[0])&&/<(?:strong|b)\b/i.test(m[0])&&/<(?:em|i)\b/i.test(m[0]));
    if(!possible)return savedText;
  }
  if (typeof document !== 'undefined') {
    const container = document.createElement('div'); container.innerHTML = html;
    const candidates = container.querySelectorAll('h1,h2,h3,h4,[align="center"],[style*="center"],.title,.passage-title');
    if(usefulTitle(savedText)){
      // Keep manually entered titles, unless the stored value exactly equals
      // a generated concatenation from the verified heading/subtitle structure.
      for(const el of Array.from(candidates)){
        if(cleanTitle(el.textContent||'')!==savedText)continue;
        const heading=headedTitle(el);
        if(heading&&heading!==savedText)return heading;
      }
      return savedText;
    }
    for (const el of candidates) {
      const text = headedTitle(el)||cleanTitle(el.textContent||'');
      if (usefulTitle(text)) return text;
    }
    // Some exports put the title in an ordinary paragraph without heading styles.
    for (const el of Array.from(container.querySelectorAll('p,div')).slice(0,8)) {
      if (el.querySelector('p,div,[data-slot],input,select')) continue;
      const text = cleanTitle(el.textContent||'');
      if (usefulTitle(text) && text.length < 130 && !/[.!?]$/.test(text) && text.split(' ').length < 20) return text;
    }
  }
  return usefulTitle(savedText)?savedText:`Passage ${index + 1}`;
}
