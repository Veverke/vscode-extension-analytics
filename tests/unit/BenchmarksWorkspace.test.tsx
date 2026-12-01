import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ExtensionWorkspaceContext } from '../../src/contexts/ExtensionWorkspaceContext'
import { buildExtensionWorkspaceValue } from '../../src/utils/extensionWorkspaceValue'
import { makePoint, isoAfter } from './helpers/series'
import type { BenchmarkIndexEntry, BenchmarkSnapshot } from '../../src/types/schema'

vi.mock('../../src/hooks/useBenchmarks', () => ({
  useBenchmarks: vi.fn(),
}))
vi.mock('../../src/components/charts/PositioningMatrix', () => ({
  default: () => <div>PositioningMatrix</div>,
}))
vi.mock('../../src/components/charts/PercentileBars', () => ({
  default: () => <div>PercentileBars</div>,
}))
vi.mock('../../src/components/charts/LeaderboardTimeline', () => ({
  default: () => <div>LeaderboardTimeline</div>,
}))
vi.mock('../../src/components/cards/BenchmarkPeerTable', () => ({
  default: () => <div>BenchmarkPeerTable</div>,
}))
vi.mock('../../src/components/cards/CompetitorList', () => ({
  default: () => <div>CompetitorList</div>,
}))

import BenchmarksWorkspace from '../../src/routes/workspaces/BenchmarksWorkspace'
import { useBenchmarks } from '../../src/hooks/useBenchmarks'

const START = '2026-11-02T06:00:00.000Z'

const baseline: BenchmarkSnapshot = {
  capturedAt: START,
  category: 'AI',
  population: 5942,
  peers: [
    {
      id: 'test.ext',
      displayName: 'Test Extension',
      installs: 100,
      averageRating: 4.5,
      ratingCount: 1,
      githubStars: 10,
    },
    {
      id: 'peer.a',
      displayName: 'Peer A',
      installs: 200,
      averageRating: 4,
      ratingCount: 10,
      githubStars: 5,
    },
  ],
}

const latest: BenchmarkSnapshot = {
  ...baseline,
  capturedAt: isoAfter(START, 28 * 24),
  peers: [
    { ...baseline.peers[0], installs: 150 },
    { ...baseline.peers[1], installs: 220 },
  ],
}

const entry: BenchmarkIndexEntry = {
  category: 'AI',
  slug: 'ai',
  file: 'ai.json',
  population: 5942,
  peerCount: 2,
  firstCapturedAt: START,
  lastCapturedAt: latest.capturedAt,
  snapshotCount: 2,
}

function workspaceValue() {
  return buildExtensionWorkspaceValue({
    extension: {
      id: 'test.ext',
      namespace: 'test',
      name: 'ext',
      displayName: 'Test Extension',
      githubRepo: 'test/ext',
      trackedSince: START,
      categories: ['AI'],
      primaryCategory: 'AI',
    },
    data: [
      makePoint(START, { installs: 100, rating: 4.5, ratingCount: 1, stars: 10 }),
      makePoint(latest.capturedAt, {
        installs: 150,
        rating: 4.5,
        ratingCount: 1,
        stars: 10,
      }),
    ],
    releases: [],
    events: [],
    rollups: [],
    releasesLoading: false,
    rollupsLoading: false,
    range: 'all',
  })!
}

function renderWorkspace() {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue()}>
        <BenchmarksWorkspace />
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  )
}

function mockBenchmarks(overrides: Partial<ReturnType<typeof useBenchmarks>> = {}) {
  vi.mocked(useBenchmarks).mockReturnValue({
    index: { generatedAt: START, categories: [entry] },
    entry,
    category: 'AI',
    snapshots: [baseline, latest],
    loading: false,
    error: null,
    missing: false,
    ...overrides,
  })
}

describe('BenchmarksWorkspace', () => {
  beforeEach(() => {
    vi.mocked(useBenchmarks).mockReset()
  })

  it('answers "how do I compare?" from L1 through L3', () => {
    mockBenchmarks()
    renderWorkspace()

    const kpis = screen.getByRole('list', { name: 'Benchmark key metrics' })
    expect(kpis).toHaveTextContent('Category')
    expect(kpis).toHaveTextContent('AI')
    expect(kpis).toHaveTextContent('Install percentile')

    expect(
      screen.getByRole('region', { name: 'Extension positioning' })
    ).toBeInTheDocument()
    expect(screen.getByText('PositioningMatrix')).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Category percentiles' })
    ).toBeInTheDocument()
    expect(screen.getByText('PercentileBars')).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Growth leaderboard' })
    ).toBeInTheDocument()
    expect(screen.getByText('LeaderboardTimeline')).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Peer comparison' })
    ).toBeInTheDocument()
    expect(screen.getByText('BenchmarkPeerTable')).toBeInTheDocument()

    expect(screen.getByText('CompetitorList')).toBeInTheDocument()
    expect(screen.getByText('Methodology')).toBeInTheDocument()
    expect(screen.getByText('How to read these numbers')).toBeInTheDocument()
  })

  it('shows a collecting state while retaining the competitor comparison', () => {
    mockBenchmarks({ entry: null, snapshots: [], missing: true })
    renderWorkspace()

    expect(
      screen.getAllByText('Benchmark data is being collected')[0]
    ).toBeInTheDocument()
    expect(screen.getByText(/No snapshot for AI yet/)).toBeInTheDocument()
    expect(screen.getByText('CompetitorList')).toBeInTheDocument()
    expect(
      screen.queryByRole('list', { name: 'Benchmark key metrics' })
    ).not.toBeInTheDocument()
  })

  it('isolates a benchmark failure to this workspace', () => {
    mockBenchmarks({
      snapshots: [],
      error: 'Benchmark index is malformed.',
      missing: false,
    })
    renderWorkspace()

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Benchmark index is malformed.'
    )
    expect(screen.getByRole('alert')).toHaveTextContent('still works')
    expect(screen.getByText('CompetitorList')).toBeInTheDocument()
  })

  it('renders a loading state without hiding the competitor list', () => {
    mockBenchmarks({ snapshots: [], loading: true })
    renderWorkspace()

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading benchmark snapshots'
    )
    expect(screen.getByText('CompetitorList')).toBeInTheDocument()
  })

  it('labels a single snapshot as collecting and never claims a rank', () => {
    mockBenchmarks({
      snapshots: [baseline],
      entry: { ...entry, snapshotCount: 1 },
    })
    renderWorkspace()

    expect(
      screen.getByText('1 snapshot — history is being collected')
    ).toBeInTheDocument()
    expect(screen.getByText('PositioningMatrix')).toBeInTheDocument()
  })

  it('scales down to zero stored peers', () => {
    mockBenchmarks({
      snapshots: [{ capturedAt: START, peers: [] }],
      entry: { ...entry, peerCount: 0, snapshotCount: 1 },
    })
    renderWorkspace()

    expect(
      screen.getByRole('list', { name: 'Benchmark key metrics' })
    ).toHaveTextContent('0')
  })
  it('handles an extension without a repository, category or GitHub channel', () => {
    mockBenchmarks({
      category: 'Uncategorized',
      entry: {
        ...entry,
        category: 'Uncategorized',
        slug: 'uncategorized',
        peerCount: 3,
      },
      snapshots: [],
      missing: true,
    })

    const value = buildExtensionWorkspaceValue({
      extension: {
        id: 'test.ext',
        namespace: 'test',
        name: 'ext',
        displayName: 'Test Extension',
        githubRepo: '',
        trackedSince: START,
      },
      data: [makePoint(START, { installs: 100 })],
      releases: [],
      events: [],
      rollups: [],
      releasesLoading: false,
      rollupsLoading: false,
      range: 'all',
    })!

    render(
      <MemoryRouter>
        <ExtensionWorkspaceContext.Provider value={value}>
          <BenchmarksWorkspace />
        </ExtensionWorkspaceContext.Provider>
      </MemoryRouter>
    )

    expect(vi.mocked(useBenchmarks)).toHaveBeenCalledWith('Uncategorized')
    expect(
      screen.getByText(/No snapshot for Uncategorized yet/)
    ).toBeInTheDocument()
    expect(screen.getByText(/3 peers are already stored/)).toBeInTheDocument()
    expect(screen.getByText('CompetitorList')).toBeInTheDocument()
  })

})


