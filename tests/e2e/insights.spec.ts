import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]
const singlePoint = require('../../fixtures/data/Veverke.chatwizard.single-point.json') as object[]
const releases = require('../../fixtures/data/Veverke.chatwizard.releases.json') as object[]
const events = require('../../fixtures/data/events.json') as object[]

/** Real collected series: 194 days of history, so every analysis can run. */
const realSeries = readFileSync(join(process.cwd(), 'data/Veverke/chatwizard/data.json'), 'utf-8')

const DAY_MS = 86_400_000
const SPIKE_START = Date.parse('2026-09-01T00:00:00.000Z')
/** Day the installs jump: 40 quiet days, then one 200-install day. */
const SPIKE_DAY = 40

/**
 * A quiet series with one statistical outlier. The baseline alternates 4/6
 * installs a day so the trailing standard deviation is not zero (a flat baseline
 * has no outliers by definition), and the spike day gains 200.
 */
function spikeSeries(): string {
  const point = (ts: string, installs: number, day: number) => ({
    ts,
    marketplace: {
      installs,
      updates: 0,
      averageRating: 4.6,
      ratingCount: 12,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: { downloads: 400 + day * 2, averageRating: null, ratingCount: 0 },
  })

  let installs = 1_000
  const points = [point(new Date(SPIKE_START).toISOString(), installs, 0)]

  for (let day = 1; day <= 60; day++) {
    installs += day === SPIKE_DAY ? 200 : day % 2 === 0 ? 6 : 4
    points.push(point(new Date(SPIKE_START + day * DAY_MS).toISOString(), installs, day))
  }

  return JSON.stringify(points)
}

/** A release and an event two and one day before the spike. */
const spikeReleases = [
  {
    version: '1.2.0',
    publishedAt: new Date(SPIKE_START + (SPIKE_DAY - 2) * DAY_MS).toISOString(),
    installsAtRelease: 1_100,
    downloadsAtRelease: 500,
  },
]
const spikeEvents = [
  {
    ts: new Date(SPIKE_START + (SPIKE_DAY - 1) * DAY_MS).toISOString(),
    label: 'Posted on Hacker News',
    type: 'social',
  },
]

interface StubOptions {
  series?: string
  releaseList?: object[]
  eventList?: object[]
}

async function stubInsightData(page: Page, options: StubOptions = {}) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(singleRegistry),
    }),
  )
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: options.series ?? realSeries,
    }),
  )
  await page.route('**/data/Veverke/chatwizard/releases.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.releaseList ?? releases),
    }),
  )
  await page.route('**/data/Veverke/chatwizard/monthly.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' }),
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.eventList ?? events),
    }),
  )
  // Benchmark snapshots are optional for this workspace: the rule is skipped.
  await page.route('**/data/benchmarks/**', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' }),
  )
}

test.describe('Insights workspace', () => {
  test.beforeEach(async ({ page }) => {
    await stubInsightData(page)
  })

  test('answers "explain the data for me?" on one screen', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    // L1: KPIs, the lifecycle stage with its evidence, top insights, verdict.
    await expect(page.getByRole('list', { name: 'Insight key metrics' })).toBeVisible()
    const lifecycle = page.getByRole('region', { name: 'Lifecycle stage' })
    await expect(lifecycle.getByRole('list', { name: 'Lifecycle stages' })).toBeVisible()
    await expect(lifecycle.getByText('Current stage')).toBeVisible()
    await expect(lifecycle.getByRole('list', { name: 'Lifecycle evidence' })).toBeVisible()
    await expect(lifecycle.getByText(/Suggested next step:/)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Top insights' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Growth quality' })).toBeVisible()

    // L2: the waterfall, the spike investigations and the data-quality report.
    await expect(page.getByRole('region', { name: 'Acceleration waterfall' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Install spike investigation' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Data quality' })).toBeVisible()

    // L3: the full feed, behind the methodology note.
    await expect(page.getByRole('region', { name: 'All insights' })).toBeVisible()
    await page.getByText('Methodology', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'How to read this workspace' })).toBeVisible()
  })

  test('reports the change as unexplained variance when the residual dominates', async ({
    page,
  }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')
    const waterfall = page.getByRole('region', { name: 'Acceleration waterfall' })

    await expect(waterfall.getByRole('list', { name: 'Waterfall contributors' })).toBeVisible({
      timeout: 10000,
    })
    // The bars always add up, and the unattributable share is stated.
    await expect(
      waterfall.getByText(/Contributors \+ residual reconcile to the change\./),
    ).toBeVisible()
    await expect(waterfall.getByText(/Unexplained variance:/)).toBeVisible()
    await expect(waterfall.locator('[data-contributor="residual"]')).toBeVisible()
    await expect(waterfall.getByText(/Unexplained share: \d+%\./)).toBeVisible()
  })

  test('shows the data-quality findings instead of hiding them', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')
    const quality = page.getByRole('region', { name: 'Data quality' })

    await expect(quality.getByRole('list', { name: 'Data quality checks' })).toBeVisible({
      timeout: 10000,
    })
    await expect(quality.getByText('Collector cadence')).toBeVisible()
    await expect(quality.getByText('Critical')).toBeVisible()
    await expect(quality.getByText(/the largest is \d+ h/)).toBeVisible()
  })

  test('links every finding to its workspace and keeps the range', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights?range=30d')
    const feed = page.getByRole('region', { name: 'All insights' })

    await expect(feed.getByRole('list', { name: 'Insights' })).toBeVisible({ timeout: 10000 })
    const cards = feed.getByRole('listitem')
    const count = await cards.count()
    expect(count).toBeGreaterThan(0)
    for (let index = 0; index < count; index++) {
      await expect(cards.nth(index).getByRole('link')).toHaveAttribute(
        'href',
        /#\/extension\/Veverke\.chatwizard\/[a-z]+\?range=30d$/,
      )
    }

    await feed.getByRole('link', { name: 'Open Releases' }).click()
    await expect(page).toHaveURL(/\/extension\/Veverke\.chatwizard\/releases\?range=30d/)
  })

  test('states that no AI or network call produces the feed', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')
    await page.getByText('Methodology', { exact: true }).click()

    await expect(page.getByText('Nothing here is generated by an AI model.')).toBeVisible({
      timeout: 10000,
    })
    await expect(
      page.getByText('Spike investigations name possible contributors, never causes.'),
    ).toBeVisible()
    await expect(page.getByText('The waterfall always reconciles.')).toBeVisible()
  })
})

test.describe('Insights workspace — spike investigation', () => {
  test.beforeEach(async ({ page }) => {
    await stubInsightData(page, {
      series: spikeSeries(),
      releaseList: spikeReleases,
      eventList: spikeEvents,
    })
  })

  test('names possible contributors and every searched signal', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')
    const spikes = page.getByRole('region', { name: 'Install spike investigation' })

    await expect(spikes.getByRole('list', { name: 'Spike investigations' })).toBeVisible({
      timeout: 10000,
    })

    // The card is collapsed until the reader asks for the investigation.
    await spikes.locator('summary').first().click()

    await expect(spikes.getByText(/^Possible contributors?:/)).toBeVisible()
    await expect(spikes.getByText('Possible contributor', { exact: true }).first()).toBeVisible()
    await expect(spikes.getByRole('heading', { name: 'Signals searched' })).toBeVisible()

    const searches = spikes.getByRole('list', { name: /^Signals searched for / })
    // Every searched signal is listed, including the ones that found nothing.
    await expect(searches.getByRole('listitem')).toHaveCount(4)
    await expect(searches.getByText('1 release found.')).toBeVisible()
    await expect(searches.getByText('1 event found.')).toBeVisible()
    await expect(
      searches.getByText('No comparable weekly star history (needs 3 weeks).'),
    ).toBeVisible()
    await expect(searches.getByText('None found.')).toHaveCount(1)

    // The wording never claims causation.
    await expect(spikes.locator('.spike-investigation')).not.toContainText(/caused by/i)
  })
})

test.describe('Insights workspace — not enough history', () => {
  test.beforeEach(async ({ page }) => {
    await stubInsightData(page, { series: JSON.stringify(singlePoint), releaseList: [] })
  })

  test('names no stage and says what each analysis is waiting for', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/insights')

    const lifecycle = page.getByRole('region', { name: 'Lifecycle stage' })
    await expect(lifecycle.getByText('Unknown')).toBeVisible({ timeout: 10000 })
    await expect(lifecycle.getByText(/At least 30 days of history are required/)).toBeVisible()

    await expect(page.getByText('Not enough history for the waterfall')).toBeVisible()
    await expect(page.getByText('Not enough history for spike investigation')).toBeVisible()

    // The feed still explains why the data cannot support a stronger claim.
    const feed = page.getByRole('region', { name: 'All insights' })
    await expect(feed.getByRole('list', { name: 'Insights' })).toBeVisible()
    await expect(feed.getByRole('listitem').first().getByRole('link')).toBeVisible()
  })
})
