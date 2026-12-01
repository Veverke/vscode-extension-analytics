import type {
  HealthComponent,
  HealthConfidence,
  HealthGrade,
  HealthScore,
  MetricClock,
} from '../types/analytics';
import type { DataPoint, ReleaseEntry } from '../types/schema';
import { createMetricClock } from '../utils/metricClock';
import { computeDailyInstalls } from './dailyInstalls';
import {
  buildSeries,
  changeBetween,
  changePerDay,
  clamp01,
  installSeries,
  MS_PER_DAY,
  percentile,
  starSeries,
  valueAtOrBefore,
} from './stats';

/**
 * Composite 0–100 health score (P0 §5.2).
 *
 * Every component is normalized to `[0, 1]` and then combined with the weights
 * below. The score is **self-relative**: the velocity and community components
 * compare the extension against its own 75th percentile, so one extension's
 * score never depends on which other extensions exist.
 */

/** Component weights; they sum to 1. */
export const HEALTH_WEIGHTS = Object.freeze({
  velocity: 0.3,
  acceleration: 0.2,
  rating: 0.15,
  releases: 0.15,
  community: 0.1,
  freshness: 0.1,
});

/** Every threshold used by the score, in one place (P0 §5.11). */
export const HEALTH_THRESHOLDS = Object.freeze({
  /** Below this many samples the score is labelled `preliminary`. */
  minDataPoints: 14,
  /** Length of the "recent" window, in days. */
  windowDays: 30,
  /** History used for the self-relative 75th-percentile baselines. */
  historyDays: 180,
  /** Staleness that zeroes the freshness component, in hours. */
  freshnessHours: 48,
  /** Days after the last release at which cadence reaches zero. */
  releaseCadenceDays: 90,
  /** Minimum rating count before the rating component is trusted. */
  minRatingCount: 3,
  /** Rating treated as "neutral" quality (component score 0). */
  ratingFloor: 3,
  /** Rating treated as "perfect" quality (component score 1). */
  ratingCeiling: 5,
  /** Neutral value used when a channel is missing (P0 §5.2). */
  fallbackComponentScore: 0.5,
});

/** Display labels for the health bands. */
export const HEALTH_GRADE_LABELS: Readonly<Record<HealthGrade, string>> = Object.freeze({
  excellent: 'Excellent',
  healthy: 'Healthy',
  stable: 'Stable',
  'at-risk': 'At risk',
  declining: 'Declining',
});

/** Display labels for the confidence levels. */
export const HEALTH_CONFIDENCE_LABELS: Readonly<Record<HealthConfidence, string>> = Object.freeze({
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
  preliminary: 'Preliminary',
});

/** Bands ordered strongest → weakest; used by the portfolio distribution. */
export const HEALTH_GRADE_ORDER: readonly HealthGrade[] = [
  'excellent',
  'healthy',
  'stable',
  'at-risk',
  'declining',
];

/** Maps a 0–100 score onto its grade (P0 §5.2 band table). */
export function gradeForScore(score: number): HealthGrade {
  if (!Number.isFinite(score)) return 'declining';
  if (score >= 80) return 'excellent';
  if (score >= 65) return 'healthy';
  if (score >= 45) return 'stable';
  if (score >= 25) return 'at-risk';
  return 'declining';
}

export interface HealthScoreOptions {
  /** Released versions; enables the release-cadence component. */
  releases?: readonly ReleaseEntry[];
  /**
   * Injectable clock. `asOfMs` is the latest collected sample (the reference
   * "now" for every window) and `hoursSinceLatestPoint` drives data freshness.
   * Defaults to `createMetricClock(data)` — pass a fixed clock in tests.
   */
  clock?: MetricClock;
}

/** Downgrades a confidence level; never goes below `low`. */
function downgradeConfidence(level: HealthConfidence, steps: number): HealthConfidence {
  if (level === 'preliminary' || steps <= 0) return level;
  const order: HealthConfidence[] = ['high', 'medium', 'low'];
  const index = order.indexOf(level);
  return order[Math.min(order.length - 1, index + steps)];
}

/**
 * One-sentence reason for the score, chosen deterministically from the component
 * values (never from copy that would need to change per extension).
 *
 * `hasVelocityData` is false when the 30-day velocity could not be measured at
 * all (empty series or no complete window). The neutral 0.5 fallback must never
 * be described as growth: that would turn "no data" into a positive statement.
 */
function buildReason(components: HealthComponent[], hasVelocityData: boolean): string {
  if (!hasVelocityData) return 'there is not enough install history yet';

  const byKey = new Map(components.map((component) => [component.key, component.score]));
  const velocity = byKey.get('velocity') ?? 0;
  const acceleration = byKey.get('acceleration') ?? 0.5;

  if (velocity >= 0.66) return 'installs are growing quickly';
  if (acceleration >= 0.6 && velocity >= 0.33) return 'install growth is accelerating';
  if (acceleration <= 0.4) return 'install growth is slowing down';
  if (velocity >= 0.33) return 'installs are growing steadily';
  if (velocity > 0) return 'installs are growing slowly';
  return 'installs are flat';
}

/**
 * Computes the composite health score.
 *
 * Deterministic for the same `data`, `releases` and `clock`. Missing channels
 * never throw: they produce a documented neutral component plus a confidence
 * downgrade, and the fallback is named in `explanation` (P0 §5.2).
 */
export function computeHealthScore(
  data: readonly DataPoint[],
  options: HealthScoreOptions = {}
): HealthScore {
  const releases = options.releases ?? [];
  const installs = installSeries(data);
  const clock = options.clock ?? createMetricClock(data);
  const latestMs = installs.length > 0 ? installs[installs.length - 1].ms : clock.asOfMs;
  const asOfMs = Number.isFinite(clock.asOfMs) && clock.asOfMs > 0 ? clock.asOfMs : latestMs;

  const windowMs = HEALTH_THRESHOLDS.windowDays * MS_PER_DAY;
  const recentStartMs = asOfMs - windowMs;
  const priorStartMs = asOfMs - 2 * windowMs;
  const historyStartMs = asOfMs - HEALTH_THRESHOLDS.historyDays * MS_PER_DAY;

  const hasRecentWindow =
    installs.length > 0 && valueAtOrBefore(installs, recentStartMs) !== null;
  const hasPriorWindow = installs.length > 0 && valueAtOrBefore(installs, priorStartMs) !== null;

  const fallbacks: string[] = [];

  // --- Velocity: recent installs/day against the extension's own p75 --------
  const recentVelocity = changePerDay(installs, recentStartMs, asOfMs);
  const recentDailyInstalls = computeDailyInstalls([...data]).filter(
    (day) => Date.parse(`${day.date}T00:00:00.000Z`) >= historyStartMs
  );
  const ownP75InstallsPerDay = percentile(
    recentDailyInstalls.map((day) => day.installs),
    0.75
  );
  const velocityScore =
    recentVelocity === null
      ? HEALTH_THRESHOLDS.fallbackComponentScore
      : clamp01(recentVelocity / Math.max(1, ownP75InstallsPerDay));

  // --- Acceleration: recent velocity vs the prior window --------------------
  const priorVelocity = hasPriorWindow ? changePerDay(installs, priorStartMs, recentStartMs) : null;
  const accelerationScore =
    recentVelocity === null || priorVelocity === null
      ? HEALTH_THRESHOLDS.fallbackComponentScore
      : clamp01(
          0.5 + (recentVelocity - priorVelocity) / (2 * Math.max(1, Math.abs(priorVelocity)))
        );

  // --- Rating quality ------------------------------------------------------
  const latestPoint = data.length > 0 ? data[data.length - 1] : null;
  const averageRating = latestPoint?.marketplace?.averageRating;
  const ratingCount = latestPoint?.marketplace?.ratingCount ?? 0;
  const hasTrustedRating =
    typeof averageRating === 'number' &&
    Number.isFinite(averageRating) &&
    ratingCount >= HEALTH_THRESHOLDS.minRatingCount;

  let ratingScore: number = HEALTH_THRESHOLDS.fallbackComponentScore;
  if (hasTrustedRating && typeof averageRating === 'number') {
    ratingScore = clamp01(
      (averageRating - HEALTH_THRESHOLDS.ratingFloor) /
        (HEALTH_THRESHOLDS.ratingCeiling - HEALTH_THRESHOLDS.ratingFloor)
    );
  } else {
    fallbacks.push('rating data unavailable (neutral rating score)');
  }

  // --- Release cadence ------------------------------------------------------
  const releaseTimes = releases
    .map((release) => Date.parse(release.publishedAt))
    .filter((ms) => Number.isFinite(ms));
  const lastReleaseMs = releaseTimes.length > 0 ? Math.max(...releaseTimes) : null;

  let releaseScore: number = HEALTH_THRESHOLDS.fallbackComponentScore;
  if (lastReleaseMs === null) {
    fallbacks.push('release data unavailable (neutral cadence score)');
  } else {
    const daysSinceLastRelease = Math.max(0, (asOfMs - lastReleaseMs) / MS_PER_DAY);
    releaseScore = clamp01(1 - daysSinceLastRelease / HEALTH_THRESHOLDS.releaseCadenceDays);
  }

  // --- Community: 30-day star delta against the extension's own p75 --------
  const stars = starSeries(data);
  const starDelta30 = changeBetween(stars, recentStartMs, asOfMs);
  const starHistory = buildSeries(stars, (point) => {
    const previous = valueAtOrBefore(stars, point.ms - windowMs);
    if (previous === null) return null;
    return { ms: point.ms, value: point.value - previous };
  }).filter((point) => point.ms >= historyStartMs);

  let communityScore: number = HEALTH_THRESHOLDS.fallbackComponentScore;
  if (stars.length === 0 || starDelta30 === null) {
    fallbacks.push('GitHub data unavailable (neutral community score)');
  } else {
    const ownP75StarDelta30 = percentile(
      starHistory.map((point) => point.value),
      0.75
    );
    communityScore = clamp01(starDelta30 / Math.max(1, ownP75StarDelta30));
  }

  // --- Data freshness ------------------------------------------------------
  const freshnessScore = clamp01(
    1 - clock.hoursSinceLatestPoint / HEALTH_THRESHOLDS.freshnessHours
  );

  const components: HealthComponent[] = [
    { key: 'velocity', label: 'Velocity', score: velocityScore, weight: HEALTH_WEIGHTS.velocity },
    {
      key: 'acceleration',
      label: 'Acceleration',
      score: accelerationScore,
      weight: HEALTH_WEIGHTS.acceleration,
    },
    { key: 'rating', label: 'Rating quality', score: ratingScore, weight: HEALTH_WEIGHTS.rating },
    {
      key: 'releases',
      label: 'Release cadence',
      score: releaseScore,
      weight: HEALTH_WEIGHTS.releases,
    },
    { key: 'community', label: 'Community', score: communityScore, weight: HEALTH_WEIGHTS.community },
    {
      key: 'freshness',
      label: 'Data freshness',
      score: freshnessScore,
      weight: HEALTH_WEIGHTS.freshness,
    },
  ];

  const weighted = components.reduce(
    (sum, component) => sum + component.weight * component.score,
    0
  );
  const score = Math.round(100 * weighted);
  const insufficientData =
    installs.length < HEALTH_THRESHOLDS.minDataPoints || !hasRecentWindow;

  // `preliminary` wins over the fallback downgrades: it is the stronger signal.
  const confidence: HealthConfidence = insufficientData
    ? 'preliminary'
    : downgradeConfidence('high', fallbacks.length);

  const grade = gradeForScore(score);
  const fallbackText = fallbacks.length > 0 ? ` ${fallbacks.join('; ')}.` : '';

  return {
    score,
    grade,
    components,
    confidence,
    explanation: `${HEALTH_GRADE_LABELS[grade]} because ${buildReason(components, recentVelocity !== null)}.${fallbackText}`,
    insufficientData,
  };
}
