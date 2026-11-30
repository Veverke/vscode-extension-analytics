import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import ReleaseDrilldown from '../../src/components/cards/ReleaseDrilldown'
import { computeReleaseDrilldowns } from '../../src/metrics/releaseDrilldown'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import type { EventAnnotation, ReleaseEntry } from '../../src/types/schema'
import { makeSeries } from './helpers/series'

const data = makeSeries({
  count: 41,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

const AS_OF = Date.parse(data[data.length - 1].ts)

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 200 },
  { version: '1.1.0', publishedAt: '2026-01-21T00:00:00.000Z', installsAtRelease: 300 },
]

const events: EventAnnotation[] = [
  {
    ts: '2026-01-12T00:00:00.000Z',
    label: 'Blog post',
    type: 'blog',
    url: 'https://example.com/post',
  },
  { ts: '2026-01-05T00:00:00.000Z', label: 'Teaser tweet', type: 'social' },
]

function drilldowns() {
  return computeReleaseDrilldowns({
    releases,
    impacts: computeReleaseImpact(releases, 500, null, AS_OF),
    data,
    events,
    githubRepo: 'Veverke/chatwizard',
    asOfMs: AS_OF,
  })
}

describe('ReleaseDrilldown', () => {
  it('shows an empty state without releases', () => {
    render(<ReleaseDrilldown drilldowns={[]} />)
    expect(screen.getByText('No release drill-down available yet')).toBeInTheDocument()
  })

  it('defaults to the newest release and reports its horizons', () => {
    render(<ReleaseDrilldown drilldowns={drilldowns()} />)

    const select = screen.getByLabelText('Release')
    expect(select).toHaveValue('1.1.0')

    const group = screen.getByRole('group', { name: 'Drill-down for 1.1.0' })
    const horizons = within(group).getByRole('list', {
      name: 'Installs gained after 1.1.0',
    })
    expect(horizons.children).toHaveLength(3)
    expect(horizons.children[0]).toHaveTextContent('7 days')
    expect(horizons.children[0]).toHaveTextContent('+70 installs')
    expect(horizons.children[2]).toHaveTextContent('Not enough follow-up data')
    expect(group).toHaveTextContent('No events were recorded around this release.')
  })

  it('switches releases and shows nearby events with their offsets', () => {
    render(<ReleaseDrilldown drilldowns={drilldowns()} />)

    fireEvent.change(screen.getByLabelText('Release'), { target: { value: '1.0.0' } })

    const group = screen.getByRole('group', { name: 'Drill-down for 1.0.0' })
    expect(within(group).getByRole('list', { name: 'Nearby events' }).children).toHaveLength(2)
    expect(group).toHaveTextContent('-6 d')
    expect(group).toHaveTextContent('+1 d')
    expect(within(group).getByRole('link', { name: 'Blog post' })).toHaveAttribute(
      'href',
      'https://example.com/post'
    )
    expect(within(group).getByText('Teaser tweet')).toBeInTheDocument()

    const horizons = within(group).getByRole('list', {
      name: 'Installs gained after 1.0.0',
    })
    expect(horizons.children[2]).toHaveTextContent('+300 installs')
  })

  it('links to the GitHub compare view', () => {
    render(<ReleaseDrilldown drilldowns={drilldowns()} />)

    expect(screen.getByRole('link', { name: 'View diff on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/Veverke/chatwizard/compare/v1.0.0...v1.1.0'
    )
  })

  it('states when no baseline could be resolved', () => {
    const single: ReleaseEntry = {
      version: '1.0.0',
      publishedAt: '2026-01-11T00:00:00.000Z',
      installsAtRelease: 0,
    }
    const entries = computeReleaseDrilldowns({
      releases: [single],
      impacts: computeReleaseImpact([single], 0, null, AS_OF),
      data: [],
      asOfMs: AS_OF,
    })
    render(<ReleaseDrilldown drilldowns={entries} />)

    const group = screen.getByRole('group', { name: 'Drill-down for 1.0.0' })
    expect(group).toHaveTextContent('Not available')
    expect(group).toHaveTextContent('Not enough follow-up data')
    expect(
      within(group).queryByRole('link', { name: 'View diff on GitHub' })
    ).not.toBeInTheDocument()
  })
})
