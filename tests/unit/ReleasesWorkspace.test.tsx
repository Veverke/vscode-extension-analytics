import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ExtensionWorkspaceContext } from '../../src/contexts/ExtensionWorkspaceContext'
import { buildExtensionWorkspaceValue } from '../../src/utils/extensionWorkspaceValue'
import type { EventAnnotation, ReleaseEntry } from '../../src/types/schema'
import { makeSeries } from './helpers/series'

vi.mock('../../src/components/charts/ReleaseImpactChart', () => ({
  default: () => <div>ReleaseImpactChart</div>,
  formatReleaseDate: (iso: string) => iso,
}))
vi.mock('../../src/components/charts/ReleaseRankingChart', () => ({
  default: () => <div>ReleaseRankingChart</div>,
}))
vi.mock('../../src/components/charts/ReleaseTimelineChart', () => ({
  default: () => <div>ReleaseTimelineChart</div>,
}))
vi.mock('../../src/components/charts/ReleaseFrequencyChart', () => ({
  default: () => <div>ReleaseFrequencyChart</div>,
}))
vi.mock('../../src/components/charts/ReleaseAdoptionCurves', () => ({
  default: () => <div>ReleaseAdoptionCurves</div>,
}))

import ReleasesWorkspace from '../../src/routes/workspaces/ReleasesWorkspace'

const data = makeSeries({
  count: 21,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-05T00:00:00.000Z', installsAtRelease: 140 },
  { version: '1.1.0', publishedAt: '2026-01-15T00:00:00.000Z', installsAtRelease: 240 },
]

const events: EventAnnotation[] = [
  { ts: '2026-01-16T00:00:00.000Z', label: 'Launch tweet', type: 'social' },
]

function workspaceValue(options: {
  releases?: ReleaseEntry[]
  releasesLoading?: boolean
}) {
  return buildExtensionWorkspaceValue({
    extension: {
      id: 'test.ext',
      namespace: 'test',
      name: 'ext',
      displayName: 'Test Extension',
      githubRepo: 'test/ext',
      trackedSince: '2026-01-01T00:00:00.000Z',
    },
    data,
    releases: options.releases ?? releases,
    events,
    rollups: [],
    releasesLoading: options.releasesLoading ?? false,
    rollupsLoading: false,
    range: 'all',
  })!
}

function renderWorkspace(options: Parameters<typeof workspaceValue>[0] = {}) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue(options)}>
        <ReleasesWorkspace />
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  )
}

describe('ReleasesWorkspace', () => {
  it('answers "which releases created growth?" from L1 through L3', () => {
    renderWorkspace()

    // L1: KPI strip plus the impact ranking.
    const kpis = screen.getByRole('list', { name: 'Release key metrics' })
    expect(kpis).toBeInTheDocument()
    expect(kpis).toHaveTextContent('Releases')
    expect(kpis).toHaveTextContent('Best release')
    expect(screen.getByRole('region', { name: 'Release impact ranking' })).toBeInTheDocument()
    expect(screen.getByText('ReleaseRankingChart')).toBeInTheDocument()

    // Daily and weekly installs/downloads trends sit beside the ranking.
    expect(
      screen.getByRole('region', { name: 'Daily installs and downloads' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Weekly installs and downloads' })
    ).toBeInTheDocument()

    // L2: timeline, frequency, adoption.
    expect(screen.getByRole('region', { name: 'Release timeline' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Release frequency' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Release adoption' })).toBeInTheDocument()
    expect(screen.getByText('ReleaseTimelineChart')).toBeInTheDocument()
    expect(screen.getByText('ReleaseFrequencyChart')).toBeInTheDocument()
    expect(screen.getByText('ReleaseAdoptionCurves')).toBeInTheDocument()

    // L3: the untouched version table, drill-down, and methodology.
    expect(screen.getByRole('region', { name: 'Release Impact' })).toBeInTheDocument()
    expect(screen.getByText('ReleaseImpactChart')).toBeInTheDocument()
    expect(screen.getByText('Per-release drill-down')).toBeInTheDocument()
    expect(screen.getByText('Methodology')).toBeInTheDocument()
  })

  it('provides the drill-down for the newest release with a GitHub diff link', () => {
    renderWorkspace()

    const group = screen.getByRole('group', { name: 'Drill-down for 1.1.0' })
    expect(group).toHaveTextContent('Launch tweet')
    expect(screen.getByRole('link', { name: 'View diff on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/test/ext/compare/v1.0.0...v1.1.0'
    )
  })

  it('explains the active-window model behind progressive disclosure', () => {
    renderWorkspace()

    expect(screen.getByText('Active-window model')).toBeInTheDocument()
    expect(screen.getByText(/installs per day/i)).toBeInTheDocument()
  })

  it('reports loading release data instead of rendering empty charts', () => {
    renderWorkspace({ releasesLoading: true })

    expect(screen.getByRole('status')).toHaveTextContent('Loading release data…')
    expect(
      screen.queryByRole('region', { name: 'Release impact ranking' })
    ).not.toBeInTheDocument()
  })

  it('renders explicit empty states when the extension has no releases', () => {
    renderWorkspace({ releases: [] })

    expect(screen.getByText('No key metrics yet')).toBeInTheDocument()
    expect(screen.getByText('No release data available yet.')).toBeInTheDocument()
    expect(screen.getByText('No release drill-down available yet')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Release impact ranking' })).toBeInTheDocument()
  })
})
