#!/usr/bin/env node
/**
 * README screenshot generator.
 *
 * Boots the Vite dev server with the repository config, drives the dashboard in
 * a headless Chromium instance, and writes one PNG per view to `docs/images/`.
 *
 * The app is fed from `fixtures/data/` through Playwright request interception
 * (registry, time series, releases, monthly rollups, contributors, benchmark
 * snapshots, the GitHub API and Marketplace icons) so the captures are
 * reproducible — the repository only commits the collected registry, never a
 * long time-series history.
 *
 * Usage:
 *   npm run screenshots
 *   SCREENSHOT_PORT=5200 npm run screenshots
 */

import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = path.join(ROOT, 'docs', 'images')
const PORT = Number(process.env.SCREENSHOT_PORT ?? 5199)
const BASE_URL = `http://localhost:${PORT}`

/** Every capture uses the same desktop viewport so the gallery stays uniform. */
const VIEWPORT = { width: 1440, height: 900 }

/** Session user persisted in `localStorage` (scopes the portfolio + sidebar). */
const USERNAME = 'Veverke'

/** Extension whose workspace is captured. */
const EXTENSION_ID = 'Veverke.chatwizard'

/** Reads and parses one file from `fixtures/data/`. */
async function fixture(name) {
  const raw = await readFile(path.join(ROOT, 'fixtures', 'data', name), 'utf8')
  return JSON.parse(raw)
}

/** Fulfils a route with a JSON body. */
function json(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

/** Fulfils a route with a 404 (optional data files that do not exist yet). */
function notFound(route) {
  return route.fulfill({ status: 404, body: 'Not Found' })
}

/** Inline SVG stand-in for a Marketplace extension icon (keeps captures offline-safe). */
const EXTENSION_ICONS = {
  chatwizard: { label: 'CW', from: '#6366f1', to: '#4338ca' },
  'fast-grower': { label: 'FG', from: '#10b981', to: '#047857' },
  'slow-grower': { label: 'SG', from: '#f59e0b', to: '#b45309' },
  'notebook-tools': { label: 'NT', from: '#0ea5e9', to: '#0369a1' },
}

function extensionIconSvg(name) {
  const icon = EXTENSION_ICONS[name] ?? {
    label: (name || 'EX').slice(0, 2).toUpperCase(),
    from: '#64748b',
    to: '#334155',
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${icon.from}"/><stop offset="1" stop-color="${icon.to}"/>
  </linearGradient></defs>
  <rect width="128" height="128" rx="28" fill="url(#g)"/>
  <text x="64" y="83" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="46"
        font-weight="600" fill="#ffffff" text-anchor="middle">${icon.label}</text>
</svg>`
}

function avatarSvg(login) {
  const initial = (login || '?')
    .replace(/\[bot\]$/, '')
    .charAt(0)
    .toUpperCase()
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="32" fill="#e2e8f0"/>
  <text x="32" y="42" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="28"
        font-weight="600" fill="#475569" text-anchor="middle">${initial}</text>
</svg>`
}

/** Base64 payload for the GitHub Contents API (`package.json` discovery probe). */
function base64Json(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64')
}

/** Category metadata the Benchmarks workspace needs on the registry entries. */
const REGISTRY_CATEGORIES = {
  'Veverke.chatwizard': { categories: ['AI', 'Chat'], primaryCategory: 'AI' },
  'Veverke.fast-grower': { categories: ['AI'], primaryCategory: 'AI' },
  'Veverke.slow-grower': { categories: ['Themes'], primaryCategory: 'Themes' },
}

/** Repos the (mocked) GitHub discovery scan walks through. */
const DISCOVERY_REPOS = [
  { name: 'chatwizard', full_name: 'Veverke/chatwizard' },
  { name: 'fast-grower', full_name: 'Veverke/fast-grower' },
  { name: 'notebook-tools', full_name: 'Veverke/notebook-tools' },
  { name: 'portfolio-site', full_name: 'Veverke/portfolio-site' },
]

/**
 * Stubs every network dependency of the dashboard.
 *
 * Playwright resolves overlapping routes in reverse registration order, so the
 * catch-all fallbacks are registered first and the concrete fixtures last.
 */
async function stubNetwork(page) {
  const [
    registryFixture,
    chatwizardSeries,
    fastGrowerSeries,
    slowGrowerSeries,
    releases,
    monthly,
    contributors,
    events,
    benchmarkIndex,
    benchmarkAi,
    benchmarkThemes,
  ] = await Promise.all([
    fixture('extensions-multi.json'),
    fixture('Veverke.chatwizard.github.json'),
    fixture('Veverke.fast-grower.json'),
    fixture('Veverke.slow-grower.json'),
    fixture('Veverke.chatwizard.releases.json'),
    fixture('Veverke.chatwizard.monthly.json'),
    fixture('Veverke.chatwizard.contributors.json'),
    fixture('events.json'),
    fixture('benchmarks/index.json'),
    fixture('benchmarks/ai.json'),
    fixture('benchmarks/themes.json'),
  ])

  const registry = registryFixture.map((entry) => ({
    ...entry,
    ...(REGISTRY_CATEGORIES[entry.id] ?? {}),
  }))

  // ── Fallbacks ───────────────────────────────────────────────────────────────
  await page.route('**/api.github.com/**', notFound)
  await page.route('https://marketplace.visualstudio.com/**', (route) =>
    json(route, {
      results: [
        {
          extensions: [
            {
              displayName: 'Peer Extension',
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
    })
  )
  await page.route('**/data/*/*/data.json', notFound)
  await page.route('**/data/*/*/releases.json', notFound)
  await page.route('**/data/*/*/monthly.json', notFound)
  await page.route('**/data/*/*/contributors.json', notFound)
  await page.route('**/data/benchmarks/*.json', notFound)

  // ── Images (no external requests during a capture) ──────────────────────────
  await page.route(
    '**/marketplace.visualstudio.com/_apis/public/gallery/publisher/**',
    (route) => {
      const match = /publisher\/([^/]+)\/extension\/([^/]+)\//.exec(
        route.request().url()
      )
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: extensionIconSvg(match?.[2] ?? ''),
      })
    }
  )
  await page.route('**/avatars.githubusercontent.com/**', (route) => {
    const login = route.request().url().split('/').filter(Boolean).pop() ?? ''
    return route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: avatarSvg(login),
    })
  })

  // ── Fixture data ────────────────────────────────────────────────────────────
  await page.route('**/data/extensions.json', (route) => json(route, registry))
  await page.route('**/data/events.json', (route) => json(route, events))
  await page.route('**/data/Veverke/chatwizard/data.json', (route) =>
    json(route, chatwizardSeries)
  )
  await page.route('**/data/Veverke/chatwizard/releases.json', (route) =>
    json(route, releases)
  )
  await page.route('**/data/Veverke/chatwizard/monthly.json', (route) =>
    json(route, monthly)
  )
  await page.route('**/data/Veverke/chatwizard/contributors.json', (route) =>
    json(route, contributors)
  )
  await page.route('**/data/Veverke/fast-grower/data.json', (route) =>
    json(route, fastGrowerSeries)
  )
  await page.route('**/data/Veverke/slow-grower/data.json', (route) =>
    json(route, slowGrowerSeries)
  )
  await page.route('**/data/benchmarks/index.json', (route) =>
    json(route, benchmarkIndex)
  )
  await page.route('**/data/benchmarks/ai.json', (route) =>
    json(route, benchmarkAi)
  )
  await page.route('**/data/benchmarks/themes.json', (route) =>
    json(route, benchmarkThemes)
  )

  // ── GitHub API (discovery scan + live peer stats) ───────────────────────────
  await page.route('**/api.github.com/repos/*/*', (route) =>
    json(route, REPO_STATS)
  )
  await page.route('**/api.github.com/repos/*/*/contents/**', notFound)
  await page.route(
    '**/api.github.com/repos/*/*/contents/package.json',
    (route) => {
      const url = route.request().url()
      const packages = {
        'Veverke/chatwizard': {
          name: 'chatwizard',
          publisher: 'Veverke',
          displayName: 'Chat Wizard',
        },
        'Veverke/fast-grower': {
          name: 'fast-grower',
          publisher: 'Veverke',
          displayName: 'Fast Grower',
        },
        'Veverke/notebook-tools': {
          name: 'notebook-tools',
          publisher: 'Veverke',
          displayName: 'Notebook Tools',
        },
      }
      const match = Object.entries(packages).find(([repo]) =>
        url.includes(`/${repo}/`)
      )
      if (!match) return notFound(route)
      return json(route, {
        encoding: 'base64',
        content: base64Json({ ...match[1], engines: { vscode: '^1.100.0' } }),
      })
    }
  )
  await page.route('**/api.github.com/users/*/repos*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        // Cross-origin reads: the app parses the rate-limit headers, so they
        // have to be exposed explicitly on top of the CORS grant.
        'access-control-allow-origin': '*',
        'access-control-expose-headers':
          'x-ratelimit-remaining, x-ratelimit-reset',
        'x-ratelimit-remaining': '57',
        'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
      },
      body: JSON.stringify(DISCOVERY_REPOS),
    })
  )
}

/** Waits until the one-time registry fetch resolved and the shell rendered. */
async function waitForShell(page) {
  await page.waitForFunction(
    () =>
      !document.querySelector('.loading') && !document.querySelector('.error'),
    null,
    { timeout: 30_000 }
  )
}

/** Waits for chart canvases plus the Recharts entrance animation. */
async function settle(page) {
  await page.waitForTimeout(200)
  await page
    .waitForFunction(
      () => document.querySelectorAll('.recharts-surface').length > 0,
      null,
      {
        timeout: 3_000,
      }
    )
    .catch(() => {})
  await page.waitForTimeout(900)
}

/** Writes one PNG into `docs/images/` and logs it. */
async function capture(page, file) {
  const target = path.join(OUT_DIR, file)
  await page.screenshot({ path: target })
  console.log(`  ✓ ${path.relative(ROOT, target)}`)
}

/** One capture per extension workspace, in navigation order. */
const WORKSPACE_SHOTS = [
  { file: 'workspace-overview.png', path: 'overview' },
  { file: 'workspace-growth.png', path: 'growth' },
  { file: 'workspace-releases.png', path: 'releases' },
  { file: 'workspace-forecasts.png', path: 'forecasts' },
  { file: 'workspace-benchmarks.png', path: 'benchmarks' },
  { file: 'workspace-github.png', path: 'github' },
  { file: 'workspace-insights.png', path: 'insights' },
]

async function main() {
  await mkdir(OUT_DIR, { recursive: true })

  const server = await createServer({
    configFile: path.join(ROOT, 'vite.config.ts'),
    root: ROOT,
    server: { port: PORT, strictPort: true },
    logLevel: 'warn',
  })
  await server.listen()
  console.log(`Dev server ready on ${BASE_URL}`)

  const browser = await chromium.launch()
  try {
    // ── Guest: the landing form only renders without a stored session. ────────
    const guestContext = await browser.newContext({
      viewport: VIEWPORT,
      reducedMotion: 'reduce',
    })
    const guest = await guestContext.newPage()
    await stubNetwork(guest)
    await guest.goto(`${BASE_URL}/#/`)
    await guest
      .locator('.landing__card')
      .waitFor({ state: 'visible', timeout: 30_000 })
    // The card fades in; wait for the entrance animation to reach full opacity.
    await guest.waitForTimeout(1_000)
    await capture(guest, 'landing.png')
    await guestContext.close()

    // ── Signed-in session (scopes the sidebar and the portfolio). ────────────
    const context = await browser.newContext({
      viewport: VIEWPORT,
      reducedMotion: 'reduce',
    })
    await context.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      ['vscode-ext-analytics-username', USERNAME]
    )
    const page = await context.newPage()
    await page.on('pageerror', (error) =>
      console.warn(`  ! page error: ${error.message}`)
    )
    await stubNetwork(page)

    // Auto-discovery results.
    await page.goto(`${BASE_URL}/#/discover/${USERNAME}`)
    await waitForShell(page)
    await page
      .locator('.untracked-card, .discover__item--tracked')
      .first()
      .waitFor({ timeout: 30_000 })
    await settle(page)
    await capture(page, 'discovery.png')

    // Portfolio ("Your Extensions").
    await page.goto(`${BASE_URL}/#/overview`)
    await waitForShell(page)
    await page.locator('tbody tr').first().waitFor({ timeout: 30_000 })
    await settle(page)
    await capture(page, 'portfolio.png')

    // The seven extension workspaces.
    for (const shot of WORKSPACE_SHOTS) {
      await page.goto(`${BASE_URL}/#/extension/${EXTENSION_ID}/${shot.path}`)
      await waitForShell(page)
      await page
        .getByRole('heading', { level: 1 })
        .first()
        .waitFor({ timeout: 30_000 })
      await settle(page)
      await capture(page, shot.file)
    }

    await context.close()
  } finally {
    await browser.close()
    await server.close()
  }

  console.log(
    `\nDone — ${WORKSPACE_SHOTS.length + 3} screenshots in docs/images/.`
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
