import type { BenchmarkPeer, DataPoint, ExtensionEntry } from '../../types/schema';

/**
 * Builds the locally collected target row used by the benchmark analyses.
 *
 * A category snapshot may not include the tracked extension (it only stores the
 * top peers), so the target is re-built from the registry entry and the latest
 * collected sample. Shared by the Benchmarks and Insights workspaces so both
 * percentiles are always computed against the same target row.
 */
export function buildBenchmarkTarget(
  extension: ExtensionEntry,
  latest: DataPoint | undefined
): BenchmarkPeer {
  return {
    id: extension.id,
    displayName: extension.displayName,
    installs: latest?.marketplace?.installs ?? 0,
    averageRating: latest?.marketplace?.averageRating ?? null,
    ratingCount: latest?.marketplace?.ratingCount ?? 0,
    githubStars: latest?.github?.stars ?? null,
    ...(extension.githubRepo ? { githubRepo: extension.githubRepo } : {}),
    ...(extension.categories ? { categories: extension.categories } : {}),
  };
}
