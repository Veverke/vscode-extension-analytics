import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import GithubRepoHealthCard from '../../src/components/cards/GithubRepoHealthCard'

const BASE = {
  githubRepo: 'owner/repo',
  stars: 20,
  forks: 5,
  contributions: 42,
  contributors: 7,
  installs: 10_000,
}

describe('GithubRepoHealthCard', () => {
  it('summarizes the repository with links and ratios', () => {
    render(<GithubRepoHealthCard {...BASE} />)

    expect(screen.getByRole('list', { name: 'Repository health' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'owner/repo' })
    expect(link).toHaveAttribute('href', 'https://github.com/owner/repo')
    expect(screen.getByText('4 : 1')).toBeInTheDocument()
    expect(screen.getByText('2 per 1,000')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('says a value is missing instead of printing zero', () => {
    render(
      <GithubRepoHealthCard
        {...BASE}
        githubRepo={undefined}
        forks={0}
        installs={0}
        contributors={null}
      />
    )

    expect(screen.getByText('No repository linked')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText('n/a (no forks yet)')).toBeInTheDocument()
    expect(screen.getByText('n/a (no installs yet)')).toBeInTheDocument()
    expect(screen.getByText('Not reported yet')).toBeInTheDocument()
  })
})
