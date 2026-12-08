import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const registry = require('../../fixtures/data/extensions-single.json') as Array<
  Record<string, unknown>
>
const githubSnapshots = require('../../fixtures/data/Veverke.chatwizard.github.json') as object[]
const noGithubSnapshots = require('../../fixtures/data/Veverke.chatwizard.json') as object[]
const contributorSnapshot = require('../../fixtures/data/Veverke.chatwizard.contributors.json') as object

async function stub(
  page: Page,
  options: { registry: object[]; data: object[]; contributors?: object | null }
) {
  await page.route('**/data/extensions.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.registry),
    })
  )
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(options.data),
    })
  )
  await page.route('**/data/Veverke/chatwizard/contributors.json', (route) =>
    options.contributors
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(options.contributors),
        })
      : route.fulfill({ status: 404, body: 'Not Found' })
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

test.describe('GitHub workspace', () => {
  test('shows contributors, the correlation caveat, and the star-lead lag', async ({ page }) => {
    await stub(page, { registry, data: githubSnapshots })
    await page.goto('/#/extension/Veverke.chatwizard/github')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    const kpis = page.getByRole('list', { name: 'GitHub key metrics' })
    await expect(kpis).toContainText('Stars')
    await expect(kpis).toContainText('Contributors')
    await expect(kpis).toContainText('Stars ↔ installs')

    // The existing chart and links must survive the move into the workspace.
    await expect(page.getByRole('region', { name: 'Stars, forks, and contributions' })).toBeVisible()
    await expect(page.getByRole('link', { name: /commits/ }).first()).toBeVisible()

    // Correlation never appears without its sample size and its caveat.
    const correlationCard = page.getByRole('region', { name: 'Correlation and star lead' })
    await expect(correlationCard).toBeVisible()
    await expect(correlationCard.getByText(/Sample: \d+ weekly buckets/)).toBeVisible()
    await expect(correlationCard.getByText(/Correlation ≠ causation/)).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Correlation by star-lead lag' })
    ).toBeVisible()

    await expect(page.getByRole('region', { name: 'Contribution burst' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Repository health' })).toBeVisible()
  })

  test('separates active contributors from passive supporters', async ({ page }) => {
    await stub(page, {
      registry,
      data: githubSnapshots,
      contributors: contributorSnapshot,
    })
    await page.goto('/#/extension/Veverke.chatwizard/github')

    await expect(page.getByRole('heading', { level: 1, name: 'Chat Wizard' })).toBeVisible({
      timeout: 10000,
    })

    const panel = page.getByRole('region', { name: 'Contributors' })
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('table')).toBeVisible()

    // The PR author and the issue authors, each linked to their profile.
    await expect(panel.getByRole('link', { name: 'mikemikimike' })).toBeVisible()
    await expect(panel.getByRole('link', { name: 'yuw0001' })).toBeVisible()
    await expect(panel.getByRole('link', { name: 'ticzz' })).toBeVisible()

    // Country of origin, as inferred from the self-reported profile location.
    await expect(panel.getByText('Germany').first()).toBeVisible()
    await expect(panel.getByText('India').first()).toBeVisible()
    await expect(panel.getByRole('list', { name: 'Contributions by type' })).toBeVisible()
    await expect(panel.getByRole('list', { name: 'Contributions by country' })).toBeVisible()

    // Passive support is its own panel: stars and forks, never contributions.
    const supporters = page.getByRole('region', { name: 'Supporters' })
    await expect(supporters).toBeVisible()
    await expect(supporters.getByRole('table')).toBeVisible()
    await expect(supporters.getByRole('list', { name: 'Support by type' })).toBeVisible()
    await expect(supporters.getByText(/GitHub reports .* stars and .* forks in total/)).toBeVisible()
  })

  test('explains when per-person activity has not been collected yet', async ({
    page,
  }) => {
    await stub(page, { registry, data: githubSnapshots })
    await page.goto('/#/extension/Veverke.chatwizard/github')

    for (const name of ['Contributors', 'Supporters']) {
      const panel = page.getByRole('region', { name })
      await expect(panel).toBeVisible({ timeout: 10000 })
      await expect(panel.getByRole('status')).toContainText('not collected yet')
    }
  })

  test('explains that no GitHub data has been collected yet', async ({ page }) => {
    await stub(page, { registry, data: noGithubSnapshots })
    await page.goto('/#/extension/Veverke.chatwizard/github')

    await expect(page.getByText('No GitHub data collected yet')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(/on its next run/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'GitHub key metrics' })).toHaveCount(0)
  })

  test('explains that no repository is linked', async ({ page }) => {
    await stub(page, {
      registry: [{ ...registry[0], githubRepo: '' }],
      data: noGithubSnapshots,
    })
    await page.goto('/#/extension/Veverke.chatwizard/github')

    await expect(page.getByText('No GitHub repository linked')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(/no githubRepo in the registry/)).toBeVisible()
    await expect(page.getByText(/Correlation ≠ causation/)).toHaveCount(0)
  })
})
