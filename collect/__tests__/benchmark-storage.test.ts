// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  benchmarkCategoryPath,
  benchmarkDir,
  benchmarkIndexPath,
  ensureBenchmarkDir,
  listBenchmarkCategories,
  parseBenchmarkIndex,
  readBenchmarkCategory,
  readBenchmarkIndex,
  removeBenchmarkCategory,
  setDataDir,
  writeBenchmarkCategory,
  writeBenchmarkIndex,
} from '../storage.js';
import type { BenchmarkIndex, BenchmarkSnapshot } from '../../src/types/schema.js';

/**
 * Benchmark storage helpers (P7-04).
 *
 * Every test builds its own temp data directory and its own snapshot, so nothing
 * depends on the committed `data/benchmarks/*` files. The suite also proves the
 * guards that keep a hand-edited file from making the index point outside
 * `data/benchmarks/` or from being trusted as valid data.
 */

const SNAPSHOT: BenchmarkSnapshot = {
  capturedAt: '2026-11-30T06:00:00.000Z',
  category: 'AI',
  population: 42,
  peers: [
    {
      id: 'publisher.extension',
      displayName: 'Extension',
      installs: 10,
      averageRating: null,
      ratingCount: 0,
      githubStars: null,
    },
  ],
};

const INDEX: BenchmarkIndex = {
  generatedAt: '2026-11-30T06:10:00.000Z',
  categories: [
    {
      category: 'AI',
      slug: 'ai',
      file: 'ai.json',
      population: 42,
      peerCount: 1,
      firstCapturedAt: SNAPSHOT.capturedAt,
      lastCapturedAt: SNAPSHOT.capturedAt,
      snapshotCount: 1,
      lowCoverage: true,
    },
  ],
};

describe('benchmark storage', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'vscode-analytics-bench-storage-')
    );
    setDataDir(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('resolves the benchmarks directory inside the data directory', () => {
    expect(benchmarkDir()).toBe(path.join(tmpDir, 'benchmarks'));
    expect(benchmarkIndexPath()).toBe(
      path.join(tmpDir, 'benchmarks', 'index.json')
    );

    ensureBenchmarkDir();
    expect(fs.existsSync(benchmarkDir())).toBe(true);
    // Idempotent: a second call on an existing directory is a no-op.
    ensureBenchmarkDir();
    expect(fs.existsSync(benchmarkDir())).toBe(true);
  });

  it('maps a category file and refuses unsafe slugs', () => {
    expect(benchmarkCategoryPath('scm-providers')).toBe(
      path.join(benchmarkDir(), 'scm-providers.json')
    );
    expect(() => benchmarkCategoryPath('../escape')).toThrow(
      /Invalid benchmark category slug/
    );
    expect(() => benchmarkCategoryPath('Bad Slug')).toThrow(
      /Invalid benchmark category slug/
    );
    expect(() => benchmarkCategoryPath('')).toThrow(
      /Invalid benchmark category slug/
    );
  });

  it('round-trips the index with a trailing newline', () => {
    expect(readBenchmarkIndex()).toBeNull();

    writeBenchmarkIndex(INDEX);

    expect(fs.readFileSync(benchmarkIndexPath(), 'utf-8').endsWith('\n')).toBe(
      true
    );
    expect(readBenchmarkIndex()).toEqual(INDEX);
  });

  it('returns null for an index that is not JSON or has an invalid shape', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    ensureBenchmarkDir();
    fs.writeFileSync(benchmarkIndexPath(), '{ not json');
    expect(readBenchmarkIndex()).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('not valid JSON'));

    fs.writeFileSync(
      benchmarkIndexPath(),
      JSON.stringify({ generatedAt: '2026-11-30T06:10:00.000Z', categories: {} })
    );
    expect(readBenchmarkIndex()).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('invalid shape'));

    warn.mockRestore();
  });

  it('accepts only index entries that point at a safe category file', () => {
    const base = INDEX.categories[0];

    expect(parseBenchmarkIndex(INDEX)).toEqual(INDEX);
    expect(parseBenchmarkIndex(null)).toBeNull();
    expect(parseBenchmarkIndex('index')).toBeNull();
    expect(parseBenchmarkIndex({ categories: [] })).toBeNull();
    expect(parseBenchmarkIndex({ generatedAt: 1, categories: [] })).toBeNull();
    expect(parseBenchmarkIndex({ generatedAt: 'now' })).toBeNull();

    const invalidEntries: Array<Record<string, unknown>> = [
      { ...base, category: 1 },
      { ...base, slug: 'Not A Slug' },
      { ...base, slug: 42 },
      { ...base, file: 'index.json' },
      { ...base, file: 'nested/ai.json' },
      { ...base, file: 'ai.txt' },
      { ...base, file: 5 },
      { ...base, peerCount: Number.NaN },
      { ...base, firstCapturedAt: 1 },
      { ...base, lastCapturedAt: 1 },
      { ...base, snapshotCount: '1' },
      { ...base, population: 'many' },
      { ...base, lowCoverage: 'yes' },
    ];
    for (const entry of invalidEntries) {
      expect(
        parseBenchmarkIndex({ generatedAt: 'now', categories: [entry] })
      ).toBeNull();
    }

    // `population` and `lowCoverage` are optional and may be absent.
    const minimal = {
      category: base.category,
      slug: base.slug,
      file: base.file,
      peerCount: base.peerCount,
      firstCapturedAt: base.firstCapturedAt,
      lastCapturedAt: base.lastCapturedAt,
      snapshotCount: base.snapshotCount,
    };
    expect(
      parseBenchmarkIndex({ generatedAt: 'now', categories: [minimal] })
    ).toEqual({ generatedAt: 'now', categories: [minimal] });
  });

  it('writes and reads one category file', () => {
    expect(readBenchmarkCategory('ai')).toEqual([]);

    writeBenchmarkCategory('ai', [SNAPSHOT]);

    expect(
      fs.readFileSync(benchmarkCategoryPath('ai'), 'utf-8').endsWith('\n')
    ).toBe(true);
    expect(readBenchmarkCategory('ai')).toEqual([SNAPSHOT]);
  });

  it('rejects malformed category files instead of returning partial data', () => {
    ensureBenchmarkDir();

    fs.writeFileSync(benchmarkCategoryPath('ai'), 'oops');
    expect(() => readBenchmarkCategory('ai')).toThrow(/not valid JSON/);

    fs.writeFileSync(benchmarkCategoryPath('ai'), JSON.stringify({ peers: [] }));
    expect(() => readBenchmarkCategory('ai')).toThrow(/invalid snapshot shape/);

    const invalidSnapshots: unknown[] = [
      { capturedAt: 'not-a-date', peers: [] },
      { capturedAt: SNAPSHOT.capturedAt, peers: {} },
      { capturedAt: SNAPSHOT.capturedAt, peers: [], category: 7 },
      { capturedAt: SNAPSHOT.capturedAt, peers: [], population: 'many' },
    ];
    for (const snapshot of invalidSnapshots) {
      fs.writeFileSync(benchmarkCategoryPath('ai'), JSON.stringify([snapshot]));
      expect(() => readBenchmarkCategory('ai')).toThrow(
        /invalid snapshot shape/
      );
    }
  });

  it('removes a category file and reports whether it existed', () => {
    writeBenchmarkCategory('ai', [SNAPSHOT]);

    expect(removeBenchmarkCategory('ai')).toBe(true);
    expect(fs.existsSync(benchmarkCategoryPath('ai'))).toBe(false);
    expect(removeBenchmarkCategory('ai')).toBe(false);
  });

  it('lists only safe category slugs from disk', () => {
    expect(listBenchmarkCategories()).toEqual([]);

    ensureBenchmarkDir();
    writeBenchmarkCategory('ai', [SNAPSHOT]);
    writeBenchmarkCategory('scm-providers', [SNAPSHOT]);
    writeBenchmarkIndex(INDEX);
    fs.writeFileSync(path.join(benchmarkDir(), 'Bad Slug.json'), '[]');
    fs.writeFileSync(path.join(benchmarkDir(), 'notes.txt'), 'x');
    fs.mkdirSync(path.join(benchmarkDir(), 'nested.json'));

    expect(listBenchmarkCategories()).toEqual(['ai', 'scm-providers']);
  });
});
