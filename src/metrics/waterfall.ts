import type { DataPoint, ReleaseEntry } from '../types/schema';
import { parseIsoDate } from '../utils/dateBuckets';
import {
  computeDailyInstalls,
  githubStarAccessor,
  marketplaceInstallAccessor,
  openVsxDownloadAccessor,
} from './dailyInstalls';
import { computeCorrelation } from './correlation';
import { buildSeries, changeBetween, installSeries, MS_PER_DAY } from './stats';
import { alignWeeklySeries, computeWeeklyDeltas } from './timeSeries';

/**
 * Acceleration waterfall (P0 §5.10, P8-03).
 *
 * Explains the change in install growth between two adjacent 30-day windows:
 *
 * ```text
 * start      = installsGained(previous 30 days)
 * end        = installsGained(current 30 days)
 * delta      = end − start
 * marketplace = currentMarketplaceDelta − previousMarketplaceDelta   (measured)
 * openVsx     = currentOpenVsxDelta − previousOpenVsxDelta           (measured)
 * release     = change in installs gained inside release windows     (estimate)
 * github      = change in the star-driven installs proxy             (estimate)
 * residual    = delta − (marketplace + openVsx + release + github)
 * ```
 *
 * The waterfall **always reconciles**: contributors + residual = delta. When the
 * residual accounts for more than half of the delta the result is flagged as
 * `unexplainedVariance`, so the UI can say "the model cannot attribute this"
 * instead of overclaiming. Measures and estimates are labelled separately — the
 * release and GitHub bars are attribution estimates, never measurements.
 */

/** Every threshold used by the waterfall, in one place (P0 §5.11). */
export const WATERFALL_THRESHOLDS = Object.freeze({
  /** Length of each compared window. */
  windowDays: 30,
  /** Residual share above which the change is called unexplained. */
  residualShareThreshold: 0.5,
  /** History needed to compare two complete windows. */
  minHistoryDays: 60,
});

/** How a contributor bar was obtained. */
export type WaterfallKind = 'measured' | 'estimate' | 'residual';

export type WaterfallContributorKey = 'marketplace' | 'openVsx' | 'release' | 'github' | 'residual';

export interface WaterfallContributor {
  key: WaterfallContributorKey;
  label: string;
  /** Signed change in installs gained between the two windows. */
  value: number;
  kind: WaterfallKind;
  /** What the bar measures, in one sentence. */
  description: string;
}

export interface AccelerationWaterfall {
  available: boolean;
  /** Why the waterfall is unavailable; `null` when it was computed. */
  reason: string | null;
  windowDays: number;
  /** ISO timestamp of the reference (latest collected) sample. */
  asOf: string | null;
  /** Installs gained in the previous window. */
  start: number;
  /** Installs gained in the current window. */
  end: number;
  /** `end − start`. */
  delta: number;
  /** Marketplace, Open VSX, release and GitHub contributors (in display order). */
  contributors: WaterfallContributor[];
  /** The bar that makes the waterfall reconcile. */
  residual: number;
  /** `|residual| ÷ |delta|`; `0` when the delta is zero. */
  residualShare: number;
  /** True when the residual dominates the delta. */
  unexplainedVariance: boolean;
  /** Attribution estimates that could not be measured. */
  missingEstimates: Array<'release' | 'github'>;
  /** True when `contributors + residual` equals the delta. */
  reconciles: boolean;
}

export interface WaterfallInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
}

const EMPTY: Omit<AccelerationWaterfall, 'reason'> = {
  available: false,
  windowDays: WATERFALL_THRESHOLDS.windowDays,
  asOf: null,
  start: 0,
  end: 0,
  delta: 0,
  contributors: [],
  residual: 0,
  residualShare: 0,
  unexplainedVariance: false,
  missingEstimates: [],
  reconciles: true,
};

/** Windows a release was the newest published version. */
interface ReleaseWindow {
  startMs: number;
  endMs: number;
}

function buildReleaseWindows(
  releases: readonly ReleaseEntry[],
  asOfMs: number
): ReleaseWindow[] {
  const dated = releases
    .map((release) => Date.parse(release.publishedAt))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);

  return dated.map((startMs, index) => ({
    startMs,
    endMs: index + 1 < dated.length ? dated[index + 1] : Math.max(asOfMs, startMs),
  }));
}

/** Installs gained on the days inside a release window, between `fromMs` and `toMs`. */
function installsInsideReleaseWindows(
  daily: readonly { date: string; installs: number }[],
  windows: readonly ReleaseWindow[],
  fromMs: number,
  toMs: number
): number {
  if (windows.length === 0) return 0;

  return daily.reduce((sum, day) => {
    const dayMs = parseIsoDate(day.date);
    if (!Number.isFinite(dayMs) || dayMs < fromMs || dayMs >= toMs) return sum;
    return windows.some((window) => dayMs >= window.startMs && dayMs < window.endMs)
      ? sum + day.installs
      : sum;
  }, 0);
}

/** Convenience constructor for one bar. */
function contributor(
  key: WaterfallContributorKey,
  label: string,
  value: number,
  kind: WaterfallKind,
  description: string
): WaterfallContributor {
  return { key, label, value, kind, description };
}

/**
 * Computes the acceleration waterfall for one extension.
 *
 * @param input - Time series plus optional releases (for the release estimate).
 * @returns A fully reconciled waterfall, or `available: false` with a reason.
 */
export function computeAccelerationWaterfall(input: WaterfallInput): AccelerationWaterfall {
  const windowDays = WATERFALL_THRESHOLDS.windowDays;
  const windowMs = windowDays * MS_PER_DAY;
  const releases = input.releases ?? [];

  const series = installSeries(input.data);
  if (series.length === 0) {
    return { ...EMPTY, reason: 'No install history has been collected yet.' };
  }

  const latest = series[series.length - 1];
  const asOfMs = latest.ms;
  const recentStartMs = asOfMs - windowMs;
  const priorStartMs = recentStartMs - windowMs;

  const end = changeBetween(series, recentStartMs, asOfMs);
  const start = changeBetween(series, priorStartMs, recentStartMs);

  if (start === null || end === null) {
    return {
      ...EMPTY,
      asOf: new Date(asOfMs).toISOString(),
      reason: `Comparing two ${windowDays}-day windows needs at least ${WATERFALL_THRESHOLDS.minHistoryDays} days of history.`,
    };
  }

  const delta = end - start;
  const missingEstimates: Array<'release' | 'github'> = [];

  // --- Measured: Marketplace installs (the channel the delta is measured on) --
  const marketplace = delta;

  // --- Measured: Open VSX downloads, a separate registry ---------------------
  const downloads = buildSeries(input.data, (point) => {
    const ms = Date.parse(point.ts);
    const value = openVsxDownloadAccessor(point);
    if (!Number.isFinite(ms) || typeof value !== 'number' || !Number.isFinite(value)) return null;
    return { ms, value };
  });
  let openVsx = 0;
  if (downloads.length > 0) {
    const recentDownloads = changeBetween(downloads, recentStartMs, asOfMs);
    const priorDownloads = changeBetween(downloads, priorStartMs, recentStartMs);
    openVsx =
      recentDownloads !== null && priorDownloads !== null ? recentDownloads - priorDownloads : 0;
  }

  // --- Estimate: installs gained inside release windows ---------------------
  const daily = computeDailyInstalls([...input.data]);
  const releaseWindows = buildReleaseWindows(releases, asOfMs);
  let release = 0;
  if (releaseWindows.length === 0) {
    missingEstimates.push('release');
  } else {
    release =
      installsInsideReleaseWindows(daily, releaseWindows, recentStartMs, asOfMs) -
      installsInsideReleaseWindows(daily, releaseWindows, priorStartMs, recentStartMs);
  }

  // --- Estimate: star-driven installs proxy ---------------------------------
  const installWeeks = computeWeeklyDeltas(input.data, marketplaceInstallAccessor, {
    clampNegative: false,
  });
  const starWeeks = computeWeeklyDeltas(input.data, githubStarAccessor);
  const aligned = alignWeeklySeries(starWeeks, installWeeks);
  const correlation = computeCorrelation(
    aligned.map((week) => week.a),
    aligned.map((week) => week.b)
  );
  const stars = buildSeries(input.data, (point) => {
    const ms = Date.parse(point.ts);
    const value = githubStarAccessor(point);
    if (!Number.isFinite(ms) || typeof value !== 'number' || !Number.isFinite(value)) return null;
    return { ms, value };
  });
  const recentStars = changeBetween(stars, recentStartMs, asOfMs);
  const priorStars = changeBetween(stars, priorStartMs, recentStartMs);
  const githubAvailable =
    correlation.r !== null && recentStars !== null && priorStars !== null;
  const github = githubAvailable
    ? correlation.r! * (recentStars! - priorStars!)
    : 0;
  if (!githubAvailable) missingEstimates.push('github');

  // --- Residual keeps the waterfall reconciled ------------------------------
  const residual = delta - (marketplace + openVsx + release + github);
  const residualShare = delta === 0 ? 0 : Math.abs(residual) / Math.abs(delta);
  const reconciledSum = marketplace + openVsx + release + github + residual;

  const contributors: WaterfallContributor[] = [
    contributor(
      'marketplace',
      'Marketplace installs',
      marketplace,
      'measured',
      'Change in Marketplace installs gained between the two 30-day windows (measured).'
    ),
    contributor(
      'openVsx',
      'Open VSX downloads',
      openVsx,
      'measured',
      'Change in Open VSX downloads gained — a separate registry, measured on its own (measured).'
    ),
    contributor(
      'release',
      'Release windows',
      release,
      'estimate',
      'Change in installs gained while a release was the newest version (attribution estimate).'
    ),
    contributor(
      'github',
      'Star-driven installs',
      github,
      'estimate',
      'Change in star-driven installs, proxied by the star/install correlation (attribution estimate).'
    ),
    contributor(
      'residual',
      'Unexplained variance',
      residual,
      'residual',
      'What the measured channels and the estimates do not account for.'
    ),
  ];

  return {
    available: true,
    reason: null,
    windowDays,
    asOf: new Date(asOfMs).toISOString(),
    start,
    end,
    delta,
    contributors,
    residual,
    residualShare,
    unexplainedVariance:
      delta !== 0 && residualShare > WATERFALL_THRESHOLDS.residualShareThreshold,
    missingEstimates,
    reconciles: Math.abs(reconciledSum - delta) < 1e-6,
  };
}

