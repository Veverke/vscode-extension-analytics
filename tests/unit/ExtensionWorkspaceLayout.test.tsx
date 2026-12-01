import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import type { DataPoint, ExtensionEntry } from '../../src/types/schema';
import {
  RegistryContext,
  type RegistryValue,
} from '../../src/contexts/RegistryContext';

const mocks = vi.hoisted(() => ({
  useExtensionData: vi.fn(),
  useReleaseData: vi.fn(),
  useEvents: vi.fn(),
  useMonthlyRollups: vi.fn(),
}));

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

import ExtensionWorkspaceLayout from '../../src/routes/extension/ExtensionWorkspaceLayout';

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

/** Registry published by `App`; each test overrides it before rendering. */
let registryValue: RegistryValue = {
  scoped: [],
  all: [],
  loading: false,
  error: null,
};

function renderLayout(url = '/extension/test.ext/overview') {
  const router = createMemoryRouter(
    [
      {
        path: '/extension/:extensionId',
        element: <ExtensionWorkspaceLayout />,
        children: [
          { path: 'overview', element: <div>overview child</div> },
          { path: 'growth', element: <div>growth child</div> },
          { path: '*', element: <div>fallback child</div> },
        ],
      },
    ],
    { initialEntries: [url] }
  );
  return {
    router,
    ...render(
      <RegistryContext.Provider value={registryValue}>
        <RouterProvider router={router} />
      </RegistryContext.Provider>
    ),
  };
}

describe('ExtensionWorkspaceLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registryValue = {
      scoped: [extension],
      all: [extension],
      loading: false,
      error: null,
    };
    mocks.useExtensionData.mockReturnValue({ data: [dataPoint], loading: false, error: null });
    mocks.useReleaseData.mockReturnValue({ releases: [], loading: false, error: null });
    mocks.useEvents.mockReturnValue({ events: [], loading: false, error: null });
    mocks.useMonthlyRollups.mockReturnValue({ rollups: [], loading: false, error: null });
  });

  it('shows the loading skeleton while the registry loads', () => {
    registryValue = { scoped: [], all: [], loading: true, error: null };
    renderLayout();
    expect(screen.getByRole('status', { name: 'Loading extension data' })).toBeInTheDocument();
  });

  it('shows the loading skeleton while the data loads', () => {
    mocks.useExtensionData.mockReturnValue({ data: [], loading: true, error: null });
    renderLayout();
    expect(screen.getByRole('status', { name: 'Loading extension data' })).toBeInTheDocument();
  });

  it('shows the registry error', () => {
    registryValue = {
      scoped: [],
      all: [],
      loading: false,
      error: 'Failed to load registry',
    };
    renderLayout();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load registry');
  });

  it('shows "Extension not found" for an unknown id', () => {
    renderLayout('/extension/unknown.ext/overview');
    expect(screen.getByText('Extension not found')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the data error', () => {
    mocks.useExtensionData.mockReturnValue({
      data: [],
      loading: false,
      error: 'HTTP 500',
    });
    renderLayout();
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 500');
  });

  it('shows the no-data message when the series is empty', () => {
    mocks.useExtensionData.mockReturnValue({ data: [], loading: false, error: null });
    renderLayout();
    expect(
      screen.getByText("No data yet — the collector hasn't run yet.")
    ).toBeInTheDocument();
  });

  it('renders the shared header, workspace header, and the active workspace', () => {
    renderLayout('/extension/test.ext/growth?range=30d');

    expect(screen.getByRole('heading', { level: 1, name: 'Test Extension' })).toBeInTheDocument();
    expect(screen.getByText('test.ext')).toBeInTheDocument();
    expect(screen.getByText('VS Marketplace').closest('a')).toHaveAttribute(
      'href',
      'https://marketplace.visualstudio.com/items?itemName=test.ext'
    );
    expect(screen.getByRole('heading', { name: /Growth/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByText('growth child')).toBeInTheDocument();
  });

  it('falls back to the not-found state outside the extension route', () => {
    const router = createMemoryRouter(
      [{ path: '/', element: <ExtensionWorkspaceLayout /> }],
      { initialEntries: ['/'] }
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText('Extension not found')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument();
  });


  it('hides the workspace header for an unknown workspace path', () => {
    renderLayout('/extension/test.ext/unknown');
    expect(screen.getByText('fallback child')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument();
  });

  it('falls back to the puzzle icon when the extension icon fails', () => {
    renderLayout();
    const img = screen.getByAltText('Test Extension icon');
    const iconContainer = img.parentElement!;
    fireEvent.error(img);
    expect(img.style.display).toBe('none');
    expect(iconContainer).toHaveTextContent('🧩');
  });
});
