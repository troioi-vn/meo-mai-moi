import { test, expect } from '@playwright/test'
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
