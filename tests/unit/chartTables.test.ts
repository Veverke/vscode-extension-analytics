import { describe, expect, it } from 'vitest';
import {
  buildDataTable,
  EMPTY_CELL,
  formatTableCount,
  formatTableDate,
  formatTableDecimal,
  formatTablePercent,
  githubSeriesTable,
  installSeriesTable,
  ratingSeriesTable,
  velocitySeriesTable,
} from '../../src/utils/chartTables';
import { makePoint, makeSeries } from './helpers/series';
import { computeVelocity } from '../../src/metrics/velocity';

describe('chartTables — formatting helpers', () => {
  it('formats dates as UTC calendar days and keeps unparsable input', () => {
    expect(formatTableDate('2026-06-02T00:00:00.000Z')).toBe('2026-06-02');
    expect(formatTableDate('not-a-date')).toBe('not-a-date');
    expect(formatTableDate(null)).toBe(EMPTY_CELL);
    expect(formatTableDate(undefined)).toBe(EMPTY_CELL);
  });

  it('never invents a number for a missing measure', () => {
    expect(formatTableCount(12345)).toBe('12,345');
    expect(formatTableCount(null)).toBe(EMPTY_CELL);
    expect(formatTableCount(undefined)).toBe(EMPTY_CELL);
    expect(formatTableCount(Number.NaN)).toBe(EMPTY_CELL);
    expect(formatTableDecimal(4.5678)).toBe('4.57');
    expect(formatTableDecimal(4.5678, 1)).toBe('4.6');
    expect(formatTableDecimal(null)).toBe(EMPTY_CELL);
    expect(formatTablePercent(12.34)).toBe('+12.3%');
    expect(formatTablePercent(-5)).toBe('-5.0%');
    expect(formatTablePercent(null)).toBe(EMPTY_CELL);
  });
});

describe('chartTables — buildDataTable', () => {
  it('keeps well-formed rows and drops rows of the wrong width', () => {
    const spec = buildDataTable(
      'Caption',
      [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B', align: 'end' },
      ],
      [
        ['one', 1],
        ['wrong width only'],
        ['two', 2],
      ]
    );

    expect(spec.caption).toBe('Caption');
    expect(spec.columns).toHaveLength(2);
    expect(spec.rows).toEqual([
      ['one', 1],
      ['two', 2],
    ]);
  });

  it('keeps an empty row list empty (the component says so instead of faking rows)', () => {
    expect(buildDataTable('Caption', [{ key: 'a', label: 'A' }], []).rows).toEqual([]);
  });
});

describe('chartTables — series builders', () => {
  it('lists every collected install sample with the Open VSX placeholder', () => {
    const data = [
      makePoint('2026-06-01T00:00:00.000Z', { installs: 1_200 }),
      makePoint('2026-06-02T00:00:00.000Z', { installs: 1_260, downloads: 40 }),
    ];

    const table = installSeriesTable(data, 'Installs');

    expect(table.caption).toBe('Installs');
    expect(table.columns.map((column) => column.label)).toEqual([
      'Date',
      'Marketplace installs',
      'Open VSX downloads',
    ]);
    expect(table.rows).toEqual([
      ['2026-06-01', '1,200', EMPTY_CELL],
      ['2026-06-02', '1,260', '40'],
    ]);
  });

  it('lists rating and rating count, using the placeholder when unrated', () => {
    const data = [
      makePoint('2026-06-01T00:00:00.000Z', { installs: 10, rating: 4.5, ratingCount: 3 }),
      makePoint('2026-06-02T00:00:00.000Z', { installs: 20 }),
    ];

    expect(ratingSeriesTable(data).rows).toEqual([
      ['2026-06-01', '4.50', '3'],
      ['2026-06-02', EMPTY_CELL, '0'],
    ]);
  });

  it('lists GitHub signals and keeps a missing channel explicit', () => {
    const data = [
      makePoint('2026-06-01T00:00:00.000Z', {
        installs: 10,
        stars: 5,
        forks: 2,
        contributions: 7,
      }),
      makePoint('2026-06-02T00:00:00.000Z', { installs: 20 }),
    ];

    expect(githubSeriesTable(data).rows).toEqual([
      ['2026-06-01', '5', '2', '7'],
      ['2026-06-02', EMPTY_CELL, EMPTY_CELL, EMPTY_CELL],
    ]);
  });

  it('uses the same velocity the velocity chart computes', () => {
    const data = makeSeries({ count: 3, installsAt: 100, installsStep: 24 });

    const table = velocitySeriesTable(data);

    expect(table.rows.map((row) => row[0])).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(table.rows).toHaveLength(data.length);
    // Same numbers the chart plots; a sample the metric cannot measure is an
    // explicit placeholder rather than a zero.
    const velocities = computeVelocity(data);
    expect(table.rows.map((row) => row[1])).toEqual([
      ...velocities.map((velocity) => velocity.toLocaleString('en-US')),
      EMPTY_CELL,
    ]);
  });

  it('produces the same output for the same input (determinism)', () => {
    const data = makeSeries({ count: 12, starsAt: 10 });
    expect(githubSeriesTable(data)).toEqual(githubSeriesTable(data));
  });
});
