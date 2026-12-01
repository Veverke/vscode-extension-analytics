import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ExtensionSwitcher from '../../src/components/layout/ExtensionSwitcher';
import type { ExtensionEntry } from '../../src/types/schema';

function extension(id: string, displayName: string): ExtensionEntry {
  const [namespace, ...rest] = id.split('.');
  return {
    id,
    namespace,
    name: rest.join('.'),
    displayName,
    githubRepo: `${namespace}/${rest.join('.')}`,
    trackedSince: '2026-05-01T00:00:00.000Z',
  };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderSwitcher(options: {
  current: string;
  tracked: ExtensionEntry[];
  url?: string;
  currentName?: string;
  onNavigate?: () => void;
}) {
  return render(
    <MemoryRouter initialEntries={[options.url ?? '/extension/a.one/growth?range=30d']}>
      <ExtensionSwitcher
        currentExtensionId={options.current}
        currentExtensionName={options.currentName}
        trackedExtensions={options.tracked}
        activeWorkspacePath="growth"
        search="?range=30d"
        onNavigate={options.onNavigate}
      />
      <LocationProbe />
    </MemoryRouter>
  );
}

describe('ExtensionSwitcher', () => {
  const tracked = [extension('a.one', 'Alpha'), extension('b.two', 'Beta')];

  it('lists tracked extensions and the derived count', () => {
    renderSwitcher({ current: 'a.one', tracked });
    expect(screen.getByText('Your tracked extensions (2)')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Beta' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Currently viewing/ })).not.toBeInTheDocument();
  });

  it('switches extension while keeping the workspace and range', () => {
    renderSwitcher({ current: 'a.one', tracked });
    fireEvent.change(screen.getByLabelText('Switch extension'), { target: { value: 'b.two' } });

    expect(screen.getByTestId('location')).toHaveTextContent('/extension/b.two/growth?range=30d');
  });

  it('does nothing when the same extension is chosen', () => {
    renderSwitcher({ current: 'a.one', tracked });
    fireEvent.change(screen.getByLabelText('Switch extension'), { target: { value: 'a.one' } });
    expect(screen.getByTestId('location')).toHaveTextContent('/extension/a.one/growth?range=30d');
  });

  it('pins an untracked extension as Currently viewing', () => {
    renderSwitcher({ current: 'outside.ext', tracked, currentName: 'Outside Extension' });

    const pinned = screen.getByRole('option', { name: /Outside Extension — Currently viewing/ });
    expect(pinned).toBeInTheDocument();
    expect(screen.getByLabelText('Switch extension')).toHaveValue('outside.ext');
    expect(screen.getByText('Your tracked extensions (2)')).toBeInTheDocument();
  });

  it('falls back to the id when no display name is available', () => {
    renderSwitcher({ current: 'outside.ext', tracked });
    expect(
      screen.getByRole('option', { name: /outside\.ext — Currently viewing/ })
    ).toBeInTheDocument();
  });

  it('calls onNavigate after switching', () => {
    const onNavigate = vi.fn();
    renderSwitcher({ current: 'a.one', tracked, onNavigate });
    fireEvent.change(screen.getByLabelText('Switch extension'), { target: { value: 'b.two' } });
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
