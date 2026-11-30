import { useState, useEffect } from 'react';
import type { ExtensionEntry, DataPoint } from '../types/schema';
import type { HealthScore } from '../types/analytics';
import { loadData, extensionDataPath } from '../utils/dataLoader';
import { computeVelocity } from '../metrics/velocity';
import { computeMomentum } from '../metrics/momentum';
import { computeHealthScore } from '../metrics/healthScore';
import {
  installSeries,
  MS_PER_DAY,
  relativeGrowth,
  valueAtOrBefore,
} from '../metrics/stats';

export interface ExtensionSummary {
  extension: ExtensionEntry;
  data: DataPoint[];
  currentInstalls: number;
  currentDownloads: number; // most recent open vsx download count
  velocity: number; // most recent velocity value
  momentum: number; // computeMomentum result (signed, [-1, 1])
  sparklinePoints: number[]; // last 14 combined marketplace installs + Open VSX downloads for sparkline
  /**
   * Health score for this extension, or `null` when it has no collected data.
   *
   * Computed without release data (the portfolio loads no extra files — P2-07),
   * so the release-cadence component uses its documented neutral fallback and
   * the confidence is downgraded accordingly. The Overview workspace recomputes
   * the score with releases loaded, which is the authoritative value there.
   */
  health: HealthScore | null;
  /**
   * Marketplace install growth over the last 30 days (`0.12` = +12 %).
   * `null` when there is no complete 30-day window or the baseline is zero.
   */
  growth30d: number | null;
}

export interface UseAllExtensionsDataResult {
  results: ExtensionSummary[];
  loading: boolean;
  errors: Record<string, string>;
}

/**
 * Loads time-series data for all given extensions in parallel.
 * Returns per-row error isolation: if one extension fails, others still load.
 */
export function useAllExtensionsData(
  extensions: ExtensionEntry[]
): UseAllExtensionsDataResult {
  const [results, setResults] = useState<ExtensionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Derive a stable dependency key from extension IDs so that a new
  // array reference (e.g. inline []) does not trigger an infinite loop.
  const extensionsKey = extensions.length === 0
    ? ''
    : extensions.map((e) => e.id).join(',');

  useEffect(() => {
    // Reset state immediately when the extension list changes so stale
    // data from a previous user is never shown while the new data loads.
    setResults([]);
    setErrors({});
    setLoading(true);

    if (extensions.length === 0) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    Promise.allSettled(
      extensions.map(async (ext): Promise<ExtensionSummary> => {
        const raw = await loadData<unknown>(extensionDataPath(ext.id));
        const data = Array.isArray(raw) ? (raw as DataPoint[]) : [];

        const velocity = computeVelocity(data);
        const currentVelocity =
          velocity.length > 0 ? velocity[velocity.length - 1] : 0;
        const momentum = computeMomentum(data);
        const currentInstalls =
          data.length > 0 ? data[data.length - 1].marketplace.installs : 0;
        const currentDownloads =
          data.length > 0 ? data[data.length - 1].openVsx?.downloads ?? 0 : 0;
        // Trend must reflect BOTH distribution channels, not just the
        // Marketplace installs. Mirror the "total downloads" convention used
        // in StatsCards: marketplace installs + Open VSX downloads (0 when an
        // extension is not published on Open VSX for that data point).
        const sparklinePoints = data
          .slice(-14)
          .map((p) => p.marketplace.installs + (p.openVsx?.downloads ?? 0));

        // Health and 30-day growth are derived in the same pass: no extra fetches.
        const health = data.length > 0 ? computeHealthScore(data) : null;
        const series = installSeries(data);
        const asOfMs = series.length > 0 ? series[series.length - 1].ms : 0;
        const baseline = valueAtOrBefore(series, asOfMs - 30 * MS_PER_DAY);
        const latest = valueAtOrBefore(series, asOfMs);
        const growth30d =
          baseline !== null && latest !== null ? relativeGrowth(baseline, latest) : null;

        return {
          extension: ext,
          data,
          currentInstalls,
          currentDownloads,
          velocity: currentVelocity,
          momentum,
          sparklinePoints,
          health,
          growth30d,
        };
      })
    ).then((settled) => {
      if (cancelled) return;

      const newResults: ExtensionSummary[] = [];
      const newErrors: Record<string, string> = {};

      settled.forEach((result, i) => {
        if (result.status === 'fulfilled') {
          newResults.push(result.value);
        } else {
          const ext = extensions[i];
          const message =
            result.reason instanceof Error
              ? result.reason.message
              : 'Failed to load';
          newErrors[ext.id] = message;
        }
      });

      setResults(newResults);
      setErrors(newErrors);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [extensionsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return { results, loading, errors };
}