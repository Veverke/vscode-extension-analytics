import { describe, expect, it } from 'vitest';
import {
  computeMomentumGauge,
  MOMENTUM_BAND_LABELS,
  MOMENTUM_BAND_ORDER,
  MOMENTUM_BAND_THRESHOLDS,
  momentumGaugeFromSigned,
  toMomentumBand,
  toMomentumScore,
} from '../../src/metrics/momentumGauge';
import { makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;

/** A clock that makes the last sample "fresh" so recency contributes 1. */
function lastPointMs(series: ReturnType<typeof makeSeries>): number {
  return Date.parse(series[series.length - 1].ts);
}

describe('toMomentumScore', () => {
  it('maps the signed range onto 0–100', () => {
    expect(toMomentumScore(-1)).toBe(0);
    expect(toMomentumScore(-0.5)).toBe(25);
    expect(toMomentumScore(0)).toBe(50);
    expect(toMomentumScore(0.25)).toBe(62.5);
    expect(toMomentumScore(1)).toBe(100);
  });

  it('clamps out-of-range input instead of extrapolating', () => {
    expect(toMomentumScore(5)).toBe(100);
    expect(toMomentumScore(-5)).toBe(0);
  });

  it('treats a non-finite score as neutral, never as NaN', () => {
    expect(toMomentumScore(Number.NaN)).toBe(50);
    expect(toMomentumScore(Number.POSITIVE_INFINITY)).toBe(50);
    expect(toMomentumScore(Number.NEGATIVE_INFINITY)).toBe(50);
  });
});

describe('toMomentumBand', () => {
  it('maps every boundary to the documented band', () => {
    expect(toMomentumBand(100)).toBe('explosive-growth');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.explosiveGrowth)).toBe('explosive-growth');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.explosiveGrowth - 0.1)).toBe('growing');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.growing)).toBe('growing');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.growing - 0.1)).toBe('stable');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.stable)).toBe('stable');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.stable - 0.1)).toBe('slowing');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.slowing)).toBe('slowing');
    expect(toMomentumBand(MOMENTUM_BAND_THRESHOLDS.slowing - 0.1)).toBe('declining');
    expect(toMomentumBand(0)).toBe('declining');
  });

  it('clamps scores outside 0–100 before banding', () => {
    expect(toMomentumBand(-40)).toBe('declining');
    expect(toMomentumBand(400)).toBe('explosive-growth');
  });

  it('never returns NaN-derived bands', () => {
    expect(toMomentumBand(Number.NaN)).toBe('declining');
  });
});

describe('momentum band metadata', () => {
  it('labels all five bands', () => {
    expect(MOMENTUM_BAND_LABELS['explosive-growth']).toBe('Explosive Growth');
    expect(MOMENTUM_BAND_LABELS.growing).toBe('Growing');
    expect(MOMENTUM_BAND_LABELS.stable).toBe('Stable');
    expect(MOMENTUM_BAND_LABELS.slowing).toBe('Slowing');
    expect(MOMENTUM_BAND_LABELS.declining).toBe('Declining');
  });

  it('orders bands weakest to strongest for the gauge', () => {
    expect(MOMENTUM_BAND_ORDER).toEqual([
      'declining',
      'slowing',
      'stable',
      'growing',
      'explosive-growth',
    ]);
  });

  it('declares thresholds in descending order', () => {
    const { explosiveGrowth, growing, stable, slowing } = MOMENTUM_BAND_THRESHOLDS;
    expect(explosiveGrowth).toBeGreaterThan(growing);
    expect(growing).toBeGreaterThan(stable);
    expect(stable).toBeGreaterThan(slowing);
    expect(slowing).toBeGreaterThan(0);
  });
});

describe('momentumGaugeFromSigned', () => {
  it('keeps the signed value for ranking and adds score, band, and label', () => {
    expect(momentumGaugeFromSigned(0.4)).toEqual({
      signed: 0.4,
      score: 70,
      band: 'growing',
      label: 'Growing',
    });
  });

  it('maps zero to the stable midpoint', () => {
    expect(momentumGaugeFromSigned(0)).toEqual({
      signed: 0,
      score: 50,
      band: 'stable',
      label: 'Stable',
    });
  });
});

describe('computeMomentumGauge', () => {
  it('reports explosive growth for a steadily growing, fresh series', () => {
    const data = makeSeries({ count: 14, startIso: START, installsAt: 1000, installsStep: 50 });
    const gauge = computeMomentumGauge(data, lastPointMs(data));

    expect(gauge.score).toBe(85);
    expect(gauge.band).toBe('explosive-growth');
    expect(gauge.label).toBe('Explosive Growth');
    expect(gauge.signed).toBeCloseTo(0.7, 5);
  });

  it('reports stable for a flat series', () => {
    const data = makeSeries({ count: 14, startIso: START, installsAt: 1000, installsStep: 0 });
    const gauge = computeMomentumGauge(data, lastPointMs(data));

    expect(gauge.score).toBe(50);
    expect(gauge.band).toBe('stable');
    expect(gauge.signed).toBe(0);
  });

  it('reports slowing for a declining series', () => {
    const data = makeSeries({ count: 14, startIso: START, installsAt: 1000, installsStep: -50 });
    const gauge = computeMomentumGauge(data, lastPointMs(data));

    expect(gauge.score).toBe(35);
    expect(gauge.band).toBe('slowing');
    expect(gauge.label).toBe('Slowing');
  });

  it('is deterministic for the same data and the same reference time', () => {
    const data = makeSeries({ count: 20, startIso: START, installsAt: 500, installsStep: 25 });
    const now = lastPointMs(data) + 3 * DAY_MS;

    expect(computeMomentumGauge(data, now)).toEqual(computeMomentumGauge(data, now));
  });

  it('loses momentum when the data is old (recency term)', () => {
    const data = makeSeries({ count: 14, startIso: START, installsAt: 1000, installsStep: 50 });
    const fresh = computeMomentumGauge(data, lastPointMs(data));
    const stale = computeMomentumGauge(data, lastPointMs(data) + 60 * DAY_MS);

    expect(stale.signed).toBeLessThan(fresh.signed);
    expect(stale.score).toBeLessThan(fresh.score);
  });

  it('treats a series with fewer than two points as neutral', () => {
    const data = makeSeries({ count: 1, startIso: START, installsAt: 42 });
    expect(computeMomentumGauge(data, Date.parse(START))).toEqual({
      signed: 0,
      score: 50,
      band: 'stable',
      label: 'Stable',
    });
  });
});
