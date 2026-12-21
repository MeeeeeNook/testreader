// Browser-safe identifier for the raster keys minted by the R2 uploader.
export const R2_IMAGE_ROUTE = '/api/media/images/';
export const R2_IMAGE_NAME = /^[a-f0-9]{64}\.(?:png|jpg|webp|gif)$/;
export function storedR2ImagePath(src: string): string | undefined {
  if (src.startsWith(R2_IMAGE_ROUTE)) {
    return R2_IMAGE_NAME.test(src.slice(R2_IMAGE_ROUTE.length)) ? src : undefined;
  }
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return;
    const match = /\/images\/([^/]+)$/.exec(url.pathname);
    // Stored layout can retain old absolute URLs, but never requests their origin.
    if (match && R2_IMAGE_NAME.test(match[1])) return R2_IMAGE_ROUTE + match[1];
  } catch { /* not an absolute URL */ }
}
