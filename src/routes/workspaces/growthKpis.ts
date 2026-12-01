import type { Kpi } from '../../types/analytics'
import type { DataPoint } from '../../types/schema'
import type { WorkspaceMetrics } from '../../hooks/useWorkspaceMetrics'
import {
  MOMENTUM_BAND_THRESHOLDS,
  type MomentumGaugeValue,
} from '../../metrics/momentumGauge'
import { growthKpi, milestoneKpi } from './overviewKpis'

/**
 * Pure builder for the Growth workspace KPI strip.
 *
 * The strip answers "how fast am I growing?" with four numbers and one target:
 * installs/day, 30-day growth %, acceleration, momentum band, and progress to
 * the next milestone. Only metrics that exist are emitted — a missing 30-day
 * window is an absent card, never a fabricated zero.
 */

/** Number of daily installs, one decimal, e.g. `12.4`. */
function formatRate(value: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

function momentumTone(momentum: MomentumGaugeValue): Kpi['deltaTone'] {
  if (momentum.score >= MOMENTUM_BAND_THRESHOLDS.growing) return 'positive'
  if (momentum.score < MOMENTUM_BAND_THRESHOLDS.slowing) return 'negative'
  return 'neutral'
}

function installsPerDayKpi(installsPerDay: number): Kpi {
  return {
    id: 'installsPerDay',
    label: 'Installs / day',
    value: formatRate(installsPerDay),
    delta: 'mean over the last 30 days',
    deltaTone: 'neutral',
    tooltip:
      'Mean daily Marketplace install growth over the last 30 days: (latest installs − installs 30 days ago) / 30.',
    measure: 'installsPerDay',
  }
}

function accelerationKpi(acceleration: number): Kpi {
  const tone = acceleration > 0 ? 'positive' : acceleration < 0 ? 'negative' : 'neutral'
  return {
    id: 'acceleration',
    label: 'Acceleration',
    value: `${acceleration > 0 ? '+' : ''}${formatRate(acceleration)} / day`,
    delta: 'recent 30 days vs the 30 days before',
    deltaTone: tone,
    tooltip:
      'Acceleration = installs/day over the last 30 days minus installs/day over the 30 days before. Positive means growth is speeding up.',
    measure: 'acceleration',
  }
}

function momentumKpi(momentum: MomentumGaugeValue): Kpi {
  return {
    id: 'momentum',
    label: 'Momentum',
    value: momentum.label,
    delta: `Score ${Math.round(momentum.score)}/100`,
    deltaTone: momentumTone(momentum),
    tooltip:
      'Momentum blends recent install velocity, acceleration, and data recency onto a 0–100 scale.',
    measure: 'momentum',
  }
}

export interface GrowthKpiInput {
  data: readonly DataPoint[]
  metrics: Pick<
    WorkspaceMetrics,
    'growth30d' | 'installsPerDay30d' | 'acceleration' | 'momentum' | 'nextMilestone'
  >
}

/** Builds the Growth KPI strip (at most five cards). */
export function buildGrowthKpis({ data, metrics }: GrowthKpiInput): Kpi[] {
  if (data.length === 0) return []

  const kpis: Kpi[] = []

  if (metrics.installsPerDay30d !== null) {
    kpis.push(installsPerDayKpi(metrics.installsPerDay30d))
  }
  if (metrics.growth30d !== null) {
    kpis.push(growthKpi(metrics.growth30d))
  }
  if (metrics.acceleration !== null) {
    kpis.push(accelerationKpi(metrics.acceleration))
  }
  kpis.push(momentumKpi(metrics.momentum))

  if (metrics.nextMilestone) {
    kpis.push(milestoneKpi(data[data.length - 1].marketplace.installs, metrics.nextMilestone))
  }

  return kpis.slice(0, 6)
}
