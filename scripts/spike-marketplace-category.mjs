#!/usr/bin/env node
/**
 * Phase 0 (P0-01) — VS Marketplace category / peer API spike.
 *
 * Verifies the gallery `extensionquery` contract that the Benchmarks collector
 * (Phase 7) depends on, and records a raw response as a test fixture:
 *
 *   fixtures/data/marketplace-category-response.json
 *
 * Verified contract (see docs/decisions/p0-discovery-and-decisions.md):
 *   - filterType 5 = Category  → value is the exact category label ("AI", "Chat", ...)
 *   - filterType 7 = ExtensionName → value is a full id ("publisher.extension")
 *   - flags 914 does NOT return `categories` (null); flags 918 (= 914 | 4
 *     IncludeCategoryAndTags) does.
 *   - Paging lives on the *filter* object (pageNumber/pageSize/sortBy/sortOrder),
 *     not on the request root and not in a nested `pagingInfo`.
 *   - Category labels are matched case-insensitively and are always returned in
 *     English; categories are evaluated against `en-us`, so the collector pins
 *     `Accept-Language: en-us`.
 *   - An unknown category is an HTTP 400 error payload (no `results`), which the
 *     collector must treat as "no peers", not as a crash.

 *
 * Usage:
 *   node scripts/spike-marketplace-category.mjs                       # record fixture
 *   node scripts/spike-marketplace-category.mjs --probe               # re-verify contract
 *   node scripts/spike-marketplace-category.mjs --dry-run             # print request body
 *   node scripts/spike-marketplace-category.mjs --category Chat --page-size 10
 *   node scripts/spike-marketplace-category.mjs --extension Veverke.chatwizard,ms-python.python
 *
 * Options:
 *   --category <name>    category to query (default: AI)
 *   --page <n>           1-based page number (default: 1)
 *   --page-size <n>      peers per page (default: 5; production collector uses 25)
 *   --flags <n>          gallery flag bitmask (default: 918 = 914 | IncludeCategoryAndTags)
 *   --out <path>         fixture path (default: fixtures/data/marketplace-category-response.json)
 *   --extension <ids>    resolve categories for comma-separated extension ids (no file written)
 *   --probe              run the contract probe (no file written)
 *   --dry-run            print the request body only (no network call)
 *
 * Local note: when the machine trusts a corporate root CA that Node does not,
 * run with `node --use-system-ca scripts/spike-marketplace-category.mjs`.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const GALLERY_QUERY_URL =
  'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery'
const GALLERY_ACCEPT = 'application/json;api-version=7.2-preview.1'

/**
 * Categories are evaluated against `en-us`; pin it so labels never depend on the
 * caller's locale (an unknown category error also names the language).
 */
const GALLERY_LANGUAGE = 'en-us'

/** gallery `filterType` values used by this repo (verified in Phase 0). */
const FILTER_TYPE = {
  category: 5,
  extensionName: 7,
}

/** gallery flag bitmasks used by this repo (verified in Phase 0). */
const FLAGS = {
  /** Existing `collect/marketplace.ts` flags — no categories, no tags. */
  base: 914,
  /** 914 | IncludeCategoryAndTags — response carries `categories`. */
  withCategories: 918,
}

/** gallery `sortBy` value for InstallCount (descending with sortOrder 0). */
const SORT_BY_INSTALLS = 4

const DEFAULT_OUT = resolve(
  root,
  'fixtures',
  'data',
  'marketplace-category-response.json'
)

function buildCategoryQuery({ category, page, pageSize, flags }) {
  return {
    filters: [
      {
        criteria: [{ filterType: FILTER_TYPE.category, value: category }],
        pageNumber: page,
        pageSize,
        sortBy: SORT_BY_INSTALLS,
        sortOrder: 0,
      },
    ],
    assetTypes: [],
    flags,
  }
}

function buildExtensionQuery({ extensionId, flags }) {
  return {
    filters: [
      { criteria: [{ filterType: FILTER_TYPE.extensionName, value: extensionId }] },
    ],
    assetTypes: [],
    flags,
  }
}

async function queryGallery(body) {
  const response = await fetch(GALLERY_QUERY_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'Content-Type': 'application/json',
      Accept: GALLERY_ACCEPT,
      'Accept-Language': GALLERY_LANGUAGE,
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(
      `[spike] gallery query failed: ${response.status} ${response.statusText}${text ? ` - ${text}` : ''}`
    )
  }

  return response.json()
}

function firstExtensions(response) {
  return response?.results?.[0]?.extensions ?? []
}

function getStatistic(extension, name) {
  const statistics = extension?.statistics ?? []
  const stat = statistics.find((s) => s.statisticName === name)
  return typeof stat?.value === 'number' ? stat.value : null
}

function summarize(response) {
  return firstExtensions(response).map((extension) => ({
    id: `${extension?.publisher?.publisherName}.${extension?.extensionName}`,
    displayName: extension?.displayName ?? null,
    categories: extension?.categories ?? null,
    installs: getStatistic(extension, 'install'),
    averageRating: getStatistic(extension, 'averagerating'),
    ratingCount: getStatistic(extension, 'ratingcount'),
    latestVersion: extension?.versions?.[0]?.version ?? null,
  }))
}

function formatNumber(value) {
  return typeof value === 'number' ? value.toLocaleString('en-US') : '—'
}

function printSummary(rows) {
  console.log(`\nReturned ${rows.length} extension(s):`)
  for (const row of rows) {
    const categories =
      row.categories === null ? '<null>' : `[${row.categories.join(', ')}]`
    console.log(
      `  ${row.id}  installs=${formatNumber(row.installs)}  ` +
        `rating=${formatNumber(row.averageRating)}(${formatNumber(row.ratingCount)})  ` +
        `version=${row.latestVersion ?? '—'}  categories=${categories}`
    )
  }
}

async function runProbe(category) {
  console.log(`Probing gallery contract with category "${category}"…\n`)

  const query = (value, page, pageSize, flags) =>
    buildCategoryQuery({ category: value, page, pageSize, flags })

  const checks = []

  const legacyRows = summarize(await queryGallery(query(category, 1, 3, FLAGS.base)))
  checks.push({
    check: `flags ${FLAGS.base} returns categories`,
    expected: 'no — categories are null',
    observed: legacyRows.every((row) => row.categories === null)
      ? 'no — categories are null'
      : 'yes — categories present',
    pass: legacyRows.every((row) => row.categories === null),
  })

  const categoryRows = summarize(
    await queryGallery(query(category, 1, 3, FLAGS.withCategories))
  )
  checks.push({
    check: `flags ${FLAGS.withCategories} returns categories`,
    expected: 'yes — every extension has categories',
    observed: categoryRows.every(
      (row) => Array.isArray(row.categories) && row.categories.length > 0
    )
      ? 'yes — every extension has categories'
      : 'no — some extensions lack categories',
    pass: categoryRows.every(
      (row) => Array.isArray(row.categories) && row.categories.length > 0
    ),
  })

  const matching = categoryRows.filter((row) => row.categories?.includes(category))
  checks.push({
    check: 'category filter only returns peers in that category',
    expected: `all ${categoryRows.length} match "${category}"`,
    observed: `${matching.length}/${categoryRows.length} match "${category}"`,
    pass: categoryRows.length > 0 && matching.length === categoryRows.length,
  })

  checks.push({
    check: 'filter-level pageSize is honored',
    expected: '3 extensions for pageSize=3',
    observed: `${categoryRows.length} extensions for pageSize=3`,
    pass: categoryRows.length === 3,
  })

  const secondPage = summarize(
    await queryGallery(query(category, 2, 3, FLAGS.withCategories))
  )
  const firstPageIds = new Set(categoryRows.map((row) => row.id))
  const overlap = secondPage.filter((row) => firstPageIds.has(row.id))
  checks.push({
    check: 'pageNumber walks the peer list without overlap',
    expected: '3 extensions, 0 overlapping ids on page 2',
    observed: `${secondPage.length} extensions, ${overlap.length} overlapping ids`,
    pass: secondPage.length === 3 && overlap.length === 0,
  })

  const lowerCaseRows = summarize(
    await queryGallery(query(category.toLowerCase(), 1, 3, FLAGS.withCategories))
  )
  const samePeers =
    lowerCaseRows.length === categoryRows.length &&
    lowerCaseRows.every((row, index) => row.id === categoryRows[index].id)
  checks.push({
    check: 'category matching is case-insensitive (canonical label still returned)',
    expected: `"${category.toLowerCase()}" returns the same peers as "${category}"`,
    observed: samePeers
      ? 'same peers, canonical labels'
      : `${lowerCaseRows.length} peers, ids differ`,
    pass: samePeers,
  })

  let unknownCategoryError = ''
  try {
    await queryGallery(query('ZZZ NotACategory', 1, 1, FLAGS.withCategories))
  } catch (error) {
    unknownCategoryError = error instanceof Error ? error.message : String(error)
  }
  checks.push({
    check: 'unknown category fails with an HTTP 400 error payload (no results)',
    expected: 'HTTP 400 with an "is not available" message',
    observed: unknownCategoryError || 'no error raised — treat as a regression',
    pass: unknownCategoryError.includes('400'),
  })

  let allPassed = true
  for (const { check, expected, observed, pass } of checks) {
    allPassed = allPassed && pass
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${check}`)
    console.log(`      expected: ${expected}`)
    console.log(`      observed: ${observed}`)
  }

  console.log('\nSample peer rows (page 1, pageSize 3):')
  printSummary(categoryRows)

  console.log(
    `\nProbe ${allPassed ? 'passed' : 'FAILED'} — contract recorded in docs/decisions/p0-discovery-and-decisions.md`
  )
  if (!allPassed) process.exitCode = 1
}

async function resolveExtensions(ids, flags) {
  console.log(`Resolving categories for ${ids.length} extension id(s)…\n`)
  const rows = []
  for (const id of ids) {
    const response = await queryGallery(buildExtensionQuery({ extensionId: id, flags }))
    const [extension] = firstExtensions(response)
    if (!extension) {
      console.log(`  ${id}  NOT FOUND`)
      continue
    }
    rows.push(...summarize({ results: [{ extensions: [extension] }] }))
  }
  printSummary(rows)
}

async function main() {
  const { values } = parseArgs({
    options: {
      category: { type: 'string', default: 'AI' },
      page: { type: 'string', default: '1' },
      'page-size': { type: 'string', default: '5' },
      flags: { type: 'string', default: String(FLAGS.withCategories) },
      out: { type: 'string', default: DEFAULT_OUT },
      extension: { type: 'string' },
      probe: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
    },
  })

  const flags = Number.parseInt(values.flags, 10)
  if (!Number.isFinite(flags)) throw new Error(`Invalid --flags: ${values.flags}`)

  if (values.probe) {
    await runProbe(values.category)
    return
  }

  if (values.extension) {
    const ids = values.extension
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
    await resolveExtensions(ids, flags)
    return
  }

  const page = Number.parseInt(values.page, 10)
  const pageSize = Number.parseInt(values['page-size'], 10)
  if (!Number.isFinite(page) || page < 1) {
    throw new Error(`Invalid --page: ${values.page}`)
  }
  if (!Number.isFinite(pageSize) || pageSize < 1) {
    throw new Error(`Invalid --page-size: ${values['page-size']}`)
  }

  const body = buildCategoryQuery({
    category: values.category,
    page,
    pageSize,
    flags,
  })

  if (values['dry-run']) {
    console.log(JSON.stringify(body, null, 2))
    return
  }

  console.log(`Recording raw gallery response for category "${values.category}"…`)
  const response = await queryGallery(body)

  const outPath = resolve(values.out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify(response, null, 2)}\n`, 'utf-8')

  printSummary(summarize(response))
  console.log(`\nWrote ${outPath}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
