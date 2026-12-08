import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ExtensionWorkspaceContext } from '../../src/contexts/ExtensionWorkspaceContext'
import {
  buildExtensionWorkspaceValue,
  type ExtensionWorkspaceInput,
} from '../../src/utils/extensionWorkspaceValue'
import { makePoint } from './helpers/series'
import type {
  DataPoint,
  GitHubContributorsSnapshot,
  GitHubSnapshot,
} from '../../src/types/schema'

vi.mock('../../src/components/charts/GitHubChart', () => ({
  default: () => <div>GitHubChart</div>,
}))
vi.mock('../../src/components/charts/StarsVsInstallsScatter', () => ({
  default: () => <div>StarsVsInstallsScatter</div>,
}))
vi.mock('../../src/components/charts/ContributionBurstChart', () => ({
  default: () => <div>ContributionBurstChart</div>,
}))

import GithubWorkspace from '../../src/routes/workspaces/GithubWorkspace'
import { CORRELATION_CAVEAT } from '../../src/components/cards/CorrelationCard'

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Weekly gain profile. Constant growth would have zero variance, which makes a
 * correlation undefined — so the fixture grows unevenly, and installs follow
 * stars affinely (`100 + 10 × starGain`) to produce a real, strong coefficient.
 */
const STAR_GAINS = [0, 1, 3, 2, 5, 4, 6, 2, 7, 3]

/** Weekly GitHub snapshots (every Tuesday) so weekly deltas and lags exist. */
function weeklySeries(weeks: number, githubAt: GitHubSnapshot | null): DataPoint[] {
  const startMs = Date.parse('2026-01-06T00:00:00.000Z')
  let stars = githubAt?.stars ?? 0
  let contributions = githubAt?.contributions ?? 0
  let installs = 1_000

  return Array.from({ length: weeks }, (_unused, index) => {
    if (index > 0) {
      const gain = STAR_GAINS[index % STAR_GAINS.length] || 1
      stars += gain
      contributions += gain * 2
      installs += 100 + gain * 10
    }

    const ts = new Date(startMs + index * 7 * MS_PER_DAY).toISOString()
    const breakdown = githubAt?.contributionsBreakdown

    const github = githubAt
      ? {
          stars,
          forks: githubAt.forks + index,
          contributions,
          contributors: githubAt.contributors,
          contributionsBreakdown: breakdown
            ? {
                commits: contributions - 6,
                issues: breakdown.issues,
                prs: breakdown.prs,
                reviews: breakdown.reviews,
              }
            : undefined,
        }
      : null

    return { ...makePoint(ts, { installs }), github }
  })
}

const GITHUB: GitHubSnapshot = {
  stars: 120,
  forks: 8,
  contributions: 20,
  contributors: 4,
  contributionsBreakdown: { commits: 14, issues: 2, prs: 3, reviews: 1 },
}

const CONTRIBUTORS: GitHubContributorsSnapshot = {
  generatedAt: '2026-01-07T00:00:00.000Z',
  repo: 'test/ext',
  contributors: [
    {
      login: 'mikemikimike',
      name: 'Mike Mike',
      location: 'Berlin, Germany',
      country: 'Germany',
      countryCode: 'DE',
      commits: 0,
      issues: 0,
      prs: 3,
      reviews: 0,
      contributions: 3,
    },
    {
      login: 'yuw0001',
      location: 'Mumbai, India',
      country: 'India',
      countryCode: 'IN',
      commits: 0,
      issues: 2,
      prs: 0,
      reviews: 0,
      forks: 1,
      contributions: 2,
    },
    {
      login: 'ticzz',
      location: 'Bangalore, India',
      country: 'India',
      countryCode: 'IN',
      commits: 0,
      issues: 1,
      prs: 0,
      reviews: 0,
      stars: 1,
      contributions: 1,
    },
    // Passive only: this account starred the repository and did nothing else.
    {
      login: 'starmie',
      commits: 0,
      issues: 0,
      prs: 0,
      reviews: 0,
      stars: 1,
      contributions: 0,
    },
  ],
}

function workspaceValue(
  options: {
    githubRepo?: string
    data?: DataPoint[]
    contributors?: GitHubContributorsSnapshot | null
    contributorsLoading?: boolean
  } = {}
) {
  const input: ExtensionWorkspaceInput = {
    extension: {
      id: 'test.ext',
      namespace: 'test',
      name: 'ext',
      displayName: 'Test Extension',
      githubRepo: options.githubRepo ?? 'test/ext',
      trackedSince: '2026-01-06T00:00:00.000Z',
    },
    data: options.data ?? weeklySeries(10, GITHUB),
    releases: [
      { version: '1.1.0', publishedAt: '2026-01-20T00:00:00.000Z', installsAtRelease: 1_000 },
    ],
    events: [],
    rollups: [],
    releasesLoading: false,
    rollupsLoading: false,
    contributors: options.contributors ?? null,
    contributorsLoading: options.contributorsLoading ?? false,
    range: 'all',
  }
  return buildExtensionWorkspaceValue(input)!
}

function renderWorkspace(
  options: {
    githubRepo?: string
    data?: DataPoint[]
    contributors?: GitHubContributorsSnapshot | null
    contributorsLoading?: boolean
  } = {}
) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue(options)}>
        <GithubWorkspace />
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  )
}

describe('GithubWorkspace', () => {
  it('answers "is community activity generating installs?" from L1 through L3', () => {
    renderWorkspace()

    // L1: KPI strip and the existing GitHub chart.
    const kpis = screen.getByRole('list', { name: 'GitHub key metrics' })
    expect(kpis).toHaveTextContent('Stars')
    expect(kpis).toHaveTextContent('Contributors')
    expect(kpis).toHaveTextContent('Stars ↔ installs')
    expect(screen.getByText('GitHubChart')).toBeInTheDocument()

    // L2: scatter, correlation card, burst, breakdown, repo health.
    expect(screen.getByRole('region', { name: 'Stars vs installs' })).toBeInTheDocument()
    expect(screen.getByText('StarsVsInstallsScatter')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Correlation and star lead' })).toBeInTheDocument()
    expect(screen.getByText(/Sample: 9 weekly buckets/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Correlation by star-lead lag' })).toBeInTheDocument()
    expect(screen.getByText('ContributionBurstChart')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /commits/ })).toHaveAttribute(
      'href',
      'https://github.com/test/ext/graphs/contributors'
    )
    expect(screen.getByRole('list', { name: 'Repository health' })).toBeInTheDocument()

    // L3: the caveat and the methodology are always reachable.
    expect(screen.getByText(CORRELATION_CAVEAT)).toBeInTheDocument()
    expect(screen.getByText('Methodology')).toBeInTheDocument()
    expect(screen.getByText('How to read these numbers')).toBeInTheDocument()
  })

  it('produces a real coefficient once there are enough weekly buckets', () => {
    renderWorkspace()

    // The fake history is perfectly linear, so the relationship must be strong.
    expect(screen.getByText('r = 1.00')).toBeInTheDocument()
    expect(screen.getByText('Strong relationship')).toBeInTheDocument()
  })

  it('asks for a repository when the registry has no githubRepo', () => {
    renderWorkspace({ githubRepo: '', data: weeklySeries(3, null) })

    expect(screen.getByText('No GitHub repository linked')).toBeInTheDocument()
    expect(screen.getByText(/no githubRepo in the registry/)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'GitHub key metrics' })).not.toBeInTheDocument()
  })

  it('explains that GitHub is not being collected yet', () => {
    renderWorkspace({ data: weeklySeries(3, null) })

    expect(screen.getByText('No GitHub data collected yet')).toBeInTheDocument()
    expect(screen.getByText(/for test\/ext on its next run/)).toBeInTheDocument()
    expect(screen.queryByText('GitHubChart')).not.toBeInTheDocument()
  })

  it('separates active contributors from passive supporters', () => {
    renderWorkspace({ contributors: CONTRIBUTORS })

    const panel = screen.getByRole('region', { name: 'Contributors' })
    expect(within(panel).getByRole('table')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'mikemikimike' })).toHaveAttribute(
      'href',
      'https://github.com/mikemikimike'
    )
    expect(within(panel).getByRole('link', { name: 'yuw0001' })).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'ticzz' })).toBeInTheDocument()
    expect(within(panel).getAllByText('Germany').length).toBeGreaterThan(0)
    // A star-only account is nobody's contribution.
    expect(within(panel).queryByRole('link', { name: 'starmie' })).toBeNull()

    // The by-type rollup distributes the same rows across the four active kinds.
    const types = within(panel).getByRole('list', { name: 'Contributions by type' })
    expect(within(types).getAllByRole('listitem')).toHaveLength(4)

    // The country rollup shares the same totals as the table; on a tie the
    // countries are ordered by name.
    const countries = within(panel).getByRole('list', {
      name: 'Contributions by country',
    })
    const rollups = within(countries).getAllByRole('listitem')
    expect(rollups[0]).toHaveTextContent('Germany')
    expect(rollups[1]).toHaveTextContent('India')

    // Passive support has its own panel, its own table, and its own rollups.
    const supporters = screen.getByRole('region', { name: 'Supporters' })
    expect(within(supporters).getByRole('link', { name: 'starmie' })).toBeInTheDocument()
    expect(within(supporters).getByRole('link', { name: 'ticzz' })).toBeInTheDocument()
    expect(within(supporters).getByRole('link', { name: 'yuw0001' })).toBeInTheDocument()
    // `mike` contributed but never starred or forked.
    expect(within(supporters).queryByRole('link', { name: 'mikemikimike' })).toBeNull()
    const supportTypes = within(supporters).getByRole('list', { name: 'Support by type' })
    expect(within(supportTypes).getAllByRole('listitem')).toHaveLength(2)
  })

  it('explains that per-person activity is not collected yet', () => {
    renderWorkspace()

    for (const name of ['Contributors', 'Supporters']) {
      const panel = screen.getByRole('region', { name })
      expect(within(panel).getByRole('status')).toHaveTextContent(/not collected yet/)
      expect(within(panel).queryByRole('table')).not.toBeInTheDocument()
    }
  })

  it('keeps every analysis honest when no week can be closed twice', () => {
    renderWorkspace({ data: weeklySeries(1, GITHUB) })

    expect(screen.getByRole('list', { name: 'GitHub key metrics' })).toHaveTextContent('n/a')
    expect(screen.getByText(/Needs at least 6 paired weekly buckets/)).toBeInTheDocument()
    expect(
      screen.getByText(/Lag analysis needs at least 8 paired weekly buckets/)
    ).toBeInTheDocument()
    expect(screen.getByText(CORRELATION_CAVEAT)).toBeInTheDocument()
  })
})

