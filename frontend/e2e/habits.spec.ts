import { test, expect, type Locator, type Page } from '@playwright/test'
import { gotoApp, login } from './utils/app'
import { createPetViaApiAndOpenProfile } from './utils/pets'

const TEST_USER = {
  email: 'user1@catarchy.space',
  password: 'password',
}

function habitDialog(page: Page): Locator {
  return page.getByRole('dialog').last()
}

test.describe('Habits', () => {
  test.describe.configure({ mode: 'serial' })

  test('allows creating, tracking, editing, archiving, restoring, and deleting a habit', async ({
    page,
  }) => {
    await login(page, TEST_USER.email, TEST_USER.password)

    const timestamp = Date.now()
    const petName = `Habit Pet ${String(timestamp)}`
    const habitName = `Daily Play ${String(timestamp)}`
    const updatedHabitName = `${habitName} Updated`

    await createPetViaApiAndOpenProfile(page, petName)
    await gotoApp(page, '/habits')
    await expect(
      page.getByRole('heading', { name: /^(Habits|No habits yet)$/, level: 1 })
    ).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Add habit', exact: true }).click()

    const createDialog = habitDialog(page)
    await expect(createDialog.getByText('Create habit', { exact: true })).toBeVisible()
    await createDialog.getByLabel('Habit name').fill(habitName)
    await createDialog.getByRole('button', { name: 'Continue', exact: true }).click()
    await createDialog.getByText(petName, { exact: true }).click()

    // Let the first POST commit, then drop its response before the browser sees it.
    let releaseResponse!: () => void
    const pending = new Promise<void>((resolve) => {
      releaseResponse = resolve
    })
    const attempts: { key: string | undefined; body: string | null; id: number }[] = []
    await page.route('**/api/habits', async (route) => {
      const request = route.request()
      if (request.method() !== 'POST') return route.continue()
      const response = await route.fetch()
      const result = (await response.json()) as { data: { id: number } }
      attempts.push({
        key: request.headers()['idempotency-key'],
        body: request.postData(),
        id: result.data.id,
      })
      if (attempts.length === 1) {
        await pending
        return route.abort()
      }
      await route.fulfill({ response })
    })
    await createDialog.getByRole('button', { name: 'Create habit', exact: true }).click()
    try {
      await expect(createDialog.getByRole('button', { name: 'Back', exact: true })).toBeDisabled()
    } finally {
      releaseResponse()
    }
    await expect(createDialog.getByRole('alert')).toBeVisible()
    const createHabitResponse = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().endsWith('/api/habits')
    )
    await createDialog.getByRole('button', { name: 'Try again', exact: true }).click()
    expect((await createHabitResponse).ok()).toBeTruthy()
    expect(attempts).toHaveLength(2)
    expect(attempts[0]?.key).toBeTruthy()
    expect(attempts[1]).toEqual(attempts[0])
    await page.unroute('**/api/habits')

    // Creating a habit now lands on its detail page; the list link it used to
    // click is only the disabled breadcrumb by the time this runs.
    await expect(page).toHaveURL(/\/habits\/\d+$/, { timeout: 10000 })
    await expect(page.getByRole('heading', { name: habitName, level: 1 })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Log today', exact: true }).click()

    const dayDialog = habitDialog(page)
    const daySwitch = dayDialog.getByRole('switch').first()
    await expect(daySwitch).toBeVisible({ timeout: 10000 })
    await daySwitch.click()

    const saveDayResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        /\/api\/habits\/\d+\/entries\//.test(response.url())
    )
    await dayDialog.getByRole('button', { name: 'Save day', exact: true }).click()
    expect((await saveDayResponse).ok()).toBeTruthy()

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: habitName, level: 1 })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Log today', exact: true }).click()
    const reloadedDayDialog = habitDialog(page)
    await expect(reloadedDayDialog.getByRole('switch').first()).toHaveAttribute(
      'aria-checked',
      'true'
    )
    await reloadedDayDialog.press('Escape')
    await expect(reloadedDayDialog).toBeHidden({ timeout: 10000 })

    const habitUrl = page.url()
    const editButton = page.getByRole('button', { name: 'Edit', exact: true })
    await editButton.click()
    const editDialog = habitDialog(page)
    const nameInput = editDialog.getByLabel('Habit name')
    await nameInput.fill(updatedHabitName)

    const discard = page.getByRole('alertdialog', { name: 'Discard changes?' })
    await page.evaluate(() => {
      window.history.back()
    })
    await discard.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page).toHaveURL(`${habitUrl}/edit`)
    await expect(nameInput).toHaveValue(updatedHabitName)

    await page.evaluate(() => {
      window.history.back()
    })
    await discard.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await expect(page).toHaveURL(habitUrl)
    await expect(page.getByRole('heading', { name: habitName, level: 1 })).toBeVisible()

    await editButton.click()
    await nameInput.fill(updatedHabitName)

    const updateHabitResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && /\/api\/habits\/\d+$/.test(response.url())
    )
    await editDialog.getByRole('button', { name: 'Save changes', exact: true }).click()
    expect((await updateHabitResponse).ok()).toBeTruthy()

    await expect(page.getByRole('heading', { name: updatedHabitName, level: 1 })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const archiveDialog = habitDialog(page)
    const archiveHabitResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/habits\/\d+\/archive$/.test(response.url())
    )
    await archiveDialog.getByRole('button', { name: 'Archive', exact: true }).click()
    expect((await archiveHabitResponse).ok()).toBeTruthy()

    // The archived state is a badge next to the title now, not a sentence.
    await expect(page.getByText('Archived', { exact: true })).toBeVisible({
      timeout: 10000,
    })

    await gotoApp(page, '/habits')
    await expect(page.getByRole('heading', { name: 'Habits', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Archived habits', level: 2 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add habit', exact: true })).toHaveCount(1)
    await page.getByRole('link', { name: new RegExp(updatedHabitName) }).click()

    const restoreHabitResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/habits\/\d+\/restore$/.test(response.url())
    )
    await page.getByRole('button', { name: 'Restore', exact: true }).click()
    expect((await restoreHabitResponse).ok()).toBeTruthy()
    await expect(page.getByText('Archived', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const deleteDialogLauncher = habitDialog(page)
    await deleteDialogLauncher.getByRole('button', { name: 'Delete', exact: true }).click()

    // Delete confirmation is an alertdialog, which getByRole('dialog') misses.
    const confirmDeleteDialog = page.getByRole('alertdialog')
    await expect(
      confirmDeleteDialog.getByRole('heading', { name: 'Delete habit?', exact: true })
    ).toBeVisible({ timeout: 10000 })
    const deleteHabitResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'DELETE' && /\/api\/habits\/\d+$/.test(response.url())
    )
    await confirmDeleteDialog.getByRole('button', { name: 'Delete', exact: true }).click()
    expect((await deleteHabitResponse).ok()).toBeTruthy()

    await expect(page).toHaveURL(/\/habits$/, { timeout: 10000 })
    await expect(page.getByRole('link', { name: updatedHabitName, exact: true })).toHaveCount(0)
  })
})
