import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const chatwizardData = require('../../fixtures/data/Veverke.chatwizard.json') as object[]
const aiFixture = require('../../fixtures/data/benchmarks/ai.json') as object[]
const indexFixture = require('../../fixtures/data/benchmarks/index.json') as object

const registry = [
  {
    id: 'Veverke.chatwizard',
    namespace: 'Veverke',
    name: 'chatwizard',
    displayName: 'Chat Wizard',
    githubRepo: 'Veverke/chatwizard',
    trackedSince: '2026-05-20T12:00:00.000Z',
    requestedBy: 'Veverke',
    categories: ['AI', 'Chat'],
    primaryCategory: 'AI',
  },
]

async function stubRegistry(page: Page, entries: object[] = registry) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(entries),
    })
  )
}

async function stubCoreData(page: Page) {
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(chatwizardData),
    })
  )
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

async function stubNoBenchmarks(page: Page) {
  await page.route('**/data/benchmarks/index.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
  await page.route('**/data/benchmarks/*.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
}

async function stubMarketplace(page: Page) {
  await page.route('https://marketplace.visualstudio.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            extensions: [
              {
                displayName: 'Other Extension',
                statistics: [
                  { statisticName: 'install', value: 1234 },
                  { statisticName: 'averagerating', value: 4.2 },
                  { statisticName: 'ratingcount', value: 20 },
                  { statisticName: 'updateCount', value: 100 },
                ],
                versions: [
                  {
                    version: '1.0.0',
                    lastUpdated: '2026-01-01T00:00:00.000Z',
                    properties: [],
                  },
                ],
              },
            ],
          },
        ],
      }),
    })
  )
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await stubRegistry(page)
  await stubCoreData(page)
})

test('shows the collecting state and keeps competitor comparison working', async ({ page }) => {
  await stubNoBenchmarks(page)
  await stubMarketplace(page)

  await page.goto('/#/extension/Veverke.chatwizard/benchmarks')
  await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible()

  await expect(page.getByText('Benchmark data is being collected').first()).toBeVisible()
  await expect(page.getByText(/No snapshot for AI yet/)).toBeVisible()

  const input = page.getByLabel('Competitor extension ID')
  await input.fill('other.ext')
  await page.getByRole('button', { name: 'Add' }).click()

  await expect(page.getByText('Other Extension')).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'Remove Other Extension' }).click()
  await expect(page.getByText(/No competitors added yet/)).toBeVisible()
})

test('one snapshot suppresses growth and ranking while showing install percentiles', async ({ page }) => {
  const single = [aiFixture[aiFixture.length - 1]]
  const singleIndex = {
    generatedAt: '2026-11-30T06:10:00.000Z',
    categories: [
      {
        category: 'AI',
        slug: 'ai',
        file: 'ai.json',
        population: 5942,
        peerCount: 6,
        firstCapturedAt: '2026-11-30T06:00:00.000Z',
        lastCapturedAt: '2026-11-30T06:00:00.000Z',
        snapshotCount: 1,
      },
    ],
  }

  await page.route('**/data/benchmarks/index.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(singleIndex),
    })
  )
  await page.route('**/data/benchmarks/ai.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(single),
    })
  )

  await page.goto('/#/extension/Veverke.chatwizard/benchmarks')
  await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible()

  await expect(page.getByText('1 snapshot — history is being collected').first()).toBeVisible()
  const percentiles = page.getByRole('region', { name: 'Category percentiles' })
  await expect(percentiles).toBeVisible()
  await expect(percentiles).toContainText(/P[0-9]+/)
  await expect(percentiles).toContainText('Collecting')
  await expect(page.getByText(/Leaderboard ranks appear after two snapshots/)).toBeVisible()
})

test('two snapshots produce growth percentiles and a leaderboard table', async ({ page }) => {
  await page.route('**/data/benchmarks/index.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(indexFixture),
    })
  )
  await page.route('**/data/benchmarks/ai.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(aiFixture),
    })
  )

  await page.goto('/#/extension/Veverke.chatwizard/benchmarks')
  await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible()

  const percentiles = page.getByRole('region', { name: 'Category percentiles' })
  await expect(percentiles).toContainText('Growth')
  await expect(percentiles).toContainText('70')

  const leaderboard = page.getByRole('table', { name: 'Latest leaderboard ranks' })
  await expect(leaderboard).toBeVisible()
  await expect(leaderboard).toContainText('Chat Wizard')
})

test('a benchmark failure does not break the rest of the workspace', async ({ page }) => {
  await page.route('**/data/benchmarks/index.json', (route) =>
    route.fulfill({ status: 500, body: 'boom' })
  )

  await page.goto('/#/extension/Veverke.chatwizard/benchmarks')
  await expect(page.getByRole('alert')).toContainText('still works')
  await expect(
    page.getByRole('heading', { name: 'Competitors', level: 2 })
  ).toBeVisible()
})

test('categories come from the registry, not from a hardcoded list', async ({ page }) => {
  await stubRegistry(page, [{ ...registry[0], categories: ['Themes'], primaryCategory: 'Themes' }])
  await page.route('**/data/benchmarks/index.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        generatedAt: '2026-11-30T06:10:00.000Z',
        categories: [
          {
            category: 'Themes',
            slug: 'themes',
            file: 'themes.json',
            peerCount: 2,
            firstCapturedAt: '2026-11-30T06:00:00.000Z',
            lastCapturedAt: '2026-11-30T06:00:00.000Z',
            snapshotCount: 1,
          },
        ],
      }),
    })
  )
  await page.route('**/data/benchmarks/themes.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(require('../../fixtures/data/benchmarks/themes.json')),
    })
  )

  await page.goto('/#/extension/Veverke.chatwizard/benchmarks')
  const kpis = page.getByRole('list', { name: 'Benchmark key metrics' })
  await expect(kpis).toContainText('Themes')
})
