import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ExtensionWorkspaceContext } from '../../src/contexts/ExtensionWorkspaceContext'
import {
  buildExtensionWorkspaceValue,
  type ExtensionWorkspaceInput,
} from '../../src/utils/extensionWorkspaceValue'
import { makePoint } from './helpers/series'
import type { DataPoint, GitHubSnapshot } from '../../src/types/schema'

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

function workspaceValue(options: { githubRepo?: string; data?: DataPoint[] } = {}) {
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
    range: 'all',
  }
  return buildExtensionWorkspaceValue(input)!
}

function renderWorkspace(options: { githubRepo?: string; data?: DataPoint[] } = {}) {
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

