import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]
const singlePoint = require('../../fixtures/data/Veverke.chatwizard.single-point.json') as object[]

/** Real collected series: enough history for a cone, a goal, and a backtest. */
const realSeries = readFileSync(
  join(process.cwd(), 'data/Veverke/chatwizard/data.json'),
  'utf-8',
)

async function stubForecastData(page: Page, options: { series?: string } = {}) {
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
  await page.route('**/data/*/releases.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' }),
  )
  await page.route('**/data/*/monthly.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' }),
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
}

test.describe('Forecasting workspace', () => {
  test.beforeEach(async ({ page }) => {
    await stubForecastData(page)
  })

  test('answers "where am I headed?" on one screen', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    // L1: KPIs and the cone with its controls.
    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Install forecast' })).toBeVisible()
    await expect(page.getByLabel('Projection horizon (months):')).toHaveValue('12')
    await expect(page.getByRole('group', { name: 'Confidence level' })).toBeVisible()

    // L2: model comparison, goal predictor, backtest.
    await expect(page.getByRole('region', { name: 'Model comparison' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Forecast models' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Goal projection' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save goal' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Backtest' })).toBeVisible()
    await expect(page.getByText(/Typical error: ±/)).toBeVisible()

    // L3: methodology behind progressive disclosure.
    await page.getByText('Methodology', { exact: true }).click()
    await expect(page.getByText('How this forecast is built')).toBeVisible()
    await expect(page.getByText('Fitted equation')).toBeVisible()
  })

  test('changing the horizon updates the expected value label', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')
    const horizon = page.getByLabel('Projection horizon (months):')
    await expect(horizon).toHaveValue('12', { timeout: 10000 })

    await horizon.fill('3')

    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toContainText(
      'in 3 months',
    )

    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(horizon).toHaveValue('12')
  })

  test('toggles the confidence band level', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')
    await expect(page.getByRole('group', { name: 'Confidence level' })).toBeVisible({
      timeout: 10000,
    })

    await expect(page.getByRole('button', { name: '80%' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await page.getByRole('button', { name: '95%' }).click()
    await expect(page.getByRole('button', { name: '95%' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.getByText(/the shaded area is the 95% band/)).toBeVisible()

    await page.getByRole('button', { name: '50%' }).click()
    await expect(page.getByText(/the shaded area is the 50% band/)).toBeVisible()
  })

test.describe('Goals', () => {
  test.beforeEach(async ({ page }) => {
    await stubForecastData(page)
  })

  test('persists a goal across a reload and predicts its date', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')
    await expect(page.getByRole('button', { name: 'Save goal' })).toBeVisible({
      timeout: 10000,
    })

    await page.getByLabel('Target').fill('1000')
    await page.getByRole('button', { name: 'Save goal' }).click()

    await expect(page.getByText(/Expected to reach 1,000/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toContainText(
      'Goal ETA',
    )

    await page.reload()

    await expect(page.getByLabel('Target')).toHaveValue('1000', { timeout: 10000 })
    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toContainText(
      'Goal ETA',
    )
  })

  test('shows a clear state for an unreachable goal', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')
    await expect(page.getByRole('button', { name: 'Save goal' })).toBeVisible({
      timeout: 10000,
    })

    await page.getByLabel('Target').fill('10000000')
    await page.getByRole('button', { name: 'Save goal' }).click()

    await expect(page.getByText(/Not reachable within 24 months/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toContainText(
      'Not reachable',
    )
    await expect(page.getByText(/Expected to reach/)).toHaveCount(0)
  })
})

test.describe('Insufficient history', () => {
  test.beforeEach(async ({ page }) => {
    await stubForecastData(page, { series: JSON.stringify(singlePoint) })
  })

  test('explains what is missing instead of drawing an empty cone', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/forecasts')

    await expect(page.getByText('Not enough history to forecast')).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByRole('list', { name: 'Forecast key metrics' })).toHaveCount(0)
  })
})

})
