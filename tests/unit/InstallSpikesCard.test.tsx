import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import InstallSpikesCard, {
  formatSpikeDay,
} from '../../src/components/cards/InstallSpikesCard'
import type { InstallSpike, InstallSpikeAnalysis } from '../../src/metrics/spikes'

function spike(overrides: Partial<InstallSpike> = {}): InstallSpike {
  return {
    date: '2026-02-05',
    dayOfWeek: 4,
    installs: 120,
    baseline: 11,
    standardDeviation: 1,
    zScore: 109,
    nearbyReleases: [{ version: '2.0.0', publishedAt: '2026-02-04T00:00:00.000Z' }],
    nearbyEvents: [{ ts: '2026-02-06T00:00:00.000Z', label: 'Launch tweet', type: 'social' }],
    starDelta: 4,
    ...overrides,
  }
}

function analysis(overrides: Partial<InstallSpikeAnalysis> = {}): InstallSpikeAnalysis {
  return {
    spikes: [],
    insufficientHistory: false,
    analyzedDays: 60,
    historyDays: 60,
    ...overrides,
  }
}

function renderCard(props: Parameters<typeof InstallSpikesCard>[0]) {
  return render(
    <MemoryRouter>
      <InstallSpikesCard {...props} />
    </MemoryRouter>
  )
}

describe('InstallSpikesCard', () => {
  it('distinguishes insufficient history from "no spikes"', () => {
    const { rerender } = renderCard({
      analysis: analysis({ insufficientHistory: true, analyzedDays: 5, historyDays: 4 }),
    })
    expect(screen.getByText('Not enough history for spike detection')).toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <InstallSpikesCard analysis={analysis()} />
      </MemoryRouter>
    )
    expect(screen.getByText('No statistical spikes in this range')).toBeInTheDocument()
  })

  it('renders the top spikes with their evidence', () => {
    renderCard({
      analysis: analysis({ spikes: [spike(), spike({ date: '2026-01-01', installs: 50 })] }),
      limit: 1,
      insightsHref: '/extension/test.ext/insights?range=90d',
    })

    expect(screen.getByText(/Showing the top 1 of 2 spikes/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Install spikes' })
    expect(list.children).toHaveLength(1)

    expect(screen.getByText('Feb 5, 2026')).toBeInTheDocument()
    expect(screen.getByText('+120 installs')).toBeInTheDocument()
    expect(
      screen.getByText('z-score 109.0 · baseline 11/day · +4 stars')
    ).toBeInTheDocument()
    expect(screen.getByText('Release 2.0.0')).toBeInTheDocument()
    expect(screen.getByText('Launch tweet')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Investigate in Insights' })).toHaveAttribute(
      'href',
      '/extension/test.ext/insights?range=90d'
    )
  })

  it('omits signals, stars, and the link when they are unavailable', () => {
    renderCard({
      analysis: analysis({
        spikes: [spike({ nearbyReleases: [], nearbyEvents: [], starDelta: null })],
      }),
    })

    expect(screen.getByText(/Showing the top 1 of 1 spike/)).toBeInTheDocument()
    expect(screen.queryByText('Release 2.0.0')).not.toBeInTheDocument()
    expect(screen.queryByText(/stars/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Investigate in Insights' })
    ).not.toBeInTheDocument()
  })

  it('formats spike days defensively', () => {
    expect(formatSpikeDay('2026-02-05')).toBe('Feb 5, 2026')
    expect(formatSpikeDay('not-a-date')).toBe('not-a-date')
  })
})
