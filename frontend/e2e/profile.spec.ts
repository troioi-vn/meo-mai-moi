import { test, expect, type Page } from '@playwright/test'
import { gotoApp, login, submitLoginForm } from './utils/app'
import { MailHogClient } from './utils/mailhog'
import { createSquarePngBuffer } from './utils/pets'

const TEST_USER = {
  email: 'user1@catarchy.space',
  password: 'password',
}

const TELEGRAM_PLACEHOLDER_USER = {
  email: 'telegram_5612904335@telegram.meo-mai-moi.local',
  password: 'password',
}

async function openAccountSettings(page: Page) {
  await gotoApp(page, '/settings/account')
  await expect(page).toHaveURL(/\/settings\/account/)
  await expect(page.getByRole('button', { name: 'Edit name', exact: true })).toBeVisible({
    timeout: 10000,
  })
  await expect(page.getByRole('heading', { name: 'Email and password', level: 4 })).toBeVisible({
    timeout: 10000,
  })
}

// A 1x1 pixel never yields a crop area, which leaves the cropper's Apply
// button disabled forever.
const testAvatar = createSquarePngBuffer()

async function uploadAvatar(page: Page, name = 'test-avatar.png') {
  const uploadResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && response.url().includes('/api/users/me/avatar')
  )

  await page.getByRole('button', { name: /upload/i }).click()
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: 'image/png',
    buffer: testAvatar,
  })

  // Choosing a file opens the cropper; nothing is sent until it is applied.
  const cropper = page.getByRole('dialog', { name: 'Adjust photo' })
  await expect(cropper).toBeVisible({ timeout: 10000 })
  const applyCrop = cropper.getByRole('button', { name: 'Apply', exact: true })
  await expect(applyCrop).toBeEnabled({ timeout: 15000 })
  await applyCrop.click()

  expect((await uploadResponse).ok()).toBeTruthy()
  await expect(page.getByRole('button', { name: /remove/i })).toBeVisible({ timeout: 15000 })

  // A finished upload keeps re-rendering for a moment afterwards, and one of
  // those renders unmounts an open cropper — so a second upload started
  // immediately loses its crop dialog and never sends. Same tail as the pet
  // photo uploads; no UI or network signal marks its end.
  await page.waitForTimeout(3000)
}

test.describe('Profile Settings', () => {
  test.describe.configure({ mode: 'serial' })

  test('allows editing the account name and keeps it after reload', async ({ page }) => {
    await login(page, TEST_USER.email, TEST_USER.password)
    await openAccountSettings(page)

    const updatedName = `Support Cat ${String(Date.now())}`

    await page.getByRole('button', { name: 'Edit name', exact: true }).click()

    const nameInput = page.getByRole('textbox').first()
    await expect(nameInput).toHaveValue(/Support/i)
    await nameInput.fill(updatedName)

    const updateProfileResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && response.url().endsWith('/api/users/me')
    )
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    expect((await updateProfileResponse).ok()).toBeTruthy()

    await expect(nameInput).toHaveCount(0)
    await expect(page.getByText(updatedName, { exact: true })).toBeVisible({ timeout: 10000 })

    await page.reload({ waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('button', { name: 'Edit name', exact: true })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText(updatedName, { exact: true })).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: 'Edit name', exact: true })).toBeVisible()
  })

  test('allows setting a real email for a Telegram placeholder account and verifying it', async ({
    page,
    browser,
  }) => {
    const mailhog = new MailHogClient()
    await mailhog.clearMessages()

    await login(page, TELEGRAM_PLACEHOLDER_USER.email, TELEGRAM_PLACEHOLDER_USER.password)
    await openAccountSettings(page)

    const nextEmail = `telegram-real-${String(Date.now())}@example.com`

    const accountBefore = (await (
      await page.request.get('/api/users/me', { headers: { Origin: new URL(page.url()).origin } })
    ).json()) as {
      data: { id: number }
    }
    await expect(page.getByText(TELEGRAM_PLACEHOLDER_USER.email)).toHaveCount(0)
    await page.getByRole('button', { name: 'Add email' }).click()
    await page.getByRole('textbox', { name: 'Contact email' }).fill(nextEmail)
    await page.getByRole('button', { name: 'Send link' }).click()
    await expect(page.getByText('Check ' + nextEmail)).toBeVisible()
    await expect(page.getByText('Please verify your new email.')).toHaveCount(0)
    await gotoApp(page, '/')
    await expect(page.getByRole('button', { name: 'Add your first pet' })).toBeVisible()
    const email = await mailhog.waitForEmail(nextEmail, { timeout: 15000, subject: 'Verify' })
    const url = mailhog.extractVerificationUrl(email)
    if (!url) throw new Error('No setup link')
    // Email apps open links outside the Telegram WebView, with no shared cookies.
    const recipient = await browser.newPage()
    try {
      await recipient.goto(url, { waitUntil: 'domcontentloaded' })
      const password = 'SecureOwnerPassword42'
      await recipient.getByLabel('New password', { exact: true }).fill(password)
      await recipient.getByLabel('Confirm new password', { exact: true }).fill(password)
      await recipient.getByRole('button', { name: 'Set password', exact: true }).click()
      await expect(recipient.getByRole('heading', { name: 'Email verified' })).toBeVisible()
      await recipient.getByRole('link', { name: 'Go to sign in' }).click()
      await submitLoginForm(recipient, nextEmail, password)
      await expect(recipient).toHaveURL(/^https?:\/\/[^/]+\/$/)
      await openAccountSettings(recipient)
      await expect(recipient.getByText(nextEmail, { exact: true })).toBeVisible()
      const accountAfter = (await (
        await recipient.request.get('/api/users/me', {
          headers: { Origin: new URL(recipient.url()).origin },
        })
      ).json()) as { data: { id: number } }
      expect(accountAfter.data.id).toBe(accountBefore.data.id)
    } finally {
      await recipient.close()
    }
  })

  test.describe('Avatar', () => {
    test.beforeEach(async ({ page }) => {
      await login(page, TEST_USER.email, TEST_USER.password)
      await openAccountSettings(page)
    })

    test('uploads a new avatar', async ({ page }) => {
      await uploadAvatar(page)
    })

    test('rejects invalid avatar files', async ({ page }) => {
      await page.getByRole('button', { name: /upload/i }).click()
      await page.locator('input[type="file"]').setInputFiles({
        name: 'test.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('This is not an image'),
      })

      await expect(page.getByText(/please (select|choose) an image file/i)).toBeVisible()
    })

    test('rejects avatars larger than the upload limit', async ({ page }) => {
      await page.getByRole('button', { name: /upload/i }).click()
      await page.locator('input[type="file"]').setInputFiles({
        name: 'large-image.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.alloc(11 * 1024 * 1024, 'a'),
      })

      await expect(page.getByText(/file is too large/i)).toBeVisible()
    })

    test('replaces an existing avatar', async ({ page }) => {
      await uploadAvatar(page, 'first-avatar.png')
      await uploadAvatar(page, 'replacement-avatar.png')
    })

    test('removes an existing avatar', async ({ page }) => {
      if ((await page.getByRole('button', { name: /remove/i }).count()) === 0) {
        await uploadAvatar(page)
      }

      await page.getByRole('button', { name: /remove/i }).click()
      await expect(page.getByRole('button', { name: /remove/i })).toHaveCount(0)
    })
  })

  test.describe('Password', () => {
    test.beforeEach(async ({ page }) => {
      await login(page, TEST_USER.email, TEST_USER.password)
      await openAccountSettings(page)
    })

    test('opens the change-password dialog', async ({ page }) => {
      await page.getByRole('button', { name: 'Manage', exact: true }).first().click()
      await page.getByRole('button', { name: /change password/i }).click()

      const dialog = page.getByRole('dialog', { name: /change password/i })
      await expect(dialog).toBeVisible()
      await expect(dialog.getByLabel(/current password/i)).toBeVisible()
      await expect(dialog.getByLabel('New password', { exact: true })).toBeVisible()
      await expect(dialog.getByLabel('Confirm new password', { exact: true })).toBeVisible()
    })

    test('shows validation errors for an invalid password change', async ({ page }) => {
      await page.getByRole('button', { name: 'Manage', exact: true }).first().click()
      await page.getByRole('button', { name: /change password/i }).click()
      const dialog = page.getByRole('dialog', { name: /change password/i })

      await dialog.getByRole('button', { name: /change password/i }).click()

      await expect(dialog.getByText('This field is required')).toHaveCount(2)
      await expect(dialog.getByText(/password must be at least 10 characters/i)).toBeVisible()
    })

    test('cancels a password change with Escape', async ({ page }) => {
      await page.getByRole('button', { name: 'Manage', exact: true }).first().click()
      await page.getByRole('button', { name: /change password/i }).click()
      await expect(page.getByRole('dialog')).toBeVisible()

      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: /change password/i })).not.toBeVisible()
    })
  })
})
