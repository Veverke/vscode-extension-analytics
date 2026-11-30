import type { DataPoint } from '../types/schema';
import { clamp } from './stats';
import { computeMomentum } from './momentum';

/**
 * Normalization of the signed momentum score returned by `computeMomentum`.
 *
 * `computeMomentum` answers "is growth accelerating or fading?" on a signed
 * scale in `[-1, 1]`. Everything the user *sees* (badges, gauges, portfolio
 * cells) uses the normalized `0–100` score produced here, so one number means
 * one thing across the app. The signed value stays the ranking key because it
 * keeps its sign information for sorting.
 *
 * Thresholds live in `MOMENTUM_BAND_THRESHOLDS` (P0 §5.11: no threshold
 * literal may appear inside a component).
 */

export type MomentumBand =
  | 'explosive-growth'
  | 'growing'
  | 'stable'
  | 'slowing'
  | 'declining';

/** Ascending band boundaries on the normalized `0–100` scale. */
export const MOMENTUM_BAND_THRESHOLDS = Object.freeze({
  explosiveGrowth: 80,
  growing: 60,
  stable: 40,
  slowing: 20,
});

/** User-facing band labels (P0 §5.3). */
export const MOMENTUM_BAND_LABELS: Readonly<Record<MomentumBand, string>> = Object.freeze({
  'explosive-growth': 'Explosive Growth',
  growing: 'Growing',
  stable: 'Stable',
  slowing: 'Slowing',
  declining: 'Declining',
});

/** Bands ordered from strongest to weakest — matches the gauge's left-to-right order. */
export const MOMENTUM_BAND_ORDER: readonly MomentumBand[] = [
  'declining',
  'slowing',
  'stable',
  'growing',
  'explosive-growth',
];

/** The value a gauge/badge renders. */
export interface MomentumGaugeValue {
  /** Signed score in `[-1, 1]` — the ranking key. */
  signed: number;
  /** Normalized score in `[0, 100]` — the display value. */
  score: number;
  band: MomentumBand;
  /** Human-readable band label, e.g. `Growing`. */
  label: string;
}

/**
 * Maps the signed momentum score onto the displayed `0–100` scale.
 * `toMomentumScore(-1) === 0`, `toMomentumScore(0) === 50`,
 * `toMomentumScore(1) === 100`; out-of-range input is clamped.
 */
export function toMomentumScore(signed: number): number {
  if (!Number.isFinite(signed)) return 50;
  return clamp((signed + 1) * 50, 0, 100);
}

/** Maps a normalized `0–100` momentum score onto its band. */
export function toMomentumBand(score: number): MomentumBand {
  const value = clamp(score, 0, 100);
  if (value >= MOMENTUM_BAND_THRESHOLDS.explosiveGrowth) return 'explosive-growth';
  if (value >= MOMENTUM_BAND_THRESHOLDS.growing) return 'growing';
  if (value >= MOMENTUM_BAND_THRESHOLDS.stable) return 'stable';
  if (value >= MOMENTUM_BAND_THRESHOLDS.slowing) return 'slowing';
  return 'declining';
}

/** Builds the full display value from a signed momentum score. */
export function momentumGaugeFromSigned(signed: number): MomentumGaugeValue {
  const score = toMomentumScore(signed);
  const band = toMomentumBand(score);
  return { signed, score, band, label: MOMENTUM_BAND_LABELS[band] };
}

/**
 * Computes the gauge value for a series.
 *
 * @param data - Time series in collection order.
 * @param nowMs - Recency reference; defaults to `Date.now()` (injectable for tests).
 */
export function computeMomentumGauge(
  data: DataPoint[],
  nowMs: number = Date.now()
): MomentumGaugeValue {
  return momentumGaugeFromSigned(computeMomentum(data, nowMs));
}
