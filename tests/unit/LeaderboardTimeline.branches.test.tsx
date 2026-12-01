import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import LeaderboardTimeline, {
  LeaderboardTooltip,
  formatChange,
} from '../../src/components/charts/LeaderboardTimeline'
import type {
  LeaderboardEntry,
  LeaderboardTimelineData,
} from '../../src/metrics/benchmarks'

/**
 * Branch-level coverage for the growth leaderboard (P7-13).
 *
 * Covers the tooltip's move highlighting, the "new" / "no change" table cells
 * and the empty state — the paths a single snapshot or a brand-new peer takes.
 */

const FIRST = '2026-11-02T06:00:00.000Z'
const SECOND = '2026-11-09T06:00:00.000Z'

function entry(
  id: string,
  rank: number,
  overrides: Partial<LeaderboardEntry> = {}
): LeaderboardEntry {
  return {
    id,
    displayName: `Name of ${id}`,
    rank,
    installs: 1000 - rank,
    isTarget: false,
    ...overrides,
  }
}

function leaderboard(
  overrides: Partial<LeaderboardTimelineData> = {}
): LeaderboardTimelineData {
  return {
    snapshots: [
      {
        capturedAt: FIRST,
        entries: [
          entry('a', 1),
          entry('target', 2, { displayName: 'Test Extension', isTarget: true }),
        ],
        otherCount: 0,
        totalPeers: 2,
      },
      {
        capturedAt: SECOND,
        entries: [
          entry('a', 1),
          entry('target', 2, { displayName: 'Test Extension', isTarget: true }),
        ],
        otherCount: 0,
        totalPeers: 2,
      },
    ],
    trackedIds: ['a', 'target'],
    names: { a: 'Name of a', target: 'Test Extension' },
    table: [
      {
        id: 'a',
        displayName: 'Name of a',
        latestRank: 1,
        previousRank: 2,
        change: 1,
        installs: 999,
        isTarget: false,
      },
    ],
    historyReady: true,
    snapshotCount: 2,
    spanDays: 7,
    maxRank: 2,
    otherCount: 0,
    targetId: 'target',
    ...overrides,
  }
}

describe('formatChange', () => {
  const row = {
    id: 'a',
    displayName: 'A',
    latestRank: 2,
    previousRank: 2,
    change: null as number | null,
    installs: 10,
    isTarget: false,
  }

  it('labels new entries, unchanged ranks and both directions', () => {
    expect(formatChange({ ...row, change: null })).toBe('new')
    expect(formatChange({ ...row, change: 0 })).toBe('—')
    expect(formatChange({ ...row, change: 3 })).toBe('▲ 3')
    expect(formatChange({ ...row, change: -4 })).toBe('▼ 4')
  })
})

describe('LeaderboardTooltip', () => {
  it('renders nothing without an active payload', () => {
    const { container, rerender } = render(
      <LeaderboardTooltip leaderboard={leaderboard()} />
    )
    expect(container.firstChild).toBeNull()

    rerender(<LeaderboardTooltip leaderboard={leaderboard()} active />)
    expect(container.firstChild).toBeNull()

    rerender(
      <LeaderboardTooltip
        leaderboard={leaderboard()}
        active
        label={SECOND}
        payload={[]}
      />
    )
    expect(container.firstChild).toBeNull()
  })

  it('keeps small moves unmarked and skips non-numeric rows', () => {
    render(
      <LeaderboardTooltip
        leaderboard={leaderboard()}
        active
        label={SECOND}
        payload={[
          { dataKey: 'target', value: 1 },
          { dataKey: 'a', value: 2 },
          { dataKey: 'unknown.id', value: 3 },
          { dataKey: 'ignored', value: 'n/a' },
        ]}
      />
    )

    expect(screen.getByText('#1 Test Extension')).toBeInTheDocument()
    expect(screen.getByText('#2 Name of a')).toBeInTheDocument()
    expect(screen.getByText('#3 unknown.id')).toBeInTheDocument()
    expect(screen.queryByText('n/a')).not.toBeInTheDocument()
    expect(document.querySelector('[data-big-move="true"]')).toBeNull()
    expect(screen.getByText(SECOND.slice(0, 10))).toBeInTheDocument()
  })

  it('highlights a move of three or more places and hides a non-string label', () => {
    const data = leaderboard({
      snapshots: [
        {
          capturedAt: FIRST,
          entries: [entry('a', 1), entry('b', 2), entry('c', 3), entry('d', 5)],
          otherCount: 0,
          totalPeers: 4,
        },
        {
          capturedAt: SECOND,
          entries: [entry('d', 1), entry('a', 2), entry('b', 3), entry('c', 4)],
          otherCount: 0,
          totalPeers: 4,
        },
      ],
    })

    const { container } = render(
      <LeaderboardTooltip
        leaderboard={data}
        active
        label={SECOND}
        payload={[{ dataKey: 'd', value: 1 }]}
      />
    )

    expect(container.querySelector('[data-big-move="true"]')).toHaveTextContent(
      '▲ #1 d'
    )

    const { container: withoutLabel } = render(
      <LeaderboardTooltip
        leaderboard={data}
        active
        label={42}
        payload={[{ dataKey: 'd', value: 1 }]}
      />
    )
    // A non-string label has no snapshot to compare against, so no arrow is drawn.
    expect(withoutLabel.textContent).toBe('#1 d')
  })
})

describe('LeaderboardTimeline disclosures', () => {
  it('explains that history is missing even when ids were tracked', () => {
    render(
      <LeaderboardTimeline
        leaderboard={leaderboard({
          historyReady: true,
          trackedIds: [],
          names: {},
          table: [],
        })}
      />
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      'Leaderboard ranks appear after two snapshots at least 7 days apart.'
    )
  })

  it('mentions the span between snapshots that are still too close together', () => {
    render(
      <LeaderboardTimeline
        leaderboard={leaderboard({
          historyReady: false,
          snapshots: [],
          trackedIds: [],
          table: [],
          snapshotCount: 2,
          spanDays: 3,
        })}
      />
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      '2 snapshots so far, 3 days apart'
    )
  })

  it('renders new, unchanged, up and down changes in the latest-rank table', () => {
    const table = [
      {
        id: 'new.peer',
        displayName: 'New Peer',
        latestRank: 1,
        previousRank: null,
        change: null,
        installs: 400,
        isTarget: false,
      },
      {
        id: 'steady.peer',
        displayName: 'Steady Peer',
        latestRank: 2,
        previousRank: 2,
        change: 0,
        installs: 300,
        isTarget: false,
      },
      {
        id: 'up.peer',
        displayName: 'Climbing Peer',
        latestRank: 3,
        previousRank: 5,
        change: 2,
        installs: 200,
        isTarget: false,
      },
      {
        id: 'down.peer',
        displayName: 'Falling Peer',
        latestRank: 4,
        previousRank: 1,
        change: -3,
        installs: 100,
        isTarget: false,
      },
    ]

    render(
      <LeaderboardTimeline
        leaderboard={leaderboard({
          table,
          trackedIds: ['new.peer', 'steady.peer'],
          names: { 'new.peer': 'New Peer', 'steady.peer': 'Steady Peer' },
          targetId: 'missing.target',
          otherCount: 2,
        })}
        targetLabel="Test Extension"
      />
    )

    const rows = within(
      screen.getByRole('table', { name: 'Latest leaderboard ranks' })
    ).getAllByRole('row')

    expect(rows[1]).toHaveTextContent('New Peer')
    expect(rows[1]).toHaveTextContent('new')
    expect(rows[2]).toHaveTextContent('—')
    expect(rows[3]).toHaveTextContent('▲ 2')
    expect(rows[4]).toHaveTextContent('▼ 3')
    expect(rows[4]).toHaveAttribute('data-big-move', 'true')

    // The legend never appends "(you)" when the target is not part of the set.
    const legend = screen.getByRole('list', { name: 'Leaderboard series' })
    expect(legend).toHaveTextContent('New Peer')
    expect(legend).not.toHaveTextContent('(you)')
  })
})
