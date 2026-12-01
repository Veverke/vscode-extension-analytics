import { useMemo } from 'react';
import type { ExtensionSummary } from './useAllExtensionsData';
import type { HealthGrade, Kpi } from '../types/analytics';
import { HEALTH_GRADE_LABELS, HEALTH_GRADE_ORDER } from '../metrics/healthScore';
import { momentumGaugeFromSigned } from '../metrics/momentumGauge';
import { changeBetween, installSeries, mean, MS_PER_DAY, valueAtOrBefore } from '../metrics/stats';

/**
 * Portfolio-level aggregates (P0 §5.1 "L1 — Portfolio KPIs" + L3 "Top movers").
 *
 * Everything scales from the extension set that is actually displayed: with one
 * extension the summary describes that one extension, and with zero extensions
 * it is empty and the UI renders its empty state instead of KPI cards.
 */

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');
const MAX_MOVERS = 3;

/** One extension in the "Top movers" panel. */
export interface PortfolioMover {
  id: string;
  displayName: string;
  currentInstalls: number;
  /** Installs gained in the last 30 days; `null` when no 30-day window exists. */
  installsGain30d: number | null;
  growth30d: number | null;
  /** Signed momentum (`[-1, 1]`), used for ranking only. */
  momentum: number;
}

/** Count of extensions per health band. */
export interface HealthDistributionEntry {
  grade: HealthGrade;
  label: string;
  count: number;
}

export interface PortfolioSummary {
  extensionCount: number;
  totalInstalls: number;
  totalDownloads: number;
  /** Mean signed momentum across extensions with at least two samples. */
  aggregateMomentum: number | null;
  /** The same value on the displayed 0–100 scale. */
  aggregateMomentumScore: number | null;
  healthDistribution: HealthDistributionEntry[];
  fastestGrower: PortfolioMover | null;
  /** Up to 3 extensions with the largest 30-day install gain. */
  rising: PortfolioMover[];
  /** Up to 3 extensions with the weakest 30-day growth or negative momentum. */
  needsAttention: PortfolioMover[];
  /** KPI cards for `PortfolioKpiStrip`. Empty when there are no extensions. */
  kpis: Kpi[];
}

/** Formats a growth ratio as a signed percentage; `null` becomes a plain note. */
export function formatGrowthPercent(growth: number | null): string {
  if (growth === null) return 'no 30-day window';
  return `${growth >= 0 ? '+' : ''}${(growth * 100).toFixed(1)}%`;
}

function toMover(summary: ExtensionSummary): PortfolioMover {
  const series = installSeries(summary.data);
  const asOfMs = series.length > 0 ? series[series.length - 1].ms : 0;
  const latest = valueAtOrBefore(series, asOfMs);

  return {
    id: summary.extension.id,
    displayName: summary.extension.displayName,
    currentInstalls: latest ?? summary.currentInstalls,
    installsGain30d:
      summary.growth30d === null
        ? null
        : changeBetween(series, asOfMs - 30 * MS_PER_DAY, asOfMs),
    growth30d: summary.growth30d,
    momentum: summary.momentum,
  };
}

/** Pure builder for `usePortfolioSummary`. */
export function buildPortfolioSummary(
  summaries: readonly ExtensionSummary[]
): PortfolioSummary {
  const extensionCount = summaries.length;

  const healthDistribution = HEALTH_GRADE_ORDER.map((grade) => ({
    grade,
    label: HEALTH_GRADE_LABELS[grade],
    count: summaries.filter((summary) => summary.health?.grade === grade).length,
  }));

  if (extensionCount === 0) {
    return {
      extensionCount,
      totalInstalls: 0,
      totalDownloads: 0,
      aggregateMomentum: null,
      aggregateMomentumScore: null,
      healthDistribution,
      fastestGrower: null,
      rising: [],
      needsAttention: [],
      kpis: [],
    };
  }

  const totalInstalls = summaries.reduce((sum, summary) => sum + summary.currentInstalls, 0);
  const totalDownloads = summaries.reduce(
    (sum, summary) => sum + summary.currentInstalls + summary.currentDownloads,
    0
  );

  const momentumValues = summaries
    .filter((summary) => summary.data.length >= 2)
    .map((summary) => summary.momentum);
  const aggregateMomentum = momentumValues.length > 0 ? mean(momentumValues) : null;
  const aggregateMomentumScore =
    aggregateMomentum === null ? null : momentumGaugeFromSigned(aggregateMomentum).score;

  const movers = summaries.map(toMover);

  const withGrowth = movers.filter(
    (mover): mover is PortfolioMover & { growth30d: number } => mover.growth30d !== null
  );
  const fastestGrower =
    withGrowth.length > 0
      ? withGrowth.reduce((best, mover) => (mover.growth30d > best.growth30d ? mover : best))
      : null;

  const rising = [...movers]
    .filter((mover) => (mover.installsGain30d ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.installsGain30d ?? 0) - (a.installsGain30d ?? 0) ||
        (b.growth30d ?? 0) - (a.growth30d ?? 0)
    )
    .slice(0, MAX_MOVERS);

  const needsAttention = [...movers]
    .filter((mover) => (mover.growth30d ?? 0) < 0 || mover.momentum < 0)
    .sort((a, b) => (a.growth30d ?? 0) - (b.growth30d ?? 0) || a.momentum - b.momentum)
    .slice(0, MAX_MOVERS);

  const strongCount = healthDistribution
    .filter((entry) => entry.grade === 'excellent' || entry.grade === 'healthy')
    .reduce((sum, entry) => sum + entry.count, 0);

  const kpis: Kpi[] = [
    {
      id: 'tracked',
      label: 'Tracked extensions',
      value: NUMBER_FORMAT.format(extensionCount),
      tooltip: 'Extensions currently displayed in this portfolio.',
    },
    {
      id: 'installs',
      label: 'Total installs',
      value: NUMBER_FORMAT.format(totalInstalls),
      tooltip: 'Sum of the latest Marketplace install counts.',
      measure: 'portfolioInstalls',
    },
    {
      id: 'downloads',
      label: 'Total downloads',
      value: NUMBER_FORMAT.format(totalDownloads),
      tooltip: 'Marketplace installs plus Open VSX downloads, summed across extensions.',
      measure: 'totalDownloads',
    },
  ];

  if (aggregateMomentum !== null) {
    const gauge = momentumGaugeFromSigned(aggregateMomentum);
    kpis.push({
      id: 'momentum',
      label: 'Aggregate momentum',
      value: `${Math.round(gauge.score)}/100`,
      delta: gauge.label,
      deltaTone:
        gauge.band === 'declining'
          ? 'negative'
          : gauge.band === 'stable' || gauge.band === 'slowing'
            ? 'neutral'
            : 'positive',
      tooltip: 'Mean momentum across extensions with at least two collected samples.',
      measure: 'momentum',
    });
  }

  kpis.push({
    id: 'health',
    label: 'Health distribution',
    value: `${strongCount}/${extensionCount} strong`,
    tooltip: healthDistribution.map((entry) => `${entry.label}: ${entry.count}`).join(' · '),
    measure: 'portfolioHealth',
  });

  if (fastestGrower) {
    kpis.push({
      id: 'fastest',
      label: 'Fastest grower',
      value: fastestGrower.displayName,
      delta: formatGrowthPercent(fastestGrower.growth30d),
      deltaTone: 'positive',
      tooltip: 'Highest 30-day Marketplace install growth in this portfolio.',
      measure: 'fastestGrower',
    });
  }

  return {
    extensionCount,
    totalInstalls,
    totalDownloads,
    aggregateMomentum,
    aggregateMomentumScore,
    healthDistribution,
    fastestGrower,
    rising,
    needsAttention,
    kpis,
  };
}

/** Memoized portfolio aggregates for the currently displayed extensions. */
export function usePortfolioSummary(
  summaries: readonly ExtensionSummary[]
): PortfolioSummary {
  return useMemo(() => buildPortfolioSummary(summaries), [summaries]);
}
