import type { Kpi } from '../../types/analytics';
import type { DataPoint } from '../../types/schema';

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

/**
 * Pure builder for the Overview KPI strip. Only metrics that actually exist in
 * the latest sample are emitted — a missing Open VSX channel or rating is
 * expressed by an absent card, never by a fabricated zero (P0 §4 rules).
 */
export function buildOverviewKpis(data: readonly DataPoint[]): Kpi[] {
  if (data.length === 0) return [];
  const latest = data[data.length - 1];
  const kpis: Kpi[] = [
    {
      id: 'installs',
      label: 'Marketplace installs',
      value: NUMBER_FORMAT.format(latest.marketplace.installs),
      tooltip: 'Latest collected Marketplace install count.',
    },
  ];

  const downloads = latest.openVsx?.downloads;
  if (typeof downloads === 'number') {
    kpis.push({
      id: 'downloads',
      label: 'Open VSX downloads',
      value: NUMBER_FORMAT.format(downloads),
      tooltip: 'Latest collected Open VSX download count.',
    });
  }

  const rating = latest.marketplace.averageRating;
  if (typeof rating === 'number') {
    kpis.push({
      id: 'rating',
      label: 'Average rating',
      value: rating.toFixed(1),
      tooltip: `${NUMBER_FORMAT.format(latest.marketplace.ratingCount)} ratings`,
    });
  }

  return kpis;
}
