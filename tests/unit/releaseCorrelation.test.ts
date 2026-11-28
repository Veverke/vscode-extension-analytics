import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  computeReleaseImpact,
  type ReleaseImpact,
} from '../../src/metrics/releaseCorrelation';
import type { ReleaseEntry } from '../../src/types/schema';
import releasesFixture from '../../fixtures/data/Veverke.chatwizard.releases.json';

// Fixture: 3 releases
// v1.0.0 installsAtRelease: 450
// v1.1.0 installsAtRelease: 620
// v1.2.0 installsAtRelease: 980
// currentInstalls: 1380

const CURRENT_INSTALLS = 1380;
const CURRENT_DOWNLOADS = 400;

describe('computeReleaseImpact', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns empty array for empty releases', () => {
    expect(computeReleaseImpact([], CURRENT_INSTALLS)).toEqual([]);
  });

  it('correct installsGained — each entry gains from next release installsAtRelease', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );

    // Find each version's impact
    const v100 = result.find((r) => r.version === '1.0.0')!;
    const v110 = result.find((r) => r.version === '1.1.0')!;
    const v120 = result.find((r) => r.version === '1.2.0')!;

    expect(v100).toBeDefined();
    expect(v110).toBeDefined();
    expect(v120).toBeDefined();

    // v1.0.0: gained = 1.1.0.installsAtRelease - 1.0.0.installsAtRelease = 620 - 450 = 170
    expect(v100.installsGained).toBe(170);
    // v1.1.0: gained = 1.2.0.installsAtRelease - 1.1.0.installsAtRelease = 980 - 620 = 360
    expect(v110.installsGained).toBe(360);
    // v1.2.0: gained = currentInstalls - 1.2.0.installsAtRelease = 1380 - 980 = 400
    expect(v120.installsGained).toBe(400);
  });

  it('last release uses currentInstalls for installsGained', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );
    // Last by date is v1.2.0 (publishedAt: 2026-05-24)
    const v120 = result.find((r) => r.version === '1.2.0')!;
    expect(v120.installsGained).toBe(CURRENT_INSTALLS - 980);
  });

  it('installsPerDay is approximately installsGained / daysElapsed', () => {
    // Fix "now" so daysElapsed is deterministic
    const now = new Date('2026-06-05T00:00:00.000Z').getTime();
    vi.setSystemTime(now);

    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );

    for (const impact of result) {
      const expected = impact.installsGained / impact.daysElapsed;
      expect(impact.installsPerDay).toBeCloseTo(expected, 5);
    }
  });

  it('sorted descending by installsGained', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );
    expect(result.length).toBeGreaterThan(1);
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i].installsGained).toBeGreaterThanOrEqual(
        result[i + 1].installsGained
      );
    }
  });

  it('installsAtWindowEnd is the next release snapshot, and latest uses currentInstalls', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );
    expect(result.find((r) => r.version === '1.0.0')!.installsAtWindowEnd).toBe(620);
    expect(result.find((r) => r.version === '1.1.0')!.installsAtWindowEnd).toBe(980);
    expect(result.find((r) => r.version === '1.2.0')!.installsAtWindowEnd).toBe(
      CURRENT_INSTALLS
    );
  });

  it('daysElapsed covers only the release active window (superseded releases stop counting)', () => {
    // Fixture dates: 1.0.0 = 2026-05-18, 1.1.0 = 2026-05-21, 1.2.0 = 2026-05-24
    const early = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS,
      null,
      new Date('2026-06-01T00:00:00.000Z').getTime()
    );
    const later = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS,
      null,
      new Date('2026-08-01T00:00:00.000Z').getTime()
    );

    const v100Early = early.find((r) => r.version === '1.0.0')!;
    const v100Later = later.find((r) => r.version === '1.0.0')!;
    const v110Early = early.find((r) => r.version === '1.1.0')!;
    const v110Later = later.find((r) => r.version === '1.1.0')!;

    // 1.0.0 → 1.1.0 window is ~3 days, 1.1.0 → 1.2.0 window is ~3 days
    expect(v100Early.daysElapsed).toBe(3);
    expect(v110Early.daysElapsed).toBe(3);

    // Regression: moving `asOf` later must NOT change superseded releases,
    // otherwise "Installs/Day" shrinks every day after a newer release ships.
    expect(v100Later.daysElapsed).toBe(v100Early.daysElapsed);
    expect(v100Later.installsPerDay).toBeCloseTo(v100Early.installsPerDay, 10);
    expect(v110Later.daysElapsed).toBe(v110Early.daysElapsed);
    expect(v110Later.installsPerDay).toBeCloseTo(v110Early.installsPerDay, 10);

    // Only the newest release keeps accruing days (2026-05-24 → asOf)
    expect(early.find((r) => r.version === '1.2.0')!.daysElapsed).toBe(7);
    expect(later.find((r) => r.version === '1.2.0')!.daysElapsed).toBeGreaterThan(
      early.find((r) => r.version === '1.2.0')!.daysElapsed
    );
  });

  it('regression: a release superseded by 1.7.x keeps a stable Installs/Day after 1.7.3 ships', () => {
    // Shape of the real chatwizard data that exposed the bug.
    const releases: ReleaseEntry[] = [
      {
        version: '1.6.0',
        publishedAt: '2026-08-13T11:36:23.877Z',
        installsAtRelease: 234,
      },
      {
        version: '1.7.0',
        publishedAt: '2026-11-15T00:49:45.467Z',
        installsAtRelease: 421,
      },
      {
        version: '1.7.3',
        publishedAt: '2026-11-19T23:24:40.617Z',
        installsAtRelease: 429,
      },
    ];
    const asOf = new Date('2026-11-28T18:06:30.601Z').getTime();

    const result = computeReleaseImpact(releases, 445, null, asOf);
    const v160 = result.find((r) => r.version === '1.6.0')!;
    const v173 = result.find((r) => r.version === '1.7.3')!;

    // 1.6.0's active window ended when 1.7.0 shipped (94 days), not "today".
    expect(v160.daysElapsed).toBe(94);
    expect(v160.installsGained).toBe(187);
    expect(v160.installsPerDay).toBeCloseTo(187 / 94, 5);

    // The newest release is still active, so it runs up to the latest data point.
    expect(v173.daysElapsed).toBe(9);
    expect(v173.installsGained).toBe(16);
  });

  it('daysElapsed is at least 1 for any release', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );
    for (const impact of result) {
      expect(impact.daysElapsed).toBeGreaterThanOrEqual(1);
    }
  });

  it('handles single release — uses currentInstalls', () => {
    const single: ReleaseEntry[] = [
      {
        version: '1.0.0',
        publishedAt: '2026-05-01T00:00:00.000Z',
        installsAtRelease: 100,
      },
    ];
    const result = computeReleaseImpact(single, 300);
    expect(result).toHaveLength(1);
    expect(result[0].installsGained).toBe(200);
    expect(result[0].installsAtWindowEnd).toBe(300);
  });

  it('preserves installsAtRelease from the release entry', () => {
    const result: ReleaseImpact[] = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );
    const v100 = result.find((r) => r.version === '1.0.0')!;
    expect(v100.installsAtRelease).toBe(450);
  });

  it('downloads are attributed to each release window; newest is N/A without current downloads', () => {
    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS
    );

    // Superseded releases end at the next release's downloads snapshot
    // Fixture downloadsAtRelease: v1.0.0=120, v1.1.0=180, v1.2.0=260
    const v100 = result.find((r) => r.version === '1.0.0')!;
    const v110 = result.find((r) => r.version === '1.1.0')!;
    const v120 = result.find((r) => r.version === '1.2.0')!;

    expect(v100.downloadsAtRelease).toBe(120);
    expect(v100.downloadsAtWindowEnd).toBe(180);
    expect(v100.downloadsGained).toBe(60);

    expect(v110.downloadsAtRelease).toBe(180);
    expect(v110.downloadsAtWindowEnd).toBe(260);
    expect(v110.downloadsGained).toBe(80);

    // The newest release needs current downloads to compute its gain
    expect(v120.downloadsAtRelease).toBe(260);
    expect(v120.downloadsAtWindowEnd).toBeNull();
    expect(v120.downloadsGained).toBeNull();
    expect(v120.downloadsPerDay).toBeNull();
  });

  it('computes downloadsGained and downloadsPerDay when downloads data is provided', () => {
    vi.setSystemTime(new Date('2026-06-05T00:00:00.000Z').getTime());

    const result = computeReleaseImpact(
      releasesFixture as ReleaseEntry[],
      CURRENT_INSTALLS,
      CURRENT_DOWNLOADS
    );

    // Fixture downloadsAtRelease: v1.0.0=120, v1.1.0=180, v1.2.0=260
    const v100 = result.find((r) => r.version === '1.0.0')!;
    const v110 = result.find((r) => r.version === '1.1.0')!;
    const v120 = result.find((r) => r.version === '1.2.0')!;

    // v1.0.0 → v1.1.0 window: 180 - 120
    expect(v100.downloadsAtRelease).toBe(120);
    expect(v100.downloadsAtWindowEnd).toBe(180);
    expect(v100.downloadsGained).toBe(60);
    expect(v100.downloadsPerDay).toBeCloseTo(60 / v100.daysElapsed, 5);

    // v1.1.0 → v1.2.0 window: 260 - 180
    expect(v110.downloadsAtRelease).toBe(180);
    expect(v110.downloadsAtWindowEnd).toBe(260);
    expect(v110.downloadsGained).toBe(80);

    // Newest release is still active: current downloads - 260
    expect(v120.downloadsAtRelease).toBe(260);
    expect(v120.downloadsAtWindowEnd).toBe(CURRENT_DOWNLOADS);
    expect(v120.downloadsGained).toBe(CURRENT_DOWNLOADS - 260);
    expect(v120.downloadsPerDay).toBeCloseTo(
      (CURRENT_DOWNLOADS - 260) / v120.daysElapsed,
      5
    );
  });

  it('downloadsPerDay is null when downloadsAtRelease is missing', () => {
    const releases: ReleaseEntry[] = [
      {
        version: '1.0.0',
        publishedAt: '2026-05-01T00:00:00.000Z',
        installsAtRelease: 100,
      },
    ];
    const result = computeReleaseImpact(releases, 300, 500);
    expect(result[0].downloadsAtRelease).toBeNull();
    expect(result[0].downloadsGained).toBeNull();
    expect(result[0].downloadsPerDay).toBeNull();
  });
});
