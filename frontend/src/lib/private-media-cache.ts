/**
 * Private health media (medical and vaccination photos) arrives as signed
 * links: /media/{uuid}/{expires}/{signature}/{file}. The signature changes
 * every half hour, so the service worker keys its cache without it (see the
 * `private-media-cache` rule in vite.config.ts, which inlines the same
 * pattern because Workbox serializes that function). A photo seen once then
 * stays viewable offline, and the cache goes away with the session.
 */
export const PRIVATE_MEDIA_CACHE_NAME = 'private-media-cache'

/**
 * The public media cache from before health photos went private. It may still
 * hold some, under their old unsigned URLs; the worker reads `media-cache-v2`
 * now, so this one only needs deleting.
 */
export const LEGACY_MEDIA_CACHE_NAME = 'media-cache'

/**
 * Today's public media cache. Health photos not yet moved by
 * `media:make-private` still arrive as public URLs and land here, so it goes
 * with the session too; it holds only re-fetchable public photos otherwise.
 */
export const MEDIA_CACHE_NAME = 'media-cache-v2'

const SIGNED_SEGMENTS = /^\/media\/([^/]+)\/\d+\/[0-9a-f]{64}\//

export function privateMediaCacheKey(href: string): string {
  const url = new URL(href)
  url.pathname = url.pathname.replace(SIGNED_SEGMENTS, '/media/$1/')
  url.search = ''
  return url.href
}

export async function clearPrivateMediaCache(): Promise<void> {
  if (typeof caches === 'undefined') {
    return
  }
  try {
    await Promise.all([
      caches.delete(PRIVATE_MEDIA_CACHE_NAME),
      caches.delete(LEGACY_MEDIA_CACHE_NAME),
      caches.delete(MEDIA_CACHE_NAME),
    ])
  } catch (error: unknown) {
    console.warn('[PWA] Could not clear private media', error)
  }
}
