import { describe, expect, it } from 'vitest'
import {
  approximatePValue,
  computeCorrelation,
  computeLagCorrelation,
  correlationStrength,
  CORRELATION_THRESHOLDS,
  linearFit,
} from '../../src/metrics/correlation'

/** Eight buckets is the lag-analysis minimum, so it shows up in several tests. */
const EIGHT = [1, 2, 3, 4, 5, 6, 7, 8]

describe('correlationStrength', () => {
  it('maps magnitudes onto the four documented bands', () => {
    expect(correlationStrength(0.9)).toBe('strong')
    expect(correlationStrength(-0.7)).toBe('strong')
    expect(correlationStrength(0.5)).toBe('moderate')
    expect(correlationStrength(-0.4)).toBe('moderate')
    expect(correlationStrength(0.25)).toBe('weak')
    expect(correlationStrength(0.1)).toBe('negligible')
    expect(correlationStrength(Number.NaN)).toBe('unknown')
  })
})

describe('computeCorrelation', () => {
  it('reports a perfect positive and a perfect negative relationship', () => {
    expect(computeCorrelation([1, 2, 3, 4, 5, 6], [2, 4, 6, 8, 10, 12])).toMatchObject({
      r: 1,
      n: 6,
      strength: 'strong',
      reason: null,
    })

    expect(computeCorrelation([1, 2, 3, 4, 5, 6], [12, 10, 8, 6, 4, 2]).r).toBeCloseTo(-1, 6)
  })

  it('returns null with a reason when there are too few buckets', () => {
    const result = computeCorrelation([1, 2, 3], [2, 4, 6])

    expect(result.r).toBeNull()
    expect(result.n).toBe(3)
    expect(result.strength).toBe('unknown')
    expect(result.reason).toContain(
      `at least ${CORRELATION_THRESHOLDS.minBuckets} paired weekly buckets`
    )
  })

  it('returns null when either series never moved', () => {
    const flat = computeCorrelation([1, 1, 1, 1, 1, 1], EIGHT.slice(0, 6))

    expect(flat.r).toBeNull()
    expect(flat.reason).toContain('never changed')
  })

  it('drops non-numeric pairs and shortens to the shorter series', () => {
    const dropped = computeCorrelation([1, 2, Number.NaN, 4, 5, 6], [2, 4, 6, 8, 10, 12])
    expect(dropped.n).toBe(5)

    const shortened = computeCorrelation([1, 2, 3, 4, 5, 6, 7], [2, 4, 6, 8, 10, 12])
    expect(shortened.n).toBe(6)
    expect(shortened.r).toBe(1)
  })

  it('drops a pair when either side is unusable', () => {
    const result = computeCorrelation(
      [1, 2, 3, 4, 5, 6, 7],
      [2, 4, Number.POSITIVE_INFINITY, 8, 10, 12, 14]
    )

    expect(result.n).toBe(6)
    expect(result.r).toBe(1)
  })

  it('identifies a moderate relationship', () => {
    // Deliberately noisy: r ≈ 0.50, i.e. outside the "strong" band.
    const x = [1, 2, 3, 4, 5, 6]
    const y = [2, 6, 1, 7, 3, 8]

    const result = computeCorrelation(x, y)

    expect(result.r).toBeCloseTo(0.5, 2)
    expect(result.strength).toBe('moderate')
  })
})

describe('approximatePValue', () => {
  it('is withheld below the documented bucket count', () => {
    expect(approximatePValue(0.9, CORRELATION_THRESHOLDS.minPValueBuckets - 1)).toBeNull()
    expect(approximatePValue(0.9, 12)).not.toBeNull()
  })

  it('matches the documented Fisher-z approximation numerically', () => {
    // atanh(0.6) × √(12 − 3) = 2.079, two-tailed p ≈ 0.0376.
    expect(approximatePValue(0.6, 12)).toBeCloseTo(0.0376, 3)
  })

  it('falls as the sample grows for the same coefficient', () => {
    const small = approximatePValue(0.6, 12)!
    const large = approximatePValue(0.6, 60)!

    expect(small).toBeGreaterThan(large)
    expect(large).toBeLessThan(0.001)
  })

  it('returns 0 for a perfect relationship and rejects unusable input', () => {
    expect(approximatePValue(1, 20)).toBe(0)
    expect(approximatePValue(-1, 20)).toBe(0)
    expect(approximatePValue(Number.NaN, 20)).toBeNull()
    expect(approximatePValue(0.5, Number.NaN)).toBeNull()
  })
})

describe('computeLagCorrelation', () => {
  it('finds the lag that best explains the install series', () => {
    // Stars lead installs by exactly two weeks.
    const stars = [10, 0, 0, 10, 0, 0, 10, 0, 0, 10, 0, 0, 10, 0, 0]
    const installs = [0, 0, 10, 0, 0, 10, 0, 0, 10, 0, 0, 10, 0, 0, 10]

    const result = computeLagCorrelation({ installs, stars })

    expect(result.available).toBe(true)
    expect(result.best?.lagWeeks).toBe(2)
    expect(result.best?.r).toBeCloseTo(1, 6)
    expect(result.points).toHaveLength(CORRELATION_THRESHOLDS.maxLagWeeks + 1)
  })

  it('refuses to name a lag with fewer than eight paired buckets', () => {
    const result = computeLagCorrelation({
      installs: EIGHT.slice(0, 7),
      stars: EIGHT.slice(0, 7),
    })

    expect(result.available).toBe(false)
    expect(result.best).toBeNull()
    expect(result.reason).toContain('at least 8 paired weekly buckets')
    // Every lag keeps a row so the heat strip can explain itself.
    expect(result.points.every((point) => point.r === null)).toBe(true)
  })

  it('stops exploring past the eight-week cap', () => {
    const result = computeLagCorrelation({ installs: EIGHT, stars: EIGHT, maxLagWeeks: 2 })

    expect(result.points.map((point) => point.lagWeeks)).toEqual([0, 1, 2])
    expect(result.maxLagWeeks).toBe(2)
  })

  it('keeps the smaller lag on a tie', () => {
    // A perfectly linear pair repeats the same coefficient at every lag.
    const result = computeLagCorrelation({ installs: EIGHT, stars: EIGHT })

    expect(result.best?.lagWeeks).toBe(0)
  })

  it('reports null coefficients for flat channels at every lag', () => {
    const flat = new Array(12).fill(5)

    const result = computeLagCorrelation({ installs: flat, stars: flat })

    expect(result.available).toBe(false)
    expect(result.points[0].r).toBeNull()
    expect(result.points[0].n).toBe(12)
  })
})

describe('linearFit', () => {
  it('recovers the slope and intercept of a straight line', () => {
    const fit = linearFit([1, 2, 3], [3, 5, 7])!

    expect(fit.slope).toBeCloseTo(2, 6)
    expect(fit.intercept).toBeCloseTo(1, 6)
  })

  it('returns null when there is nothing to fit', () => {
    expect(linearFit([1], [2])).toBeNull()
    // A vertical cloud has no slope.
    expect(linearFit([4, 4, 4], [1, 2, 3])).toBeNull()
  })
})
