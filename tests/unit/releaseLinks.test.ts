import { describe, expect, it } from 'vitest'
import {
  buildGithubCompareUrl,
  previousVersionMap,
  toBaseRepoUrl,
  toGithubTag,
} from '../../src/utils/releaseLinks'

describe('releaseLinks', () => {
  it('normalizes bare, URL, trailing-slash, and .git repo values', () => {
    expect(toBaseRepoUrl('Veverke/chatwizard')).toBe(
      'https://github.com/Veverke/chatwizard'
    )
    expect(toBaseRepoUrl('  /Veverke/chatwizard/  ')).toBe(
      'https://github.com/Veverke/chatwizard'
    )
    expect(toBaseRepoUrl('Veverke/chatwizard.git')).toBe(
      'https://github.com/Veverke/chatwizard'
    )
    expect(toBaseRepoUrl('https://github.com/Veverke/chatwizard.git/')).toBe(
      'https://github.com/Veverke/chatwizard'
    )
    expect(toBaseRepoUrl('http://github.example.com/o/r')).toBe(
      'http://github.example.com/o/r'
    )
  })

  it('adds exactly one v tag prefix', () => {
    expect(toGithubTag('1.6.0')).toBe('v1.6.0')
    expect(toGithubTag(' v1.6.0 ')).toBe('v1.6.0')
  })

  it('builds a compare link when a previous version exists', () => {
    expect(buildGithubCompareUrl('Veverke/chatwizard', '1.0.0', '1.1.0')).toBe(
      'https://github.com/Veverke/chatwizard/compare/v1.0.0...v1.1.0'
    )
  })

  it('falls back to the release tag page for the oldest version', () => {
    expect(buildGithubCompareUrl('Veverke/chatwizard', undefined, '1.0.0')).toBe(
      'https://github.com/Veverke/chatwizard/releases/tag/v1.0.0'
    )
  })

  it('maps every version to its preceding release', () => {
    const map = previousVersionMap([
      { version: '2.0.0', publishedAt: '2026-03-01T00:00:00.000Z' },
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.5.0', publishedAt: '2026-02-01T00:00:00.000Z' },
    ])

    expect(map.get('1.0.0')).toBeUndefined()
    expect(map.get('1.5.0')).toBe('1.0.0')
    expect(map.get('2.0.0')).toBe('1.5.0')
  })

  it('keeps unparsable dates at the end instead of treating them as epoch', () => {
    const map = previousVersionMap([
      { version: 'broken', publishedAt: 'not-a-date' },
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.1.0', publishedAt: '2026-02-01T00:00:00.000Z' },
    ])

    expect(map.get('1.0.0')).toBeUndefined()
    expect(map.get('1.1.0')).toBe('1.0.0')
    expect(map.get('broken')).toBe('1.1.0')
  })

  it('keeps the input order when no date can be parsed', () => {
    const map = previousVersionMap([
      { version: 'a', publishedAt: 'nope' },
      { version: 'b', publishedAt: 'also-nope' },
    ])

    expect(map.get('a')).toBeUndefined()
    expect(map.get('b')).toBe('a')
  })
})
