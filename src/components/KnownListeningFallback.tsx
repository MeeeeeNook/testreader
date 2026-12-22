import {useUiLanguage as useUiLocale} from "../services/i18n";
import {knownListeningFallbackLinks,type KnownListeningFallbackIssue} from '../services/knownListeningAudio';

export function KnownListeningFallback({blocked}:{blocked:ReadonlyArray<KnownListeningFallbackIssue>}){
 const {ui:tr}=useUiLocale();
 const links=knownListeningFallbackLinks(blocked);
 if(!links.length)return null;
 return <div className="known-listening-fallback">
  <p>{tr("Temporary listening options: open the matching recording in a new tab, then return here to review the questions in Practice mode.")}</p>
  {links.some(link=>link.source==='Engnovate')&&<p>{tr("For Engnovate practice pages, select Part 2 if it does not open automatically.")}</p>}
  <ul>{links.map(link=><li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.title}{tr(" on ")}{link.source==='Cambridge'?'Cambridge (official audio)':'Engnovate (external practice)'}{tr(" (opens in a new tab)")}</a></li>)}</ul>
 </div>;
}
