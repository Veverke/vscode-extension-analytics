import type {
  Insight,
  InsightCategory,
  InsightPriority,
  MetricClock,
} from '../types/analytics';
import type { DataPoint, EventAnnotation, ReleaseEntry } from '../types/schema';
import { createMetricClock } from '../utils/metricClock';
import { githubStarAccessor, marketplaceInstallAccessor } from './dailyInstalls';
import { computeCorrelation, CORRELATION_THRESHOLDS } from './correlation';
import { computeGoalProjection, type Goal } from './goalProjection';
import { computeMomentumGauge, type MomentumGaugeValue } from './momentumGauge';
import { computeReleaseImpact } from './releaseCorrelation';
import { alignWeeklySeries, computeWeeklyDeltas } from './timeSeries';
import {
  changePerDay,
  installSeries,
  MS_PER_DAY,
  MS_PER_HOUR,
  percentile,
  relativeGrowth,
  valueAtOrBefore,
  type SeriesPoint,
} from './stats';

/**
 * Deterministic, rule-based insight engine (P0 §5.10).
 *
 * Every rule is a pure function of the data a workspace already loaded, so the
 * feed can be reproduced exactly and no rule ever makes a network call. Phase 2
 * shipped the growth/release/data rules; Phase 8 added the GitHub, benchmark and
 * forecast rules (`events`, `goal` and `benchmark` are optional inputs, so a
 * workspace that does not load them simply skips those rules).
 *
 * The `Insight` contract never changes: a provider (including a future LLM one)
 * can be swapped in without touching the UI.
 */

/** Every threshold used by the rules, in one place (P0 §5.11). */
export const INSIGHT_THRESHOLDS = Object.freeze({
  /** Slice used to compare "now" against "a week ago" for the momentum rule. */
  momentumShiftDays: 7,
  /** Relative change of 30-day growth that counts as notable (±25 %). */
  growthChangeRatio: 0.25,
  /** Floor for the growth baseline, so growth near zero cannot explode the ratio. */
  growthBaselineFloor: 0.01,
  /** Release gap that makes a release-cadence insight worth showing. */
  releaseGapDays: 90,
  /** A release gaining more than `n ×` the median impact is notable. */
  releaseImpactMultiple: 2,
  /** Minimum releases before the impact rule is meaningful. */
  minReleasesForImpact: 3,
  /** Rating drop that counts as notable. */
  ratingDropAmount: 0.3,
  /** Minimum ratings before a rating drop is trusted. */
  minRatingCount: 3,
  /** Hours after which data is considered stale (P0 §4.5). */
  staleHours: 48,
  /** `|r|` at or above this means stars and installs move together. */
  correlationStrong: CORRELATION_THRESHOLDS.strong,
  /** `|r|` at or above this (in the negative direction) means they diverge. */
  correlationDivergent: CORRELATION_THRESHOLDS.moderate,
  /** Install percentile below this is "below the category median". */
  benchmarkPercentileMedian: 50,
  /** Goal horizon the forecast rule reports on, in months. */
  goalHorizonMonths: 24,
});

/** Display labels for the insight categories (filter chips in the feed). */
export const INSIGHT_CATEGORY_LABELS: Readonly<Record<InsightCategory, string>> = Object.freeze({
  growth: 'Growth',
  releases: 'Releases',
  github: 'GitHub',
  benchmarks: 'Benchmarks',
  forecast: 'Forecast',
  data: 'Data',
});

/** Category filter order — the order the chips are rendered in. */
export const INSIGHT_CATEGORY_ORDER: readonly InsightCategory[] = [
  'growth',
  'releases',
  'github',
  'benchmarks',
  'forecast',
  'data',
];

/** Priority display labels, ordered most → least urgent. */
export const INSIGHT_PRIORITY_LABELS: Readonly<Record<InsightPriority, string>> = Object.freeze({
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
});

/** Sort order: critical first. JS sorting is stable, so rule order breaks ties. */
export const INSIGHT_PRIORITY_ORDER: readonly InsightPriority[] = [
  'critical',
  'high',
  'medium',
  'low',
];

/** Benchmark context for the "below the category median" rule (P8-05). */
export interface BenchmarkInsightContext {
  /** Install percentile against the stored category peers (0–100). */
  installPercentile: number | null;
  /** Comparable peers, target included. */
  sampleSize: number;
  /** Category the peers belong to. */
  category: string;
  /** ISO capture time of the snapshot the percentile came from. */
  snapshotAt?: string | null;
}

/** Everything a provider may inspect. Only `data` is required. */
export interface InsightInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
  /** Event annotations; currently used as spike context, never fabricated. */
  events?: readonly EventAnnotation[];
  /** Injectable clock; defaults to `createMetricClock(data)`. */
  clock?: MetricClock;
  /** Registry id of the extension, used to build action links. */
  extensionId?: string;
  /**
   * Query string of the current route (e.g. `?range=30d`), appended to every
   * action link so the target workspace opens on the same range. A value that is
   * not a query string is ignored rather than guessed at.
   */
  search?: string;
  /** Local install goal; enables the forecast rule when set. */
  goal?: Goal | null;
  /** Category percentiles; enables the benchmark rule when set. */
  benchmark?: BenchmarkInsightContext | null;
}

/** Pluggable insight source. An LLM provider can implement this later. */
export interface InsightProvider {
  readonly id: string;
  getInsights(input: InsightInput): Insight[];
}

/** Keeps only a well-formed query string; anything else is dropped, never guessed. */
function normalizeSearch(search: string | undefined): string {
  const trimmed = search?.trim() ?? '';
  return trimmed.startsWith('?') && trimmed.length > 1 ? trimmed : '';
}

/** Builds `/extension/:id/<workspace>` links that keep the app's router happy. */
function workspaceHref(
  extensionId: string | undefined,
  workspace: string,
  search?: string
): string | undefined {
  if (!extensionId) return undefined;
  return `/extension/${encodeURIComponent(extensionId)}/${workspace}${normalizeSearch(search)}`;
}

function percent(value: number, decimals = 1): string {
  return `${value >= 0 ? '+' : ''}${(value * 100).toFixed(decimals)}%`;
}

/** Stable priority sort (critical → low); ties keep the provider's rule order. */
export function sortInsights(insights: readonly Insight[]): Insight[] {
  return [...insights].sort(
    (a, b) => INSIGHT_PRIORITY_ORDER.indexOf(a.priority) - INSIGHT_PRIORITY_ORDER.indexOf(b.priority)
  );
}

/** Default provider: every rule the Phase 2 data can support. */
export class RuleBasedInsightProvider implements InsightProvider {
  readonly id = 'rule-based-v1';

  getInsights(input: InsightInput): Insight[] {
    if (input.data.length === 0) return [];

    const clock = input.clock ?? createMetricClock(input.data);
    const installs = installSeries(input.data);
    const latestMs = installs.length > 0 ? installs[installs.length - 1].ms : clock.asOfMs;
    const asOfMs = Number.isFinite(clock.asOfMs) && clock.asOfMs > 0 ? clock.asOfMs : latestMs;
    const nowMs = asOfMs + clock.hoursSinceLatestPoint * MS_PER_HOUR;
    const current = computeMomentumGauge([...input.data], nowMs);
    const releases = input.releases ?? [];

    const insights: Insight[] = [];
    this.pushMomentumShift(insights, input, asOfMs, nowMs, current);
    this.pushGrowthChange(insights, input, installs, asOfMs);
    this.pushReleaseGap(insights, input, releases, asOfMs, current);
    this.pushRatingDrop(insights, input, asOfMs);
    this.pushReleaseImpact(insights, input, releases, installs, asOfMs);
    this.pushStarInstallCorrelation(insights, input);
    this.pushBenchmarkPosition(insights, input);
    this.pushGoalOutlook(insights, input);
    this.pushDataQuality(insights, input, clock);

    if (insights.length === 0) {
      insights.push(this.buildBaselineInsight(input, installs, current));
    }

    return sortInsights(insights);
  }

  /** Momentum moved into a different band during the last week. */
  private pushMomentumShift(
    insights: Insight[],
    input: InsightInput,
    asOfMs: number,
    nowMs: number,
    current: MomentumGaugeValue
  ): void {
    const cutoff = asOfMs - INSIGHT_THRESHOLDS.momentumShiftDays * MS_PER_DAY;
    const past = input.data.filter((point) => {
      const ms = Date.parse(point.ts);
      return Number.isFinite(ms) && ms <= cutoff;
    });
    if (past.length < 2) return;

    const previous = computeMomentumGauge([...past], nowMs);
    if (previous.band === current.band) return;

    insights.push({
      id: 'momentum-band-shift',
      priority: 'high',
      category: 'growth',
      title: `Momentum moved from ${previous.label} to ${current.label}`,
      description:
        'Install momentum changed band over the last week. Momentum blends recent install velocity, acceleration, and data recency.',
      evidence: `${previous.score}/100 → ${current.score}/100 over the last ${INSIGHT_THRESHOLDS.momentumShiftDays} days.`,
      actionLabel: 'Open Growth',
      actionHref: workspaceHref(input.extensionId, 'growth', input.search),
    });
  }

  /** 30-day growth changed materially versus the prior 30 days. */
  private pushGrowthChange(
    insights: Insight[],
    input: InsightInput,
    installs: readonly SeriesPoint[],
    asOfMs: number
  ): void {
    const windowMs = 30 * MS_PER_DAY;
    const recentStartMs = asOfMs - windowMs;
    const priorStartMs = asOfMs - 2 * windowMs;

    const recentBaseline = valueAtOrBefore(installs, recentStartMs);
    const priorBaseline = valueAtOrBefore(installs, priorStartMs);
    const latest = valueAtOrBefore(installs, asOfMs);
    if (recentBaseline === null || priorBaseline === null || latest === null) return;

    const growth30 = relativeGrowth(recentBaseline, latest);
    const priorGrowth30 = relativeGrowth(priorBaseline, recentBaseline);
    if (growth30 === null || priorGrowth30 === null) return;

    const denominator = Math.max(INSIGHT_THRESHOLDS.growthBaselineFloor, Math.abs(priorGrowth30));
    const changeRatio = (growth30 - priorGrowth30) / denominator;
    if (Math.abs(changeRatio) <= INSIGHT_THRESHOLDS.growthChangeRatio) return;

    insights.push({
      id: 'growth-rate-change',
      priority: 'high',
      category: 'growth',
      title: `30-day growth ${changeRatio > 0 ? 'accelerated' : 'slowed'} sharply`,
      description: 'Growth over the last 30 days differs materially from the previous 30 days.',
      evidence: `Last 30 days ${percent(growth30)} vs prior 30 days ${percent(priorGrowth30)}.`,
      actionLabel: 'Open Growth',
      actionHref: workspaceHref(input.extensionId, 'growth', input.search),
    });
  }

  /** No release for a long time while momentum is fading. */
  private pushReleaseGap(
    insights: Insight[],
    input: InsightInput,
    releases: readonly ReleaseEntry[],
    asOfMs: number,
    current: MomentumGaugeValue
  ): void {
    const releaseTimes = releases
      .map((release) => Date.parse(release.publishedAt))
      .filter((ms) => Number.isFinite(ms));
    if (releaseTimes.length === 0) return;

    const daysSinceLastRelease = (asOfMs - Math.max(...releaseTimes)) / MS_PER_DAY;
    if (daysSinceLastRelease < INSIGHT_THRESHOLDS.releaseGapDays) return;
    if (current.band !== 'declining' && current.band !== 'slowing') return;

    insights.push({
      id: 'release-gap',
      priority: 'high',
      category: 'releases',
      title: 'No recent release while momentum is fading',
      description:
        'A long release gap lines up with weakening install momentum. Shipping a release is a possible way to restart growth.',
      evidence: `Last release ${Math.round(daysSinceLastRelease)} days ago; momentum ${current.score}/100 (${current.label}).`,
      actionLabel: 'Open Releases',
      actionHref: workspaceHref(input.extensionId, 'releases', input.search),
    });
  }

  /** Rating dropped by a notable amount. */
  private pushRatingDrop(insights: Insight[], input: InsightInput, asOfMs: number): void {
    const rated = input.data.filter(
      (point) =>
        typeof point.marketplace?.averageRating === 'number' &&
        point.marketplace.ratingCount >= INSIGHT_THRESHOLDS.minRatingCount
    );
    if (rated.length < 2) return;

    const latest = rated[rated.length - 1];
    const cutoff = asOfMs - 30 * MS_PER_DAY;
    const baseline =
      [...rated].reverse().find((point) => Date.parse(point.ts) <= cutoff) ?? rated[0];
    const latestRating = latest.marketplace.averageRating as number;
    const baselineRating = baseline.marketplace.averageRating as number;
    const drop = baselineRating - latestRating;
    if (drop < INSIGHT_THRESHOLDS.ratingDropAmount) return;

    insights.push({
      id: 'rating-drop',
      priority: 'critical',
      category: 'data',
      title: `Average rating dropped ${drop.toFixed(1)} points`,
      description:
        'A falling average rating can suppress installs. Check recent reviews for a recurring complaint.',
      evidence: `${baselineRating.toFixed(1)} → ${latestRating.toFixed(1)} with ${latest.marketplace.ratingCount} ratings.`,
      actionLabel: 'Open Overview',
      actionHref: workspaceHref(input.extensionId, 'overview', input.search),
    });
  }

  /** One release delivered an outsized share of installs. */
  private pushReleaseImpact(
    insights: Insight[],
    input: InsightInput,
    releases: readonly ReleaseEntry[],
    installs: readonly SeriesPoint[],
    asOfMs: number
  ): void {
    if (releases.length < INSIGHT_THRESHOLDS.minReleasesForImpact) return;

    const latest = valueAtOrBefore(installs, asOfMs);
    if (latest === null) return;

    const impacts = computeReleaseImpact([...releases], latest, null, asOfMs).filter((impact) =>
      Number.isFinite(impact.installsGained)
    );
    if (impacts.length === 0) return;

    const best = impacts[0];
    const median = percentile(
      impacts.map((impact) => impact.installsGained),
      0.5
    );
    if (best.installsGained <= INSIGHT_THRESHOLDS.releaseImpactMultiple * Math.max(1, median)) {
      return;
    }

    insights.push({
      id: 'release-impact',
      priority: 'medium',
      category: 'releases',
      title: `Release ${best.version} outperformed your typical release`,
      description:
        'This version gained substantially more installs than the median release. Compare it with the others to see what worked.',
      evidence: `${best.installsGained.toLocaleString('en-US')} installs vs median ${Math.round(median).toLocaleString('en-US')}.`,
      actionLabel: 'Open Releases',
      actionHref: workspaceHref(input.extensionId, 'releases', input.search),
    });
  }

  /**
   * Stars and installs move together (strong positive) or against each other
   * (strong negative). Correlation is never presented as causation.
   */
  private pushStarInstallCorrelation(insights: Insight[], input: InsightInput): void {
    const installWeeks = computeWeeklyDeltas(input.data, marketplaceInstallAccessor, {
      clampNegative: false,
    });
    const starWeeks = computeWeeklyDeltas(input.data, githubStarAccessor);
    if (starWeeks.length === 0) return;

    const aligned = alignWeeklySeries(starWeeks, installWeeks);
    const correlation = computeCorrelation(
      aligned.map((week) => week.a),
      aligned.map((week) => week.b)
    );
    if (correlation.r === null) return;

    const r = correlation.r;
    const diverging = r <= -INSIGHT_THRESHOLDS.correlationDivergent;
    if (!diverging && r < INSIGHT_THRESHOLDS.correlationStrong) return;

    insights.push({
      id: 'star-install-correlation',
      priority: 'medium',
      category: 'github',
      title: diverging
        ? 'Community activity and installs moved apart'
        : 'Community activity and installs move together',
      description:
        'Weekly star gains and weekly install gains are correlated over the weeks both channels observed. Correlation is not causation — a release or a mention elsewhere can move both at once.',
      evidence: `r = ${r.toFixed(2)} over ${correlation.n} paired weeks.`,
      actionLabel: 'Open GitHub',
      actionHref: workspaceHref(input.extensionId, 'github', input.search),
    });
  }

  /** Install base sits below the category median — a positioning fact, not a verdict. */
  private pushBenchmarkPosition(insights: Insight[], input: InsightInput): void {
    const benchmark = input.benchmark;
    if (!benchmark || benchmark.installPercentile === null) return;
    if (benchmark.installPercentile >= INSIGHT_THRESHOLDS.benchmarkPercentileMedian) return;

    insights.push({
      id: 'benchmark-below-median',
      priority: 'medium',
      category: 'benchmarks',
      title: `Install count is below the ${benchmark.category} median`,
      description:
        'Most tracked peers in this category have more installs. The percentile describes the stored peers, not the whole Marketplace.',
      evidence: `P${Math.round(benchmark.installPercentile)} among ${benchmark.sampleSize} comparable peers${benchmark.snapshotAt ? `, snapshot ${benchmark.snapshotAt.slice(0, 10)}` : ''}.`,
      actionLabel: 'Open Benchmarks',
      actionHref: workspaceHref(input.extensionId, 'benchmarks', input.search),
    });
  }

  /** A saved goal the current trend does not reach inside the forecast horizon. */
  private pushGoalOutlook(insights: Insight[], input: InsightInput): void {
    const goal = input.goal;
    if (!goal) return;

    const projection = computeGoalProjection({ goal, data: input.data });
    if (projection === null || projection.reachable) return;

    insights.push({
      id: 'goal-unreachable',
      priority: 'high',
      category: 'forecast',
      title: 'Install goal is out of reach at the current trend',
      description: `The forecast does not reach the target within ${INSIGHT_THRESHOLDS.goalHorizonMonths} months. Change the goal, or plan what would have to move to reach it.`,
      evidence: `Target ${goal.target.toLocaleString('en-US')} ${goal.metric === 'totalDownloads' ? 'downloads' : 'installs'}; the trend peaks at ${Math.round(projection.maxProjected).toLocaleString('en-US')} inside the horizon.`,
      actionLabel: 'Open Forecasting',
      actionHref: workspaceHref(input.extensionId, 'forecasts', input.search),
    });
  }

  /** Stale data or a missing channel — a real problem is never hidden. */
  private pushDataQuality(insights: Insight[], input: InsightInput, clock: MetricClock): void {
    if (clock.hoursSinceLatestPoint > INSIGHT_THRESHOLDS.staleHours) {
      insights.push({
        id: 'data-stale',
        priority: 'low',
        category: 'data',
        title: 'Collected data is stale',
        description:
          'The latest sample is older than 48 hours, so recent charts may not reflect the current state.',
        evidence: `Latest data point: ${clock.asOf || 'unknown'}; ${Math.round(clock.hoursSinceLatestPoint)} hours old.`,
        actionLabel: 'Open Overview',
        actionHref: workspaceHref(input.extensionId, 'overview', input.search),
      });
    }

    const missing: string[] = [];
    if (!input.data.some((point) => point.openVsx != null)) missing.push('Open VSX');
    if (!input.data.some((point) => point.github != null)) missing.push('GitHub');
    if (missing.length === 0) return;

    // A single missing GitHub channel is explained and fixable in the GitHub
    // workspace; anything else (Open VSX, or several channels at once) is shown
    // with the channel mix on the Overview.
    const missingWorkspace = missing.length === 1 && missing[0] === 'GitHub' ? 'github' : 'overview';

    insights.push({
      id: 'data-channel-missing',
      priority: 'low',
      category: 'data',
      title: 'Some channels have no data',
      description:
        'Metrics that depend on these channels use a neutral fallback instead of a zero, so scores stay comparable.',
      evidence: `Missing: ${missing.join(', ')}.`,
      actionLabel:
        missingWorkspace === 'github' ? 'Open GitHub' : 'Open Overview',
      actionHref: workspaceHref(input.extensionId, missingWorkspace, input.search),
    });
  }

  /** `minInsightCount = 1`: the feed is never empty. */
  private buildBaselineInsight(
    input: InsightInput,
    installs: readonly SeriesPoint[],
    current: MomentumGaugeValue
  ): Insight {
    const latest = installs.length > 0 ? installs[installs.length - 1].value : 0;
    const perDay =
      installs.length >= 2
        ? changePerDay(installs, installs[0].ms, installs[installs.length - 1].ms)
        : null;

    return {
      id: 'baseline',
      priority: 'low',
      category: 'growth',
      title: 'Nothing notable right now',
      description:
        'No rule fired for this extension: growth, releases, and ratings are within their recent ranges.',
      evidence: `${latest.toLocaleString('en-US')} installs${perDay !== null ? `, ${perDay.toFixed(1)}/day on average` : ''}; momentum ${current.score}/100 (${current.label}).`,
      actionLabel: 'Open Growth',
      actionHref: workspaceHref(input.extensionId, 'growth', input.search),
    };
  }
}

/**
 * Runs the insight rules and returns them sorted by priority.
 *
 * @param input - Series, releases, clock, and the extension id used for links.
 * @param provider - Rule source; defaults to `RuleBasedInsightProvider`.
 */
export function computeInsights(
  input: InsightInput,
  provider: InsightProvider = new RuleBasedInsightProvider()
): Insight[] {
  return sortInsights(provider.getInsights(input));
}
