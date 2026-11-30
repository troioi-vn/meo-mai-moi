import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  LEGACY_MEDIA_CACHE_NAME,
  MEDIA_CACHE_NAME,
  PRIVATE_MEDIA_CACHE_NAME,
  clearPrivateMediaCache,
  privateMediaCacheKey,
} from './private-media-cache'

const signature = 'a'.repeat(64)
const uuid = '3878d647-cd55-464f-9ec7-7af0a0600b93'

describe('private media cache', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keys a signed link by its media and file, not its signature', () => {
    const first = `https://meo.test/media/${uuid}/1795946400/${signature}/conversions/x-thumb.jpg?v=1`
    const later = `https://meo.test/media/${uuid}/1795948200/${'b'.repeat(64)}/conversions/x-thumb.jpg`

    expect(privateMediaCacheKey(first)).toBe(
      `https://meo.test/media/${uuid}/conversions/x-thumb.jpg`
    )
    expect(privateMediaCacheKey(later)).toBe(privateMediaCacheKey(first))
  })

  it('keys a signed chat image by chat and file', () => {
    const file = '11111111-2222-4333-8444-555555555555.jpg'
    const href = `https://meo.test/media/chat-7/1795946400/${signature}/${file}`

    expect(privateMediaCacheKey(href)).toBe(`https://meo.test/media/chat-7/${file}`)
  })

  it('leaves other URLs alone', () => {
    expect(privateMediaCacheKey('https://storage.meo.test/16/photo.jpg')).toBe(
      'https://storage.meo.test/16/photo.jpg'
    )
  })

  it('drops only the private media cache', async () => {
    const remove = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('caches', { delete: remove })

    await clearPrivateMediaCache()

    expect(remove).toHaveBeenCalledWith(PRIVATE_MEDIA_CACHE_NAME)
    expect(remove).toHaveBeenCalledWith(LEGACY_MEDIA_CACHE_NAME)
    expect(remove).toHaveBeenCalledWith(MEDIA_CACHE_NAME)
  })
})
