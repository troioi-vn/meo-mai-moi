import { test, expect, type Page } from '@playwright/test'
import { gotoApp, login, submitLoginForm } from './utils/app'

// Simulate Telegram at the SDK and API boundaries. No bot credentials or
// permanent links to the shared Playwright accounts are needed.
test.beforeEach(async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', async (route) => {
    await route.fulfill({
      contentType: 'text/javascript',
      body: `window.Telegram = { WebApp: {
      initData: 'signed', ready() {}, expand() {}, openLink(url) { document.title = url }
    }}`,
    })
  })
})

test('a first Mini App visit asks once, opens Google externally and confirms both identities', async ({
  page,
}) => {
  const token = 'x'.repeat(40)
  const destination = '/settings/account?pet=7#methods'
  const actions: string[] = []
  let step = 'choice'
  await page.route('**/api/auth/telegram/miniapp', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      init_data: 'signed',
      redirect_path: destination,
    })
    await route.fulfill({ json: { success: true, data: { onboarding: token } } })
  })
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    const { action } = route.request().postDataJSON() as { action: string }
    actions.push(action)
    if (action === 'existing') step = 'existing'
    if (action === 'confirm') step = 'linked'
    await route.fulfill({
      json: {
        success: true,
        data: {
          step,
          telegram: '@linh #123',
          account: 'Linh · user1@catarchy.space',
          account_id: 1,
          redirect: destination,
        },
      },
    })
  })
  await page.route('**/login', async (route) => {
    await route.continue()
    if (route.request().method() === 'POST') step = 'confirm'
  })
  await gotoApp(page, '/login?redirect=' + encodeURIComponent(destination) + '#tgWebAppData=test')
  await expect(
    page.getByRole('heading', { name: 'Have you used Meo Mai Moi before?' })
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible()
  await page.getByRole('button', { name: 'Use my existing account' }).click()
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveTitle(
    new RegExp('/auth/google/redirect\\?onboarding=' + token + '&redirect=')
  )
  await submitLoginForm(page, 'user1@catarchy.space', 'password')
  await expect(page.getByText('@linh #123')).toBeVisible()
  await expect(page.getByText('Linh · user1@catarchy.space')).toBeVisible()
  expect(actions).not.toContain('confirm')
  await page.getByRole('button', { name: 'Connect Telegram', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === destination)
  expect(actions.filter((action) => action === 'existing')).toHaveLength(1)
  expect(actions).not.toContain('create')
})

test('a bot choice cannot enter ordinary Google registration while Telegram proof is pending', async ({
  page,
}) => {
  const choice = 'b'.repeat(40)
  const token = 't'.repeat(40)
  let release!: () => void
  const proof = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/telegram/miniapp', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ bot_choice: choice })
    await proof
    await route.fulfill({ json: { success: true, data: { onboarding: token } } })
  })
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    await route.fulfill({ json: { success: true, data: { step: 'existing' } } })
  })
  const pending = page.waitForRequest('**/api/auth/telegram/miniapp')
  await page.goto('/login?telegram_choice=' + choice + '#tgWebAppData=test')
  await pending
  await expect(page.getByTestId('google-login-button')).toHaveCount(0)
  release()
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveTitle(new RegExp('/auth/google/redirect\\?onboarding=' + token))
})

test('a bot choice in a signed-in Mini App shows both identities before continuing', async ({
  page,
}) => {
  await login(page, 'user1@catarchy.space', 'password')
  const choice = 'c'.repeat(40)
  const destination = '/settings/account?via=bot#methods'
  const token = 's'.repeat(40)
  await page.route('**/api/auth/telegram/miniapp', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      bot_choice: choice,
      init_data: 'signed',
    })
    await route.fulfill({ json: { success: true, data: { onboarding: token } } })
  })
  const actions: string[] = []
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    const { action } = route.request().postDataJSON() as { action: string }
    actions.push(action)
    await route.fulfill({
      json: {
        success: true,
        data: {
          step: action === 'confirm' ? 'linked' : 'confirm',
          telegram: '@linh #713',
          account: 'Linh · user1@catarchy.space',
          account_id: 1,
          redirect: destination,
        },
      },
    })
  })
  await page.goto(
    '/login?telegram_choice=' +
      choice +
      '&redirect=' +
      encodeURIComponent(destination) +
      '#tgWebAppData=test'
  )
  await expect(page.getByText('@linh #713')).toBeVisible()
  await expect(page.getByText('Linh · user1@catarchy.space')).toBeVisible()
  expect(actions).toEqual(['status'])
  await page.getByRole('button', { name: 'Connect Telegram', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === destination)
  expect(actions).toEqual(['status', 'confirm'])
})

async function expectTelegramRestart(page: Page, path: string) {
  const retry = page.getByRole('button', { name: 'Try Telegram again' })
  await expect(retry).toBeVisible()
  await expect(page.getByTestId('google-login-button')).toHaveCount(0)
  await expect(page.getByText('Create account', { exact: true })).toHaveCount(0)
  await page.route('**/api/auth/telegram/handshake', async (route) => {
    await route.fulfill({
      json: {
        success: true,
        data: {
          nonce: 'new',
          expires_in: 300,
          deep_link: 'about:blank',
        },
      },
    })
  })
  const request = page.waitForRequest('**/api/auth/telegram/handshake')
  await retry.click()
  expect((await request).postDataJSON()).toMatchObject({ redirect_path: path })
}

test('expired Google handoff restarts Telegram without offering registration', async ({ page }) => {
  const path = '/requests/72?via=telegram#details'
  await page.goto(
    '/auth/google/redirect?onboarding=' + 'e'.repeat(40) + '&redirect=' + encodeURIComponent(path)
  )
  await expect(page.getByText(/That Telegram link expired/)).toBeVisible()
  await expectTelegramRestart(page, path)
})

test('returning after the browser handoff expired offers a fresh Telegram request', async ({
  page,
}) => {
  const path = '/pets/41#photos'
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    const { action } = route.request().postDataJSON() as { action: string }
    if (action === 'resume') {
      await route.fulfill({
        status: 409,
        json: {
          success: false,
          data: null,
          message: 'This request expired or was cancelled. Please start again.',
        },
      })
    } else {
      await route.fulfill({ json: { success: true, data: { step: 'existing', redirect: path } } })
    }
  })
  await page.goto(
    '/login?onboarding=' +
      'r'.repeat(40) +
      '&redirect=' +
      encodeURIComponent(path) +
      '#tgWebAppData=test'
  )
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('expired')
  await expectTelegramRestart(page, path)
})

for (const entry of ['/login', '/register']) {
  test(
    entry + ' opens Telegram in this tab and retries through the bot after cancellation',
    async ({ page }) => {
      const path = '/invite/abc?via=telegram#join'
      await page.route('**/api/settings/public', async (route) => {
        await route.fulfill({
          json: {
            success: true,
            data: { telegram_bot_username: 'test_bot', telegram_oidc_enabled: true },
          },
        })
      })
      await page.route('**/auth/telegram/redirect?*', async (route) => {
        const url = new URL(route.request().url())
        expect(url.searchParams.get('redirect')).toBe(path)
        await route.fulfill({
          status: 302,
          headers: { location: '/login?telegram_restart=bot&redirect=' + encodeURIComponent(path) },
        })
      })
      const settings = page.waitForResponse('**/api/settings/public')
      await gotoApp(page, entry + '?redirect=' + encodeURIComponent(path))
      await settings
      await page.getByRole('button', { name: 'Continue with Telegram' }).click()
      await expect(page.getByRole('alert')).toContainText('through the Telegram bot')
      await expectTelegramRestart(page, path)
    }
  )
}

test('Account returns from Telegram to confirmation in the original tab', async ({ page }) => {
  await login(page, 'user1@catarchy.space', 'password')
  let returned = false
  await page.route('**/api/sign-in/methods', async (route) => {
    const response = await route.fetch()
    const { data } = (await response.json()) as { data: Record<string, unknown> }
    await route.fulfill({
      json: {
        success: true,
        data: {
          ...data,
          telegram: null,
          request: returned
            ? {
                provider: 'telegram',
                action: 'connect',
                identity: '@linh',
                confirmation: 'test-proof',
                error: null,
              }
            : null,
        },
      },
    })
  })
  await page.route('**/api/sign-in/request', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      provider: 'telegram',
      action: 'connect',
      browser: true,
    })
    await route.fulfill({
      json: { success: true, data: { url: '/auth/simulated-telegram', oidc: true } },
    })
  })
  await page.route('**/auth/simulated-telegram', async (route) => {
    returned = true
    await route.fulfill({ status: 302, headers: { location: '/settings/account' } })
  })
  await gotoApp(page, '/settings/account')
  await page.getByRole('button', { name: 'Connect Telegram' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Telegram · @linh')
  await expect(dialog).toContainText('user1@catarchy.space')
  await expect(dialog.getByRole('button', { name: 'Confirm connection' })).toBeVisible()
})

test('conflicting Telegram sign-in can return to email or Google without a pending link', async ({
  page,
}) => {
  const path = '/settings/account?pet=7#methods'
  await gotoApp(page, '/login?telegram_restart=conflict&redirect=' + encodeURIComponent(path))
  await expect(page.getByRole('alert')).toContainText('Pets stay with their original account')
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page).toHaveURL(
    (url) => url.pathname === '/login' && url.search === '?redirect=' + encodeURIComponent(path)
  )
  await expect(page.getByTestId('google-login-button')).toHaveAttribute(
    'href',
    '/auth/google/redirect?redirect=' + encodeURIComponent(path)
  )
  const request = page.waitForRequest(
    (req) => req.method() === 'POST' && new URL(req.url()).pathname === '/login'
  )
  await submitLoginForm(page, 'user1@catarchy.space', 'password')
  expect((await request).postDataJSON()).not.toHaveProperty('onboarding')
  await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === path)
})

test('an expired existing-account handoff only offers a fresh Telegram request', async ({
  page,
}) => {
  await gotoApp(page, '/login?telegram_restart=expired&redirect=%2Fpets')
  await expect(page.getByRole('button', { name: 'Try Telegram again' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveCount(0)
  await expect(page.getByTestId('google-login-button')).toHaveCount(0)
})

test('a guest can leave a creation conflict for ordinary sign-in', async ({ page }) => {
  const path = '/pets/41?via=telegram#photos'
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    const { action } = route.request().postDataJSON() as { action: string }
    if (action === 'status') {
      await route.fulfill({ json: { success: true, data: { step: 'choice', redirect: path } } })
    } else {
      expect(action).toBe('create')
      await route.fulfill({
        status: 409,
        json: { success: false, data: { reason: 'conflict' }, message: 'Identity unavailable' },
      })
    }
  })
  await gotoApp(page, '/login?onboarding=' + 'g'.repeat(40))
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page.getByTestId('google-login-button')).toHaveAttribute(
    'href',
    '/auth/google/redirect?redirect=' + encodeURIComponent(path)
  )
})

for (const exit of ['continue', 'switch']) {
  test('after an onboarding conflict the signed-in visitor can ' + exit, async ({ page }) => {
    const path = '/settings/account?via=telegram#methods'
    let signedIn = false
    await page.route('**/login', async (route) => {
      if (route.request().method() === 'POST') signedIn = true
      await route.continue()
    })
    await page.route('**/api/auth/telegram/onboarding', async (route) => {
      expect(route.request().postDataJSON()).toMatchObject({ action: 'status' })
      if (!signedIn) {
        await route.fulfill({ json: { success: true, data: { step: 'existing' } } })
      } else {
        await route.fulfill({
          status: 409,
          json: {
            success: false,
            data: { reason: 'conflict', redirect: path },
            message: 'Identity unavailable',
          },
        })
      }
    })
    await gotoApp(page, '/login?onboarding=' + 'p'.repeat(40))
    await submitLoginForm(page, 'user1@catarchy.space', 'password')
    await expect(page.getByRole('alert')).toContainText('Identity unavailable')
    const keep = page.getByRole('button', { name: 'Continue without connecting Telegram' })
    const change = page.getByRole('button', { name: 'Use another account' })
    if (exit === 'continue') {
      await keep.click()
      await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === path)
      await expect(page.getByRole('button', { name: 'Connect Telegram' })).toBeVisible()
    } else {
      await page.route('**/logout', (route) => route.fulfill({ status: 503 }), { times: 1 })
      await change.click()
      await expect(page.getByText('Unable to sign out. Please try again.')).toBeVisible()
      await expect(keep).toBeEnabled()
      await expect(page.getByTestId('google-login-button')).toHaveCount(0)
      await change.click()
      await expect(page.getByTestId('google-login-button')).toHaveAttribute(
        'href',
        '/auth/google/redirect?redirect=' + encodeURIComponent(path)
      )
      await expect(page).toHaveURL(
        (url) => url.pathname === '/login' && url.search === '?redirect=' + encodeURIComponent(path)
      )
    }
  })
}

test('an invalid onboarding token cannot exit into ordinary sign-in', async ({ page }) => {
  await page.route('**/api/auth/telegram/onboarding', async (route) => {
    await route.fulfill({
      status: 409,
      json: { success: false, data: { reason: 'invalid_token' }, message: 'Identity unavailable' },
    })
  })
  await gotoApp(page, '/login?onboarding=' + 'i'.repeat(40))
  await expect(page.getByRole('button', { name: 'Try Telegram again' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to sign in' })).toHaveCount(0)
  await expect(page.getByTestId('google-login-button')).toHaveCount(0)
})
