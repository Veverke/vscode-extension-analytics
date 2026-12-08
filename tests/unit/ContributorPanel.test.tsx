import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import ContributorPanel from '../../src/components/cards/ContributorPanel'
import type { GitHubContributor } from '../../src/types/schema'

/**
 * Everyone the collector knows, supporters included: the panel must pick the
 * active side out of this list and ignore every star and fork.
 */
export const CONTRIBUTORS: GitHubContributor[] = [
  {
    login: 'ticzz',
    name: 'Tic Zz',
    avatarUrl: 'https://avatars.example.test/ticzz.png',
    htmlUrl: 'https://github.com/ticzz',
    location: 'Bangalore, India',
    country: 'India',
    countryCode: 'IN',
    commits: 4,
    issues: 1,
    prs: 0,
    reviews: 0,
    stars: 1,
    contributions: 5,
  },
  {
    login: 'mikemikimike',
    name: 'Mike Mike',
    htmlUrl: 'https://github.com/mikemikimike',
    location: 'Berlin, Germany',
    country: 'Germany',
    countryCode: 'DE',
    commits: 0,
    issues: 0,
    prs: 1,
    reviews: 0,
    forks: 2,
    contributions: 1,
  },
  {
    login: 'yuw0001',
    location: '',
    commits: 0,
    issues: 2,
    prs: 0,
    reviews: 0,
    stars: 1,
    contributions: 2,
  },
  {
    login: 'dependabot[bot]',
    isBot: true,
    commits: 1,
    issues: 0,
    prs: 0,
    reviews: 0,
    contributions: 1,
  },
]

describe('ContributorPanel', () => {
  it('lists every contributor with per-kind counts, country, and share', () => {
    const { container } = render(
      <ContributorPanel
        contributors={CONTRIBUTORS}
        githubRepo="Veverke/chatwizard"
        generatedAt="2026-12-07T10:00:00.000Z"
      />
    )

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText(/collected 2026-12-07/)).toBeInTheDocument()

    // Summary tiles count active engagement only.
    const summary = screen.getByLabelText('Distribution summary')
    const terms = within(summary).getAllByRole('term')
    const values = within(summary).getAllByRole('definition')
    expect(terms.map((term) => term.textContent)).toEqual([
      'People',
      'Contributions',
      'Countries',
    ])
    expect(values.map((value) => value.textContent)).toEqual(['4', '9', '2'])

    // The PR author and the issue authors from the request.
    const mike = screen.getByRole('link', { name: 'mikemikimike' })
    expect(mike).toHaveAttribute('href', 'https://github.com/mikemikimike')
    expect(screen.getByRole('link', { name: 'yuw0001' })).toHaveAttribute(
      'href',
      'https://github.com/yuw0001'
    )
    expect(screen.getByRole('link', { name: 'ticzz' })).toHaveAttribute(
      'href',
      'https://github.com/ticzz'
    )

    // Country comes from the inferred profile location; unknown is explicit.
    expect(screen.getAllByText('Germany').length).toBeGreaterThan(0)
    expect(screen.getAllByText('India').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0)

    // A profile with no avatar falls back to initials; a bot is labelled.
    expect(screen.getByText('MI')).toBeInTheDocument()
    expect(screen.getByText('bot')).toBeInTheDocument()
    expect(container.querySelector('img.contributor-panel__avatar')).toHaveAttribute(
      'src',
      'https://avatars.example.test/ticzz.png'
    )
  })

  it('has no stars or forks column: passive signals never mix with work', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} />)

    const headers = within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent)
    expect(headers).toEqual([
      'Contributor',
      'Country',
      'Commits',
      'Issues',
      'Pull requests',
      'Reviews',
      'Total',
    ])

    // `mike` forked twice and `ticzz` starred once: neither counts here.
    const mikeRow = screen.getByRole('link', { name: 'mikemikimike' }).closest('tr')!
    const mikeCells = within(mikeRow)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(mikeCells[0]).toContain('Germany')
    expect(mikeCells.slice(1, 5)).toEqual(['0', '0', '1', '0'])
    expect(mikeCells[5]).toContain('1')
    expect(mikeCells[5]).toContain('11%')
  })

  it('orders contributors by contributions, ties by login', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} />)

    const rows = screen.getAllByRole('row').slice(1)
    expect(
      rows.map((row) => within(row).getByRole('link').textContent)
    ).toEqual(['ticzz', 'yuw0001', 'dependabot[bot]', 'mikemikimike'])
  })

  it('rolls the same totals up per country, busiest first and unknown last', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} />)

    const countries = screen.getByRole('list', { name: 'Contributions by country' })
    const items = within(countries).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    // `yuw0001` has no country on its profile, so it lands in "Unknown" with the
    // bot — geography is never guessed.
    expect(items[0]).toHaveTextContent('India')
    expect(items[0]).toHaveTextContent('5 contributions · 1 person · 56%')
    expect(items[1]).toHaveTextContent('Germany')
    expect(items[1]).toHaveTextContent('1 contribution · 1 person · 11%')
    expect(items[2]).toHaveTextContent('Unknown')
    expect(items[2]).toHaveTextContent('3 contributions · 2 people · 33%')
  })

  it('distributes the same totals by type, so "who" and "what" cannot disagree', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} />)

    const types = screen.getByRole('list', { name: 'Contributions by type' })
    const items = within(types).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Commits5 commits · 2 people · 56%',
      'Issues3 issues · 2 people · 33%',
      'Pull requests1 pull request · 1 person · 11%',
      'Reviews0 reviews · 0 people · 0%',
    ])
  })

  it('explains the country inference, the active scope, and the repository', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} githubRepo="Veverke/chatwizard" />)

    expect(
      screen.getByText(/Country is inferred from the free-text location/)
    ).toBeInTheDocument()
    expect(screen.getByText(/a star or a fork is a passive signal/)).toBeInTheDocument()
    expect(screen.getByText(/Counts describe Veverke\/chatwizard, all time/)).toBeInTheDocument()
  })

  it('says nothing has been recorded yet instead of drawing an empty table', () => {
    render(
      <ContributorPanel
        contributors={[{ login: 'fan', stars: 1, commits: 0, issues: 0, prs: 0, reviews: 0, contributions: 0 }]}
      />
    )

    expect(screen.getByRole('status')).toHaveTextContent(/No outside contributions/)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
