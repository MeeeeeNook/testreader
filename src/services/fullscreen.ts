// Full screen with the WebKit prefix iPad Safari still uses. iPhone Safari has
// no full screen for pages at all, so callers must handle canFullscreen() false.
type WebkitDocument = Document & {webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> | void};
type WebkitElement = HTMLElement & {webkitRequestFullscreen?: () => Promise<void> | void};

export function canFullscreen(doc: Document = document): boolean {
  const d = doc as WebkitDocument, el = doc.documentElement as WebkitElement;
  const enabled = d.fullscreenEnabled ?? d.webkitFullscreenEnabled;
  return enabled !== false && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function');
}

export function isFullscreen(doc: Document = document): boolean {
  const d = doc as WebkitDocument;
  return Boolean(d.fullscreenElement || d.webkitFullscreenElement);
}

export async function enterFullscreen(doc: Document = document): Promise<void> {
  const el = doc.documentElement as WebkitElement;
  if (typeof el.requestFullscreen === 'function') await el.requestFullscreen();
  else if (typeof el.webkitRequestFullscreen === 'function') await el.webkitRequestFullscreen();
  else throw Error('Full screen is unavailable in this browser.');
}

export function exitFullscreen(doc: Document = document): void {
  const d = doc as WebkitDocument;
  if (!isFullscreen(doc)) return;
  if (typeof d.exitFullscreen === 'function') void d.exitFullscreen().catch(() => {});
  else void Promise.resolve(d.webkitExitFullscreen?.()).catch(() => {});
}

export function onFullscreenChange(listener: () => void, doc: Document = document): () => void {
  doc.addEventListener('fullscreenchange', listener);
  doc.addEventListener('webkitfullscreenchange', listener);
  return () => {
    doc.removeEventListener('fullscreenchange', listener);
    doc.removeEventListener('webkitfullscreenchange', listener);
  };
}
