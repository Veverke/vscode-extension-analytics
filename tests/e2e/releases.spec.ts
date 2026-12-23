import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]

/** Real collected series: releases span March â†’ November 2026. */
const realSeries = readFileSync(
  join(process.cwd(), 'data/Veverke/chatwizard/data.json'),
  'utf-8'
)
const realReleases = readFileSync(
  join(process.cwd(), 'data/Veverke/chatwizard/releases.json'),
  'utf-8'
)
const realMonthly = readFileSync(
  join(process.cwd(), 'data/Veverke/chatwizard/monthly.json'),
  'utf-8'
)
const realEvents = readFileSync(join(process.cwd(), 'data/events.json'), 'utf-8')

async function stubReleasesData(page: Page, options: { releases?: string } = {}) {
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
      body: options.releases ?? realReleases,
    })
  )
  await page.route('**/data/Veverke/chatwizard/monthly.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: realMonthly })
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: realEvents })
  )
}

test.describe('Releases workspace', () => {
  test.beforeEach(async ({ page }) => {
    await stubReleasesData(page)
  })

  test('answers "which releases created growth?" on one screen', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    // L1: KPIs, the install/download trends, and the impact ranking with its podium.
    await expect(page.getByRole('list', { name: 'Release key metrics' })).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Daily installs and downloads' })
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Weekly installs and downloads' })
    ).toBeVisible()
    await expect(page.getByRole('region', { name: 'Release impact ranking' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Top releases' })).toBeVisible()

    // L2: timeline, frequency, adoption.
    await expect(page.getByRole('region', { name: 'Release timeline' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Release timeline' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Release frequency' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Release adoption' })).toBeVisible()

    // L3: the legacy table and cadence cards are still present.
    await expect(page.getByRole('region', { name: 'Release Impact', exact: true })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Release cadence' })).toBeVisible()
    await expect(page.getByText('Per-release drill-down')).toBeVisible()
    await expect(page.getByText('Methodology', { exact: true })).toBeVisible()
  })

  test('keeps the version table diff links working', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')
    await expect(page.getByRole('region', { name: 'Release Impact', exact: true })).toBeVisible({
      timeout: 10000,
    })

    const diffLinks = page.getByRole('link', { name: 'View diff', exact: true })
    const count = await diffLinks.count()
    expect(count).toBeGreaterThan(0)

    for (let index = 0; index < count; index++) {
      const href = await diffLinks.nth(index).getAttribute('href')
      expect(href).toMatch(
        /^https:\/\/github\.com\/Veverke\/ChatWizard\/(compare\/v[^/]+\.\.\.v[^/]+|releases\/tag\/v[^/]+)$/i
      )
    }
  })

  test('drills into a release with horizons, events, and a diff link', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')
    await expect(page.getByRole('region', { name: 'Release impact ranking' })).toBeVisible({
      timeout: 10000,
    })

    await page.getByText('Per-release drill-down').click()

    const select = page.getByLabel('Release', { exact: true })
    await expect(select).toBeVisible()

    const newest = await select.inputValue()
    const panel = page.getByRole('group', { name: `Drill-down for ${newest}` })
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('list', { name: /^Installs gained after/ })).toBeVisible()
    await expect(panel.getByText('Nearby events', { exact: false })).toBeVisible()
    await expect(panel.getByRole('link', { name: 'View diff on GitHub' })).toHaveAttribute(
      'href',
      /github\.com\/Veverke\/ChatWizard\/(compare|releases\/tag)\//i
    )
  })

  test('honours the shared range selection', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases?range=30d')

    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(page.getByRole('region', { name: 'Release frequency' })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByRole('list', { name: 'Release key metrics' })).toContainText(
      'In selected range'
    )
  })

  test('explains releases omitted from the adoption curves', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')

    const omissions = page.getByRole('list', { name: 'Releases without adoption curves' })
    await expect(omissions).toBeVisible({ timeout: 10000 })
    await expect(omissions).toContainText(/needs at least 3 days of follow-up data/)
    await expect(omissions).toContainText(/has no collected installs covering/)
  })

  test('shows the newest release as still active at the latest collected point', async ({
    page,
  }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')

    await expect(
      page.getByText(/is still active until the latest collected point/)
    ).toBeVisible({ timeout: 10000 })
  })
})

test.describe('Releases workspace — no releases', () => {
  test.beforeEach(async ({ page }) => {
    await stubReleasesData(page, { releases: '[]' })
  })

  test('renders explicit empty states instead of empty charts', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/releases')

    await expect(page.getByText('No release data available yet.')).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText('No release impact data available yet')).toBeVisible()
    await expect(page.getByText('No release windows available yet')).toBeVisible()
    await expect(page.getByText('No key metrics yet')).toBeVisible()

    await page.getByText('Per-release drill-down').click()
    await expect(page.getByText('No release drill-down available yet')).toBeVisible()
  })
})
