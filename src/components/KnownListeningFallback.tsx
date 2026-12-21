import {knownListeningFallbackLinks} from '../services/knownListeningAudio';

export function KnownListeningFallback({blocked}:{blocked:ReadonlyArray<{sourceTestId?:string}>}){
 const links=knownListeningFallbackLinks(blocked);
 if(!links.length)return null;
 return <div className="known-listening-fallback">
  <p>Temporary option: open the matching practice test on Engnovate, then choose the missing part there. Part 1 is still available here.</p>
  <ul>{links.map(link=><li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">Cambridge IELTS 17 Listening Test {link.number} on Engnovate (opens in a new tab)</a></li>)}</ul>
 </div>;
}
