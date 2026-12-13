import { expect, test } from '@playwright/test'
import { loginToDemo } from './utils/app'

test(
  'the phone bar picks up the page heading after it scrolls away',
  { tag: '@smoke' },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await loginToDemo(page)
    const petLink = page
      .getByTestId(/^pet-card-root-/)
      .first()
      .locator('[data-slot="card-title"]')
      .getByRole('link')
      .first()
    const petName = (await petLink.innerText()).trim()
    await petLink.click()

    const heading = page.getByRole('heading', { name: petName, level: 1, exact: true })
    const title = page.locator('[data-slot="mobile-screen-title"]')
    await expect(heading).toBeInViewport()
    await expect(title).toBeEmpty()
    await expect(page.getByRole('navigation', { name: 'breadcrumb' })).toBeHidden()
    await expect(page.getByRole('contentinfo')).toBeHidden()

    await heading.evaluate((element) => {
      const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      window.scrollBy(0, element.getBoundingClientRect().bottom - headerBottom + 16)
    })
    await expect(title).toHaveText(petName)
    await expect(title).toHaveAttribute('aria-hidden', 'true')
    await expect(heading).toHaveCount(1)

    await page.evaluate(() => {
      window.scrollTo(0, 0)
    })
    await expect(title).toBeEmpty()
  }
)
