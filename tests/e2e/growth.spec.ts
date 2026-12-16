import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]
const singlePoint = require('../../fixtures/data/Veverke.chatwizard.single-point.json') as object[]
const releases = require('../../fixtures/data/Veverke.chatwizard.releases.json') as object[]
const monthly = require('../../fixtures/data/Veverke.chatwizard.monthly.json') as object[]
const events = require('../../fixtures/data/events.json') as object[]

/** Real collected series: enough history for spikes, cohorts, and milestones. */
const realSeries = readFileSync(
  join(process.cwd(), 'data/Veverke/chatwizard/data.json'),
  'utf-8'
)

async function stubGrowthData(page: Page, options: { series?: string } = {}) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(singleRegistry),
    })
  )
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: options.series ?? realSeries,
    })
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

test.describe('Growth workspace', () => {
  test.beforeEach(async ({ page }) => {
    await stubGrowthData(page)
  })

  test('answers "how fast am I growing?" on one screen', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/growth')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    // L1: KPIs, install history, momentum, milestone progress.
    await expect(page.getByRole('list', { name: 'Growth key metrics' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Installs' })).toBeVisible()
    await expect(page.getByRole('img', { name: /^Momentum \d+ out of 100/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Milestone progress' })).toBeVisible()

    // L2: cohort heatmap, funnel, milestone velocity, spikes, velocity.
    await expect(page.getByRole('region', { name: 'Cohort heatmap' })).toBeVisible()
    await expect(page.getByRole('table', { name: /calendar view/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Best and worst periods' })).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Best and worst periods across all collections' })
    ).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Best and worst periods per release' })
    ).toBeVisible()
    await expect(page.getByRole('region', { name: 'Growth funnel' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Milestone velocity' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Milestone crossings' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Install spikes' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Growth Velocity' })).toBeVisible()
  })

  test('toggles the cohort heatmap between calendar and weekday', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/growth')
    await expect(page.getByRole('table', { name: /calendar view/ })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Weekday' }).click()

    await expect(page.getByRole('table', { name: /weekday view/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Weekday' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(
      page
        .getByRole('table', { name: /weekday view/ })
        .getByRole('columnheader', { name: 'Sun' })
    ).toBeVisible()

    await page.getByRole('button', { name: 'Calendar' }).click()
    await expect(page.getByRole('table', { name: /calendar view/ })).toBeVisible()
  })

  test('keeps monthly detail and exports behind progressive disclosure', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/growth')
    await expect(page.getByRole('region', { name: 'Cohort heatmap' })).toBeVisible({
      timeout: 10000,
    })

    const exportButton = page.getByRole('button', { name: 'Export Report (CSV)' })
    await expect(exportButton).toBeHidden()

    await page.getByText('Monthly detail', { exact: true }).click()
    await expect(exportButton).toBeVisible()

    const downloadPromise = page.waitForEvent('download')
    await exportButton.click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('Veverke.chatwizard-monthly.csv')
  })

  test('range selection updates the analyses and survives the URL', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/growth?range=30d')
    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(page.getByRole('table', { name: /calendar view/ })).toBeVisible({
      timeout: 10000,
    })

    await page.getByRole('button', { name: 'Last 7 days' }).click()
    await expect(page).toHaveURL(/range=7d/)
    await expect(page.getByRole('region', { name: 'Cohort heatmap' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Growth funnel' })).toBeVisible()
  })
})

test.describe('Growth workspace — insufficient history', () => {
  test.beforeEach(async ({ page }) => {
    await stubGrowthData(page, { series: JSON.stringify(singlePoint) })
  })

  test('explains what is missing instead of rendering empty charts', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/growth')

    await expect(page.getByText('No daily install history yet', { exact: false })).toBeVisible({
      timeout: 10000,
    })
    await expect(
      page.getByText('Not enough history to decompose growth yet', { exact: false })
    ).toBeVisible()
    await expect(page.getByText('Not enough history for spike detection')).toBeVisible()

    // No 30-day window exists, so no fabricated velocity/growth cards.
    await expect(page.getByText('Installs / day')).toHaveCount(0)
    await expect(page.getByText('Acceleration')).toHaveCount(0)
  })
})

