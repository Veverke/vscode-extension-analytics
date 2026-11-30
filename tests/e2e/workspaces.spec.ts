import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const multiRegistry = require('../../fixtures/data/extensions-multi.json') as {
  id: string
  displayName: string
}[]
const singleRegistry = require('../../fixtures/data/extensions-single.json') as object[]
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
  await page.route('**/data/*/monthly.json', (route) =>
    route.fulfill({ status: 404, body: 'Not Found' })
  )
  await page.route('**/data/events.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  )
}

test.describe('Workspace navigation', () => {
  test.beforeEach(async ({ page }) => {
    await stubRegistry(page, singleRegistry)
    await stubCompanionData(page)
  })

  const workspaces: Array<[string, string]> = [
    ['overview', 'Overview'],
    ['growth', 'Growth'],
    ['releases', 'Releases'],
    ['forecasts', 'Forecasting'],
    ['benchmarks', 'Benchmarks'],
    ['github', 'GitHub'],
    ['insights', 'Insights'],
  ]

  for (const [path, heading] of workspaces) {
    test(`deep link to /${path} renders the ${heading} workspace`, async ({ page }) => {
      await page.goto(`/#/extension/Veverke.chatwizard/${path}`)

      await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
        timeout: 10000,
      })
      await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible()
      await expect(
        page.getByRole('navigation', { name: 'Workspace navigation' })
      ).toBeVisible()
    })
  }

  test('legacy /extension/:id URL redirects to overview and keeps the range', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard?range=30d')

    await expect(page).toHaveURL(/#\/extension\/Veverke\.chatwizard\/overview\?range=30d/)
    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  test('range selection survives workspace navigation', async ({ page }) => {
    await page.goto('/#/extension/Veverke.chatwizard/overview?range=30d')
    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    await page
      .getByRole('navigation', { name: 'Workspace navigation' })
      .getByRole('link', { name: /Growth/ })
      .click()

    await expect(page).toHaveURL(/#\/extension\/Veverke\.chatwizard\/growth\?range=30d/)
    await expect(page.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  test('switching workspaces does not refetch the core data', async ({ page }) => {
    let dataRequests = 0
    await page.route('**/data/Veverke/chatwizard/data.json', (route) => {
      dataRequests += 1
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(chatwizardData),
      })
    })

    await page.goto('/#/extension/Veverke.chatwizard/overview')
    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })
    const initialRequests = dataRequests

    await page
      .getByRole('navigation', { name: 'Workspace navigation' })
      .getByRole('link', { name: /Growth/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Growth', exact: true }).first()).toBeVisible()

    await page
      .getByRole('navigation', { name: 'Workspace navigation' })
      .getByRole('link', { name: /Releases/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Releases', exact: true }).first()).toBeVisible()

    expect(dataRequests).toBe(initialRequests)
  })
})
