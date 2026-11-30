import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const extensionsMulti = require('../../fixtures/data/extensions-multi.json') as {
  id: string
  displayName: string
}[]

const chatwizardData = require('../../fixtures/data/Veverke.chatwizard.json') as object[]
const fastGrowerData = require('../../fixtures/data/Veverke.fast-grower.json') as object[]
const slowGrowerData = require('../../fixtures/data/Veverke.slow-grower.json') as object[]

async function stubPortfolio(page: Page) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(extensionsMulti),
    })
  )
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(chatwizardData),
    })
  )
  await page.route('**/data/Veverke/fast-grower/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fastGrowerData),
    })
  )
  await page.route('**/data/Veverke/slow-grower/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(slowGrowerData),
    })
  )
  await page.route('**/data/*/releases.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  )
}

test.describe('Overview workspace (P2)', () => {
  test.beforeEach(async ({ page }) => {
    await stubPortfolio(page)
  })

  test('answers "how is my extension doing today?" without leaving Overview', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/overview')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    // L1: KPI strip, health score, momentum gauge, milestone progress.
    await expect(page.getByRole('list', { name: 'Key metrics' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Health score' })).toBeVisible()
    await expect(page.getByRole('img', { name: /^Momentum \d+ out of 100/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Milestone progress' })).toBeVisible()

    // L2: install trend, rating trend, ranked insights.
    await expect(page.getByRole('heading', { name: 'Install trend' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Rating trend' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Insights' })).toBeVisible()
  })


  test('health score is explainable: components, weights, and confidence', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/overview')

    const card = page.getByRole('region', { name: 'Health score' })
    await expect(card).toBeVisible({ timeout: 10000 })

    const components = card.getByRole('list', { name: 'Health score components' })
    await expect(components.getByRole('listitem')).toHaveCount(6)
    await expect(components.getByRole('progressbar', { name: 'Velocity score' })).toBeVisible()

    // The confidence badge is always rendered, even when it is "Preliminary".
    await expect(card.locator('[data-confidence]')).toBeVisible()
  })

  test('top insights link to the workspace that explains them', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/overview')

    const insights = page.getByRole('list', { name: 'Insights' })
    await expect(insights).toBeVisible({ timeout: 10000 })

    const action = insights.getByRole('link').first()
    await expect(action).toBeVisible()
    await action.click()

    // Any insight action must land in a real workspace of the same extension.
    await expect(page).toHaveURL(
      /#\/extension\/Veverke\.chatwizard\/(growth|overview|releases|github)/
    )
    await expect(
      page.getByRole('navigation', { name: 'Workspace navigation' })
    ).toBeVisible()
  })

  test('"All metrics" keeps every legacy metric', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/overview')

    const allMetrics = page.getByText('All metrics', { exact: true })
    await expect(allMetrics).toBeVisible({ timeout: 10000 })
    await allMetrics.click()

    const stats = page.getByRole('region', { name: 'Stats' })
    await expect(stats).toBeVisible()
    await expect(stats.getByText('VS Code Marketplace Installs')).toBeVisible()
    await expect(stats.getByText('Open VSX Downloads')).toBeVisible()
    await expect(stats.getByText('Total Downloads')).toBeVisible()
    await expect(stats.getByText('Average Rating')).toBeVisible()
    await expect(stats.getByText('Rating Count')).toBeVisible()
    await expect(stats.getByText('GitHub Stars')).toBeVisible()
    await expect(stats.getByText('GitHub Forks')).toBeVisible()
    await expect(stats.getByText('GitHub Contributions')).toBeVisible()
  })
})


test.describe('Portfolio health, growth, and movers (P2)', () => {
  test.beforeEach(async ({ page }) => {
    await stubPortfolio(page)
  })

  test('table exposes health and 30-day growth columns for every extension', async ({ page }) => {
    await page.goto('/#/overview')

    const table = page.getByRole('table', { name: 'Extensions overview' })
    await expect(table).toBeVisible({ timeout: 10000 })
    await expect(table.getByRole('columnheader', { name: /Health/ })).toBeVisible()
    await expect(table.getByRole('columnheader', { name: /30d growth/ })).toBeVisible()

    await expect(table.locator('[aria-label^="health "]')).toHaveCount(3)
  })

  test('sorting by Health orders the table by score', async ({ page }) => {
    await page.goto('/#/overview')

    const table = page.getByRole('table', { name: 'Extensions overview' })
    await expect(table).toBeVisible({ timeout: 10000 })

    await table.getByRole('columnheader', { name: /Health/ }).click()

    const labels = await table.locator('[aria-label^="health "]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('aria-label') ?? '')
    )
    const scores = labels.map((label) => Number(label.match(/health (\d+)/)?.[1] ?? 0))

    expect(scores).toHaveLength(3)
    expect(scores[0]).toBeGreaterThanOrEqual(scores[scores.length - 1])
  })

  test('portfolio KPIs and Top movers summarise the whole set', async ({ page }) => {
    await page.goto('/#/overview')

    const kpis = page.getByRole('list', { name: 'Portfolio key metrics' })
    await expect(kpis).toBeVisible({ timeout: 10000 })
    await expect(kpis.getByText('Tracked extensions')).toBeVisible()
    await expect(kpis.getByText('Total installs')).toBeVisible()
    await expect(kpis.getByText('Health distribution')).toBeVisible()

    const movers = page.getByRole('region', { name: 'Top movers' })
    await expect(movers).toBeVisible()
    await expect(movers.getByText('Rising')).toBeVisible()
    await expect(movers.getByText('Needs attention')).toBeVisible()
  })

  test('an empty portfolio shows the empty state, never zero-valued KPIs', async ({ page }) => {
    await page.route('**/data/extensions.json', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    )

    await page.goto('/#/overview')

    await expect(
      page.getByText('No extensions found for your GitHub username.')
    ).toBeVisible({ timeout: 10000 })

    await expect(page.getByRole('table', { name: 'Extensions overview' })).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Portfolio key metrics' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Top movers' })).toHaveCount(0)
  })
})
