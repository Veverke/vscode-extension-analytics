import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  BenchmarkIndex,
  BenchmarkIndexEntry,
  BenchmarkSnapshot,
  ExtensionRegistry,
  DataPoint,
  GitHubContributorsSnapshot,
  ReleaseEntry,
} from '../src/types/schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');

let dataDir = DEFAULT_DATA_DIR;

export function setDataDir(dir: string): void {
  dataDir = dir;
}

export function getDataDir(): string {
  return dataDir;
}

export function ensureDataDir(dir?: string): void {
  const target = dir ?? dataDir;
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
}

/**
 * Derives the subdirectory path for an extension from its ID (e.g. "Veverke.chatwizard").
 * Returns e.g. "data/Veverke/chatwizard".
 */
export function extensionDir(extensionId: string): string {
  const parts = extensionId.split('.');
  return path.join(getDataDir(), parts[0], parts.slice(1).join('.'));
}

/**
 * Ensures the extension's data subdirectory exists.
 */
export function ensureExtensionDir(extensionId: string): string {
  const dir = extensionDir(extensionId);
  ensureDataDir(dir);
  return dir;
}

export function readExtensionRegistry(): ExtensionRegistry {
  const filePath = path.join(dataDir, 'extensions.json');
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content) as ExtensionRegistry;
}

export function writeExtensionRegistry(registry: ExtensionRegistry): void {
  ensureDataDir();
  const filePath = path.join(dataDir, 'extensions.json');
  fs.writeFileSync(filePath, JSON.stringify(registry, null, 2), 'utf-8');
}

export function readTimeSeries(extensionId: string): DataPoint[] {
  const filePath = path.join(extensionDir(extensionId), 'data.json');
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content) as DataPoint[];
}

export function appendDataPoint(extensionId: string, point: DataPoint): void {
  const dir = ensureExtensionDir(extensionId);
  const existing = readTimeSeries(extensionId);
  existing.push(point);
  const filePath = path.join(dir, 'data.json');
  fs.writeFileSync(filePath, JSON.stringify(existing, null, 2), 'utf-8');
}

export function readReleases(extensionId: string): ReleaseEntry[] {
  const filePath = path.join(extensionDir(extensionId), 'releases.json');
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content) as ReleaseEntry[];
}

/**
 * Reads the per-contributor snapshot (`contributors.json`).
 *
 * Returns `null` when the file is missing, unreadable, or not valid JSON: the
 * collector then treats the run as "no cache yet" and rewrites the file, and
 * the UI shows its "not collected yet" state.
 */
export function readContributors(
  extensionId: string
): GitHubContributorsSnapshot | null {
  const filePath = path.join(extensionDir(extensionId), 'contributors.json');
  if (!fs.existsSync(filePath)) return null;

  const content = fs.readFileSync(filePath, 'utf-8');
  try {
    return JSON.parse(content) as GitHubContributorsSnapshot;
  } catch {
    console.warn('[storage] contributors.json is not valid JSON; it will be rebuilt.');
    return null;
  }
}

export function writeContributors(
  extensionId: string,
  snapshot: GitHubContributorsSnapshot
): void {
  const dir = ensureExtensionDir(extensionId);
  const filePath = path.join(dir, 'contributors.json');
  fs.writeFileSync(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf-8');
}


/* ============================================================
   Benchmark storage (P7-04)
   ============================================================ */

const BENCHMARKS_DIRNAME = 'benchmarks'
const BENCHMARK_INDEX_FILENAME = 'index.json'
const SAFE_SLUG = /^[a-z0-9][a-z0-9-]*$/

/** Directory holding `index.json` and the per-category snapshot files. */
export function benchmarkDir(): string {
  return path.join(getDataDir(), BENCHMARKS_DIRNAME)
}

export function ensureBenchmarkDir(): string {
  const dir = benchmarkDir()
  ensureDataDir(dir)
  return dir
}

/** Absolute path of `data/benchmarks/index.json`. */
export function benchmarkIndexPath(): string {
  return path.join(benchmarkDir(), BENCHMARK_INDEX_FILENAME)
}

/**
 * Absolute path of one category file.
 * Rejects anything that is not a plain slug, so a malformed category can never
 * escape the benchmarks directory or overwrite the index.
 */
export function benchmarkCategoryPath(slug: string): string {
  if (!SAFE_SLUG.test(slug)) {
    throw new Error(`[storage] Invalid benchmark category slug: ${slug}`)
  }
  return path.join(benchmarkDir(), `${slug}.json`)
}

function isBenchmarkIndexEntry(value: unknown): value is BenchmarkIndexEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.category === 'string' &&
    typeof entry.slug === 'string' &&
    SAFE_SLUG.test(entry.slug) &&
    typeof entry.file === 'string' &&
    /^[a-z0-9][a-z0-9-]*\.json$/.test(entry.file) &&
    entry.file !== BENCHMARK_INDEX_FILENAME &&
    typeof entry.peerCount === 'number' &&
    Number.isFinite(entry.peerCount) &&
    typeof entry.firstCapturedAt === 'string' &&
    typeof entry.lastCapturedAt === 'string' &&
    typeof entry.snapshotCount === 'number' &&
    Number.isFinite(entry.snapshotCount) &&
    (entry.population === undefined ||
      (typeof entry.population === 'number' && Number.isFinite(entry.population))) &&
    (entry.lowCoverage === undefined || typeof entry.lowCoverage === 'boolean')
  )
}

/**
 * Parses and validates `index.json`. Returns `null` for a shape the collector
 * must regenerate instead of trusting, so a hand-edited file cannot make the
 * index point at a missing or unsafe category.
 */
export function parseBenchmarkIndex(raw: unknown): BenchmarkIndex | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.generatedAt !== 'string' || !Array.isArray(value.categories)) {
    return null
  }
  if (!value.categories.every(isBenchmarkIndexEntry)) return null
  return {
    generatedAt: value.generatedAt,
    categories: value.categories.map((entry) => ({ ...entry })),
  }
}

/** Reads the benchmark index; `null` when missing or structurally invalid. */
export function readBenchmarkIndex(): BenchmarkIndex | null {
  const filePath = benchmarkIndexPath()
  if (!fs.existsSync(filePath)) return null

  const content = fs.readFileSync(filePath, 'utf-8')
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    console.warn('[storage] Benchmark index is not valid JSON; it will be rebuilt.')
    return null
  }

  const index = parseBenchmarkIndex(raw)
  if (!index) {
    console.warn('[storage] Benchmark index has an invalid shape; it will be rebuilt.')
  }
  return index
}

export function writeBenchmarkIndex(index: BenchmarkIndex): void {
  ensureBenchmarkDir()
  fs.writeFileSync(
    benchmarkIndexPath(),
    `${JSON.stringify(index, null, 2)}\n`,
    'utf-8'
  )
}

function isBenchmarkSnapshot(value: unknown): value is BenchmarkSnapshot {
  if (!value || typeof value !== 'object') return false
  const snapshot = value as Record<string, unknown>
  return (
    typeof snapshot.capturedAt === 'string' &&
    !Number.isNaN(Date.parse(snapshot.capturedAt)) &&
    Array.isArray(snapshot.peers) &&
    (snapshot.category === undefined || typeof snapshot.category === 'string') &&
    (snapshot.population === undefined ||
      (typeof snapshot.population === 'number' && Number.isFinite(snapshot.population)))
  )
}

/** Reads one category file; missing file → `[]`. Malformed content throws. */
export function readBenchmarkCategory(slug: string): BenchmarkSnapshot[] {
  const filePath = benchmarkCategoryPath(slug)
  if (!fs.existsSync(filePath)) return []

  const content = fs.readFileSync(filePath, 'utf-8')
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch (error) {
    throw new Error(
      `[storage] Benchmark category "${slug}" is not valid JSON: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  }

  if (!Array.isArray(raw) || !raw.every(isBenchmarkSnapshot)) {
    throw new Error(
      `[storage] Benchmark category "${slug}" has an invalid snapshot shape.`
    )
  }
  return raw
}

export function writeBenchmarkCategory(
  slug: string,
  snapshots: readonly BenchmarkSnapshot[]
): void {
  ensureBenchmarkDir()
  fs.writeFileSync(
    benchmarkCategoryPath(slug),
    `${JSON.stringify(snapshots, null, 2)}\n`,
    'utf-8'
  )
}

/** Removes one category file; returns `false` when it did not exist. */
export function removeBenchmarkCategory(slug: string): boolean {
  const filePath = benchmarkCategoryPath(slug)
  if (!fs.existsSync(filePath)) return false
  fs.unlinkSync(filePath)
  return true
}

/**
 * Lists category slugs present on disk (index excluded), independent of what
 * `index.json` claims. Used to prune categories no longer in the registry.
 */
export function listBenchmarkCategories(): string[] {
  const dir = benchmarkDir()
  if (!fs.existsSync(dir)) return []

  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.json') &&
        entry.name !== BENCHMARK_INDEX_FILENAME
    )
    .map((entry) => entry.name.slice(0, -'.json'.length))
    .filter((slug) => SAFE_SLUG.test(slug))
    .sort()
}

export function writeReleases(extensionId: string, releases: ReleaseEntry[]): void {
  const dir = ensureExtensionDir(extensionId);
  const filePath = path.join(dir, 'releases.json');
  fs.writeFileSync(filePath, JSON.stringify(releases, null, 2), 'utf-8');
}
