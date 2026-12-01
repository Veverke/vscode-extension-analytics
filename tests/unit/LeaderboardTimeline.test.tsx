import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import LeaderboardTimeline, {
  LEADERBOARD_EMPTY_MESSAGE,
} from '../../src/components/charts/LeaderboardTimeline'
import { computeLeaderboardTimeline } from '../../src/metrics/benchmarks'
import type { BenchmarkPeer, BenchmarkSnapshot } from '../../src/types/schema'

const DAY = 86_400_000
const START = '2026-11-02T06:00:00.000Z'

function peer(id: string, installs: number): BenchmarkPeer {
  return {
    id,
    displayName: id === 'target' ? 'Test Extension' : id,
    installs,
    averageRating: 4,
    ratingCount: 10,
    githubStars: null,
  }
}

function snap(days: number, peers: BenchmarkPeer[]): BenchmarkSnapshot {
  return {
    capturedAt: new Date(Date.parse(START) + days * DAY).toISOString(),
    peers,
  }
}

describe('LeaderboardTimeline', () => {
  it('explains the history gate when only one snapshot exists', () => {
    const leaderboard = computeLeaderboardTimeline(
      [snap(0, [peer('target', 1)])],
      'target'
    )

    render(<LeaderboardTimeline leaderboard={leaderboard} />)

    expect(
      screen.getByText(new RegExp(LEADERBOARD_EMPTY_MESSAGE))
    ).toBeInTheDocument()
    expect(screen.getByText(/1 snapshot so far/)).toBeInTheDocument()
  })

  it('renders the latest ranks, moves and the Other group', () => {
    const many = Array.from({ length: 20 }, (_unused, index) =>
      peer(`peer.${index}`, 1000 - index)
    )
    const leaderboard = computeLeaderboardTimeline(
      [snap(0, [...many, peer('target', 1)]), snap(7, [...many, peer('target', 2)])],
      'target'
    )

    render(
      <LeaderboardTimeline leaderboard={leaderboard} targetLabel="Test Extension" />
    )

    expect(screen.getByText(/rank 1 is at the top/)).toBeInTheDocument()
    expect(screen.getByText(/10 more grouped as Other/)).toBeInTheDocument()

    const table = screen.getByRole('table', {
      name: 'Latest leaderboard ranks',
    })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(10)
    expect(within(table).getByText('Test Extension (you)')).toBeInTheDocument()

    const legend = screen.getByRole('list', { name: 'Leaderboard series' })
    expect(within(legend).getAllByRole('listitem')).toHaveLength(11)
  })

  it('shows a big move and marks the row', () => {
    const leaderboard = computeLeaderboardTimeline(
      [
        snap(0, [peer('a', 100), peer('b', 90), peer('c', 80), peer('target', 70)]),
        snap(7, [peer('target', 200), peer('a', 100), peer('b', 90), peer('c', 80)]),
      ],
      'target'
    )

    render(
      <LeaderboardTimeline leaderboard={leaderboard} targetLabel="Test Extension" />
    )

    const table = screen.getByRole('table', {
      name: 'Latest leaderboard ranks',
    })
    const targetRow = within(table).getByText('Test Extension (you)').closest('tr')!
    expect(targetRow).toHaveAttribute('data-big-move', 'true')
    expect(targetRow).toHaveTextContent('▲ 3')
  })
})
