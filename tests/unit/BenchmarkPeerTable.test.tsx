import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import BenchmarkPeerTable from '../../src/components/cards/BenchmarkPeerTable'
import type { BenchmarkPeerRow } from '../../src/metrics/benchmarks'

const rows: BenchmarkPeerRow[] = [
  {
    id: 'peer.b',
    displayName: 'Peer B',
    installs: 200,
    averageRating: null,
    ratingCount: 0,
    githubStars: null,
    growth: null,
    isTarget: false,
  },
  {
    id: 'target',
    displayName: 'Test Extension',
    installs: 100,
    averageRating: 4.5,
    ratingCount: 1,
    githubStars: 8,
    growth: 0.5,
    isTarget: true,
  },
  {
    id: 'peer.a',
    displayName: 'Peer A',
    installs: 50,
    averageRating: 4,
    ratingCount: 12,
    githubStars: 3,
    growth: -0.1,
    isTarget: false,
  },
]

function bodyRows() {
  const table = screen.getByRole('table', { name: 'Category peers' })
  return within(table).getAllByRole('row').slice(1)
}

describe('BenchmarkPeerTable', () => {
  it('sorts by installs descending by default and toggles direction', () => {
    render(<BenchmarkPeerTable rows={rows} population={5942} />)

    expect(screen.getByText(/3 stored peers/)).toHaveTextContent(
      'out of 5,942 in the category'
    )
    expect(bodyRows().map((row) => row.getAttribute('data-target'))).toEqual([
      null,
      'true',
      null,
    ])
    expect(bodyRows()[1]).toHaveTextContent('Test Extension')
    expect(bodyRows()[1]).toHaveTextContent('(you)')
    expect(bodyRows()[0]).toHaveTextContent('collecting')
    expect(within(bodyRows()[0]).getAllByText('—').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: /Installs/ }))
    expect(bodyRows()[0]).toHaveTextContent('Peer A')
    expect(bodyRows()[2]).toHaveTextContent('Peer B')
  })

  it('sorts growth with unknown values last in both directions', () => {
    render(<BenchmarkPeerTable rows={rows} />)

    fireEvent.click(screen.getByRole('button', { name: /Growth/ }))
    expect(bodyRows()[0]).toHaveTextContent('Test Extension')
    expect(bodyRows()[1]).toHaveTextContent('Peer A')
    expect(bodyRows()[2]).toHaveTextContent('Peer B')

    fireEvent.click(screen.getByRole('button', { name: /Growth/ }))
    expect(bodyRows()[0]).toHaveTextContent('Peer A')
    expect(bodyRows()[1]).toHaveTextContent('Test Extension')
    expect(bodyRows()[2]).toHaveTextContent('Peer B')
  })

  it('links every peer to the Marketplace and shows target growth', () => {
    render(<BenchmarkPeerTable rows={rows} />)

    const link = screen.getByRole('link', { name: 'Test Extension' })
    expect(link).toHaveAttribute(
      'href',
      'https://marketplace.visualstudio.com/items?itemName=target'
    )
    expect(screen.getByText('+50.0%')).toBeInTheDocument()
    expect(screen.getByText('-10.0%')).toBeInTheDocument()
  })

  it('renders an empty state', () => {
    render(<BenchmarkPeerTable rows={[]} />)
    expect(
      screen.getByText('No peers are stored for this category yet.')
    ).toBeInTheDocument()
  })
})

