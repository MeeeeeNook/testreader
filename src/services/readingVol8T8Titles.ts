export const readingVol8T8TitlePacket = {
 testId:'test_26227251-4e54-4720-8856-df15cce58705',
 slug:'reading-vol-8-test-8',
 updatedAt:1797916377562,
 changes:[
  {sectionId:'p0',index:0,before:'Jethro Tull (1674-1741)Inventor of the Seed DrillThe English gentleman farmer who revolutionised the practice of agriculture',after:'Jethro Tull (1674-1741)'},
  {sectionId:'p1',index:1,before:'The internal body clockEach of our cells has an internal ‘clock’ which dictates our daily rhythms. But why?',after:'The internal body clock'}
 ]
} as const;

type Summary={id?:string;index?:number;title?:string};
type Meta={id?:string;slug?:string;updatedAt?:number;status?:string;skill?:string;deletedAt?:unknown;passageTitles?:string[];sectionSummaries?:Summary[]};
type Section={id?:string;testId?:string;index?:number;title?:string};

export function planReadingVol8T8Titles(meta:Meta,sections:ReadonlyMap<string,Section>){
 const {testId,slug,updatedAt,changes}=readingVol8T8TitlePacket;
 if(meta.id!==testId||meta.slug!==slug||meta.skill!=='reading'||meta.status!=='published'||meta.deletedAt||meta.updatedAt!==updatedAt||!Array.isArray(meta.passageTitles)||meta.passageTitles.length!==3||!Array.isArray(meta.sectionSummaries)||meta.sectionSummaries.length!==3)throw Error('Published Reading test or catalog revision changed. Nothing was updated.');
 const titles=[...meta.passageTitles],summaries=[...meta.sectionSummaries];
 for(const c of changes){
  const section=sections.get(c.sectionId);
  const matches=summaries.filter(s=>s?.id===c.sectionId||s?.index===c.index);
  if(titles[c.index]!==c.before||matches.length!==1||matches[0].id!==c.sectionId||matches[0].index!==c.index||matches[0].title!==c.before||section?.id!==c.sectionId||section.testId!==testId||section.index!==c.index||section.title!==c.before)throw Error('An exact existing title or passage ID changed. Nothing was updated.');
  titles[c.index]=c.after;
  summaries[summaries.indexOf(matches[0])]={...matches[0],title:c.after};
 }
 return {metadata:{passageTitles:titles,sectionSummaries:summaries},sectionUpdates:changes.map(c=>({sectionId:c.sectionId,title:c.after}))};
}
