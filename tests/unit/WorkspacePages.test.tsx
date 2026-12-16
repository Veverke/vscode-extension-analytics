import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
vi.mock('../../src/hooks/useBenchmarks', () => ({
  useBenchmarks: () => ({
    index: null,
    entry: null,
    category: 'AI',
    snapshots: [],
    loading: false,
    error: null,
    missing: true,
  }),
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
    expect(
      screen.getByRole('region', { name: 'Best and worst periods' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: 'Best and worst periods across all collections' })
    ).toBeInTheDocument();
    expect(screen.getByText('GrowthFunnelChart')).toBeInTheDocument();
    expect(screen.getByText('MilestoneVelocityChart')).toBeInTheDocument();
    expect(screen.getByText('InstallSpikesCard')).toBeInTheDocument();
    expect(screen.getByText('VelocityChart')).toBeInTheDocument();

    // L3: monthly statistics stay available with their exports.
    expect(screen.getByText('Monthly detail')).toBeInTheDocument();
    expect(screen.getByText('MonthlyInstallsChart')).toBeInTheDocument();
    expect(screen.getByText('MonthlyTableCard')).toBeInTheDocument();

    // Projection controls moved to the Forecasting workspace in Phase 5.
    expect(screen.queryByLabelText('Projection horizon (months):')).not.toBeInTheDocument();

    screen.getByRole('button', { name: 'Export Report (CSV)' }).click();
    screen.getByRole('button', { name: 'Export Raw Data (JSON)' }).click();
    expect(download.exportMonthlyCsv).toHaveBeenCalledTimes(1);
    expect(download.exportMonthlyJson).toHaveBeenCalledTimes(1);
  });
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

describe('InsightsWorkspace', () => {
  it('renders the lifecycle stage, waterfall, spike investigations and data quality', () => {
    renderPage(<InsightsWorkspace />);

    expect(screen.getByRole('list', { name: 'Insight key metrics' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Lifecycle stage' })).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Acceleration waterfall' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Install spike investigation' })
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Data quality' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'All insights' })).toBeInTheDocument();
    expect(screen.getByText('Methodology')).toBeInTheDocument();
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
