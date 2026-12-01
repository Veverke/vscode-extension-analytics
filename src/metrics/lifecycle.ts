import type { MetricClock } from '../types/analytics';
import type { DataPoint, ReleaseEntry } from '../types/schema';
import { createMetricClock } from '../utils/metricClock';
import { computeDailyInstalls } from './dailyInstalls';
import { computeMomentumGauge, type MomentumGaugeValue } from './momentumGauge';
import {
  changeBetween,
  changePerDay,
  installSeries,
  mean,
  MS_PER_DAY,
  MS_PER_HOUR,
  percentile,
  starSeries,
  valueAtOrBefore,
} from './stats';

/**
 * Lifecycle classifier (P0 §5.10, P8-01).
 *
 * Answers "where is this extension in its life?" with five documented stages.
 * The rules are evaluated **in order** and the first match wins, so the output
 * is deterministic for the same series, releases and clock.
 *
 * Two honest degenerate cases exist and are both returned as `unknown`:
 *
 * - fewer than `minHistoryDays` of history — no classification is attempted;
 * - a series whose measured signals contradict every rule — the UI gets the
 *   measurements plus an explicit "signals disagree" explanation instead of a
 *   stage the data does not support.
 *
 * The classifier is deliberately self-relative (own 70th percentile, own
 * velocity variation), so one extension's stage never depends on which other
 * extensions are tracked, and it never reads a hardcoded extension list.
 */

/** Stages in presentation order; also the order the rules are evaluated in. */
export type LifecycleStage =
  | 'discovery'
  | 'growth'
  | 'expansion'
  | 'maturity'
  | 'decline'
  /** Not classifiable: too little history, or the signals disagree. */
  | 'unknown';

/** How much the supporting signals back the returned stage. */
export type LifecycleConfidence = 'high' | 'medium' | 'low';

/** Stage order used by the timeline. `unknown` has no position (`-1`). */
export const LIFECYCLE_STAGE_ORDER: readonly LifecycleStage[] = [
  'discovery',
  'growth',
  'expansion',
  'maturity',
  'decline',
];

/** User-facing stage labels (P0 §5.10). */
export const LIFECYCLE_STAGE_LABELS: Readonly<Record<LifecycleStage, string>> = Object.freeze({
  discovery: 'Discovery',
  growth: 'Growth',
  expansion: 'Expansion',
  maturity: 'Maturity',
  decline: 'Decline',
  unknown: 'Unknown',
});

/** One-sentence action per stage; deterministic, never extension-specific. */
export const LIFECYCLE_RECOMMENDATIONS: Readonly<Record<LifecycleStage, string>> = Object.freeze({
  discovery:
    'Focus on reach: make the listing explain the problem it solves, and look for places its audience already reads.',
  growth:
    'Keep the release cadence steady and note what changed in the last releases — the Growth workspace shows which days carried the installs.',
  expansion:
    'Protect the install base: watch reviews and retention, and let releases breathe a little longer apart.',
  maturity:
    'Look for the next audience segment, or invest in quality and documentation instead of shipping more often.',
  decline:
    'Check the Releases and GitHub workspaces for the last change before the slide, and consider a maintenance release.',
  unknown:
    'Review the Growth workspace before acting on a lifecycle claim — the signals currently disagree.',
});

/** Every threshold used by the rules, in one place (P0 §5.11). */
export const LIFECYCLE_THRESHOLDS = Object.freeze({
  /** Below this much history no stage is named at all. */
  minHistoryDays: 30,
  /** Discovery: younger than this … */
  discoveryMaxAgeDays: 90,
  /** … or smaller than this install base. */
  discoveryMaxInstalls: 500,
  /** Window used for the install slope. */
  slopeWindowDays: 90,
  /** Expansion requires installs above the extension's own percentile of history. */
  expansionPercentile: 0.7,
  /** Maturity: daily install variation (`σ ÷ mean`) at or below this is "low". */
  maturityMaxVariation: 0.75,
  /** Maturity: momentum band edges on the 0–100 scale. */
  maturityMomentumMin: 35,
  maturityMomentumMax: 60,
  /** Decline: momentum below this is decline on its own. */
  declineMomentum: 20,
  /** Supporting signals needed for `high` confidence. */
  highConfidenceSignals: 2,
  /** A release this recent counts as a recent release. */
  recentReleaseDays: 30,
  /** A rating count below this counts as "few ratings" (young listing). */
  lowRatingCount: 5,
  /** Rating treated as good quality by Expansion/Maturity. */
  goodRating: 4,
  /** A mean release interval at or below this counts as steady shipping. */
  steadyReleaseDays: 60,
  /** Release gaps longer than this support a decline / maturity claim. */
  releaseGapDays: 90,
});


/** One measured signal, with whether it supports the returned stage. */
export interface LifecycleSignal {
  id: string;
  label: string;
  /** The measured value, formatted for display. */
  detail: string;
  /** True when this signal agrees with the returned stage. */
  supportsStage: boolean;
}

/** Result of `classifyLifecycle`. */
export interface LifecycleClassification {
  stage: LifecycleStage;
  label: string;
  confidence: LifecycleConfidence;
  /** Bullet list of the numbers behind the stage; never empty. */
  evidence: string[];
  /** Every evaluated signal, with its support flag. */
  signals: LifecycleSignal[];
  recommendedAction: string;
  /** Position in `LIFECYCLE_STAGE_ORDER`; `-1` for `unknown`. */
  stageIndex: number;
  /** Days between the first and the latest collected sample. */
  historyDays: number;
  dataPoints: number;
  /** True when too little history exists to name a stage. */
  insufficientHistory: boolean;
  /** One sentence combining the stage and the reason. */
  explanation: string;
}

export interface LifecycleInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
  /** Injectable clock; defaults to `createMetricClock(data)`. */
  clock?: MetricClock;
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const RATE = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function signedRate(value: number): string {
  return `${value > 0 ? '+' : ''}${RATE.format(value)}`;
}

/** Everything the rules read, measured once. */
interface LifecycleMeasurements {
  historyDays: number;
  dataPoints: number;
  installs: number;
  slopePerDay: number | null;
  recentVelocity: number | null;
  priorVelocity: number | null;
  acceleration: number | null;
  momentum: MomentumGaugeValue;
  ownP70Installs: number;
  velocityVariation: number | null;
  daysSinceLastRelease: number | null;
  meanReleaseIntervalDays: number | null;
  starDelta30: number | null;
  rating: number | null;
  ratingCount: number;
}

function meanReleaseInterval(releaseTimes: readonly number[]): number | null {
  if (releaseTimes.length < 2) return null;
  const sorted = [...releaseTimes].sort((a, b) => a - b);
  return (sorted[sorted.length - 1] - sorted[0]) / MS_PER_DAY / (sorted.length - 1);
}

/** `σ ÷ mean` of the daily installs inside the slope window; `null` when unmeasurable. */
function velocityVariation(
  daily: readonly { date: string; installs: number }[],
  fromMs: number
): number | null {
  const window = daily.filter((day) => Date.parse(`${day.date}T00:00:00.000Z`) >= fromMs);
  if (window.length < 2) return null;

  const values = window.map((day) => day.installs);
  const average = mean(values);
  // A window with no growth at all has no relative variation to report.
  if (!(average > 0)) return null;

  const variance = mean(values.map((value) => (value - average) ** 2));
  return Math.sqrt(Math.max(0, variance)) / average;
}

function measure(input: LifecycleInput): LifecycleMeasurements {
  const releases = input.releases ?? [];
  const series = installSeries(input.data);
  const clock = input.clock ?? createMetricClock(input.data);
  const latestMs = series.length > 0 ? series[series.length - 1].ms : clock.asOfMs;
  const asOfMs = Number.isFinite(clock.asOfMs) && clock.asOfMs > 0 ? clock.asOfMs : latestMs;

  const firstMs = series.length > 0 ? series[0].ms : asOfMs;
  const historyDays = Math.max(0, (asOfMs - firstMs) / MS_PER_DAY);

  const windowMs = LIFECYCLE_THRESHOLDS.slopeWindowDays * MS_PER_DAY;
  const recentStartMs = asOfMs - 30 * MS_PER_DAY;
  const priorStartMs = recentStartMs - 30 * MS_PER_DAY;

  const recentVelocity = changePerDay(series, recentStartMs, asOfMs);
  const priorVelocity = changePerDay(series, priorStartMs, recentStartMs);

  const releaseTimes = releases
    .map((release) => Date.parse(release.publishedAt))
    .filter((ms) => Number.isFinite(ms));
  const lastReleaseMs = releaseTimes.length > 0 ? Math.max(...releaseTimes) : null;

  const stars = starSeries(input.data);
  const latest = input.data.length > 0 ? input.data[input.data.length - 1] : null;

  return {
    historyDays,
    dataPoints: input.data.length,
    installs: valueAtOrBefore(series, asOfMs) ?? 0,
    slopePerDay: changePerDay(series, asOfMs - windowMs, asOfMs),
    recentVelocity,
    priorVelocity,
    acceleration:
      recentVelocity !== null && priorVelocity !== null ? recentVelocity - priorVelocity : null,
    // The recency term of momentum needs wall-clock "now", recovered from the clock.
    momentum: computeMomentumGauge(
      [...input.data],
      asOfMs + clock.hoursSinceLatestPoint * MS_PER_HOUR
    ),
    ownP70Installs: percentile(
      series.map((point) => point.value),
      LIFECYCLE_THRESHOLDS.expansionPercentile
    ),
    velocityVariation: velocityVariation(computeDailyInstalls([...input.data]), asOfMs - windowMs),
    daysSinceLastRelease:
      lastReleaseMs === null ? null : Math.max(0, (asOfMs - lastReleaseMs) / MS_PER_DAY),
    meanReleaseIntervalDays: meanReleaseInterval(releaseTimes),
    starDelta30: changeBetween(stars, recentStartMs, asOfMs),
    rating: latest?.marketplace?.averageRating ?? null,
    ratingCount: latest?.marketplace?.ratingCount ?? 0,
  };
}


/** Signals evaluated for one stage; `supportsStage` says whether they agree. */
function signalsFor(stage: LifecycleStage, m: LifecycleMeasurements): LifecycleSignal[] {
  const momentumScore = m.momentum.score;
  const hasStars = m.starDelta30 !== null;
  const starsGained = m.starDelta30 ?? 0;
  const recentRelease =
    m.daysSinceLastRelease !== null &&
    m.daysSinceLastRelease <= LIFECYCLE_THRESHOLDS.recentReleaseDays;
  const fewRatings = m.ratingCount > 0 && m.ratingCount < LIFECYCLE_THRESHOLDS.lowRatingCount;
  const aboveOwnP70 = m.installs > m.ownP70Installs;
  const steadyReleases =
    m.meanReleaseIntervalDays !== null &&
    m.meanReleaseIntervalDays <= LIFECYCLE_THRESHOLDS.steadyReleaseDays;
  const ratingGood = m.rating !== null && m.rating >= LIFECYCLE_THRESHOLDS.goodRating;
  const releaseGap =
    m.daysSinceLastRelease === null ||
    m.daysSinceLastRelease > LIFECYCLE_THRESHOLDS.releaseGapDays;
  const momentumInMaturityBand =
    momentumScore >= LIFECYCLE_THRESHOLDS.maturityMomentumMin &&
    momentumScore <= LIFECYCLE_THRESHOLDS.maturityMomentumMax;

  const momentumSupports =
    stage === 'growth'
      ? momentumScore >= 60
      : stage === 'decline'
        ? momentumScore < LIFECYCLE_THRESHOLDS.declineMomentum
        : stage === 'maturity'
          ? momentumInMaturityBand
          : stage === 'discovery'
            ? m.momentum.signed > 0
            : momentumScore >= LIFECYCLE_THRESHOLDS.maturityMomentumMin;

  const releaseSupports =
    stage === 'growth' || stage === 'discovery'
      ? recentRelease
      : stage === 'expansion'
        ? steadyReleases
        : stage === 'maturity'
          ? m.daysSinceLastRelease !== null &&
            m.daysSinceLastRelease > LIFECYCLE_THRESHOLDS.steadyReleaseDays
          : releaseGap;

  const installSupports =
    stage === 'discovery'
      ? m.installs < LIFECYCLE_THRESHOLDS.discoveryMaxInstalls
      : stage === 'expansion' || stage === 'maturity'
        ? aboveOwnP70
        : true;

  const accelerationSupports =
    stage === 'decline' ? m.acceleration !== null && m.acceleration < 0 : true;

  const starSupports =
    stage === 'decline'
      ? hasStars && starsGained <= 0
      : stage === 'growth'
        ? hasStars && starsGained > 0
        : true;

  const ratingSupports =
    stage === 'discovery'
      ? fewRatings
      : stage === 'expansion' || stage === 'maturity'
        ? ratingGood
        : true;

  return [
    {
      id: 'momentum',
      label: 'Momentum',
      detail: `${Math.round(momentumScore)}/100 (${m.momentum.label})`,
      supportsStage: momentumSupports,
    },
    {
      id: 'releases',
      label: 'Release timing',
      detail:
        m.daysSinceLastRelease === null
          ? 'no releases recorded'
          : `last release ${Math.round(m.daysSinceLastRelease)} days ago`,
      supportsStage: releaseSupports,
    },
    {
      id: 'installs',
      label: 'Install base',
      detail: `${NUMBER.format(m.installs)} installs vs own P70 ${NUMBER.format(m.ownP70Installs)}`,
      supportsStage: installSupports,
    },
    {
      id: 'acceleration',
      label: 'Acceleration',
      detail:
        m.acceleration === null
          ? 'not enough history for two 30-day windows'
          : `${signedRate(m.acceleration)} installs/day vs the prior window`,
      supportsStage: accelerationSupports,
    },
    {
      id: 'stars',
      label: 'GitHub stars',
      detail: hasStars
        ? `${starsGained > 0 ? '+' : ''}${NUMBER.format(starsGained)} in the last 30 days`
        : 'no GitHub channel',
      supportsStage: starSupports,
    },
    {
      id: 'rating',
      label: 'Rating',
      detail:
        m.rating === null
          ? 'no rating data'
          : `${m.rating.toFixed(1)} from ${NUMBER.format(m.ratingCount)} rating${m.ratingCount === 1 ? '' : 's'}`,
      supportsStage: ratingSupports,
    },
  ];
}

/** Confidence from the number of supporting signals (P0 §5.10). */
function confidenceFor(signals: readonly LifecycleSignal[]): LifecycleConfidence {
  const support = signals.filter((signal) => signal.supportsStage).length;
  if (support >= LIFECYCLE_THRESHOLDS.highConfidenceSignals) return 'high';
  return support >= 1 ? 'medium' : 'low';
}


/** Evidence bullets shared by every classification. */
function measurementEvidence(m: LifecycleMeasurements): string[] {
  const evidence = [
    `History covers ${Math.round(m.historyDays)} days across ${NUMBER.format(m.dataPoints)} collected samples.`,
    `Marketplace installs: ${NUMBER.format(m.installs)} at the latest sample.`,
  ];

  if (m.slopePerDay !== null) {
    evidence.push(
      `${LIFECYCLE_THRESHOLDS.slopeWindowDays}-day install slope: ${signedRate(m.slopePerDay)} installs/day.`
    );
  }

  if (m.recentVelocity !== null) {
    const prior =
      m.priorVelocity === null ? 'not measurable' : `${RATE.format(m.priorVelocity)} installs/day`;
    evidence.push(
      `Velocity: ${RATE.format(m.recentVelocity)} installs/day over the last 30 days (prior 30 days: ${prior}).`
    );
  }

  if (m.velocityVariation !== null) {
    evidence.push(
      `Daily install variation over ${LIFECYCLE_THRESHOLDS.slopeWindowDays} days: ${RATE.format(m.velocityVariation)} (low ≤ ${LIFECYCLE_THRESHOLDS.maturityMaxVariation}).`
    );
  }

  evidence.push(`Own 70th-percentile install count: ${NUMBER.format(m.ownP70Installs)}.`);

  // Momentum is deliberately absent here: the `momentum` signal already renders
  // the same sentence, and evidence must never repeat a line.
  return evidence;
}

/** Stage rules, evaluated in order — the first match wins. */
const STAGE_RULES: ReadonlyArray<{
  stage: LifecycleStage;
  matches: (m: LifecycleMeasurements) => boolean;
}> = [
  {
    stage: 'discovery',
    matches: (m) =>
      m.historyDays < LIFECYCLE_THRESHOLDS.discoveryMaxAgeDays ||
      m.installs < LIFECYCLE_THRESHOLDS.discoveryMaxInstalls,
  },
  {
    stage: 'growth',
    matches: (m) => m.slopePerDay !== null && m.slopePerDay > 0 && (m.acceleration ?? 0) >= 0,
  },
  {
    stage: 'expansion',
    matches: (m) =>
      m.installs > m.ownP70Installs &&
      m.recentVelocity !== null &&
      m.recentVelocity > 0 &&
      m.acceleration !== null &&
      m.acceleration < 0,
  },
  {
    stage: 'maturity',
    matches: (m) =>
      m.velocityVariation !== null &&
      m.velocityVariation <= LIFECYCLE_THRESHOLDS.maturityMaxVariation &&
      m.momentum.score >= LIFECYCLE_THRESHOLDS.maturityMomentumMin &&
      m.momentum.score <= LIFECYCLE_THRESHOLDS.maturityMomentumMax,
  },
  {
    stage: 'decline',
    matches: (m) =>
      (m.slopePerDay !== null && m.slopePerDay < 0) ||
      m.momentum.score < LIFECYCLE_THRESHOLDS.declineMomentum,
  },
];

function buildResult(
  stage: LifecycleStage,
  confidence: LifecycleConfidence,
  m: LifecycleMeasurements,
  explanation: string
): LifecycleClassification {
  const signals = signalsFor(stage, m);
  return {
    stage,
    label: LIFECYCLE_STAGE_LABELS[stage],
    confidence,
    evidence: [
      ...new Set([
        ...measurementEvidence(m),
        ...signals.map((signal) => `${signal.label}: ${signal.detail}.`),
      ]),
    ],
    signals,
    recommendedAction: LIFECYCLE_RECOMMENDATIONS[stage],
    stageIndex: LIFECYCLE_STAGE_ORDER.indexOf(stage),
    historyDays: m.historyDays,
    dataPoints: m.dataPoints,
    insufficientHistory: false,
    explanation,
  };
}

/**
 * Classifies the lifecycle stage of one extension.
 *
 * @param input - Time series, optional releases, and an optional fixed clock.
 */
export function classifyLifecycle(input: LifecycleInput): LifecycleClassification {
  const measurements = measure(input);

  if (
    measurements.dataPoints < 2 ||
    measurements.historyDays < LIFECYCLE_THRESHOLDS.minHistoryDays
  ) {
    return {
      stage: 'unknown',
      label: LIFECYCLE_STAGE_LABELS.unknown,
      confidence: 'low',
      evidence: [
        `History covers ${Math.round(measurements.historyDays)} days across ${NUMBER.format(measurements.dataPoints)} collected samples.`,
        `At least ${LIFECYCLE_THRESHOLDS.minHistoryDays} days of history are needed before a stage is named.`,
        `Marketplace installs: ${NUMBER.format(measurements.installs)} at the latest sample.`,
      ],
      signals: [],
      recommendedAction: LIFECYCLE_RECOMMENDATIONS.unknown,
      stageIndex: -1,
      historyDays: measurements.historyDays,
      dataPoints: measurements.dataPoints,
      insufficientHistory: true,
      explanation: `No stage is named yet: only ${Math.round(measurements.historyDays)} days of history are collected and ${LIFECYCLE_THRESHOLDS.minHistoryDays} are required.`,
    };
  }

  const matched = STAGE_RULES.find((rule) => rule.matches(measurements));
  if (!matched) {
    const signals = signalsFor('unknown', measurements);
    return {
      stage: 'unknown',
      label: LIFECYCLE_STAGE_LABELS.unknown,
      confidence: 'low',
      evidence: [
        ...measurementEvidence(measurements),
        ...new Set(signals.map((signal) => `${signal.label}: ${signal.detail}.`)),
        'No stage rule matched: the measured signals point in different directions.',
      ],
      signals,
      recommendedAction: LIFECYCLE_RECOMMENDATIONS.unknown,
      stageIndex: -1,
      historyDays: measurements.historyDays,
      dataPoints: measurements.dataPoints,
      insufficientHistory: false,
      explanation:
        'No stage is named because the growth signal, momentum and release history disagree with every stage rule.',
    };
  }

  const signals = signalsFor(matched.stage, measurements);
  const supporting = signals.filter((signal) => signal.supportsStage).length;
  return buildResult(
    matched.stage,
    confidenceFor(signals),
    measurements,
    `${LIFECYCLE_STAGE_LABELS[matched.stage]} because ${supporting} supporting signal${supporting === 1 ? '' : 's'} agree with its rule.`
  );
}

