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
    await stubRegistry(page, singleRegistry)
    await page.goto('/#/overview')

    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(page.getByText('Your tracked extensions (1)')).toBeVisible()
    const link = sidebar.getByRole('link', { name: singleRegistry[0].displayName })
    await expect(link).toHaveAttribute('href', `#/extension/${singleRegistry[0].id}/overview`)

    await link.click()
    await expect(page).toHaveURL(
      new RegExp(`#/extension/${singleRegistry[0].id.replace('.', '\\.')}/overview`)
    )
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
    await stubRegistry(page, singleRegistry)
    await stubCompanionData(page)
  })

  test('opens from the header toggle and closes through the backdrop', async ({ page }) => {
    await page.goto('/#/overview')
    const sidebar = page.getByRole('navigation', { name: 'Extension navigation' })
    await expect(sidebar).not.toHaveClass(/sidebar--open/)

    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(sidebar).toHaveClass(/sidebar--open/)

    await page.mouse.click(370, 300)
    await expect(sidebar).not.toHaveClass(/sidebar--open/)
  })

  test('hides the toggle on tablet and desktop', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 })
    await page.goto('/#/overview')
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeHidden()
  })
})
