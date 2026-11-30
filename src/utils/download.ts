import type { MonthlyRollup, ReleaseEntry } from '../types/schema';
import { computeMonthlyReleases } from '../metrics/monthlyReleases';

/**
 * Triggers a browser download for in-memory text content.
 * Extracted from `ExtensionDetail` so every workspace can share it.
 */
export function downloadBlob(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** CSV column order of the monthly report — unchanged from the legacy export. */
export const MONTHLY_CSV_HEADERS = [
  'YearMonth',
  'InstallsEndOfMonth',
  'InstallsGained',
  'Releases',
  'AvgRating',
  'RatingCountEndOfMonth',
  'OpenVsxDownloadsEndOfMonth',
  'DataPointsInMonth',
] as const;

/** Builds the monthly report CSV (including the release count per month). */
export function buildMonthlyCsv(
  rollups: readonly MonthlyRollup[],
  releases: readonly ReleaseEntry[] = []
): string {
  const releasesByMonth = computeMonthlyReleases([...releases]);
  const rows = rollups.map((rollup) =>
    [
      rollup.yearMonth,
      rollup.installsEndOfMonth,
      rollup.installsGained,
      releasesByMonth.get(rollup.yearMonth)?.count ?? 0,
      rollup.avgRating,
      rollup.ratingCountEndOfMonth,
      rollup.openVsxDownloadsEndOfMonth,
      rollup.dataPointsInMonth,
    ].join(',')
  );
  return [MONTHLY_CSV_HEADERS.join(','), ...rows].join('\n');
}

/** Downloads the monthly report as CSV. */
export function exportMonthlyCsv(
  rollups: readonly MonthlyRollup[],
  extensionId: string,
  releases: readonly ReleaseEntry[] = []
): void {
  downloadBlob(buildMonthlyCsv(rollups, releases), `${extensionId}-monthly.csv`, 'text/csv');
}

/** Downloads the raw monthly rollups as JSON. */
export function exportMonthlyJson(
  rollups: readonly MonthlyRollup[],
  extensionId: string
): void {
  downloadBlob(
    JSON.stringify(rollups, null, 2),
    `${extensionId}-monthly.json`,
    'application/json'
  );
}
