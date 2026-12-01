import type { MetricClock } from '../types/analytics';
import type { DataPoint, ReleaseEntry } from '../types/schema';
import { createMetricClock } from '../utils/metricClock';
import { MS_PER_DAY, MS_PER_HOUR } from './stats';

/**
 * Data quality assessment (P0 §4.5, P8-04).
 *
 * Answers "which signals are missing, stale, or too short?" before the user
 * trusts an analysis. Every check names the consequence of the gap — a missing
 * GitHub channel does not just hide stars, it removes the community component
 * from the health score and the correlation analysis.
 *
 * The report is deterministic: checks are emitted in a fixed order, the score is
 * a fixed deduction per status, and nothing here reads wall-clock time directly
 * (the clock carries it).
 */

/** Every threshold used by the assessment, in one place (P0 §5.11). */
export const DATA_QUALITY_THRESHOLDS = Object.freeze({
  /** Older than this many hours counts as stale. */
  staleHours: 48,
  /** Older than this many hours counts as critically stale. */
  criticalStaleHours: 96,
  /** A gap between consecutive samples longer than this is a collector gap. */
  gapHours: 24,
  /** A gap longer than this is critical on its own. */
  criticalGapHours: 72,
  /** More than this many gaps downgrade the report to critical. */
  maxGaps: 2,
  /** Fewer samples than this makes scores preliminary. */
  minDataPoints: 14,
  /** Less history than this makes forecasts and lifecycle unavailable. */
  minHistoryDays: 30,
  /** Deduction per status. */
  warningPenalty: 10,
  criticalPenalty: 25,
  /** Score at or above which the level is `good`. */
  goodScore: 80,
  /** Score at or above which the level is `fair`. */
  fairScore: 50,
});

export type DataQualityStatus = 'ok' | 'warning' | 'critical';

export type DataQualityCheckId =
  | 'openVsx'
  | 'github'
  | 'releases'
  /** Marketplace ratings; only emitted when none were collected. */
  | 'rating'
  | 'gaps'
  | 'staleness'
  | 'history';

/** One signal, checked. */
export interface DataQualityCheck {
  id: DataQualityCheckId;
  label: string;
  status: DataQualityStatus;
  /** What was found and what it costs, in one sentence. */
  detail: string;
  /** Workspace that explains or fixes the signal. */
  workspace: string;
}

export interface DataQualityReport {
  checks: DataQualityCheck[];
  /** 0–100: 100 minus the status penalties, clamped at 0. */
  score: number;
  level: 'good' | 'fair' | 'poor';
  /** Human labels of the channels that produced no data at all. */
  missingChannels: string[];
  /** True when the latest sample is older than the stale threshold. */
  stale: boolean;
  /** Largest gap between two consecutive samples, in hours. */
  largestGapHours: number;
  /** Number of gaps longer than the gap threshold. */
  gapCount: number;
  dataPoints: number;
  spanDays: number;
  /** ISO timestamp of the latest collected sample. */
  referenceAt: string;
}

export interface DataQualityInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
  /** Injectable clock; defaults to `createMetricClock(data)`. */
  clock?: MetricClock;
}

/** Checks that are always evaluated; the rating note is conditional. */
type AlwaysCheckedId = Exclude<DataQualityCheckId, 'rating'>;

const CHECK_ORDER: readonly AlwaysCheckedId[] = [
  'staleness',
  'gaps',
  'history',
  'openVsx',
  'github',
  'releases',
];

/** Sorted sample times (epoch ms) of the series, invalid timestamps dropped. */
function sampleTimes(data: readonly DataPoint[]): number[] {
  return data
    .map((point) => Date.parse(point.ts))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
}

function largestGap(times: readonly number[]): number {
  let largest = 0;
  for (let index = 1; index < times.length; index++) {
    largest = Math.max(largest, times[index] - times[index - 1]);
  }
  return largest;
}

function countGaps(times: readonly number[], thresholdHours: number): number {
  const thresholdMs = thresholdHours * MS_PER_HOUR;
  let gaps = 0;
  for (let index = 1; index < times.length; index++) {
    if (times[index] - times[index - 1] > thresholdMs) gaps += 1;
  }
  return gaps;
}

function levelFor(score: number): DataQualityReport['level'] {
  if (score >= DATA_QUALITY_THRESHOLDS.goodScore) return 'good';
  if (score >= DATA_QUALITY_THRESHOLDS.fairScore) return 'fair';
  return 'poor';
}

function hours(value: number): string {
  return `${Math.round(value)} h`;
}

function stalenessCheck(clock: MetricClock): DataQualityCheck {
  const stale = clock.hoursSinceLatestPoint > DATA_QUALITY_THRESHOLDS.staleHours;
  const critical = clock.hoursSinceLatestPoint > DATA_QUALITY_THRESHOLDS.criticalStaleHours;
  return {
    id: 'staleness',
    label: 'Data freshness',
    status: critical ? 'critical' : stale ? 'warning' : 'ok',
    detail: stale
      ? `The latest sample is ${hours(clock.hoursSinceLatestPoint)} old, past the ${DATA_QUALITY_THRESHOLDS.staleHours} h staleness threshold — recent charts may not show the current state.`
      : `The latest sample is ${hours(clock.hoursSinceLatestPoint)} old, inside the ${DATA_QUALITY_THRESHOLDS.staleHours} h freshness window.`,
    workspace: 'overview',
  };
}

function gapsCheck(times: readonly number[]): DataQualityCheck {
  const gapCount = countGaps(times, DATA_QUALITY_THRESHOLDS.gapHours);
  const largest = largestGap(times) / MS_PER_HOUR;

  if (gapCount === 0) {
    return {
      id: 'gaps',
      label: 'Collector cadence',
      status: 'ok',
      detail: `No gap between samples is longer than ${DATA_QUALITY_THRESHOLDS.gapHours} h.`,
      workspace: 'growth',
    };
  }

  const critical =
    largest > DATA_QUALITY_THRESHOLDS.criticalGapHours || gapCount > DATA_QUALITY_THRESHOLDS.maxGaps;
  return {
    id: 'gaps',
    label: 'Collector cadence',
    status: critical ? 'critical' : 'warning',
    detail: `${gapCount} gap${gapCount === 1 ? '' : 's'} longer than ${DATA_QUALITY_THRESHOLDS.gapHours} h; the largest is ${hours(largest)}. Growth spanning a gap is spread across the missing days.`,
    workspace: 'growth',
  };
}

function historyCheck(dataPoints: number, spanDays: number): DataQualityCheck {
  const short = dataPoints < DATA_QUALITY_THRESHOLDS.minDataPoints || spanDays < DATA_QUALITY_THRESHOLDS.minHistoryDays;
  return {
    id: 'history',
    label: 'History length',
    status: short ? 'warning' : 'ok',
    detail: short
      ? `${dataPoints} samples over ${Math.round(spanDays)} days — scores are preliminary and forecasts or lifecycle stages need ${DATA_QUALITY_THRESHOLDS.minHistoryDays} days.`
      : `${dataPoints} samples over ${Math.round(spanDays)} days, enough for scores, forecasts and lifecycle stages.`,
    workspace: 'overview',
  };
}

function channelCheck(
  id: 'openVsx' | 'github' | 'releases',
  label: string,
  present: boolean,
  detailWhenPresent: string,
  detailWhenMissing: string,
  workspace: string
): DataQualityCheck {
  return {
    id,
    label,
    status: present ? 'ok' : 'warning',
    detail: present ? detailWhenPresent : detailWhenMissing,
    workspace,
  };
}


/**
 * Assesses how much the collected data can support.
 *
 * @param input - Series, optional releases, and an optional fixed clock.
 */
export function assessDataQuality(input: DataQualityInput): DataQualityReport {
  const releases = input.releases ?? [];
  const clock = input.clock ?? createMetricClock(input.data);
  const times = sampleTimes(input.data);

  const spanDays =
    times.length > 1 ? (times[times.length - 1] - times[0]) / MS_PER_DAY : 0;
  const latestMs = times.length > 0 ? times[times.length - 1] : clock.asOfMs;
  const referenceMs = Number.isFinite(latestMs) && latestMs > 0 ? latestMs : clock.asOfMs;

  const hasOpenVsx = input.data.some((point) => point.openVsx != null);
  const hasGithub = input.data.some((point) => point.github != null);
  const hasRating = input.data.some(
    (point) => typeof point.marketplace?.averageRating === 'number'
  );
  const hasReleases = releases.some((release) => Number.isFinite(Date.parse(release.publishedAt)));

  const checksById: Record<AlwaysCheckedId, DataQualityCheck> = {
    staleness: stalenessCheck(clock),
    gaps: gapsCheck(times),
    history: historyCheck(input.data.length, spanDays),
    openVsx: channelCheck(
      'openVsx',
      'Open VSX channel',
      hasOpenVsx,
      'Open VSX downloads are collected, so total downloads combines both registries.',
      'No Open VSX data: total downloads equals Marketplace installs and the Open VSX bar in the waterfall stays at zero.',
      'overview'
    ),
    github: channelCheck(
      'github',
      'GitHub channel',
      hasGithub,
      'GitHub stars, forks and contributions are collected, so the community component and correlation analyses are available.',
      'No GitHub data: stars, contributions, the community health component and the correlation analyses stay unavailable.',
      'github'
    ),
    releases: channelCheck(
      'releases',
      'Release history',
      hasReleases,
      'Release history is recorded, so release impact, cadence and the release-waterfall estimate are available.',
      'No release history: release impact, cadence and the release-waterfall estimate stay unavailable.',
      'releases'
    ),
  };

  const ratingNote: DataQualityCheck | null = hasRating
    ? null
    : {
        id: 'rating',
        label: 'Rating data',
        status: 'warning',
        detail:
          'No Marketplace rating has been collected, so the rating component uses a neutral fallback instead of a zero.',
        workspace: 'overview',
      };

  const checks = CHECK_ORDER.map((id) => checksById[id]);
  if (ratingNote) checks.push(ratingNote);

  const critical = checks.filter((check) => check.status === 'critical').length;
  const warnings = checks.filter((check) => check.status === 'warning').length;
  const score = Math.max(
    0,
    100 -
      critical * DATA_QUALITY_THRESHOLDS.criticalPenalty -
      warnings * DATA_QUALITY_THRESHOLDS.warningPenalty
  );

  const missingChannels: string[] = [];
  if (!hasOpenVsx) missingChannels.push('Open VSX');
  if (!hasGithub) missingChannels.push('GitHub');
  if (!hasReleases) missingChannels.push('Releases');

  return {
    checks,
    score,
    level: levelFor(score),
    missingChannels,
    stale: clock.hoursSinceLatestPoint > DATA_QUALITY_THRESHOLDS.staleHours,
    largestGapHours: largestGap(times) / MS_PER_HOUR,
    gapCount: countGaps(times, DATA_QUALITY_THRESHOLDS.gapHours),
    dataPoints: input.data.length,
    spanDays,
    referenceAt:
      Number.isFinite(referenceMs) && referenceMs > 0 ? new Date(referenceMs).toISOString() : '',
  };
}

