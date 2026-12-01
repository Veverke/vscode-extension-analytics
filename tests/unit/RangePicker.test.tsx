import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import RangePicker from '../../src/components/layout/RangePicker';
import WorkspaceHeader from '../../src/components/layout/WorkspaceHeader';
import { useRangeParam } from '../../src/hooks/useRangeParam';
import { getWorkspaceByPath } from '../../src/routes/workspaces';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function Harness() {
  const { range, setRange } = useRangeParam();
  return (
    <>
      <RangePicker value={range} onChange={setRange} />
      <LocationProbe />
    </>
  );
}

function renderHarness(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="*" element={<Harness />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('useRangeParam + RangePicker', () => {
  it('defaults to 90 days and marks it active', () => {
    renderHarness('/extension/test.ext/overview');
    expect(screen.getByRole('group', { name: 'Time range' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 90 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('reads a valid range from the URL', () => {
    renderHarness('/extension/test.ext/overview?range=30d');
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('falls back to the default for an invalid range value', () => {
    renderHarness('/extension/test.ext/overview?range=999d');
    expect(screen.getByRole('button', { name: 'Last 90 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('writes the selected range to the URL', async () => {
    renderHarness('/extension/test.ext/overview');
    fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }));

    await waitFor(() => {
      expect(screen.getByTestId('search').textContent).toBe('?range=7d');
    });
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('removes the parameter when the default range is selected', async () => {
    renderHarness('/extension/test.ext/overview?range=30d');
    fireEvent.click(screen.getByRole('button', { name: 'Last 90 days' }));

    await waitFor(() => {
      expect(screen.getByTestId('search').textContent).toBe('');
    });
    expect(screen.getByRole('button', { name: 'Last 90 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});

describe('WorkspaceHeader', () => {
  const workspace = getWorkspaceByPath('growth')!;

  it('shows the workspace goal and the range picker', () => {
    render(
      <MemoryRouter initialEntries={['/extension/test.ext/growth?range=180d']}>
        <Routes>
          <Route path="*" element={<WorkspaceHeader workspace={workspace} />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Growth/ })).toBeInTheDocument();
    expect(screen.getByText('How fast am I growing?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 180 days' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});
