import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]
const releases = require('../../fixtures/data/Veverke.chatwizard.releases.json') as object[]
const monthly = require('../../fixtures/data/Veverke.chatwizard.monthly.json') as object[]
const events = require('../../fixtures/data/events.json') as object[]

/** Real collected series: enough history for every workspace to render. */
const realSeries = readFileSync(join(process.cwd(), 'data/Veverke/chatwizard/data.json'), 'utf-8')

const EXTENSION_ID = 'Veverke.chatwizard'

/** Serves one tracked extension with full history so no workspace is empty. */
async function stubWorkspaceData(page: Page) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(singleRegistry),
    })
  )
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: realSeries })
  )
  await page.route('**/data/Veverke/chatwizard/releases.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(releases),
    })
  )
  await page.route('**/data/Veverke/chatwizard/monthly.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(monthly),
    })
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(events),
    })
  )
}

/** Workspaces that always draw at least one chart with real history. */
const CHART_WORKSPACES = ['overview', 'growth', 'releases', 'forecasts', 'github', 'insights']

test.describe('Accessibility (P9-03, P9-04, P9-05)', () => {
  test.beforeEach(async ({ page }) => {
    await stubWorkspaceData(page)
  })

  test('skip link is the first stop and moves focus into main without changing the route', async ({
    page,
  }) => {
    await page.goto(`/#/extension/${EXTENSION_ID}/overview`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    // The route must survive the skip action: the app is mounted on a hash
    // router, so a real `#main-content` jump would navigate away.
    const urlBefore = page.url()

    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: 'Skip to main content' })
    await expect(skipLink).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.locator('main#main-content')).toBeFocused()
    expect(page.url()).toBe(urlBefore)
  })

  for (const workspace of CHART_WORKSPACES) {
    test(`${workspace} workspace: every chart has a keyboard-operable data table`, async ({
      page,
    }) => {
      await page.goto(`/#/extension/${EXTENSION_ID}/${workspace}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      // The workspace chunk is lazy-loaded (P9-01), so wait until its charts and
      // their "View data table" toggles have rendered.
      const toggles = page.locator('.chart-data-table__toggle')
      await expect(toggles.first()).toBeVisible({ timeout: 15_000 })
      expect(await toggles.count()).toBeGreaterThan(0)

      // Opening one from the keyboard reveals the numbers behind the chart.
      const first = toggles.first()
      const label = (await first.getAttribute('aria-label')) ?? ''
      const caption = label.replace(/^(view|hide) data table for /i, '')

      await first.focus()
      await expect(first).toBeFocused()
      await page.keyboard.press('Enter')

      await expect(first).toHaveAttribute('aria-expanded', 'true')
      const table = page.getByRole('table', { name: caption })
      await expect(table).toBeVisible()
      await expect(table.getByRole('columnheader').first()).toBeVisible()

      // Collapsing it again removes the table from the accessibility tree.
      await page.keyboard.press('Enter')
      await expect(table).toHaveCount(0)
    })
  }

  test('portfolio table exposes aria-sort and sorts from the keyboard', async ({ page }) => {
    // The portfolio table needs more than one extension to render.
    const multiRegistry = require('../../fixtures/data/extensions-multi.json') as object[]
    await page.route('**/data/extensions.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(multiRegistry),
      })
    )
    await page.route('**/data/Veverke/*/data.json', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: realSeries })
    )

    await page.goto('/#/overview')
    const table = page.getByRole('table', { name: 'Extensions overview' })
    await expect(table).toBeVisible()

    const installsHeader = table.getByRole('columnheader', { name: /Installs/ })
    await expect(installsHeader).toHaveAttribute('aria-sort', 'none')

    const sortButton = table.getByRole('button', { name: /Installs/ })
    await sortButton.focus()
    await page.keyboard.press('Enter')
    await expect(installsHeader).toHaveAttribute('aria-sort', 'descending')

    await page.keyboard.press('Enter')
    await expect(installsHeader).toHaveAttribute('aria-sort', 'ascending')
  })

  test('reduced motion disables non-essential animations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/#/overview')

    // The global override collapses every animation to a single 0.01 ms frame.
    const durations = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.className = 'skeleton skeleton--text'
      document.body.appendChild(probe)
      const style = window.getComputedStyle(probe)
      const result = {
        animation: Number.parseFloat(style.animationDuration),
        transition: Number.parseFloat(style.transitionDuration),
      }
      probe.remove()
      return result
    })

    expect(durations.animation).toBeLessThan(0.001)
    expect(durations.transition).toBeLessThan(0.001)
  })

  test('the mobile drawer closes with Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    // A workspace route, not the portfolio: a single tracked extension makes the
    // portfolio redirect, and the redirect closes the drawer it just opened.
    await page.goto(`/#/extension/${EXTENSION_ID}/overview`)

    const toggle = page.locator('.app__menu-toggle')
    await expect(toggle).toBeVisible()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await page.keyboard.press('Escape')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})
