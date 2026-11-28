import type { ReleaseEntry } from '../types/schema';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export interface ReleaseImpact {
  version: string;
  publishedAt: string;
  installsAtRelease: number;
  /**
   * Installs at the end of this version's active window: the next release's
   * `installsAtRelease`, or the latest collected install count for the newest
   * release (which is still accumulating installs).
   */
  installsAtWindowEnd: number;
  installsGained: number; // installsAtWindowEnd - installsAtRelease
  /**
   * Number of days this version was the newest release: from its publish date
   * until the next release was published. For the newest release, it is the
   * number of days from its publish date until `asOf` (the latest data point).
   */
  daysElapsed: number;
  installsPerDay: number; // installsGained / daysElapsed
  downloadsAtRelease: number | null;
  /** Downloads at the end of this version's active window (see installsAtWindowEnd). */
  downloadsAtWindowEnd: number | null;
  downloadsGained: number | null; // downloadsAtWindowEnd - downloadsAtRelease
  downloadsPerDay: number | null; // downloadsGained / daysElapsed
}

function toMs(iso: string): number {
  return new Date(iso).getTime();
}

/**
 * Computes the impact of each release using the current install/download counts
 * and the snapshots recorded when each release was first detected.
 *
 * Every metric for a release is scoped to the window in which that version was
 * the newest published version — from its own publish date until the next
 * release's publish date. The newest release is still "active", so its window
 * ends at `asOf` (the timestamp of the latest collected data point).
 *
 * This keeps `installsPerDay` / `downloadsPerDay` stable over time: a superseded
 * release must not look like it is slowing down just because days keep passing,
 * since the numerator (installs gained while it was the newest release) is
 * already frozen.
 *
 * Both the gain and the day count therefore use the same window boundary:
 *   - window end = next release's publishedAt / snapshot (if a next release exists)
 *   - window end = asOf / current counts (for the newest release)
 *
 * Returns results sorted descending by installsGained.
 */
export function computeReleaseImpact(
  releases: ReleaseEntry[],
  currentInstalls: number,
  currentDownloads: number | null | undefined = null,
  asOfMs: number = Date.now()
): ReleaseImpact[] {
  if (releases.length === 0) return [];

  // Sort ascending by publishedAt to determine next-release boundaries
  const sorted = [...releases].sort((a, b) =>
    a.publishedAt.localeCompare(b.publishedAt)
  );

  const impacts: ReleaseImpact[] = sorted.map((release, index) => {
    const nextRelease = sorted[index + 1];

    // A version stops being the newest release as soon as the next one ships,
    // so its window ends at the next release's date/snapshot. Only the newest
    // release still runs up to the latest collected data point.
    const windowEndMs = nextRelease
      ? toMs(nextRelease.publishedAt)
      : asOfMs;
    const installsAtWindowEnd = nextRelease
      ? nextRelease.installsAtRelease
      : currentInstalls;
    const downloadsAtWindowEnd = nextRelease
      ? (nextRelease.downloadsAtRelease ?? null)
      : (currentDownloads ?? null);

    const installsGained = installsAtWindowEnd - release.installsAtRelease;
    const daysElapsed = Math.max(
      1,
      Math.round((windowEndMs - toMs(release.publishedAt)) / MS_PER_DAY)
    );

    const installsPerDay = installsGained / daysElapsed;

    const downloadsAtRelease = release.downloadsAtRelease ?? null;
    const downloadsGained =
      downloadsAtRelease !== null && downloadsAtWindowEnd !== null
        ? downloadsAtWindowEnd - downloadsAtRelease
        : null;
    const downloadsPerDay =
      downloadsGained !== null ? downloadsGained / daysElapsed : null;

    return {
      version: release.version,
      publishedAt: release.publishedAt,
      installsAtRelease: release.installsAtRelease,
      installsAtWindowEnd,
      installsGained,
      daysElapsed,
      installsPerDay,
      downloadsAtRelease,
      downloadsAtWindowEnd,
      downloadsGained,
      downloadsPerDay,
    };
  });

  // Sort descending by installsGained
  return impacts.sort((a, b) => b.installsGained - a.installsGained);
}