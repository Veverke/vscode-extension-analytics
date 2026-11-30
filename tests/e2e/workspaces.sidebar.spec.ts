import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const multiRegistry = require('../../fixtures/data/extensions-multi.json') as {
  id: string
  displayName: string
}[]
const singleRegistry = require('../../fixtures/data/extensions-single.json') as {
  id: string
  displayName: string
}[]
const chatwizardData = require('../../fixtures/data/Veverke.chatwizard.json') as object[]
const fastGrowerData = require('../../fixtures/data/Veverke.fast-grower.json') as object[]
const slowGrowerData = require('../../fixtures/data/Veverke.slow-grower.json') as object[]

async function stubRegistry(page: Page, registry: object[]) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(registry),
    })
  )
}

async function stubCompanionData(page: Page) {
  const dataById: Record<string, object[]> = {
    'Veverke.chatwizard': chatwizardData,
    'Veverke.fast-grower': fastGrowerData,
    'Veverke.slow-grower': slowGrowerData,
  }
  for (const [id, data] of Object.entries(dataById)) {
    const [namespace, ...rest] = id.split('.')
    await page.route(`**/data/${namespace}/${rest.join('.')}/data.json`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      })
    )
  }
  await page.route('**/data/*/releases.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
  await page.route('**/data/*/monthly.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  )
}

test.describe('Sidebar registry states', () => {
  test.beforeEach(async ({ page }) => {
    await stubCompanionData(page)
  })

  test('0 tracked extensions: portfolio-only sidebar, no dead end', async ({ page }) => {
    await stubRegistry(page, [])
    await page.goto('/#/overview')

    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(sidebar).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '#/overview'
    )
    await expect(sidebar.getByRole('link', { name: 'Discover' })).toBeVisible()
    await expect(sidebar.locator('a[href*="/extension/"]')).toHaveCount(0)
    await expect(page.getByText(/Your tracked extensions/)).toHaveCount(0)
  })

  test('1 tracked extension: derived count and overview link', async ({ page }) => {
    // With exactly one tracked extension the portfolio redirects to
    // `/extension/:id` as soon as that extension's time series have loaded,
    // which swaps the sidebar to the extension layout and unmounts the link the
    // assertions below target. Hold the response until the click has been
    // dispatched so the test never races the redirect.
    let releaseData: () => void = () => undefined
    const dataGate = new Promise<void>((resolve) => {
      releaseData = resolve
    })
    await page.route('**/data/Veverke/chatwizard/data.json', async (route) => {
      await dataGate
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(chatwizardData),
      })
    })

    await stubRegistry(page, singleRegistry)
    await page.goto('/#/overview')

    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(page.getByText('Your tracked extensions (1)')).toBeVisible()
    const link = sidebar.getByRole('link', { name: singleRegistry[0].displayName })
    await expect(link).toHaveAttribute('href', `#/extension/${singleRegistry[0].id}/overview`)

    const overviewUrl = new RegExp(
      `#/extension/${singleRegistry[0].id.replace('.', '\\.')}/overview`
    )

    // Navigating swaps the sidebar from the portfolio layout to the extension
    // layout, so the clicked link is intentionally unmounted mid-click. Dispatch
    // the click and race it against the URL change: a normal `click()` would be
    // retried by Playwright against a link that no longer exists.
    await Promise.all([page.waitForURL(overviewUrl), link.dispatchEvent('click')])
    await expect(page).toHaveURL(overviewUrl)

    // Let the workspace load so the extension heading can render.
    releaseData()
    await expect(
      page.getByRole('heading', { level: 1, name: singleRegistry[0].displayName })
    ).toBeVisible()
  })

  test('N tracked extensions: count and one link per extension', async ({ page }) => {
    await stubRegistry(page, multiRegistry)
    await page.goto('/#/overview')

    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(page.getByText(`Your tracked extensions (${multiRegistry.length})`)).toBeVisible()
    await expect(sidebar.locator('a[href*="/extension/"]')).toHaveCount(multiRegistry.length)
    for (const extension of multiRegistry) {
      await expect(
        sidebar.getByRole('link', { name: extension.displayName })
      ).toHaveAttribute('href', `#/extension/${extension.id}/overview`)
    }
  })

  test('an extension outside the tracked list is pinned as Currently viewing', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('vscode-ext-analytics-username', 'someone-else')
    })
    await stubRegistry(page, singleRegistry)
    await page.goto('/#/extension/Veverke.chatwizard/overview')

    await expect(page.getByText('Your tracked extensions (0)')).toBeVisible()
    const switcher = page.getByLabel('Switch extension')
    await expect(switcher).toHaveValue('Veverke.chatwizard')
    await expect(switcher.getByRole('option', { name: /Currently viewing/ })).toHaveCount(1)
    await expect(page.getByText(/All extensions/)).toHaveCount(0)
  })
})

test.describe('Mobile drawer', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test.beforeEach(async ({ page }) => {
    // Use several tracked extensions: with exactly one, the portfolio overview
    // shortcuts straight to `/extension/:id` as soon as data loads, which
    // navigates (and therefore closes the drawer) behind the test's back.
    await stubRegistry(page, multiRegistry)
    await stubCompanionData(page)
  })

  test('opens from the header toggle and closes through the backdrop', async ({ page }) => {
    await page.goto('/#/overview')
    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(sidebar).not.toHaveClass(/sidebar--open/)

    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(sidebar).toHaveClass(/sidebar--open/)

    // The backdrop must be visible and the drawer must leave part of the
    // viewport uncovered, otherwise there would be nothing to tap outside of it.
    const backdrop = page.getByRole('button', { name: 'Close navigation overlay' })
    await expect(backdrop).toBeVisible()

    const drawerBox = await sidebar.boundingBox()
    expect(drawerBox).not.toBeNull()
    expect(drawerBox!.width).toBeLessThan(390)

    // Dispatch the click: the overlay is unmounted as soon as the drawer
    // closes, so a regular click() would be retried against a dead element.
    await backdrop.dispatchEvent('click')
    await expect(sidebar).not.toHaveClass(/sidebar--open/)
  })

  test('hides the toggle on tablet and desktop', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 })
    await page.goto('/#/overview')
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeHidden()
  })
})
