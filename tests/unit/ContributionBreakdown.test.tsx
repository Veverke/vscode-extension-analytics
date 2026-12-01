import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import ContributionBreakdown from '../../src/components/cards/ContributionBreakdown'

const BREAKDOWN = { commits: 50, issues: 3, prs: 7, reviews: 2 }

describe('ContributionBreakdown', () => {
  it('links each count to the matching GitHub list', () => {
    render(<ContributionBreakdown breakdown={BREAKDOWN} githubRepo="owner/repo" />)

    expect(screen.getByRole('link', { name: /50 commits/ })).toHaveAttribute(
      'href',
      'https://github.com/owner/repo/graphs/contributors'
    )
    expect(screen.getByRole('link', { name: /3 issues/ })).toHaveAttribute(
      'href',
      'https://github.com/owner/repo/issues'
    )
    expect(screen.getByRole('link', { name: /7 PRs/ })).toHaveAttribute(
      'href',
      'https://github.com/owner/repo/pulls'
    )
    expect(screen.getByRole('link', { name: /2 reviews/ })).toHaveAttribute(
      'href',
      'https://github.com/owner/repo/pulls'
    )
  })

  it('renders plain counts when the registry has no repository', () => {
    render(<ContributionBreakdown breakdown={BREAKDOWN} />)

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText(/50 commits/)).toBeInTheDocument()
    expect(screen.getByText(/2 reviews/)).toBeInTheDocument()
  })
})
