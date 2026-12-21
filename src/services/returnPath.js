import {parseRoute} from './browserHistory.js';

// Remembers the list a student was browsing so Back and breadcrumbs return there,
// not to a fixed page. Kept per browser tab in sessionStorage.
const KEY = 'ielts:browse';
const BROWSE = new Set(['practice', 'full', 'library', 'folder', 'full-exam', 'mock', 'progress']);

export function rememberBrowse(path, storage) {
  try { if (BROWSE.has(parseRoute(path).name)) storage.setItem(KEY, path); } catch { /* storage unavailable */ }
}

export function catalogueFor(skill, isSection) {
  return (isSection ? '/practice' : '/full-tests') + '?skill=' + (skill === 'listening' ? 'listening' : 'reading');
}

// Where Back goes from a test's intro page or from inside the test.
export function returnPath(skill, isSection, storage) {
  let stored = null;
  try { stored = storage.getItem(KEY); } catch { /* storage unavailable */ }
  if (stored) {
    const name = parseRoute(stored).name;
    const wrongList = (isSection && name === 'full') || (!isSection && (name === 'practice' || name === 'library'));
    if (!wrongList) return stored;
  }
  return catalogueFor(skill, isSection);
}

export function returnLabel(path) {
  const name = parseRoute(path).name;
  return ({practice: 'Mini tests', library: 'Mini tests', full: 'Full tests', folder: 'Collection', 'full-exam': 'Create full test', mock: 'Build a test', progress: 'Test history'})[name] || 'Tests';
}
