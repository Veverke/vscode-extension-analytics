import type { DataPoint } from '../types/schema';
import { computeVelocity } from '../metrics/velocity';

/**
 * Data-table alternatives for charts (P9-05).
 *
 * Every chart in the workspaces has to be readable without seeing it, so each
 * one is paired with a table built from the *same* view model the chart draws.
 * The builders here are pure and live next to the other view helpers, so a
 * workspace never formats numbers itself and two charts of the same measure
 * cannot disagree about a value.
 */

/** Cell alignment; numbers are right-aligned so decimal points line up. */
export type DataTableAlign = 'start' | 'end';

export interface DataTableColumn {
  /** Stable identifier of the column (used as the React key). */
  key: string;
  label: string;
  align?: DataTableAlign;
}

/** A cell value; `'—'` is used for every measure that could not be computed. */
export type DataTableCell = string | number;

/** A table that can act as the accessible alternative of one chart. */
export interface DataTableSpec {
  /** Human description of the chart the table belongs to. */
  caption: string;
  columns: DataTableColumn[];
  rows: DataTableCell[][];
}

/** Placeholder for a measure that is genuinely unavailable (never a fake 0). */
export const EMPTY_CELL = '—';

/** Builds a spec from columns and rows, dropping rows of the wrong width. */
export function buildDataTable(
  caption: string,
  columns: DataTableColumn[],
  rows: DataTableCell[][]
): DataTableSpec {
  const width = columns.length;
  const usable = rows.filter((row) => row.length === width);
  return { caption, columns, rows: usable };
}

/** `YYYY-MM-DD` for an ISO timestamp; the raw value when it cannot be parsed. */
export function formatTableDate(iso: string | null | undefined): string {
  if (!iso) return EMPTY_CELL;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Thousands-separated integer, or the empty placeholder. */
export function formatTableCount(value: number | null | undefined): DataTableCell {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_CELL;
  return value.toLocaleString('en-US');
}

/** Fixed-decimal number, or the empty placeholder. */
export function formatTableDecimal(
  value: number | null | undefined,
  digits = 2
): DataTableCell {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_CELL;
  return value.toFixed(digits);
}

/** Signed percentage, e.g. `+12.3%`, or the empty placeholder. */
export function formatTablePercent(
  value: number | null | undefined,
  digits = 1
): DataTableCell {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_CELL;
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

/** Marketplace installs and Open VSX downloads over time (install history). */
export function installSeriesTable(
  data: readonly DataPoint[],
  caption = 'Install history'
): DataTableSpec {
  return buildDataTable(
    caption,
    [
      { key: 'date', label: 'Date' },
      { key: 'installs', label: 'Marketplace installs', align: 'end' },
      { key: 'downloads', label: 'Open VSX downloads', align: 'end' },
    ],
    data.map((point) => [
      formatTableDate(point.ts),
      formatTableCount(point.marketplace.installs),
      formatTableCount(point.openVsx?.downloads ?? null),
    ])
  );
}

/** Average rating and rating count over time. */
export function ratingSeriesTable(
  data: readonly DataPoint[],
  caption = 'Rating trend'
): DataTableSpec {
  return buildDataTable(
    caption,
    [
      { key: 'date', label: 'Date' },
      { key: 'rating', label: 'Average rating', align: 'end' },
      { key: 'count', label: 'Rating count', align: 'end' },
    ],
    data.map((point) => [
      formatTableDate(point.ts),
      formatTableDecimal(point.marketplace.averageRating),
      formatTableCount(point.marketplace.ratingCount),
    ])
  );
}

/** Stars, forks and non-owner contributions over time. */
export function githubSeriesTable(
  data: readonly DataPoint[],
  caption = 'Stars, forks, and contributions'
): DataTableSpec {
  return buildDataTable(
    caption,
    [
      { key: 'date', label: 'Date' },
      { key: 'stars', label: 'Stars', align: 'end' },
      { key: 'forks', label: 'Forks', align: 'end' },
      { key: 'contributions', label: 'Contributions', align: 'end' },
    ],
    data.map((point) => [
      formatTableDate(point.ts),
      formatTableCount(point.github?.stars ?? null),
      formatTableCount(point.github?.forks ?? null),
      formatTableCount(point.github?.contributions ?? null),
    ])
  );
}

/**
 * Install velocity per sample. Uses the same `computeVelocity` the velocity
 * chart uses, so the table and the bars can never disagree.
 */
export function velocitySeriesTable(
  data: readonly DataPoint[],
  caption = 'Install velocity'
): DataTableSpec {
  const velocities = computeVelocity([...data]);
  return buildDataTable(
    caption,
    [
      { key: 'date', label: 'Date' },
      { key: 'velocity', label: 'Velocity (installs/day)', align: 'end' },
    ],
    data.map((point, index) => [
      formatTableDate(point.ts),
      formatTableCount(velocities[index] ?? null),
    ])
  );
}
