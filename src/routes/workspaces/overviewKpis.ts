import type { Kpi, Milestone } from '../../types/analytics';
import type { DataPoint } from '../../types/schema';

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

/** Extra context the Overview L1 strip needs beyond the raw series. */
export interface OverviewKpiOptions {
  /** 30-day install growth (`0.12` = +12 %); omit when unknown. */
  growth30d?: number | null;
  /** Next unreached install target; omit when every target is reached. */
  nextMilestone?: Milestone | null;
}

/** KPI for 30-day install growth. Shared by Overview and Growth. */
export function growthKpi(growth30d: number): Kpi {
  const tone = growth30d > 0 ? 'positive' : growth30d < 0 ? 'negative' : 'neutral';
  return {
    id: 'growth',
    label: '30-day growth',
    value: `${growth30d >= 0 ? '+' : ''}${(growth30d * 100).toFixed(1)}%`,
    delta: 'vs Marketplace installs 30 days ago',
    deltaTone: tone,
    tooltip:
      'Growth = (latest installs − installs 30 days before the latest point) / installs 30 days before.',
    measure: 'growth30d',
  };
}

/** KPI for the next install milestone. Shared by Overview and Growth. */
export function milestoneKpi(installs: number, next: Milestone): Kpi {
  return {
    id: 'milestone',
    label: 'Next milestone',
    value: `${NUMBER_FORMAT.format(installs)} / ${NUMBER_FORMAT.format(next.target)}`,
    delta: `${Math.round(Math.max(0, Math.min(100, next.progressPct)))}% of the way`,
    deltaTone: 'neutral',
    tooltip: `Next install target: ${NUMBER_FORMAT.format(next.target)}.`,
    measure: 'milestoneProgress',
  };
}

/**
 * Pure builder for the Overview KPI strip.
 *
 * Only metrics that actually exist are emitted — a missing Open VSX channel, a
 * missing rating, or absent GitHub data is expressed by an absent card, never by
 * a fabricated zero (P0 §4 rules). The strip stays within 4–6 cards.
 */
export function buildOverviewKpis(
  data: readonly DataPoint[],
  options: OverviewKpiOptions = {}
): Kpi[] {
  if (data.length === 0) return [];
  const latest = data[data.length - 1];
  const kpis: Kpi[] = [
    {
      id: 'installs',
      label: 'Marketplace installs',
      value: NUMBER_FORMAT.format(latest.marketplace.installs),
      tooltip: 'Latest collected Marketplace install count.',
      measure: 'marketplaceInstalls',
    },
  ];

  const downloads = latest.openVsx?.downloads;
  if (typeof downloads === 'number') {
    kpis.push({
      id: 'totalDownloads',
      label: 'Total downloads',
      value: NUMBER_FORMAT.format(latest.marketplace.installs + downloads),
      tooltip: `Marketplace installs + ${NUMBER_FORMAT.format(downloads)} Open VSX downloads.`,
      measure: 'totalDownloads',
    });
  }

  const rating = latest.marketplace.averageRating;
  if (typeof rating === 'number') {
    kpis.push({
      id: 'rating',
      label: 'Average rating',
      value: rating.toFixed(1),
      tooltip: `${NUMBER_FORMAT.format(latest.marketplace.ratingCount)} ratings`,
      measure: 'averageRating',
    });
  }

  const stars = latest.github?.stars;
  if (typeof stars === 'number') {
    kpis.push({
      id: 'stars',
      label: 'GitHub stars',
      value: NUMBER_FORMAT.format(stars),
      tooltip: 'Latest collected GitHub star count.',
      measure: 'githubStars',
    });
  }

  if (typeof options.growth30d === 'number') {
    kpis.push(growthKpi(options.growth30d));
  }

  const next = options.nextMilestone;
  if (next) {
    kpis.push(milestoneKpi(latest.marketplace.installs, next));
  }

  return kpis.slice(0, 6);
}

