import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import App from '../../src/App';
import {
  EMPTY_REGISTRY,
  filterRegistryForUser,
  useRegistry,
} from '../../src/contexts/RegistryContext';
import type { ExtensionEntry } from '../../src/types/schema';

const registry: ExtensionEntry[] = [
  {
    id: 'one.ext',
    namespace: 'one',
    name: 'ext',
    displayName: 'One',
    githubRepo: 'one/ext',
    trackedSince: '2026-05-01T00:00:00.000Z',
    requestedBy: 'alice',
  },
  {
    id: 'two.ext',
    namespace: 'two',
    name: 'ext',
    displayName: 'Two',
    githubRepo: 'two/ext',
    trackedSince: '2026-05-01T00:00:00.000Z',
    requestedBy: '  BOB  ',
  },
  {
    id: 'legacy.ext',
    namespace: 'legacy',
    name: 'ext',
    displayName: 'Legacy',
    githubRepo: 'legacy/ext',
    trackedSince: '2026-05-01T00:00:00.000Z',
  },
];

function Probe({ name }: { name: string }) {
  const value = useRegistry();
  return (
    <div>
      {`${name} scoped:${value.scoped.length} all:${value.all.length} loading:${value.loading}`}
    </div>
  );
}

function renderApp() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <App />,
        children: [{ index: true, element: <Probe name="probe" /> }],
      },
      {
        path: '/two',
        element: <App />,
        children: [{ index: true, element: <Probe name="second" /> }],
      },
    ],
    { initialEntries: ['/'] }
  );
  return render(<RouterProvider router={router} />);
}

describe('filterRegistryForUser', () => {
  it('returns the whole registry when there is no session user', () => {
    expect(filterRegistryForUser(registry)).toHaveLength(3);
    expect(filterRegistryForUser(registry, null)).toHaveLength(3);
    expect(filterRegistryForUser(registry, '   ')).toHaveLength(3);
  });

  it('matches requestedBy case-insensitively and ignores surrounding spaces', () => {
    expect(filterRegistryForUser(registry, 'ALICE').map((entry) => entry.id)).toEqual([
      'one.ext',
    ]);
    expect(filterRegistryForUser(registry, 'bob').map((entry) => entry.id)).toEqual([
      'two.ext',
    ]);
  });

  it('returns nothing for a user who requested no extension', () => {
    expect(filterRegistryForUser(registry, 'carol')).toEqual([]);
  });

  it('returns a copy so a caller cannot mutate the cached registry', () => {
    const result = filterRegistryForUser(registry);
    result.pop();
    expect(registry).toHaveLength(3);
  });
});

describe('useRegistry', () => {
  it('falls back to an empty registry outside the provider', () => {
    render(<Probe name="standalone" />);
    expect(screen.getByText('standalone scoped:0 all:0 loading:false')).toBeInTheDocument();
    expect(EMPTY_REGISTRY.all).toEqual([]);
  });
});

describe('App registry context (P9-02)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('publishes scoped and all lists from a single registry request', async () => {
    localStorage.setItem('vscode-ext-analytics-username', 'alice');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(registry),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderApp();

    await waitFor(() =>
      expect(screen.getByText('probe scoped:1 all:3 loading:false')).toBeInTheDocument()
    );

    // One request for the registry: the workspace layout and the portfolio read
    // the same context instead of loading `data/extensions.json` again.
    const registryRequests = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes('extensions.json')
    );
    expect(registryRequests).toHaveLength(1);
  });

  it('keeps "all" unfiltered when a user scope is applied', async () => {
    localStorage.setItem('vscode-ext-analytics-username', 'carol');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(registry),
      })
    );

    renderApp();

    // Carol requested nothing: the portfolio is empty but a deep link to any
    // tracked extension still resolves through `all`.
    await waitFor(() =>
      expect(screen.getByText('probe scoped:0 all:3 loading:false')).toBeInTheDocument()
    );
  });
});
