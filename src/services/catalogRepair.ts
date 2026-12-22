import type {TestMeta} from '../types';
import {isGenericPassageTitle} from './passageTitle';
// A numbered Listening part is its legitimate catalog title, unlike a Reading
// passage whose title is a real topic. Missing summaries still need recovery.
const standardListeningPart=(title:string)=>/^(?:(?:ielts|academic|listening)\s+)*(?:part|section)\s*(?:[1-4]|i{1,3}|iv)\s*[:.\-]?$/i.test(title.trim());
export function needsCatalogRepair(test: TestMeta) {
 return !test.sectionSummaries || test.sectionSummaries.length !== test.passages ||
  test.sectionSummaries.some(p=>typeof p.title!=='string'||isGenericPassageTitle(p.title)&&!(test.skill==='listening'&&standardListeningPart(p.title)));
}
