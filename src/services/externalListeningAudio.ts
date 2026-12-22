/** Validate direct external recordings from the browser, never from the server. */
export const externalAudioMaxBytes = 150_000_000;
const timeoutMs = 60_000;
const localSuffixes = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/i;

export function publicExternalAudioUrl(input: string): string {
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw Error('Enter a complete public HTTPS audio URL.'); }
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  // WHATWG URL canonicalizes alternate IPv4 representations. Reject all literal IPs,
  // special-use and single-label addresses; DNS resolution remains browser-controlled.
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
      !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || localSuffixes.test(host) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?$/i.test(host))
    throw Error('Use a public HTTPS hostname with no credentials, custom port or fragment.');
  // These URLs need to stay public, stable and safe to expose in learner metadata.
  // Catch common bearer/signed URL parameter names, including case and separators.
  for (const name of url.searchParams.keys()) {
    const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (/^(?:xamz|xgoog|xms)/.test(normalized) ||
        /(?:token|signature|credential|password|secret|apikey|authorization)/.test(normalized) ||
        /^(?:auth|key|sig|sas|policy|expires|expiry|expiration|clientid|sessionid|keypairid|code|jwt|se|sp|sv|sr|st|skt|ske|sks|skv|skoid|sktid)$/.test(normalized))
      throw Error('Use a public audio URL without signed links, keys or access tokens. Upload an authorized audio file instead.');
  }
  return url.href;
}

export interface ExternalAudioReview { url: string; blob: Blob; duration: number }

function checkPlayable(blob: Blob, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const media = document.createElement('audio'), objectUrl = URL.createObjectURL(blob);
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      const duration = media.duration;
      signal.removeEventListener('abort', cancel);
      media.onloadeddata = null; media.onerror = null;
      media.removeAttribute('src'); media.load(); URL.revokeObjectURL(objectUrl);
      error ? reject(error) : resolve(duration);
    };
    const cancel = () => finish(Error('Audio validation was canceled or timed out.'));
    signal.addEventListener('abort', cancel, { once: true });
    media.preload = 'auto';
    media.onloadeddata = () => {
      if (!Number.isFinite(media.duration) || media.duration <= 0 || media.duration > 7200)
        finish(Error('The recording must have a finite duration of up to two hours.'));
      else finish();
    };
    media.onerror = () => finish(Error('The browser could not decode this recording. Try a direct MP3 URL.'));
    media.src = objectUrl;
  });
}

/** Fetch the whole recording as a guest with readable CORS, just like timed-test preload.
 * Redirects are rejected rather than following a potentially private target or signed URL.
 */
export async function reviewExternalListeningAudio(
  input: string,
  signal: AbortSignal,
  // WebIDL fetch implementations may require Window/globalThis as their receiver.
  dependencies = { fetch: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args), checkPlayable },
): Promise<ExternalAudioReview> {
  const url = publicExternalAudioUrl(input);
  signal.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort(Error('Audio validation timed out. Try a faster direct public URL or upload an authorized audio file.')), timeoutMs);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    let response: Response;
    try {
      response = await dependencies.fetch(url, {
        mode: 'cors', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: controller.signal,
      });
    } catch {
      controller.signal.throwIfAborted();
      throw Error('Cannot download this URL as a guest. Use a direct public audio file with CORS enabled (no redirects or sign-in), or upload an authorized audio file instead.');
    }
    controller.signal.throwIfAborted();
    if (!response.ok || response.status !== 200 || response.redirected || response.type === 'opaque')
      throw Error('The URL must return a complete public audio file (HTTP 200), without a redirect.');
    if (response.url && publicExternalAudioUrl(response.url) !== url)
      throw Error('Use the final direct audio file URL, without redirects.');
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!/^audio\/[a-z0-9.+-]+$/.test(type)) throw Error('The URL did not return an audio file. Choose a URL with an audio Content-Type.');
    const length = Number(response.headers.get('content-length'));
    if (length > externalAudioMaxBytes) throw Error('Choose an audio file up to 150 MB.');
    reader = response.body?.getReader();
    if (!reader) throw Error('The browser could not read the complete audio response.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      controller.signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > externalAudioMaxBytes) throw Error('Choose an audio file up to 150 MB.');
      chunks.push(value);
    }
    if (!size) throw Error('The audio file is empty.');
    const blob = new Blob(chunks as BlobPart[], { type });
    const duration = await dependencies.checkPlayable(blob, controller.signal);
    controller.signal.throwIfAborted();
    if (!Number.isFinite(duration) || duration <= 0 || duration > 7200)
      throw Error('The recording must have a finite duration of up to two hours.');
    return { url, blob, duration };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    if (reader) { void reader.cancel().catch(() => {}); reader.releaseLock(); }
  }
}
