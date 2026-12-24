import { test, expect } from '@playwright/test'

/**
 * Deployment verification. Runs BEFORE the demo is reseeded, and is read-only.
 *
 * If any of this fails the runner aborts: the demo is not wiped and the suite
 * does not run. There is no reason to clear a public demo in order to test an
 * application that is not serving.
 *
 * Note on scope: `/api/version` reports `config('version.api')`, a release tag
 * that does not change per development commit, so it cannot prove which commit
 * is live. That check is authoritative only from the deploy host, where the
 * active slot's container image can be compared against the expected tag, and
 * `utils/e2e-run.sh` does it there before invoking this file. What these tests
 * cover is the part only an external client can see: TLS, routing, the app
 * shell, and the real manifest.
 *
 * See docs/e2e-ci.md.
 */
test.describe('deployment verification @deployment', () => {
  test('serves the app shell over a valid certificate', async ({ page }) => {
    const response = await page.goto('/')

    expect(response, 'no response for /').not.toBeNull()
    if (!response) {
      throw new Error('no response for /')
    }
    expect(response.status(), 'home page did not return 2xx').toBeLessThan(300)
    await expect(page).toHaveTitle(/Meo Mai Moi/i)
    await expect(page.locator('#root')).toBeVisible()
  })

  test('redirects old docs bookmarks directly to GitHub without forwarding queries', async ({
    request,
  }) => {
    const repo = 'https://github.com/troioi-vn/meo-mai-moi'
    for (const path of ['/docs', '/docs/', '/docs/unknown.html?next=https://example.com']) {
      const response = await request.get(path, { maxRedirects: 0 })
      expect(response.status()).toBe(301)
      expect(response.headers().location).toBe(`${repo}/tree/main/docs`)
    }

    for (const guide of [
      'api-integration',
      'pet-relationship-system',
      'placement-request-lifecycle',
    ]) {
      const response = await request.get(`/docs/${guide}.html?source=blog`, { maxRedirects: 0 })
      expect(response.status()).toBe(301)
      expect(response.headers().location).toBe(`${repo}/blob/main/docs/${guide}.md`)
    }
  })

  test('a returning visitor reaches the server for retired docs paths', async ({ page }) => {
    await page.goto('/')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    // Exercise a navigation without following a redirect off site.
    const response = await page.goto('/docs/sitemap.xml')
    expect(response?.status()).toBe(410)
  })

  test('reports a version', async ({ request }) => {
    const response = await request.get('/api/version')
    expect(response.ok(), `/api/version returned ${response.status()}`).toBe(true)

    const body: unknown = await response.json()
    const version =
      typeof body === 'object' &&
      body !== null &&
      'data' in body &&
      typeof body.data === 'object' &&
      body.data !== null &&
      'version' in body.data
        ? body.data.version
        : undefined

    expect(version, `unexpected shape: ${JSON.stringify(body)}`).toBeTruthy()

    // Surfaced in the report so a human can see what was live for this run.
    test.info().annotations.push({ type: 'app-version', description: String(version) })
  })

  test('does not let the browser cache the installed app shell', async ({ request }) => {
    // /build/index.html is the manifest start_url, so an installed client asks
    // for it on every launch. It names the content-hashed chunks of one build,
    // and the next deploy deletes those chunks. Serve it with a lifetime and a
    // returning client boots a shell whose lazy routes 404 until the cache
    // expires - the "a new version is available" screen with no way past it.
    const response = await request.get('/build/index.html')
    expect(response.ok(), `app shell returned ${response.status()}`).toBe(true)

    const cacheControl = response.headers()['cache-control'] ?? ''
    expect(cacheControl, `app shell is cacheable: "${cacheControl}"`).toMatch(
      /no-cache|no-store|max-age=0/
    )

    // The counterpart: hashed chunks are safe to keep forever, and the shell is
    // useless without them being cheap.
    const shell = await response.text()
    const asset = /\/build\/assets\/[\w.-]+\.js/.exec(shell)?.[0]
    expect(asset, 'app shell references no hashed asset').toBeTruthy()

    const assetResponse = await request.get(asset ?? '')
    expect(assetResponse.ok(), `${String(asset)} returned ${assetResponse.status()}`).toBe(true)
    expect(assetResponse.headers()['cache-control'] ?? '').toContain('immutable')
  })

  test('serves the manifest an installed Android app checks for updates', async ({ request }) => {
    // Both the offline shell and Laravel entry use the canonical root manifest.
    const shell = await request.get('/build/index.html')
    expect(shell.ok(), `app shell returned ${shell.status()}`).toBe(true)

    const linked = /<link[^>]+rel="manifest"[^>]+href="([^"]+)"/.exec(await shell.text())?.[1]
    expect(linked, 'app shell must use the canonical manifest').toBe('/site.webmanifest')

    const response = await request.get(linked ?? '')
    expect(response.ok(), `${String(linked)} returned ${response.status()}`).toBe(true)

    expect(response.headers()['cache-control']).toContain('no-cache')
    const contentType = response.headers()['content-type'] ?? ''
    expect(contentType, `${String(linked)} served as "${contentType}"`).toContain('manifest')

    const manifest = (await response.json()) as {
      id?: string
      icons?: { src: string; purpose?: string }[]
    }
    expect(manifest.id, 'stable app identity keeps the install from splitting').toBe('/')

    for (const prefix of ['', '/build']) {
      for (const name of ['site', 'site-light', 'site-dark']) {
        const legacy = await request.get(`${prefix}/${name}.webmanifest?v=v1.19.3`)
        expect(legacy.ok()).toBe(true)
        expect(legacy.headers()['cache-control']).toContain('no-cache')
        expect(legacy.headers()['content-type']).toContain('manifest')
        const legacyManifest = (await legacy.json()) as typeof manifest
        expect(legacyManifest.id).toBe(manifest.id)
        expect(legacyManifest.icons).toEqual(manifest.icons)
      }
    }

    // The manifests advertise ordinary launcher icons only, on purpose: see
    // docs/android-twa.md#changing-artwork. Adding a maskable entry back is a
    // second maskability transition for every installed app, so it fails here.
    // frontend/scripts/icons/validate-icons.mjs enforces the same set at build.
    const icons = manifest.icons ?? []
    expect(
      icons.map((icon) => icon.src.split('?')[0]),
      'manifest launcher icons'
    ).toEqual(expect.arrayContaining(['/icon-192.png', '/icon-512.png']))
    expect(
      icons.filter((icon) => icon.purpose?.includes('maskable')),
      'manifest declares a maskable icon'
    ).toEqual([])

    // If an icon 404s the WebAPK cannot be re-minted with new artwork.
    for (const icon of icons) {
      const iconResponse = await request.get(icon.src)
      expect(iconResponse.ok(), `${icon.src} returned ${iconResponse.status()}`).toBe(true)
      expect(iconResponse.headers()['content-type'] ?? '').toContain('image/png')
    }
  })

  test('serves the real PWA manifest', async ({ request }) => {
    // Deliberately the concrete filename from index.html. A wrong path here
    // returns 200 text/html from the SPA fallback, which would make this test
    // pass against a manifest that does not exist.
    const response = await request.get('/site-light.webmanifest')
    expect(response.ok(), `manifest returned ${response.status()}`).toBe(true)

    const contentType = response.headers()['content-type'] ?? ''
    expect(contentType, `manifest served as "${contentType}" — likely the SPA fallback`).toContain(
      'manifest'
    )

    const manifest: unknown = await response.json()
    const name =
      typeof manifest === 'object' && manifest !== null
        ? 'name' in manifest
          ? manifest.name
          : 'short_name' in manifest
            ? manifest.short_name
            : undefined
        : undefined
    expect(name).toBeTruthy()
  })
})
