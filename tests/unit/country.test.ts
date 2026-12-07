import { describe, expect, it } from 'vitest'
import { countryFlag, resolveCountry } from '../../src/metrics/country'

describe('resolveCountry', () => {
  it('reads the country name out of a free-text location', () => {
    expect(resolveCountry('Berlin, Germany')).toEqual({ code: 'DE', name: 'Germany' })
    expect(resolveCountry('Bangalore, India')).toEqual({ code: 'IN', name: 'India' })
    expect(resolveCountry('South Africa')).toEqual({ code: 'ZA', name: 'South Africa' })
  })

  it('recognises a city when the location names no country', () => {
    expect(resolveCountry('London')).toEqual({ code: 'GB', name: 'United Kingdom' })
    expect(resolveCountry('Tokyo, Japan')).toEqual({ code: 'JP', name: 'Japan' })
    expect(resolveCountry('SF Bay Area')).toEqual({ code: 'US', name: 'United States' })
  })

  it('ignores case, punctuation, and diacritics', () => {
    expect(resolveCountry('ZÜRICH, SWITZERLAND')).toEqual({ code: 'CH', name: 'Switzerland' })
    expect(resolveCountry('São Paulo, Brasil')).toEqual({ code: 'BR', name: 'Brazil' })
    expect(resolveCountry('U.S.A.')).toEqual({ code: 'US', name: 'United States' })
  })

  it('matches whole words only', () => {
    // "Indianapolis" contains "india" but is a US city.
    expect(resolveCountry('Indianapolis, USA')).toEqual({
      code: 'US',
      name: 'United States',
    })
    expect(resolveCountry('Indianapolis')).toBeNull()
  })

  it('prefers the most specific alias', () => {
    expect(resolveCountry('North Korea')).toEqual({ code: 'KP', name: 'North Korea' })
    expect(resolveCountry('Seoul, South Korea')).toEqual({ code: 'KR', name: 'South Korea' })
    expect(resolveCountry('New South Wales, Australia')).toEqual({
      code: 'AU',
      name: 'Australia',
    })
  })

  it('returns null when nothing recognisable is named', () => {
    expect(resolveCountry('Remote')).toBeNull()
    expect(resolveCountry('   ')).toBeNull()
    expect(resolveCountry('')).toBeNull()
    expect(resolveCountry(null)).toBeNull()
    expect(resolveCountry(undefined)).toBeNull()
    expect(resolveCountry('Earth')).toBeNull()
  })
})

describe('countryFlag', () => {
  it('renders regional-indicator flags for ISO alpha-2 codes', () => {
    expect(countryFlag('us')).toBe('🇺🇸')
    expect(countryFlag('DE')).toBe('🇩🇪')
  })

  it('returns an empty string for anything that is not a two-letter code', () => {
    expect(countryFlag('USA')).toBe('')
    expect(countryFlag('')).toBe('')
    expect(countryFlag(null)).toBe('')
    expect(countryFlag(undefined)).toBe('')
  })
})
