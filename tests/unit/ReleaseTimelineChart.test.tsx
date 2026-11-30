import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReleaseTimelineChart, {
  RELEASE_TIMELINE_EMPTY_MESSAGE,
  buildReleaseTimelineRows,
} from '../../src/components/charts/ReleaseTimelineChart'
import { computeReleaseTimeline } from '../../src/metrics/releaseTimeline'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import type { ReleaseTimelineWindow } from '../../src/metrics/releaseTimeline'
import type { ReleaseEntry } from '../../src/types/schema'

const AS_OF = Date.parse('2026-01-11T00:00:00.000Z')

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-01T00:00:00.000Z', installsAtRelease: 100 },
  { version: '1.1.0', publishedAt: '2026-01-06T00:00:00.000Z', installsAtRelease: 200 },
]

function windows(): ReleaseTimelineWindow[] {
  return computeReleaseTimeline({
    releases,
    impacts: computeReleaseImpact(releases, 300, null, AS_OF),
    asOfMs: AS_OF,
  })
}

function window(overrides: Partial<ReleaseTimelineWindow> = {}): ReleaseTimelineWindow {
  return {
    version: '1.0.0',
    publishedAt: '2026-01-01T00:00:00.000Z',
    windowEndAt: '2026-01-06T00:00:00.000Z',
    durationDays: 5,
    active: false,
    installsGained: 100,
    installsPerDay: 20,
    ...overrides,
  }
}

describe('buildReleaseTimelineRows', () => {
  it('positions each window inside the full span', () => {
    const rows = buildReleaseTimelineRows(windows(), AS_OF)

    expect(rows[0]).toMatchObject({ offsetPct: 0, widthPct: 50 })
    expect(rows[1]).toMatchObject({ offsetPct: 50, widthPct: 50 })
  })

  it('uses the whole track for a single open window', () => {
    const rows = buildReleaseTimelineRows([window({ active: true })], Date.parse('2026-01-06T00:00:00.000Z'))

    expect(rows[0].offsetPct).toBe(0)
    expect(rows[0].widthPct).toBe(100)
  })

  it('falls back to a one-day bar when the window end is unusable', () => {
    const rows = buildReleaseTimelineRows(
      [window({ windowEndAt: 'not-a-date' })],
      AS_OF
    )

    expect(rows[0].offsetPct).toBe(0)
    expect(rows[0].widthPct).toBeCloseTo(10, 5)
  })

  it('keeps sub-day windows visible', () => {
    const rows = buildReleaseTimelineRows(
      [
        window(),
        window({
          version: '1.1.0',
          publishedAt: '2026-01-10T12:00:00.000Z',
          windowEndAt: '2026-01-10T18:00:00.000Z',
          active: true,
          durationDays: 1,
        }),
      ],
      Date.parse('2026-01-11T00:00:00.000Z')
    )

    expect(rows[1].widthPct).toBeGreaterThanOrEqual(1)
    expect(rows[1].offsetPct + rows[1].widthPct).toBeLessThanOrEqual(100)
  })

  it('returns no rows for an empty list or unusable dates', () => {
    expect(buildReleaseTimelineRows([], AS_OF)).toEqual([])
    expect(
      buildReleaseTimelineRows(
        [window({ publishedAt: 'not-a-date', windowEndAt: 'also-not-a-date' })],
        AS_OF
      )
    ).toEqual([])
  })
})

describe('ReleaseTimelineChart', () => {
  it('shows an explicit status when there are no windows', () => {
    render(<ReleaseTimelineChart windows={[]} asOfMs={AS_OF} />)
    expect(screen.getByRole('status')).toHaveTextContent(RELEASE_TIMELINE_EMPTY_MESSAGE)
  })

  it('names every window, marks the active one, and explains the model', () => {
    render(<ReleaseTimelineChart windows={windows()} asOfMs={AS_OF} />)

    const list = screen.getByRole('list', { name: 'Release timeline' })
    expect(list.children).toHaveLength(2)

    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('1.0.0')
    expect(rows[0]).toHaveTextContent('5 days as newest release')
    expect(rows[0]).toHaveTextContent('20.0 installs/day')
    expect(rows[0]).not.toHaveTextContent('Active')

    expect(rows[1]).toHaveTextContent('1.1.0')
    expect(rows[1]).toHaveTextContent('Active')
    expect(rows[1]).toHaveAttribute('data-active', 'true')

    expect(
      screen.getByText(/1\.1\.0 is still active until the latest collected point/)
    ).toBeInTheDocument()
  })
})
