import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import SupporterPanel from '../../src/components/cards/SupporterPanel'
import type { GitHubContributor } from '../../src/types/schema'

/**
 * Everyone the collector knows, contributors included: the panel must pick the
 * supporters out of this list and ignore every commit, issue, PR, and review.
 */
const PEOPLE: GitHubContributor[] = [
  {
    login: 'ticzz',
    name: 'Tic Zz',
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
    prs: 0,
    reviews: 0,
    forks: 2,
    contributions: 0,
  },
  {
    login: 'yuw0001',
    location: '',
    commits: 0,
    issues: 0,
    prs: 0,
    reviews: 0,
    stars: 1,
    contributions: 0,
  },
  {
    // A pure contributor: never starred, never forked, so not a supporter.
    login: 'dependabot[bot]',
    isBot: true,
    commits: 9,
    issues: 0,
    prs: 0,
    reviews: 0,
    contributions: 9,
  },
]

describe('SupporterPanel', () => {
  it('lists only the accounts that starred or forked the repository', () => {
    render(
      <SupporterPanel contributors={PEOPLE} generatedAt="2026-12-07T10:00:00.000Z" />
    )

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText(/collected 2026-12-07/)).toBeInTheDocument()

    const summary = screen.getByLabelText('Distribution summary')
    const terms = within(summary).getAllByRole('term')
    const values = within(summary).getAllByRole('definition')
    expect(terms.map((term) => term.textContent)).toEqual([
      'People',
      'Stars & forks',
      'Countries',
    ])
    expect(values.map((value) => value.textContent)).toEqual(['3', '4', '2'])

    expect(screen.getByRole('link', { name: 'ticzz' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'mikemikimike' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'yuw0001' })).toBeInTheDocument()
    // Nine commits are not support.
    expect(screen.queryByRole('link', { name: 'dependabot[bot]' })).toBeNull()
  })

  it('has no activity columns: work never mixes with passive signals', () => {
    render(<SupporterPanel contributors={PEOPLE} />)

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(
      ['Supporter', 'Country', 'Stars', 'Forks', 'Total']
    )

    const mikeRow = screen.getByRole('link', { name: 'mikemikimike' }).closest('tr')!
    const cells = within(mikeRow)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(cells[0]).toContain('Germany')
    expect(cells.slice(1, 3)).toEqual(['0', '2'])
    expect(cells[3]).toContain('2')
    expect(cells[3]).toContain('50%')
  })

  it('rolls support up per type and per country on its own denominator', () => {
    render(<SupporterPanel contributors={PEOPLE} />)

    const types = screen.getByRole('list', { name: 'Support by type' })
    expect(
      within(types)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Stars2 stars · 2 people · 50%', 'Forks2 forks · 1 person · 50%'])

    const countries = screen.getByRole('list', { name: 'Support by country' })
    const items = within(countries).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    // A tie is ordered by name, and an unstated location is never guessed.
    expect(items[0]).toHaveTextContent('Germany')
    expect(items[0]).toHaveTextContent('2 stars or forks · 1 person · 50%')
    expect(items[1]).toHaveTextContent('India')
    expect(items[1]).toHaveTextContent('1 star or fork · 1 person · 25%')
    expect(items[2]).toHaveTextContent('Unknown')
  })

  it('says how many stars and forks are not attributed to a listed account', () => {
    render(<SupporterPanel contributors={PEOPLE} repoStars={42} repoForks={8} />)

    expect(
      screen.getByText(/GitHub reports 42 stars and 8 forks in total, so 40 stars and 6 forks/)
    ).toBeInTheDocument()
    expect(screen.getByText(/A star is counted once per account/)).toBeInTheDocument()
  })

  it('stays quiet about attribution when every star and fork has a row', () => {
    render(<SupporterPanel contributors={PEOPLE} repoStars={2} repoForks={2} />)

    expect(screen.queryByText(/are not attributed/)).not.toBeInTheDocument()
  })

  it('says nothing has been recorded yet instead of drawing an empty table', () => {
    render(<SupporterPanel contributors={[PEOPLE[3]]} />)

    expect(screen.getByRole('status')).toHaveTextContent(/No stars or forks attributed/)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
