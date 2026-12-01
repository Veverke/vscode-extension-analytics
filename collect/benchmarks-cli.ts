import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import type {
  BenchmarkPeer,
  ExtensionEntry,
  ExtensionRegistry,
} from '../src/types/schema.js'
import { runBenchmarks, type BenchmarkRunResult } from './benchmarks.js'
import { resolveRegistryCategories } from './categories.js'
import { attachPeerStars } from './github-stars.js'
import {
  toCategoryPeer,
  type CategoryPeer,
  type CategoryPeerResult,
} from './marketplaceCatalog.js'
import {
  getDataDir,
  readExtensionRegistry,
  readTimeSeries,
  setDataDir,
} from './storage.js'

/**
 * Weekly benchmark collection entry point (P7-07).
 *
 * `npm run collect:benchmarks` performs the live run. `--dry-run` never calls
 * the network: it copies the registry into a temp directory and feeds synthetic
 * peers recorded in `fixtures/data/marketplace-category-response.json`, which is
 * how CI verifies that index/category files are valid without live API access.
 */

const USAGE = `Usage: tsx collect/benchmarks-cli.ts [options]

Options:
  --dry-run             Use the recorded fixture and a temp directory (no network)
  --out <dir>           Write to <dir> instead of data/
  --captured-at <iso>   Override the capture timestamp (deterministic runs)
  --max-peers <n>       Peers fetched per category (default 25)
  --retention-days <n>  Snapshot retention window (default 364)
  --help                Show this help

Environment:
  GITHUB_TOKEN          Optional; raises the GitHub rate limit for peer stars
`

export interface BenchmarksCliResult {
  exitCode: number
  dryRun: boolean
  outputDir: string
  result: BenchmarkRunResult
}

interface CliOptions {
  dryRun: boolean
  outDir: string | null
  capturedAt: string | null
  maxPeers: number
  retentionDays: number
  help: boolean
}

function parseCliOptions(argv: readonly string[]): CliOptions {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      'dry-run': { type: 'boolean', default: false },
      out: { type: 'string' },
      'captured-at': { type: 'string' },
      'max-peers': { type: 'string' },
      'retention-days': { type: 'string' },
      help: { type: 'boolean', default: false },
    },
    allowPositionals: false,
  })

  const maxPeers = Number.parseInt(values['max-peers'] ?? '25', 10)
  if (!Number.isFinite(maxPeers) || maxPeers < 1) {
    throw new Error(`Invalid --max-peers: ${values['max-peers']}`)
  }

  const retentionDays = Number.parseInt(values['retention-days'] ?? '364', 10)
  if (!Number.isFinite(retentionDays) || retentionDays < 1) {
    throw new Error(`Invalid --retention-days: ${values['retention-days']}`)
  }

  const capturedAt = values['captured-at'] ?? null
  if (capturedAt !== null && Number.isNaN(Date.parse(capturedAt))) {
    throw new Error(`Invalid --captured-at: ${capturedAt}`)
  }

  return {
    dryRun: values['dry-run'] === true,
    outDir: values.out ?? null,
    capturedAt,
    maxPeers,
    retentionDays,
    help: values.help === true,
  }
}

/** Turns a registry entry into its benchmark row from the latest sample. */
export function buildTargetPeer(entry: ExtensionEntry): BenchmarkPeer | null {
  const points = readTimeSeries(entry.id)
  if (points.length === 0) return null

  const latest = points[points.length - 1]
  const installs = latest.marketplace?.installs
  if (typeof installs !== 'number' || !Number.isFinite(installs)) return null

  return {
    id: entry.id,
    displayName: entry.displayName,
    installs: Math.max(0, installs),
    averageRating:
      typeof latest.marketplace.averageRating === 'number'
        ? latest.marketplace.averageRating
        : null,
    ratingCount: latest.marketplace.ratingCount ?? 0,
    githubStars: latest.github?.stars ?? null,
    ...(entry.githubRepo ? { githubRepo: entry.githubRepo } : {}),
    categories: entry.categories,
  }
}

interface FixtureGalleryResponse {
  results?: Array<{
    extensions?: unknown[]
    resultMetadata?: Array<{
      metadataType: string
      metadataItems?: Array<{ name: string; count: number }>
    }>
  }>
}

/**
 * Synthetic peers for `--dry-run`, read from the recorded Phase 0 fixture.
 * Not a product assumption: it only proves the pipeline writes valid files
 * without network access.
 */
export function loadFixturePeers(): {
  peers: CategoryPeer[]
  population: number | null
} {
  const fixtureUrl = new URL(
    '../fixtures/data/marketplace-category-response.json',
    import.meta.url
  )
  const raw = JSON.parse(fs.readFileSync(fixtureUrl, 'utf-8')) as FixtureGalleryResponse
  const resultGroup = raw.results?.[0]
  const peers = (resultGroup?.extensions ?? [])
    .map((extension) =>
      toCategoryPeer(extension as import('./marketplace.js').MarketplaceExtension)
    )
    .filter((peer): peer is CategoryPeer => peer !== null)

  const resultCount = (resultGroup?.resultMetadata ?? []).find(
    (entry) => entry.metadataType === 'ResultCount'
  )
  const total = resultCount?.metadataItems?.find((item) => item.name === 'TotalCount')

  return {
    peers,
    population:
      typeof total?.count === 'number' && Number.isFinite(total.count)
        ? total.count
        : null,
  }
}

/** Builds the no-network category adapter used by `--dry-run`. */
export function createDryRunFetchPeers(
  logger: (message: string) => void
): (category: string) => Promise<CategoryPeerResult> {
  const { peers, population } = loadFixturePeers()

  return async (category: string) => {
    const matching = peers.filter((peer) =>
      (peer.categories ?? []).some(
        (candidate) => candidate.toLowerCase() === category.toLowerCase()
      )
    )
    const selected = matching.length > 0 ? matching : peers
    if (matching.length === 0 && peers.length > 0) {
      logger(
        `[benchmarks] [dry-run] No fixture peers in "${category}"; using the recorded peers as synthetic data.`
      )
    }
    return {
      category,
      population: matching.length > 0 ? population : selected.length,
      peers: selected,
      pagesFetched: 1,
    }
  }
}

function prepareDryRunDir(options: CliOptions): string {
  const sourceDir = getDataDir()
  const outputDir =
    options.outDir ??
    fs.mkdtempSync(path.join(os.tmpdir(), 'vscode-analytics-benchmarks-'))

  fs.mkdirSync(outputDir, { recursive: true })
  fs.cpSync(sourceDir, outputDir, { recursive: true, force: true })
  return outputDir
}

function prepareLiveDir(options: CliOptions): string {
  if (!options.outDir) return getDataDir()

  const registryFile = path.join(options.outDir, 'extensions.json')
  if (!fs.existsSync(registryFile)) {
    throw new Error(
      `--out ${options.outDir} has no extensions.json; seed it with the registry first.`
    )
  }
  return options.outDir
}

/** Runs the CLI and returns its result (exported for tests). */
export async function runBenchmarksCli(
  argv: readonly string[] = process.argv.slice(2)
): Promise<BenchmarksCliResult> {
  const options = parseCliOptions(argv)
  const logger = (message: string) => console.log(message)

  if (options.help) {
    console.log(USAGE)
    return {
      exitCode: 0,
      dryRun: options.dryRun,
      outputDir: options.outDir ?? getDataDir(),
      result: {
        generatedAt: new Date().toISOString(),
        index: { generatedAt: new Date().toISOString(), categories: [] },
        sets: [],
        writtenCategories: [],
        prunedCategories: [],
        failures: [],
      },
    }
  }

  const outputDir = options.dryRun
    ? prepareDryRunDir(options)
    : prepareLiveDir(options)
  setDataDir(outputDir)

  const loaded = readExtensionRegistry()
  const registry: ExtensionRegistry = options.dryRun
    ? loaded
    : (
        await resolveRegistryCategories(loaded, {
          logger,
        })
      ).registry

  if (options.dryRun) {
    logger(
      `[benchmarks] [dry-run] Synthetic run against ${registry.length} registry entr${
        registry.length === 1 ? 'y' : 'ies'
      } in ${outputDir}`
    )
  }

  const githubToken = process.env.GITHUB_TOKEN ?? ''
  const result = await runBenchmarks({
    registry,
    capturedAt: options.capturedAt ?? undefined,
    maxPeers: options.maxPeers,
    retentionDays: options.retentionDays,
    fetchPeers: options.dryRun ? createDryRunFetchPeers(logger) : undefined,
    attachStars: options.dryRun
      ? undefined
      : async (peers) =>
          (await attachPeerStars(peers, { githubToken, logger })).peers,
    resolveTargetPeer: buildTargetPeer,
    logger,
  })

  const exitCode =
    result.failures.length > 0 && result.writtenCategories.length === 0 ? 1 : 0

  if (options.dryRun) {
    logger(`[benchmarks] [dry-run] Output written to ${outputDir}`)
    logger(
      `[benchmarks] [dry-run] Validated ${result.index.categories.length} index entries and ${result.writtenCategories.length} category file(s).`
    )
  }

  return { exitCode, dryRun: options.dryRun, outputDir, result }
}

/* v8 ignore next 12 */
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  runBenchmarksCli()
    .then(({ exitCode }) => {
      process.exitCode = exitCode
    })
    .catch((error: unknown) => {
      console.error(
        '[benchmarks] Fatal error:',
        error instanceof Error ? error.message : error
      )
      process.exitCode = 1
    })
}
