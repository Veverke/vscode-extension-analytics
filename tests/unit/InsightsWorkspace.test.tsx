import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  ExtensionWorkspaceContext,
  type ExtensionWorkspaceValue,
} from '../../src/contexts/ExtensionWorkspaceContext';
import { buildExtensionWorkspaceValue } from '../../src/utils/extensionWorkspaceValue';
import type { DataPoint, ExtensionEntry, ReleaseEntry } from '../../src/types/schema';
import type { BenchmarkSnapshot } from '../../src/types/schema';
import InsightsWorkspace from '../../src/routes/workspaces/InsightsWorkspace';
import { useBenchmarks } from '../../src/hooks/useBenchmarks';

vi.mock('../../src/hooks/useBenchmarks', () => ({
  useBenchmarks: vi.fn(),
}));

/** No benchmark snapshots by default: the benchmark insight rule is skipped. */
function mockBenchmarks(snapshots: BenchmarkSnapshot[] = []) {
  vi.mocked(useBenchmarks).mockReturnValue({
    index: null,
    entry: null,
    category: snapshots.length > 0 ? 'AI' : '',
    snapshots,
    loading: false,
    error: null,
    missing: snapshots.length === 0,
  });
}

const extension: ExtensionEntry = {
  id: 'test.ext',
  namespace: 'test',
  name: 'ext',
  displayName: 'Test Extension',
  githubRepo: 'test/ext',
  trackedSince: '2026-01-01T00:00:00.000Z',
  categories: ['AI'],
};

const START = Date.parse('2026-01-01T00:00:00.000Z');

/** A steady 130-day series with both channels, ratings and a healthy release cadence. */
function growingSeries(): DataPoint[] {
  return Array.from({ length: 131 }, (_unused, index) => ({
    ts: new Date(START + index * 86_400_000).toISOString(),
    marketplace: {
      installs: 1_000 + index * 10,
      updates: 0,
      averageRating: 4.6,
      ratingCount: 12,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: { downloads: 400 + index * 5, averageRating: null, ratingCount: 0 },
    github: { stars: 50 + index, forks: 2, contributions: 1 },
  }));
}

function releases(): ReleaseEntry[] {
  return [30, 70, 110].map((day) => ({
    version: `1.${day}.0`,
    publishedAt: new Date(START + day * 86_400_000).toISOString(),
    installsAtRelease: 1_000,
    downloadsAtRelease: null,
  }));
}

function value(data: DataPoint[], releaseList: ReleaseEntry[] = []): ExtensionWorkspaceValue {
  return buildExtensionWorkspaceValue({
    extension,
    data,
    releases: releaseList,
    events: [],
    rollups: [],
    releasesLoading: false,
    rollupsLoading: false,
    range: 'all',
  })!;
}

function renderWorkspace(workspaceValue: ExtensionWorkspaceValue) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue}>
        <InsightsWorkspace />
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  );
}

describe('InsightsWorkspace — a classifiable extension', () => {
  beforeEach(() => {
    mockBenchmarks();
  });

  it('explains the stage, the change, the spikes and the data quality', () => {
    renderWorkspace(value(growingSeries(), releases()));

    const kpis = screen.getByRole('list', { name: 'Insight key metrics' });
    expect(within(kpis).getByText('Lifecycle stage')).toBeInTheDocument();
    expect(within(kpis).getByText('Growth')).toBeInTheDocument();
    expect(within(kpis).getByText('Data quality')).toBeInTheDocument();

    const lifecycle = screen.getByRole('region', { name: 'Lifecycle stage' });
    expect(
      within(lifecycle).getByRole('list', { name: 'Lifecycle stages' })
    ).toBeInTheDocument();
    expect(within(lifecycle).getByRole('list', { name: 'Lifecycle evidence' })).toBeInTheDocument();
    expect(within(lifecycle).getByText(/Suggested next step:/)).toBeInTheDocument();

    const waterfall = screen.getByRole('region', { name: 'Acceleration waterfall' });
    expect(
      within(waterfall).getByText(/Contributors \+ residual reconcile to the change\./)
    ).toBeInTheDocument();
    expect(within(waterfall).getByRole('list', { name: 'Waterfall contributors' })).toBeInTheDocument();

    const spikes = screen.getByRole('region', { name: 'Install spike investigation' });
    expect(within(spikes).getByText('No statistical spikes in this range')).toBeInTheDocument();

    const quality = screen.getByRole('region', { name: 'Data quality' });
    expect(within(quality).getByRole('list', { name: 'Data quality checks' })).toBeInTheDocument();
  });

  it('gives every insight an actionable workspace link', () => {
    renderWorkspace(value(growingSeries(), releases()));

    const feed = screen.getByRole('region', { name: 'All insights' });
    const cards = within(feed).getAllByRole('listitem');
    expect(cards.length).toBeGreaterThan(0);

    for (const card of cards) {
      const link = within(card).getByRole('link');
      expect(link).toHaveAttribute('href', expect.stringMatching(/^\/extension\/test\.ext\//));
    }
  });

  it('makes the methodology visible and states that no AI is involved', () => {
    renderWorkspace(value(growingSeries(), releases()));

    expect(screen.getByRole('heading', { name: 'How to read this workspace' })).toBeInTheDocument();
    expect(
      screen.getByText('Nothing here is generated by an AI model.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Spike investigations name possible contributors, never causes.')
    ).toBeInTheDocument();
    expect(screen.getByText('The waterfall always reconciles.')).toBeInTheDocument();
    expect(screen.getByText('Data quality is part of the answer.')).toBeInTheDocument();
  });

  it('links the growth-quality verdict to the workspaces that can explain it', () => {
    renderWorkspace(value(growingSeries(), releases()));

    expect(screen.getByRole('link', { name: 'Open Growth' })).toHaveAttribute(
      'href',
      '/extension/test.ext/growth'
    );
    expect(screen.getByRole('link', { name: 'Open Forecasting' })).toHaveAttribute(
      'href',
      '/extension/test.ext/forecasts'
    );
  });

  it('adds a benchmark finding when the install base is below the category median', () => {
    // Every stored peer has far more installs, so the percentile rule must fire
    // and link to the workspace that explains the comparison.
    mockBenchmarks([
      {
        capturedAt: '2026-11-30T06:00:00.000Z',
        category: 'AI',
        population: 5_000,
        peers: [
          {
            id: 'peer.a',
            displayName: 'Peer A',
            installs: 9_000,
            averageRating: 4.5,
            ratingCount: 20,
            githubStars: 100,
          },
          {
            id: 'peer.b',
            displayName: 'Peer B',
            installs: 8_000,
            averageRating: 4.4,
            ratingCount: 15,
            githubStars: 80,
          },
          {
            id: 'peer.c',
            displayName: 'Peer C',
            installs: 7_000,
            averageRating: 4.3,
            ratingCount: 12,
            githubStars: 60,
          },
        ],
      },
    ]);
    renderWorkspace(value(growingSeries(), releases()));

    const feed = screen.getByRole('region', { name: 'All insights' });
    const finding = within(feed).getByText(/^Install count is below the .+ median$/).closest('li');

    expect(finding).not.toBeNull();
    // The target counts as a peer, so four values are compared.
    expect(
      within(finding as HTMLElement).getByText(/^P\d+ among 4 comparable peers, snapshot 2026-11-30\.$/)
    ).toBeInTheDocument();
    expect(within(finding as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      '/extension/test.ext/benchmarks'
    );
  });

  it('links a missing-channel finding even when the data-quality rule fires', () => {
    // No Open VSX and no GitHub channel: the data-quality insight must still be
    // actionable, and it must not break the feed.
    const series = growingSeries().map((point) => ({
      ...point,
      openVsx: null,
      github: null,
    }));
    renderWorkspace(value(series));

    const feed = screen.getByRole('region', { name: 'All insights' });
    const missing = within(feed).getByText('Some channels have no data').closest('li');

    expect(missing).not.toBeNull();
    expect(within(missing as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      '/extension/test.ext/overview'
    );
  });
});

describe('InsightsWorkspace — not enough history', () => {
  beforeEach(() => {
    mockBenchmarks();
  });

  it('names no stage and says what each analysis needs', () => {
    const shortSeries = growingSeries().slice(0, 3);
    renderWorkspace(value(shortSeries));

    const lifecycle = screen.getByRole('region', { name: 'Lifecycle stage' });
    expect(within(lifecycle).getByText('Unknown')).toBeInTheDocument();
    expect(within(lifecycle).getByText(/At least 30 days of history are required/)).toBeInTheDocument();

    expect(
      within(screen.getByRole('region', { name: 'Acceleration waterfall' })).getByText(
        'Not enough history for the waterfall'
      )
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Install spike investigation' })).getByText(
        'Not enough history for spike investigation'
      )
    ).toBeInTheDocument();

    const quality = screen.getByRole('region', { name: 'Data quality' });
    expect(within(quality).getByText(/scores are preliminary/)).toBeInTheDocument();
    expect(within(quality).getByText('Missing channels: Releases.')).toBeInTheDocument();
  });

  it('still shows a feed, with an actionable link on every finding', () => {
    const shortSeries = growingSeries().slice(0, 3);
    renderWorkspace(value(shortSeries));

    const feed = screen.getByRole('region', { name: 'All insights' });
    const cards = within(feed).getAllByRole('listitem');
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(within(card).getByRole('link')).toBeInTheDocument();
    }
  });

  it('names the missing rating instead of leaving the score unexplained', () => {
    const shortSeries = growingSeries()
      .slice(0, 3)
      .map((point) => ({
        ...point,
        marketplace: { ...point.marketplace, averageRating: undefined, ratingCount: 0 },
      }));
    renderWorkspace(value(shortSeries));

    const quality = screen.getByRole('region', { name: 'Data quality' });
    expect(within(quality).getByText('Rating data')).toBeInTheDocument();
    expect(within(quality).getByText(/neutral fallback/)).toBeInTheDocument();
  });
});
