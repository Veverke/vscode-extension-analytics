import { describe, expect, it } from 'vitest'
import {
  UNCATEGORIZED_CATEGORY,
  normalizeCategoryLabel,
  resolvePrimaryCategory,
  slugifyCategory,
} from '../../src/utils/category'

/**
 * Category helpers shared by the collector and the workspace (P7-01/P7-12).
 *
 * The grouping is the only reason benchmarks exist per category, so the
 * override priority and the slug stability are asserted directly here.
 */

describe('normalizeCategoryLabel', () => {
  it('rejects missing, non-string and blank labels', () => {
    expect(normalizeCategoryLabel(null)).toBeNull()
    expect(normalizeCategoryLabel(undefined)).toBeNull()
    expect(normalizeCategoryLabel('')).toBeNull()
    expect(normalizeCategoryLabel('   ')).toBeNull()
    expect(
      normalizeCategoryLabel(42 as unknown as string)
    ).toBeNull()
  })

  it('trims a real label', () => {
    expect(normalizeCategoryLabel('  SCM Providers  ')).toBe('SCM Providers')
  })
})

describe('resolvePrimaryCategory', () => {
  it('uses the registry override first', () => {
    expect(
      resolvePrimaryCategory({
        primaryCategory: 'AI',
        categories: ['Themes', 'AI'],
      })
    ).toBe('AI')
  })

  it('falls back to the first non-blank Marketplace category', () => {
    expect(
      resolvePrimaryCategory({
        primaryCategory: '   ',
        categories: ['', '  ', 'Themes'],
      })
    ).toBe('Themes')
  })

  it('labels a source without any category as Uncategorized', () => {
    expect(resolvePrimaryCategory({})).toBe(UNCATEGORIZED_CATEGORY)
    expect(resolvePrimaryCategory({ categories: [] })).toBe(
      UNCATEGORIZED_CATEGORY
    )
    expect(resolvePrimaryCategory({ categories: ['', ' '] })).toBe(
      UNCATEGORIZED_CATEGORY
    )
  })
})

describe('slugifyCategory', () => {
  it('produces the documented file names', () => {
    expect(slugifyCategory('AI')).toBe('ai')
    expect(slugifyCategory('SCM Providers')).toBe('scm-providers')
    expect(slugifyCategory('  Data  Science  ')).toBe('data-science')
  })

  it('strips diacritics instead of dropping the word', () => {
    expect(slugifyCategory('Café & Thé')).toBe('cafe-the')
  })

  it('gives non-ASCII-only labels a stable, distinct hash slug', () => {
    const star = slugifyCategory('★★')
    const heart = slugifyCategory('♥♥')

    expect(star).toMatch(/^category-[a-z0-9]+$/)
    expect(slugifyCategory('★★')).toBe(star)
    expect(heart).not.toBe(star)
  })
})
