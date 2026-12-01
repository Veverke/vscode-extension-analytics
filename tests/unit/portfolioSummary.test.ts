import { describe, expect, it } from 'vitest';
import {
  buildPortfolioSummary,
  formatGrowthPercent,
  type PortfolioMover,
} from '../../src/hooks/usePortfolioSummary';
import type { ExtensionSummary } from '../../src/hooks/useAllExtensionsData';
import type { HealthGrade, HealthScore } from '../../src/types/analytics';
import type { DataPoint } from '../../src/types/schema';
import { makePoint } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;

function health(grade: HealthGrade, score: number): HealthScore {
  return {
    score,
    grade,
    components: [],
    confidence: 'high',
    explanation: `${grade} because tests say so.`,
    insufficientData: false,
  };
}

/** A two-point series with a 30-day window and an explicit install gain. */
function seriesWithGain(installsAtStart: number, gain: number): DataPoint[] {
  return [
    makePoint(START, { installs: installsAtStart }),
    makePoint(new Date(Date.parse(START) + 30 * DAY_MS).toISOString(), {
      installs: installsAtStart + gain,
    }),
  ];
}

interface SummaryOptions {
  id: string;
  displayName?: string;
  installs?: number;
  downloads?: number;
  momentum?: number;
  growth30d?: number | null;
  grade?: HealthGrade | null;
  data?: DataPoint[];
}

function summary(options: SummaryOptions): ExtensionSummary {
  const { id, displayName = id, installs = 0, downloads = 0, momentum = 0, growth30d = null } = options;
  return {
    extension: {
      id,
      namespace: 'test',
      name: id,
      displayName,
      githubRepo: `test/${id}`,
      trackedSince: START,
    },
    data: options.data ?? seriesWithGain(installs, 0),
    currentInstalls: installs,
    currentDownloads: downloads,
    velocity: 0,
    momentum,
    sparklinePoints: [],
    health: options.grade ? health(options.grade, 70) : null,
    growth30d,
  };
}

function names(movers: readonly PortfolioMover[]): string[] {
  return movers.map((mover) => mover.displayName);
}

describe('formatGrowthPercent', () => {
  it('formats signed percentages with one decimal', () => {
    expect(formatGrowthPercent(0.1234)).toBe('+12.3%');
    expect(formatGrowthPercent(-0.04)).toBe('-4.0%');
    expect(formatGrowthPercent(0)).toBe('+0.0%');
  });

  it('states plainly when there is no 30-day window', () => {
    expect(formatGrowthPercent(null)).toBe('no 30-day window');
  });
});

describe('buildPortfolioSummary — empty portfolio', () => {
  it('returns an empty summary instead of zero-valued KPIs', () => {
    const portfolio = buildPortfolioSummary([]);

    expect(portfolio).toMatchObject({
      extensionCount: 0,
      totalInstalls: 0,
      totalDownloads: 0,
      aggregateMomentum: null,
      aggregateMomentumScore: null,
      fastestGrower: null,
      rising: [],
      needsAttention: [],
      kpis: [],
    });
    expect(portfolio.healthDistribution.map((entry) => entry.count)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('buildPortfolioSummary — totals and KPIs', () => {
  it('sums installs and downloads and describes the portfolio', () => {
    const portfolio = buildPortfolioSummary([
      summary({
        id: 'a',
        displayName: 'Alpha',
        installs: 1_000,
        downloads: 100,
        momentum: 0.5,
        growth30d: 0.2,
        grade: 'excellent',
      }),
      summary({
        id: 'b',
        displayName: 'Beta',
        installs: 500,
        downloads: 50,
        momentum: 0,
        growth30d: -0.1,
        grade: 'stable',
      }),
    ]);

    expect(portfolio.extensionCount).toBe(2);
    expect(portfolio.totalInstalls).toBe(1_500);
    // Total downloads = installs + Open VSX downloads, per extension.
    expect(portfolio.totalDownloads).toBe(1_650);
    expect(portfolio.aggregateMomentum).toBeCloseTo(0.25, 10);
    expect(portfolio.aggregateMomentumScore).toBe(62.5);

    const kpis = Object.fromEntries(portfolio.kpis.map((kpi) => [kpi.id, kpi]));
    expect(kpis.tracked.value).toBe('2');
    expect(kpis.installs.value).toBe('1,500');
    expect(kpis.downloads.value).toBe('1,650');
    expect(kpis.momentum).toMatchObject({ value: '63/100', delta: 'Growing', deltaTone: 'positive' });
    expect(kpis.health.value).toBe('1/2 strong');
    expect(kpis.fastest).toMatchObject({ value: 'Alpha', delta: '+20.0%', deltaTone: 'positive' });
  });

  it('omits the momentum KPI when no extension has two samples', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'solo', installs: 10, data: [makePoint(START, { installs: 10 })] }),
    ]);

    expect(portfolio.aggregateMomentum).toBeNull();
    expect(portfolio.aggregateMomentumScore).toBeNull();
    expect(portfolio.kpis.map((kpi) => kpi.id)).not.toContain('momentum');
  });
});


describe('buildPortfolioSummary — health distribution', () => {
  it('counts every grade and reports the strong share', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'a', grade: 'excellent' }),
      summary({ id: 'b', grade: 'healthy' }),
      summary({ id: 'c', grade: 'at-risk' }),
      summary({ id: 'd', grade: null }),
    ]);

    const counts = Object.fromEntries(
      portfolio.healthDistribution.map((entry) => [entry.grade, entry.count])
    );
    expect(counts).toEqual({ excellent: 1, healthy: 1, stable: 0, 'at-risk': 1, declining: 0 });

    const healthKpi = portfolio.kpis.find((kpi) => kpi.id === 'health');
    expect(healthKpi?.value).toBe('2/4 strong');
    expect(healthKpi?.tooltip).toContain('Excellent: 1');
    expect(healthKpi?.tooltip).toContain('At risk: 1');
  });
});

describe('buildPortfolioSummary — top movers', () => {
  it('ranks rising extensions by install gain and caps the list at three', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'a', displayName: 'A', installs: 1_000, growth30d: 0.1, data: seriesWithGain(1_000, 40) }),
      summary({ id: 'b', displayName: 'B', installs: 1_000, growth30d: 0.2, data: seriesWithGain(1_000, 30) }),
      summary({ id: 'c', displayName: 'C', installs: 1_000, growth30d: 0.3, data: seriesWithGain(1_000, 20) }),
      summary({ id: 'd', displayName: 'D', installs: 1_000, growth30d: 0.4, data: seriesWithGain(1_000, 10) }),
    ]);

    expect(names(portfolio.rising)).toEqual(['A', 'B', 'C']);
    expect(portfolio.rising[0].installsGain30d).toBe(40);
  });

  it('excludes flat and shrinking extensions from the rising list', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'flat', installs: 1_000, growth30d: 0, data: seriesWithGain(1_000, 0) }),
      summary({ id: 'down', installs: 1_000, growth30d: -0.1, data: seriesWithGain(1_000, -50) }),
    ]);

    expect(portfolio.rising).toEqual([]);
  });

  it('flags shrinking growth or negative momentum as needing attention', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'down', displayName: 'Down', growth30d: -0.1, momentum: 0.2, data: seriesWithGain(1_000, -50) }),
      summary({ id: 'fading', displayName: 'Fading', growth30d: 0.05, momentum: -0.4 }),
      summary({ id: 'fine', displayName: 'Fine', growth30d: 0.2, momentum: 0.5 }),
    ]);

    // Sorted by growth ascending: the worst growth first.
    expect(names(portfolio.needsAttention)).toEqual(['Down', 'Fading']);
  });

  it('picks the fastest grower and ignores extensions without a window', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'unknown', displayName: 'Unknown', growth30d: null }),
      summary({ id: 'slow', displayName: 'Slow', growth30d: 0.1 }),
      summary({ id: 'fast', displayName: 'Fast', growth30d: 0.9 }),
    ]);

    expect(portfolio.fastestGrower?.displayName).toBe('Fast');
    expect(portfolio.kpis.find((kpi) => kpi.id === 'fastest')?.value).toBe('Fast');
  });

  it('omits the fastest-grower KPI when no extension has a 30-day window', () => {
    const portfolio = buildPortfolioSummary([summary({ id: 'new', growth30d: null })]);

    expect(portfolio.fastestGrower).toBeNull();
    expect(portfolio.kpis.find((kpi) => kpi.id === 'fastest')).toBeUndefined();
  });

  it('treats a negative momentum mean as a negative delta tone', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'a', momentum: -0.9 }),
      summary({ id: 'b', momentum: -0.7 }),
    ]);

    const momentumKpi = portfolio.kpis.find((kpi) => kpi.id === 'momentum');
    expect(momentumKpi?.deltaTone).toBe('negative');
    expect(momentumKpi?.delta).toBe('Declining');
  });

  it('treats a flat momentum mean as a neutral delta tone', () => {
    const portfolio = buildPortfolioSummary([
      summary({ id: 'a', momentum: 0 }),
      summary({ id: 'b', momentum: 0 }),
    ]);

    const momentumKpi = portfolio.kpis.find((kpi) => kpi.id === 'momentum');
    expect(momentumKpi).toMatchObject({ value: '50/100', delta: 'Stable', deltaTone: 'neutral' });
  });
});
