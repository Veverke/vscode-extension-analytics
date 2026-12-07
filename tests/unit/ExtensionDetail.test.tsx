import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { appRoutes } from '../../src/routes/appRoutes';
import type { DataPoint, ExtensionEntry } from '../../src/types/schema';

const mocks = vi.hoisted(() => ({
  useExtensions: vi.fn(),
  useExtensionData: vi.fn(),
  useReleaseData: vi.fn(),
  useEvents: vi.fn(),
  useMonthlyRollups: vi.fn(),
}));

vi.mock('../../src/hooks/useExtensions', () => ({ useExtensions: mocks.useExtensions }));
vi.mock('../../src/hooks/useExtensionData', () => ({
  useExtensionData: mocks.useExtensionData,
}));
vi.mock('../../src/hooks/useReleaseData', () => ({
  useReleaseData: mocks.useReleaseData,
}));
vi.mock('../../src/hooks/useEvents', () => ({ useEvents: mocks.useEvents }));
vi.mock('../../src/hooks/useMonthlyRollups', () => ({
  useMonthlyRollups: mocks.useMonthlyRollups,
}));
vi.mock('../../src/components/charts/RatingChart', () => ({
  default: () => <div>RatingChart</div>,
}));
vi.mock('../../src/components/cards/MetricsPanel', () => ({
  default: () => <div>MetricsPanel</div>,
}));
vi.mock('../../src/components/cards/StatsCards', () => ({
  default: () => <div>StatsCards</div>,
}));

const extension: ExtensionEntry = {
  id: 'test.ext',
  namespace: 'test',
  name: 'ext',
  displayName: 'Test Extension',
  githubRepo: 'test/ext',
  trackedSince: '2026-05-01T00:00:00.000Z',
};

const dataPoint: DataPoint = {
  ts: '2026-06-02T00:00:00.000Z',
  marketplace: {
    installs: 500,
    updates: 1,
    averageRating: 4.5,
    ratingCount: 3,
    trendingWeekly: 0,
    trendingMonthly: 0,
  },
  openVsx: null,
  github: null,
};

function renderRoute(url: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Legacy /extension/:id route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) })
    );
    mocks.useExtensions.mockReturnValue({
      extensions: [extension],
      all: [extension],
      loading: false,
      error: null,
    });
    mocks.useExtensionData.mockReturnValue({ data: [dataPoint], loading: false, error: null });
    mocks.useReleaseData.mockReturnValue({ releases: [], loading: false, error: null });
    mocks.useEvents.mockReturnValue({ events: [], loading: false, error: null });
    mocks.useMonthlyRollups.mockReturnValue({ rollups: [], loading: false, error: null });
  });

  it('redirects to the overview workspace', async () => {
    const router = renderRoute('/extension/test.ext');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/extension/test.ext/overview');
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Test Extension' })
    ).toBeInTheDocument();
  });

  it('keeps the range query string through the redirect', async () => {
    const router = renderRoute('/extension/test.ext?range=30d');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/extension/test.ext/overview');
    });
    expect(router.state.location.search).toBe('?range=30d');
    expect(await screen.findByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('renders the overview workspace content at the redirect target', async () => {
    renderRoute('/extension/test.ext/overview');
    // The workspace is lazy-loaded (P9-01), so the chunk has to resolve first.
    expect(
      await screen.findByText('StatsCards', undefined, { timeout: 15000 })
    ).toBeInTheDocument();
    expect(screen.getByText('MetricsPanel')).toBeInTheDocument();
    expect(screen.getByText('RatingChart')).toBeInTheDocument();
  });

  it('shows "Extension not found" for an unknown extension', async () => {
    mocks.useExtensions.mockReturnValue({ extensions: [], all: [], loading: false, error: null });
    renderRoute('/extension/unknown.ext/overview');
    expect(await screen.findByText('Extension not found')).toBeInTheDocument();
  });

  it('renders the not-found page for an unknown route inside the shell', async () => {
    renderRoute('/definitely-not-a-route');
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Extension navigation' })).toBeInTheDocument();
  });
});
