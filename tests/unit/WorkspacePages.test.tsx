import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import {
  ExtensionWorkspaceContext,
  useExtensionWorkspace,
} from '../../src/contexts/ExtensionWorkspaceContext';
import { buildExtensionWorkspaceValue } from '../../src/utils/extensionWorkspaceValue';
import * as download from '../../src/utils/download';
import type { DataPoint, ExtensionEntry } from '../../src/types/schema';

vi.mock('../../src/components/charts/InstallsChart', () => ({
  default: () => <div>InstallsChart</div>,
}));
vi.mock('../../src/components/charts/VelocityChart', () => ({
  default: () => <div>VelocityChart</div>,
}));
vi.mock('../../src/components/charts/MonthlyInstallsChart', () => ({
  default: () => <div>MonthlyInstallsChart</div>,
}));
vi.mock('../../src/components/charts/InstallCohortHeatmap', () => ({
  default: () => <div>InstallCohortHeatmap</div>,
}));
vi.mock('../../src/components/charts/GrowthFunnelChart', () => ({
  default: () => <div>GrowthFunnelChart</div>,
}));
vi.mock('../../src/components/charts/MilestoneVelocityChart', () => ({
  default: () => <div>MilestoneVelocityChart</div>,
}));
vi.mock('../../src/components/cards/InstallSpikesCard', () => ({
  default: () => <div>InstallSpikesCard</div>,
}));
vi.mock('../../src/components/charts/RatingChart', () => ({
  default: () => <div>RatingChart</div>,
}));
vi.mock('../../src/components/charts/GitHubChart', () => ({
  default: () => <div>GitHubChart</div>,
}));
vi.mock('../../src/components/cards/MonthlyTableCard', () => ({
  default: () => <div>MonthlyTableCard</div>,
}));
vi.mock('../../src/components/cards/MetricsPanel', () => ({
  default: () => <div>MetricsPanel</div>,
}));
vi.mock('../../src/components/cards/StatsCards', () => ({
  default: () => <div>StatsCards</div>,
}));
vi.mock('../../src/components/cards/ReleaseImpactPanel', () => ({
  default: () => <div>ReleaseImpactPanel</div>,
}));
vi.mock('../../src/components/charts/ReleaseRankingChart', () => ({
  default: () => <div>ReleaseRankingChart</div>,
}));
vi.mock('../../src/components/charts/ReleaseTimelineChart', () => ({
  default: () => <div>ReleaseTimelineChart</div>,
}));
vi.mock('../../src/components/charts/ReleaseFrequencyChart', () => ({
  default: () => <div>ReleaseFrequencyChart</div>,
}));
vi.mock('../../src/components/charts/ReleaseAdoptionCurves', () => ({
  default: () => <div>ReleaseAdoptionCurves</div>,
}));
vi.mock('../../src/components/cards/ReleaseDrilldown', () => ({
  default: () => <div>ReleaseDrilldown</div>,
}));
vi.mock('../../src/components/cards/CompetitorList', () => ({
  default: () => <div>CompetitorList</div>,
}));
vi.mock('../../src/utils/download', () => ({
  exportMonthlyCsv: vi.fn(),
  exportMonthlyJson: vi.fn(),
}));

import OverviewWorkspace from '../../src/routes/workspaces/OverviewWorkspace';
import GrowthWorkspace from '../../src/routes/workspaces/GrowthWorkspace';
import ReleasesWorkspace from '../../src/routes/workspaces/ReleasesWorkspace';
import GithubWorkspace from '../../src/routes/workspaces/GithubWorkspace';
import BenchmarksWorkspace from '../../src/routes/workspaces/BenchmarksWorkspace';
import ForecastingWorkspace from '../../src/routes/workspaces/ForecastingWorkspace';
import InsightsWorkspace from '../../src/routes/workspaces/InsightsWorkspace';

const extension: ExtensionEntry = {
  id: 'test.ext',
  namespace: 'test',
  name: 'ext',
  displayName: 'Test Extension',
  githubRepo: 'test/ext',
  trackedSince: '2026-05-01T00:00:00.000Z',
};

function point(ts: string, installs: number): DataPoint {
  return {
    ts,
    marketplace: {
      installs,
      updates: 0,
      averageRating: 4.5,
      ratingCount: 10,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: { downloads: installs / 2, averageRating: null, ratingCount: 0 },
    github: { stars: 10, forks: 2, contributions: 1 },
  };
}

const data = [point('2026-06-01T00:00:00.000Z', 100), point('2026-06-02T00:00:00.000Z', 200)];

const value = buildExtensionWorkspaceValue({
  extension,
  data,
  releases: [],
  events: [],
  rollups: [],
  releasesLoading: false,
  rollupsLoading: false,
  range: 'all',
})!;

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={value}>{page}</ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  );
}
/** Renders a page with a custom workspace value (e.g. a longer series). */
function renderPageWith(page: ReactNode, workspaceValue: typeof value) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue}>
        {page}
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>
  );
}

/** Ten daily samples with both channels: enough for projections to run. */
function longSeries(): DataPoint[] {
  const startMs = Date.parse('2026-06-01T00:00:00.000Z');
  return Array.from({ length: 10 }, (_unused, index) =>
    point(new Date(startMs + index * 24 * 60 * 60 * 1000).toISOString(), 100 + index * 10)
  );
}



describe('OverviewWorkspace', () => {
  it('answers "how is my extension doing today?" from Overview alone', () => {
    renderPage(<OverviewWorkspace />);
    expect(screen.getByRole('list', { name: 'Key metrics' })).toBeInTheDocument();
    expect(screen.getByText('Marketplace installs')).toBeInTheDocument();

    // L1: health score with components and confidence, momentum gauge, milestone.
    expect(screen.getByRole('region', { name: 'Health score' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Health score components' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Momentum \d+ out of 100/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Milestone progress' })).toBeInTheDocument();

    // L2: trend, rating context, and ranked insights.
    expect(screen.getByText('InstallsChart')).toBeInTheDocument();
    expect(screen.getByText('RatingChart')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Insights' })).toBeInTheDocument();

    // L3: every legacy metric is still present.
    expect(screen.getByText('MetricsPanel')).toBeInTheDocument();
    expect(screen.getByText('StatsCards')).toBeInTheDocument();
  });

  it('states explicitly that a short history is preliminary', () => {
    renderPage(<OverviewWorkspace />);
    expect(screen.getByRole('status')).toHaveTextContent('Preliminary — more history needed');
  });
});

describe('GrowthWorkspace', () => {
  beforeEach(() => {
    vi.mocked(download.exportMonthlyCsv).mockClear();
    vi.mocked(download.exportMonthlyJson).mockClear();
  });

  it('renders the L1/L2 analyses and the monthly detail with exports', () => {
    renderPage(<GrowthWorkspace />);

    // L1: growth KPIs, primary install chart, momentum, milestone progress.
    expect(screen.getByRole('list', { name: 'Growth key metrics' })).toBeInTheDocument();
    expect(screen.getByText('InstallsChart')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Momentum \d+ out of 100/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Milestone progress' })).toBeInTheDocument();

    // L2: cohort heatmap, funnel, milestone velocity, spikes, velocity.
    expect(screen.getByText('InstallCohortHeatmap')).toBeInTheDocument();
    expect(screen.getByText('GrowthFunnelChart')).toBeInTheDocument();
    expect(screen.getByText('MilestoneVelocityChart')).toBeInTheDocument();
    expect(screen.getByText('InstallSpikesCard')).toBeInTheDocument();
    expect(screen.getByText('VelocityChart')).toBeInTheDocument();

    // L3: monthly statistics stay available with their exports.
    expect(screen.getByText('Monthly detail')).toBeInTheDocument();
    expect(screen.getByText('MonthlyInstallsChart')).toBeInTheDocument();
    expect(screen.getByText('MonthlyTableCard')).toBeInTheDocument();
    expect(screen.getByLabelText('Projection horizon (months):')).toHaveValue(1);

    screen.getByRole('button', { name: 'Export Report (CSV)' }).click();
    screen.getByRole('button', { name: 'Export Raw Data (JSON)' }).click();
    expect(download.exportMonthlyCsv).toHaveBeenCalledTimes(1);
    expect(download.exportMonthlyJson).toHaveBeenCalledTimes(1);
  });
});

  it('clamps and resets the projection horizon', () => {
    renderPage(<GrowthWorkspace />);
    const input = screen.getByLabelText('Projection horizon (months):');

    fireEvent.change(input, { target: { value: '3' } });
    expect(input).toHaveValue(3);

    fireEvent.change(input, { target: { value: '0' } });
    expect(input).toHaveValue(1);

    fireEvent.change(input, { target: { value: '100' } });
    expect(input).toHaveValue(24);

    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(input).toHaveValue(1);
  });
  it('computes Marketplace and Open VSX projections for a long series', () => {
    const workspaceValue = buildExtensionWorkspaceValue({
      extension,
      data: longSeries(),
      releases: [],
      events: [],
      rollups: [],
      releasesLoading: false,
      rollupsLoading: false,
      range: 'all',
    })!;

    renderPageWith(<GrowthWorkspace />, workspaceValue);
    expect(screen.getByText('InstallsChart')).toBeInTheDocument();
    expect(screen.getByText('InstallCohortHeatmap')).toBeInTheDocument();
  });



describe('Releases / GitHub / Benchmarks workspaces', () => {
  it('renders the releases workspace with every analysis and the legacy table', () => {
    renderPage(<ReleasesWorkspace />);

    expect(screen.getByRole('region', { name: 'Release impact ranking' })).toBeInTheDocument();
    expect(screen.getByText('ReleaseRankingChart')).toBeInTheDocument();
    expect(screen.getByText('ReleaseTimelineChart')).toBeInTheDocument();
    expect(screen.getByText('ReleaseFrequencyChart')).toBeInTheDocument();
    expect(screen.getByText('ReleaseAdoptionCurves')).toBeInTheDocument();
    expect(screen.getByText('ReleaseDrilldown')).toBeInTheDocument();
    expect(screen.getByText('ReleaseImpactPanel')).toBeInTheDocument();
    expect(screen.getByText('Methodology')).toBeInTheDocument();
  });

  it('renders the GitHub chart', () => {
    renderPage(<GithubWorkspace />);
    expect(screen.getByText('GitHubChart')).toBeInTheDocument();
  });

  it('renders the competitor list', () => {
    renderPage(<BenchmarksWorkspace />);
    expect(screen.getByText('CompetitorList')).toBeInTheDocument();
  });
});

describe('Placeholder workspaces', () => {
  it('renders the forecasting placeholder', () => {
    renderPage(<ForecastingWorkspace />);
    expect(screen.getByText('Forecasting arrives in Phase 5')).toBeInTheDocument();
  });

  it('renders the insights placeholder', () => {
    renderPage(<InsightsWorkspace />);
    expect(screen.getByText('Insights arrive in Phase 8')).toBeInTheDocument();
  });
});

describe('useExtensionWorkspace', () => {
  it('throws outside the workspace layout', () => {
    function Consumer() {
      useExtensionWorkspace();
      return null;
    }
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Consumer />)).toThrow(
      'useExtensionWorkspace must be used inside ExtensionWorkspaceLayout'
    );
    consoleError.mockRestore();
  });
});
