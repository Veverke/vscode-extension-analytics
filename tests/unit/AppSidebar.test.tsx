import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AppSidebar from '../../src/components/layout/AppSidebar';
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

const single = [extension('a.b', 'Alpha')];
const many = [extension('b.two', 'Beta'), extension('a.one', 'Alpha')];

function renderSidebar(options: {
  tracked?: ExtensionEntry[];
  username?: string | null;
  url?: string;
  open?: boolean;
  onNavigate?: () => void;
}) {
  return render(
    <MemoryRouter initialEntries={[options.url ?? '/overview']}>
      <AppSidebar
        trackedExtensions={options.tracked ?? []}
        username={options.username ?? null}
        open={options.open ?? false}
        onNavigate={options.onNavigate ?? (() => undefined)}
      />
    </MemoryRouter>
  );
}

describe('AppSidebar — portfolio routes', () => {
  it('keeps a usable sidebar with zero tracked extensions', () => {
    renderSidebar({ tracked: [] });

    expect(screen.getByRole('navigation', { name: 'Extension navigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/overview');
    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/Your tracked extensions/)).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Workspace navigation' })).not.toBeInTheDocument();
  });

  it('links Discover to the current user when one is set', () => {
    renderSidebar({ tracked: [], username: 'octocat' });
    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute(
      'href',
      '/discover/octocat'
    );
  });

  it('renders the derived count and sorted extension links for N extensions', () => {
    renderSidebar({ tracked: many, url: '/overview?range=30d' });

    expect(screen.getByText('Your tracked extensions (2)')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Alpha|Beta/ });
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Alpha', 'Beta']);
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '/extension/a.one/overview?range=30d'
    );
  });

  it('renders a one-item list and count for a single extension', () => {
    renderSidebar({ tracked: single });
    expect(screen.getByText('Your tracked extensions (1)')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Alpha' })).toHaveLength(1);
  });

  it('hides a broken icon and calls onNavigate when a link is used', () => {
    const onNavigate = vi.fn();
    renderSidebar({ tracked: single, onNavigate });

    const img = document.querySelector('.sidebar__link-icon img') as HTMLImageElement;
    fireEvent.error(img);
    expect(img.style.display).toBe('none');

    screen.getByRole('link', { name: 'Alpha' }).click();
    expect(onNavigate).toHaveBeenCalled();
  });

  it('applies the open class for the mobile drawer', () => {
    renderSidebar({ tracked: single, open: true });
    expect(screen.getByRole('navigation', { name: 'Extension navigation' })).toHaveClass(
      'sidebar--open'
    );
  });
});

describe('AppSidebar — extension workspace routes', () => {
  it('renders switcher, workspace nav, active state, and all-extensions list', () => {
    renderSidebar({ tracked: many, url: '/extension/a.one/growth?range=30d' });

    expect(screen.getByRole('link', { name: '← Back to portfolio' })).toHaveAttribute(
      'href',
      '/overview?range=30d'
    );
    expect(screen.getByLabelText('Switch extension')).toHaveValue('a.one');
    expect(screen.getByText('All extensions (2)')).toBeInTheDocument();

    const workspaceNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(workspaceNav.querySelectorAll('a')).toHaveLength(7);

    const growthLink = screen.getByRole('link', { name: /Growth/ });
    expect(growthLink).toHaveAttribute('href', '/extension/a.one/growth?range=30d');
    expect(growthLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Overview/ })).not.toHaveAttribute('aria-current');
  });

  it('pins an extension outside the tracked list as Currently viewing', () => {
    renderSidebar({
      tracked: single,
      url: '/extension/outside.ext/overview',
    });

    expect(screen.getByRole('option', { name: /outside\.ext — Currently viewing/ })).toBeInTheDocument();
    expect(screen.getByText('Your tracked extensions (1)')).toBeInTheDocument();
    expect(screen.getByLabelText('Switch extension')).toHaveValue('outside.ext');
  });

  it('hides the all-extensions list when nothing is tracked', () => {
    renderSidebar({ tracked: [], url: '/extension/outside.ext/releases' });
    expect(screen.queryByText(/All extensions/)).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Workspace navigation' })).toBeInTheDocument();
  });
});
