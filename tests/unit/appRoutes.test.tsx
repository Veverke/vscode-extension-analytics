import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { appRoutes } from '../../src/routes/appRoutes';
import { WORKSPACES } from '../../src/routes/workspaces';

function flatten(routes: RouteObject[]): RouteObject[] {
  return routes.flatMap((route) => [route, ...flatten(route.children ?? [])]);
}

describe('appRoutes (P9-01)', () => {
  const all = flatten(appRoutes);

  it('registers one route per workspace under the extension shell', () => {
    const extensionShell = all.find((route) => route.path === 'extension/:extensionId');
    expect(extensionShell).toBeDefined();

    const childPaths = (extensionShell?.children ?? []).map((route) => route.path);
    for (const workspace of WORKSPACES) {
      expect(childPaths).toContain(workspace.path);
    }
  });

  it('keeps the legacy index redirect and the not-found route', () => {
    const extensionShell = all.find((route) => route.path === 'extension/:extensionId');
    // The index child is the `/extension/:id` → `/overview` redirect.
    expect((extensionShell?.children ?? [])[0]).toMatchObject({ index: true });
    expect(all.some((route) => route.path === '*')).toBe(true);
  });

  it('lazy-loads a workspace instead of importing it eagerly', async () => {
    // A lazy route renders its Suspense fallback first and the workspace after
    // the chunk resolves; that ordering is what proves the split exists.
    const overviewRoute = flatten(
      all.find((route) => route.path === 'extension/:extensionId')?.children ?? []
    ).find((route) => route.path === 'overview');

    const router = createMemoryRouter(
      [{ path: '/extension/:extensionId/overview', element: overviewRoute?.element }],
      { initialEntries: ['/extension/anything/overview'] }
    );
    render(<RouterProvider router={router} />);

    expect(await screen.findByText(/Loading overview/i, undefined, { timeout: 5000 })).toBeInTheDocument();
  });
});
