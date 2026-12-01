/**
 * Correlation analysis for the GitHub workspace (P6-03, frozen in P0 §5.9).
 *
 * Two channels that share a shape are not two channels that caused each other.
 * Everything here therefore reports the sample size with the coefficient, and
 * refuses to compute one at all when the sample is too small or a channel never
 * moved — an undefined correlation is reported as `null`, never as `0`.
 */

/** Thresholds frozen by P0 §5.9; the UI copy reads them from here. */
export const CORRELATION_THRESHOLDS = Object.freeze({
  /** Minimum paired weekly buckets before any coefficient is reported. */
  minBuckets: 6,
  /** `|r|` at or above this is a strong relationship. */
  strong: 0.7,
  /** … and at or above this a moderate one. */
  moderate: 0.4,
  /** … and at or above this a weak one; below it the relationship is negligible. */
  weak: 0.2,
  /** Largest star lead the lag analysis explores, in weeks (8-week cap). */
  maxLagWeeks: 8,
  /** Paired buckets the lag analysis needs before it names a best lag. */
  minLagBuckets: 8,
  /** Below this many buckets the p-value approximation is not shown at all. */
  minPValueBuckets: 12,
})

/** Qualitative label of a coefficient, so the UI never invents its own wording. */
export type CorrelationStrength =
  | 'strong'
  | 'moderate'
  | 'weak'
  | 'negligible'
  | 'unknown'

/** Pearson result plus the evidence behind it. */
export interface CorrelationResult {
  /**
   * Pearson coefficient in `[-1, 1]`, or `null` when it cannot be computed
   * (too few buckets, or a channel with zero variance).
   */
  r: number | null
  /** Number of paired buckets the coefficient is based on. */
  n: number
  strength: CorrelationStrength
  /** Why `r` is `null`; `null` when a coefficient was computed. */
  reason: string | null
}

/** Maps a coefficient onto the four strength bands. */
export function correlationStrength(r: number): CorrelationStrength {
  const magnitude = Math.abs(r)
  if (!Number.isFinite(magnitude)) return 'unknown'
  if (magnitude >= CORRELATION_THRESHOLDS.strong) return 'strong'
  if (magnitude >= CORRELATION_THRESHOLDS.moderate) return 'moderate'
  if (magnitude >= CORRELATION_THRESHOLDS.weak) return 'weak'
  return 'negligible'
}

/**
 * Pairs two series by index, dropping entries that are not finite numbers.
 * Shorter series win, so callers cannot accidentally compare a value with
 * `undefined` and turn it into `NaN`.
 */
function paired(
  x: readonly number[],
  y: readonly number[]
): { x: number[]; y: number[] } {
  const length = Math.min(x.length, y.length)
  const xs: number[] = []
  const ys: number[] = []
  for (let index = 0; index < length; index++) {
    if (!Number.isFinite(x[index]) || !Number.isFinite(y[index])) continue
    xs.push(x[index])
    ys.push(y[index])
  }
  return { x: xs, y: ys }
}

/** Pearson numerator and both sums of squares, or `null` on zero variance. */
function pearson(x: readonly number[], y: readonly number[]): number | null {
  const n = x.length
  if (n < 2) return null

  let sumX = 0
  let sumY = 0
  for (let index = 0; index < n; index++) {
    sumX += x[index]
    sumY += y[index]
  }
  const meanX = sumX / n
  const meanY = sumY / n

  let covariance = 0
  let varianceX = 0
  let varianceY = 0
  for (let index = 0; index < n; index++) {
    const dx = x[index] - meanX
    const dy = y[index] - meanY
    covariance += dx * dy
    varianceX += dx * dx
    varianceY += dy * dy
  }

  // A flat channel has no direction to correlate with: r is undefined, not 0.
  if (varianceX <= 0 || varianceY <= 0) return null

  const r = covariance / Math.sqrt(varianceX * varianceY)
  // Clamp against floating-point drift so `atanh` and the strength bands stay sane.
  return Math.max(-1, Math.min(1, r))
}

/**
 * Pearson correlation of two aligned weekly series.
 *
 * @returns A result whose `r` is `null` when fewer than `minBuckets` pairs exist
 *   or when either series never moved; `reason` then explains why.
 */
export function computeCorrelation(
  x: readonly number[],
  y: readonly number[]
): CorrelationResult {
  const pairs = paired(x, y)
  const n = pairs.x.length

  if (n < CORRELATION_THRESHOLDS.minBuckets) {
    return {
      r: null,
      n,
      strength: 'unknown',
      reason: `Needs at least ${CORRELATION_THRESHOLDS.minBuckets} paired weekly buckets; this range has ${n}.`,
    }
  }

  const r = pearson(pairs.x, pairs.y)
  if (r === null) {
    return {
      r: null,
      n,
      strength: 'unknown',
      reason:
        'One of the two weekly series never changed, so it has no direction to correlate with.',
    }
  }

  return { r, n, strength: correlationStrength(r), reason: null }
}

/**
 * Standard normal upper tail `1 − Φ(x)` for `x ≥ 0`, i.e. `½ · erfc(x / √2)`.
 *
 * `erfc` comes from the Abramowitz & Stegun 7.1.26 approximation (max error
 * 1.5e-7). Taking `|x|` at the call site is why no symmetry handling lives here.
 */
function upperTail(x: number): number {
  const scaled = x / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * scaled)
  const polynomial =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
    t
  return 0.5 * polynomial * Math.exp(-scaled * scaled)
}

/**
 * Two-tailed p-value approximation for a Pearson coefficient (Fisher z).
 *
 * `z = atanh(r) × √(n − 3)`, then `p = 2 × (1 − Φ(|z|))`. It is an
 * approximation of an approximation, which is exactly why the UI only shows it
 * with at least `minPValueBuckets` (12) buckets and never calls it a proof.
 *
 * @returns `null` when `n` is below the threshold or `r` is not a usable number.
 */
export function approximatePValue(r: number, n: number): number | null {
  if (!Number.isFinite(r) || !Number.isFinite(n)) return null
  if (n < CORRELATION_THRESHOLDS.minPValueBuckets) return null
  if (Math.abs(r) >= 1) return 0

  const z = Math.atanh(r) * Math.sqrt(n - 3)
  const p = 2 * upperTail(Math.abs(z))
  return Math.max(0, Math.min(1, p))
}

/** Correlation of one lag: installs at week `t` against stars at week `t − lag`. */
export interface LagCorrelationPoint {
  /** Weeks the star series leads; `0` is same-week correlation. */
  lagWeeks: number
  /** Coefficient, or `null` when that lag has too few pairs. */
  r: number | null
  /** Number of paired buckets at this lag. */
  n: number
  strength: CorrelationStrength
}

/** Result of the lag sweep. */
export interface LagCorrelationResult {
  /** True when at least one lag had enough pairs to compute a coefficient. */
  available: boolean
  /** Lag with the largest `|r|`; ties resolve to the smaller lag. */
  best: LagCorrelationPoint | null
  /** Every explored lag, ascending — the UI draws this as the heat strip. */
  points: LagCorrelationPoint[]
  /** Why no lag could be evaluated; `null` when `available` is true. */
  reason: string | null
  /** Largest lag explored, in weeks. */
  maxLagWeeks: number
}

export interface LagCorrelationInput {
  /** Weekly install gains, ascending by week. */
  installs: readonly number[]
  /** Weekly star gains for the same weeks, ascending. */
  stars: readonly number[]
  /** Largest lead to explore; defaults to the 8-week cap. */
  maxLagWeeks?: number
  /** Paired buckets a lag needs; defaults to 8. */
  minBuckets?: number
}

/**
 * Sweeps `lag ∈ [0, maxLagWeeks]` and correlates weekly install gains with the
 * star gains of `lag` weeks earlier.
 *
 * A positive lag means stars lead installs (a star spike shows up in installs
 * later). Only non-negative lags are explored because the star series is the
 * leading signal; the reverse direction would just mirror these coefficients.
 */
export function computeLagCorrelation(input: LagCorrelationInput): LagCorrelationResult {
  const maxLagWeeks = Math.max(0, input.maxLagWeeks ?? CORRELATION_THRESHOLDS.maxLagWeeks)
  const minBuckets = Math.max(2, input.minBuckets ?? CORRELATION_THRESHOLDS.minLagBuckets)
  const installs = input.installs
  const stars = input.stars
  const length = Math.min(installs.length, stars.length)

  const points: LagCorrelationPoint[] = []

  for (let lag = 0; lag <= maxLagWeeks; lag++) {
    const pairs = paired(
      stars.slice(0, Math.max(0, length - lag)),
      installs.slice(lag)
    )
    if (pairs.x.length < minBuckets) {
      points.push({ lagWeeks: lag, r: null, n: pairs.x.length, strength: 'unknown' })
      continue
    }

    const r = pearson(pairs.x, pairs.y)
    points.push({
      lagWeeks: lag,
      r,
      n: pairs.x.length,
      strength: r === null ? 'unknown' : correlationStrength(r),
    })
  }

  const computable = points.filter(
    (point): point is LagCorrelationPoint & { r: number } => point.r !== null
  )
  if (computable.length === 0) {
    return {
      available: false,
      best: null,
      points,
      reason: `Lag analysis needs at least ${minBuckets} paired weekly buckets; this range has ${length}.`,
      maxLagWeeks,
    }
  }

  const best = computable.reduce((winner, candidate) =>
    // Ties keep the smaller lag: the simpler explanation wins.
    Math.abs(candidate.r) > Math.abs(winner.r) ? candidate : winner
  )

  return { available: true, best, points, reason: null, maxLagWeeks }
}

/**
 * Least-squares line of `y` on `x`, for the scatter's regression overlay.
 *
 * @returns `null` when there are fewer than two pairs or `x` never moved —
 *   a vertical line is not a regression.
 */
export function linearFit(
  x: readonly number[],
  y: readonly number[]
): { slope: number; intercept: number } | null {
  const pairs = paired(x, y)
  const n = pairs.x.length
  if (n < 2) return null

  const meanX = pairs.x.reduce((sum, value) => sum + value, 0) / n
  const meanY = pairs.y.reduce((sum, value) => sum + value, 0) / n

  let denominator = 0
  let numerator = 0
  for (let index = 0; index < n; index++) {
    const dx = pairs.x[index] - meanX
    denominator += dx * dx
    numerator += dx * (pairs.y[index] - meanY)
  }

  if (denominator <= 0) return null

  const slope = numerator / denominator
  return { slope, intercept: meanY - slope * meanX }
}

