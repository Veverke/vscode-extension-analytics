import type { HealthScore, Kpi } from '../../types/analytics';
import type { DataQualityReport } from '../../metrics/dataQuality';
import { HEALTH_GRADE_LABELS } from '../../metrics/healthScore';
import type { LifecycleClassification } from '../../metrics/lifecycle';
import type { MomentumGaugeValue } from '../../metrics/momentumGauge';
import { MOMENTUM_BAND_THRESHOLDS } from '../../metrics/momentumGauge';

/**
 * Pure builder for the Insights workspace KPI strip (P8-07).
 *
 * The strip is the workspace's L1 summary: the lifecycle stage, the momentum and
 * health read, how much the data can support, and how many findings the feed
 * contains. Every value is already computed by the workspace — the builder only
 * formats, and it never adds a card whose input is missing.
 */

const LEVEL_LABELS: Readonly<Record<DataQualityReport['level'], string>> = {
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
};

function momentumTone(momentum: MomentumGaugeValue): Kpi['deltaTone'] {
  if (momentum.score >= MOMENTUM_BAND_THRESHOLDS.growing) return 'positive';
  if (momentum.score < MOMENTUM_BAND_THRESHOLDS.slowing) return 'negative';
  return 'neutral';
}

export interface InsightsKpiInput {
  lifecycle: LifecycleClassification;
  momentum: MomentumGaugeValue;
  health: HealthScore;
  quality: DataQualityReport;
  /** Number of insights in the full feed. */
  insightCount: number;
}

/** Builds the Insights KPI strip (at most five cards). */
export function buildInsightsKpis({
  lifecycle,
  momentum,
  health,
  quality,
  insightCount,
}: InsightsKpiInput): Kpi[] {
  return [
    {
      id: 'lifecycle',
      label: 'Lifecycle stage',
      value: lifecycle.label,
      delta: lifecycle.insufficientHistory ? 'not enough history yet' : `${lifecycle.confidence} confidence`,
      deltaTone: 'neutral',
      tooltip:
        'The stage is the first rule that matched, so the same data always gives the same stage. Every stage lists its evidence below.',
      measure: 'lifecycleStage',
    },
    {
      id: 'momentum',
      label: 'Momentum',
      value: momentum.label,
      delta: `Score ${Math.round(momentum.score)}/100`,
      deltaTone: momentumTone(momentum),
      tooltip:
        'Momentum blends recent install velocity, acceleration, and data recency onto a 0–100 scale.',
      measure: 'momentum',
    },
    {
      id: 'health',
      label: 'Health score',
      value: `${health.score}/100`,
      delta: HEALTH_GRADE_LABELS[health.grade],
      deltaTone:
        health.grade === 'excellent' || health.grade === 'healthy'
          ? 'positive'
          : health.grade === 'stable'
            ? 'neutral'
            : 'negative',
      tooltip: health.explanation,
      measure: 'healthScore',
    },
    {
      id: 'dataQuality',
      label: 'Data quality',
      value: `${quality.score}/100`,
      delta: LEVEL_LABELS[quality.level],
      deltaTone: quality.level === 'good' ? 'positive' : quality.level === 'fair' ? 'neutral' : 'negative',
      tooltip:
        'Each missing channel, collector gap, stale feed and short history lowers this score and is listed with its consequence.',
      measure: 'dataQuality',
    },
    {
      id: 'insights',
      label: 'Findings',
      value: String(insightCount),
      delta: insightCount === 1 ? 'ranked insight' : 'ranked insights',
      deltaTone: 'neutral',
      tooltip: 'Every deterministic rule that fired for this extension, most urgent first.',
      measure: 'insightFeed',
    },
  ];
}
