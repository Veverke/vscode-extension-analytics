import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import ContributorPanel from '../../src/components/cards/ContributorPanel'
import type { GitHubContributor } from '../../src/types/schema'

const CONTRIBUTORS: GitHubContributor[] = [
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
    contributions: 1,
  },
  {
    login: 'yuw0001',
    location: '',
    commits: 0,
    issues: 2,
    prs: 0,
    reviews: 0,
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

    // Summary tiles.
    const summary = screen.getByLabelText('Contributor summary')
    const terms = within(summary).getAllByRole('term')
    const values = within(summary).getAllByRole('definition')
    expect(terms.map((term) => term.textContent)).toEqual([
      'Contributors',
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

  it('rolls the same totals up per country, busiest first and unknown last', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} />)

    const countries = screen.getByRole('list', { name: 'Contributions by country' })
    const items = within(countries).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('India')
    expect(items[0]).toHaveTextContent('5 contributions · 1 person · 56%')
    expect(items[1]).toHaveTextContent('Germany')
    expect(items[1]).toHaveTextContent('1 contribution · 1 person · 11%')
    expect(items[2]).toHaveTextContent('Unknown')
    expect(items[2]).toHaveTextContent('3 contributions · 2 people · 33%')
  })

  it('explains that the country is inferred and names the repository', () => {
    render(<ContributorPanel contributors={CONTRIBUTORS} githubRepo="Veverke/chatwizard" />)

    expect(
      screen.getByText(/Country is inferred from the free-text location/)
    ).toBeInTheDocument()
    expect(screen.getByText(/Counts describe Veverke\/chatwizard, all time/)).toBeInTheDocument()
  })

  it('says nothing has been recorded yet instead of drawing an empty table', () => {
    render(<ContributorPanel contributors={[]} />)

    expect(screen.getByRole('status')).toHaveTextContent(/No outside contributions/)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
