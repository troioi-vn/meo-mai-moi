import { expect, test } from '@playwright/test'
import { login } from './utils/app'

const DEMO_USER = {
  email: 'demo@catarchy.space',
  password: 'password',
}

test.describe('Finances', () => {
  test('opens the seeded workspace and creates an expense', async ({ page }) => {
    await login(page, DEMO_USER.email, DEMO_USER.password)
    await page.locator('a[href="/finance"]:visible').first().click()

    // The page is titled by the ledger, not by the section: the h1 was a generic
    // "Finances" before the workspace header landed.
    await expect(page.getByRole('heading', { name: 'Catarchy Rescue', level: 1 })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('tab', { name: 'Transactions', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/\d+\/transactions$/, { timeout: 10000 })
    await expect(page.getByText('Wellness visit and medicine', { exact: true })).toBeVisible()

    // One "Add transaction" button became a pair of typed quick actions.
    await page.getByRole('button', { name: 'Add expense', exact: true }).click()
    const dialog = page.getByRole('dialog').last()
    const description = `E2E care expense ${String(Date.now())}`
    await dialog.locator('input[inputmode="decimal"]').fill('125000')
    await dialog.getByRole('button', { name: /More details/ }).click()
    await dialog.locator('textarea').fill(description)

    const save = dialog.getByRole('button', { name: 'Save', exact: true })
    await page.context().setOffline(true)
    await expect(dialog.getByRole('status')).toHaveText('Connection lost')
    await expect(save).toBeDisabled()
    await expect(dialog.locator('textarea')).toHaveValue(description)
    await page.context().setOffline(false)
    await expect(save).toBeEnabled()

    const createResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/ledgers\/\d+\/transactions$/.test(response.url())
    )
    await save.click()
    expect((await createResponse).ok()).toBeTruthy()

    await expect(page.getByText(description, { exact: true })).toBeVisible({ timeout: 10000 })

    const transactionsUrl = page.url()
    await page.getByRole('button', { name: 'Add expense', exact: true }).click()
    await dialog.locator('input[inputmode="decimal"]').fill('25000')
    const discard = page.getByRole('alertdialog', { name: 'Discard changes?' })
    await page.evaluate(() => {
      window.history.back()
    })
    await discard.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page).toHaveURL(transactionsUrl)
    await expect(dialog.locator('input[inputmode="decimal"]')).toHaveValue('25000')
    await page.evaluate(() => {
      window.history.back()
    })
    await discard.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/?$/)
  })
})
