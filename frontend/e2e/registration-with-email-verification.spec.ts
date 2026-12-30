import { test, expect, type Page } from '@playwright/test'
import { MailHogClient } from './utils/mailhog'
import { gotoApp, login, submitLoginForm } from './utils/app'

test.describe('Account creation with email verification', () => {
  let mailhog: MailHogClient

  test.beforeEach(async () => {
    mailhog = new MailHogClient()
    // Clear any existing emails before each test
    await mailhog.clearMessages()
  })

  test('registers a new user, receives verification email, and enters the app', async ({
    page,
  }) => {
    const timestamp = Date.now()
    const user = {
      name: `E2E User ${String(timestamp)}`,
      email: `e2e-registration-${String(timestamp)}@example.com`,
      password: `V3rify!${String(timestamp)}Aa`,
    }

    await gotoApp(page, '/register')
    await expect(page.getByRole('heading', { name: 'Create account', exact: true })).toBeVisible()

    await page.getByLabel('Name').fill(user.name)
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill(user.password)
    await page.getByLabel('Confirm password', { exact: true }).fill(user.password)
    await page.locator('form').getByRole('button', { name: 'Create account', exact: true }).click()

    await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible({
      timeout: 15000,
    })
    await expect(page.getByText(user.email, { exact: true }).first()).toBeVisible()

    const email = await mailhog.waitForEmail(user.email, {
      timeout: 30000,
      subject: 'Verify',
    })
    const verificationUrl = mailhog.extractVerificationUrl(email)

    if (!verificationUrl) {
      throw new Error(`Could not extract verification URL from email ${email.ID}`)
    }

    await page.goto(verificationUrl, { waitUntil: 'domcontentloaded' })

    // Verification via the backend web route creates the SPA session and returns to home.
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/?(?:\?.*)?$/, { timeout: 10000 })
    await expect(page.locator('[data-slot="dropdown-menu-trigger"]').first()).toBeVisible({
      timeout: 10000,
    })
  })

  test('an unverified user can change their password and delete their account', async ({
    page,
  }) => {
    const email = `unverified-${String(Date.now())}@example.org`
    const password = 'UnverifiedPassword42'
    const next = 'ChangedPassword43'
    const methodRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/sign-in/')) methodRequests.push(request.url())
    })

    await gotoApp(page, '/register')
    await page.getByLabel('Name').fill('Pending verification')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Confirm password', { exact: true }).fill(password)
    await page.locator('form').getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible()

    await gotoApp(page, '/settings/account')
    await page.getByRole('button', { name: 'Change password' }).click()
    await page.getByLabel('Current password', { exact: true }).fill(password)
    await page.getByLabel('New password', { exact: true }).fill(next)
    await page.getByLabel('Confirm new password', { exact: true }).fill(next)
    await page.getByRole('dialog').getByRole('button', { name: 'Change password' }).click()
    await expect(page).toHaveURL(/\/login/)
    await submitLoginForm(page, email, next)
    await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible()

    await gotoApp(page, '/settings/account')
    await page.getByRole('button', { name: 'Delete account', exact: true }).click()
    await page.getByLabel('Your password').fill(next)
    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === 'DELETE' && response.url().endsWith('/api/users/me')
    )
    await page.getByRole('button', { name: 'Delete my account' }).click()
    expect((await deleted).ok()).toBeTruthy()
    await expect(page).toHaveURL(/\/login/)
    expect(methodRequests).toEqual([])
  })

  test('email verification page loads when accessed directly', async ({ page }) => {
    // Test accessing email verification page directly
    await gotoApp(page, '/email/verify')

    // Without params, current UI renders an explicit verification error state.
    await expect(page.getByRole('heading', { name: /verification failed|verify/i })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to sign in', exact: true })).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Create another account', exact: true })
    ).toBeVisible()
  })

  test('handles invalid verification link', async ({ page }) => {
    // Try to visit an invalid verification URL
    await page.goto('/email/verify/999/invalid-signature?expires=9999999999&signature=invalid')

    // Should show error or redirect to verification page
    await expect(
      page.getByText(/invalid|expired|error/i).or(page.getByRole('heading', { name: /verify/i }))
    ).toBeVisible({ timeout: 5000 })
  })
})

test('switching sign-in forms and opening the verification email keep the full destination', async ({
  page,
}) => {
  const path = '/settings/account?via=invite&pet=42#methods'
  const redirect = encodeURIComponent(path)
  const email = 'destination-' + String(Date.now()) + '@example.com'
  const password = 'M3o!' + String(Date.now()) + 'Paws'
  await gotoApp(page, '/login?redirect=' + redirect)
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Create account' })
  ).toHaveAttribute('href', '/register?redirect=' + redirect)
  await page.getByRole('main').getByRole('link', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
    'href',
    '/auth/google/redirect?redirect=' + redirect
  )
  await page.getByRole('main').getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
    'href',
    '/auth/google/redirect?redirect=' + redirect
  )
  await page.getByRole('main').getByRole('link', { name: 'Create account', exact: true }).click()
  await page.getByLabel('Name').fill('Mail destination')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.locator('form').getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible({
    timeout: 15000,
  })
  const mail = new MailHogClient()
  const link = mail.extractVerificationUrl(await mail.waitForEmail(email))
  if (!link) throw new Error('Missing verification link')
  await page.goto(link)
  await expect(page.getByRole('button', { name: 'Edit name', exact: true })).toBeVisible()
  await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === path)
})

async function registerForVerification(page: Page, path: string) {
  const email = 'verify-' + String(Date.now()) + '@example.com'
  const password = 'M3o!' + String(Date.now()) + 'Paws'
  await gotoApp(page, '/register?redirect=' + encodeURIComponent(path))
  await page.getByLabel('Name').fill('Mail recipient')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByRole('heading', { name: /verify your email/i })).toBeVisible({
    timeout: 15000,
  })
  return email
}

test('verification in another signed-in browser keeps both sessions', async ({ page, browser }) => {
  const path = '/settings/account?pet=42#methods'
  const email = await registerForVerification(page, path)
  const mail = new MailHogClient()
  const link = mail.extractVerificationUrl(await mail.waitForEmail(email))
  if (!link) throw new Error('Missing verification link')
  const other = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await login(other, 'user1@catarchy.space', 'password')
    await other.goto(link)
    await expect(other.getByText(/A different account is signed in here/)).toBeVisible()
    await expect(other.locator('body')).not.toContainText(email)
    await expect(other.locator('body')).not.toContainText('user1@catarchy.space')
    const current = await other.request.get('/api/users/me', {
      headers: { Origin: new URL(other.url()).origin },
    })
    expect(await current.json()).toMatchObject({ data: { email: 'user1@catarchy.space' } })
    await page.reload()
    await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === path)
  } finally {
    await other.close()
  }
})

test('using another email keeps the destination and restarts Telegram for a pending link', async ({
  page,
}) => {
  const path = '/invite/abc?via=mail#accept'
  const change = async () => {
    await page.getByRole('button', { name: 'Use another email' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Use another email' }).click()
  }
  await registerForVerification(page, path)
  await change()
  await expect(page.getByRole('heading', { name: 'Create account', exact: true })).toBeVisible()
  await expect(page).toHaveURL(
    (url) => url.pathname === '/register' && url.searchParams.get('redirect') === path
  )
  await registerForVerification(page, path)
  await gotoApp(
    page,
    '/login?onboarding=' + 't'.repeat(40) + '&redirect=' + encodeURIComponent(path)
  )
  await change()
  await expect(page.getByRole('button', { name: 'Try Telegram again' })).toBeVisible()
  await expect(page.getByTestId('google-login-button')).toHaveCount(0)
  await expect(page).toHaveURL(
    (url) => !url.searchParams.has('onboarding') && url.searchParams.get('redirect') === path
  )
})

test('another email waits for sign-out and keeps verification open for a retry', async ({
  page,
}) => {
  const path = '/invite/abc?via=mail#accept'
  await registerForVerification(page, path)
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/logout',
    async (route) => {
      await gate
      await route.fulfill({ status: 503, json: {} })
    },
    { times: 1 }
  )
  // The closing dialog has a button with the same name until its animation ends.
  const change = page.getByRole('main').getByRole('button', { name: 'Use another email' })
  const confirm = async () => {
    await change.click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Use another email' }).click()
  }
  const request = page.waitForRequest('**/logout')
  await confirm()
  await request
  const form = page.getByRole('heading', { name: 'Create account', exact: true })
  try {
    await expect(change).toBeDisabled()
    await expect(form).toHaveCount(0)
  } finally {
    release()
  }
  await expect(page.getByText('Unable to sign out. Please try again.')).toBeVisible()
  await expect(form).toHaveCount(0)
  await confirm()
  await expect(form).toBeVisible()
  await expect(page).toHaveURL((url) => url.searchParams.get('redirect') === path)
})
