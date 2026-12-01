import { describe, expect, it } from 'vitest';
import { buildInsightsKpis } from '../../src/routes/workspaces/insightsKpis';
import type { DataQualityReport } from '../../src/metrics/dataQuality';
import type { HealthGrade, HealthScore } from '../../src/types/analytics';
import type { LifecycleClassification } from '../../src/metrics/lifecycle';
import { momentumGaugeFromSigned } from '../../src/metrics/momentumGauge';

function health(grade: HealthGrade, score = 70): HealthScore {
  return {
    score,
    grade,
    components: [],
    confidence: 'high',
    explanation: 'explanation',
    insufficientData: false,
  };
}

function quality(level: DataQualityReport['level'], score = 90): DataQualityReport {
  return {
    checks: [],
    score,
    level,
    missingChannels: [],
    stale: false,
    largestGapHours: 24,
    gapCount: 0,
    dataPoints: 30,
    spanDays: 29,
    referenceAt: '2026-01-30T00:00:00.000Z',
  };
}

function lifecycle(overrides: Partial<LifecycleClassification> = {}): LifecycleClassification {
  return {
    stage: 'growth',
    label: 'Growth',
    confidence: 'high',
    evidence: ['evidence'],
    signals: [],
    recommendedAction: 'action',
    stageIndex: 1,
    historyDays: 120,
    dataPoints: 121,
    insufficientHistory: false,
    explanation: 'explanation',
    ...overrides,
  };
}

function build(overrides: {
  lifecycle?: LifecycleClassification;
  momentum?: ReturnType<typeof momentumGaugeFromSigned>;
  health?: HealthScore;
  quality?: DataQualityReport;
  insightCount?: number;
}) {
  return buildInsightsKpis({
    lifecycle: overrides.lifecycle ?? lifecycle(),
    momentum: overrides.momentum ?? momentumGaugeFromSigned(0.6),
    health: overrides.health ?? health('healthy'),
    quality: overrides.quality ?? quality('good'),
    insightCount: overrides.insightCount ?? 4,
  });
}

function byId(kpis: ReturnType<typeof build>, id: string) {
  const kpi = kpis.find((entry) => entry.id === id);
  expect(kpi).toBeDefined();
  return kpi!;
}

describe('buildInsightsKpis', () => {
  it('builds the five L1 cards in a stable order', () => {
    const kpis = build({});

    expect(kpis.map((kpi) => kpi.id)).toEqual([
      'lifecycle',
      'momentum',
      'health',
      'dataQuality',
      'insights',
    ]);
    expect(kpis.every((kpi) => kpi.measure !== undefined)).toBe(true);
    expect(kpis.every((kpi) => typeof kpi.value === 'string' && kpi.value.length > 0)).toBe(true);
    expect(kpis.every((kpi) => kpi.tooltip !== undefined)).toBe(true);
  });

  it('summarizes the lifecycle stage with its confidence', () => {
    expect(byId(build({}), 'lifecycle')).toMatchObject({
      label: 'Lifecycle stage',
      value: 'Growth',
      delta: 'high confidence',
      deltaTone: 'neutral',
      measure: 'lifecycleStage',
    });

    expect(
      byId(
        build({
          lifecycle: lifecycle({
            stage: 'unknown',
            label: 'Unknown',
            insufficientHistory: true,
            stageIndex: -1,
          }),
        }),
        'lifecycle'
      ).delta
    ).toBe('not enough history yet');
  });

  it('tones the momentum card by the gauge band', () => {
    expect(byId(build({ momentum: momentumGaugeFromSigned(0.8) }), 'momentum')).toMatchObject({
      value: 'Explosive Growth',
      delta: 'Score 90/100',
      deltaTone: 'positive',
    });
    expect(byId(build({ momentum: momentumGaugeFromSigned(0) }), 'momentum').deltaTone).toBe(
      'neutral'
    );
    expect(byId(build({ momentum: momentumGaugeFromSigned(-0.9) }), 'momentum').deltaTone).toBe(
      'negative'
    );
  });

  it('tones the health card by its grade and shows the grade label', () => {
    expect(byId(build({ health: health('excellent', 92) }), 'health')).toMatchObject({
      value: '92/100',
      deltaTone: 'positive',
      tooltip: 'explanation',
    });
    expect(byId(build({ health: health('stable', 55) }), 'health').deltaTone).toBe('neutral');
    expect(byId(build({ health: health('declining', 10) }), 'health').deltaTone).toBe('negative');
  });

  it('tones the data-quality card by its level', () => {
    expect(byId(build({ quality: quality('good', 100) }), 'dataQuality')).toMatchObject({
      value: '100/100',
      delta: 'Good',
      deltaTone: 'positive',
    });
    expect(byId(build({ quality: quality('fair', 60) }), 'dataQuality').deltaTone).toBe('neutral');
    expect(byId(build({ quality: quality('poor', 30) }), 'dataQuality').deltaTone).toBe('negative');
  });

  it('counts the findings and pluralizes the label', () => {
    expect(byId(build({ insightCount: 1 }), 'insights').delta).toBe('ranked insight');
    expect(byId(build({ insightCount: 7 }), 'insights')).toMatchObject({
      value: '7',
      delta: 'ranked insights',
      measure: 'insightFeed',
    });
  });
});
