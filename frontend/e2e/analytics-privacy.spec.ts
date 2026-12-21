import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

for (const shell of ['/', '/build/index.html']) {
  test(
    `same-origin collection hides the listing URL in ${shell}`,
    { tag: '@smoke' },
    async ({ page, request }) => {
      const response = await request.get(shell)
      expect(response.ok()).toBe(true)

      // Load each shell at a sensitive URL without contacting a real tracker or
      // sending the synthetic listing address to the server.
      await page.route('**/*', async (route) => {
        if (route.request().isNavigationRequest()) {
          await route.fulfill({ response })
        } else if (new URL(route.request().url()).pathname === '/analytics/api/send') {
          await route.fulfill({ status: 204 })
        } else {
          await route.abort()
        }
      })
      await page.goto('/requests/809?private=secret')

      // The browser adds Referer independently of the tracker's sanitized JSON.
      const collection = page.waitForRequest('**/analytics/api/send')
      await page.evaluate(async () => {
        await fetch('/analytics/api/send', { method: 'POST', body: '{}' })
      })
      const referrer = await (await collection).headerValue('referer')
      expect([null, new URL(page.url()).origin + '/']).toContain(referrer)
    }
  )
}
