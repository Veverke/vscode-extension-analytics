import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkspaceShell from '../../src/components/ui/WorkspaceShell';
import SectionCard from '../../src/components/ui/SectionCard';
import KpiStrip from '../../src/components/ui/KpiStrip';

describe('WorkspaceShell', () => {
  it('renders its children inside the workspace body', () => {
    render(
      <WorkspaceShell className="extra">
        <p>workspace content</p>
      </WorkspaceShell>
    );
    expect(screen.getByText('workspace content')).toBeInTheDocument();
    expect(screen.getByText('workspace content').closest('.workspace')).toHaveClass(
      'workspace',
      'extra'
    );
    expect(document.querySelector('.workspace__body')).toContainElement(
      screen.getByText('workspace content')
    );
  });
});

describe('SectionCard', () => {
  it('renders an accessible section with title, description, and actions', () => {
    render(
      <SectionCard
        title="Install history"
        description="Marketplace and Open VSX."
        actions={<button type="button">Export</button>}
      >
        <p>body</p>
      </SectionCard>
    );

    expect(screen.getByRole('region', { name: 'Install history' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install history' })).toBeInTheDocument();
    expect(screen.getByText('Marketplace and Open VSX.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });

  it('omits optional slots when they are not provided', () => {
    const { container } = render(
      <SectionCard title="Only title">
        <p>body</p>
      </SectionCard>
    );
    expect(container.querySelector('.section-card__description')).toBeNull();
    expect(container.querySelector('.section-card__actions')).toBeNull();
  });
});

describe('KpiStrip', () => {
  const kpis = [
    { id: 'installs', label: 'Installs', value: '1,000', tooltip: 'Latest count' },
    { id: 'growth', label: 'Growth', value: '+12', delta: 'vs prior 30d', deltaTone: 'positive' as const },
    { id: 'rating', label: 'Rating', value: '4.5', delta: '-0.1', deltaTone: 'negative' as const },
    { id: 'data', label: 'Data', value: '2h', delta: 'stale', deltaTone: 'neutral' as const },
  ];

  it('renders every KPI with its tone class', () => {
    const { container } = render(<KpiStrip kpis={kpis} />);
    expect(screen.getByRole('list', { name: 'Key metrics' })).toBeInTheDocument();
    expect(container.querySelectorAll('.kpi-card')).toHaveLength(4);
    expect(container.querySelector('.kpi-card__delta--positive')).toHaveTextContent(
      'vs prior 30d'
    );
    expect(container.querySelector('.kpi-card__delta--negative')).toHaveTextContent('-0.1');
    expect(container.querySelector('.kpi-card__delta--neutral')).toHaveTextContent('stale');
    expect(container.querySelector('[data-kpi-id="installs"]')).toHaveAttribute(
      'data-tooltip',
      'Latest count'
    );
  });

  it('uses a neutral tone when no deltaTone is supplied', () => {
    const { container } = render(
      <KpiStrip kpis={[{ id: 'x', label: 'X', value: '1', delta: 'same' }]} />
    );
    expect(container.querySelector('.kpi-card__delta--neutral')).toBeInTheDocument();
  });

  it('renders an empty state when there are no KPIs', () => {
    render(<KpiStrip kpis={[]} />);
    expect(screen.getByText('No key metrics yet')).toBeInTheDocument();
  });
});

describe('CollapsibleSection', () => {
  it('starts closed and toggles through the summary', async () => {
    const { default: CollapsibleSection } = await import(
      '../../src/components/ui/CollapsibleSection'
    );
    const { container } = render(
      <CollapsibleSection title="All metrics">
        <p>hidden body</p>
      </CollapsibleSection>
    );
    const details = container.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);

    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(details.open).toBe(true);
  });

  it('supports defaultOpen and a custom class', async () => {
    const { default: CollapsibleSection } = await import(
      '../../src/components/ui/CollapsibleSection'
    );
    const { container } = render(
      <CollapsibleSection title="Open" defaultOpen className="sidebar__section">
        <p>body</p>
      </CollapsibleSection>
    );
    const details = container.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(true);
    expect(details).toHaveClass('collapsible', 'sidebar__section');
  });
});

describe('EmptyState', () => {
  it('renders icon, title, description, and actions', async () => {
    const { default: EmptyState } = await import('../../src/components/ui/EmptyState');
    render(
      <EmptyState icon="🔍" title="Nothing here" description="Try again later.">
        <button type="button">Retry</button>
      </EmptyState>
    );
    expect(screen.getByText('🔍')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Try again later.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('renders with only a title', async () => {
    const { default: EmptyState } = await import('../../src/components/ui/EmptyState');
    const { container } = render(<EmptyState title="Only a title" />);
    expect(container.querySelector('.empty-state__icon')).toBeNull();
    expect(container.querySelector('.empty-state__description')).toBeNull();
    expect(container.querySelector('.empty-state__actions')).toBeNull();
  });
});

describe('ChartFrame', () => {
  it('renders a titled chart region', async () => {
    const { default: ChartFrame } = await import('../../src/components/ui/ChartFrame');
    render(
      <ChartFrame title="Installs" description="Daily installs" actions={<span>legend</span>}>
        <svg role="img" aria-label="chart" />
      </ChartFrame>
    );
    expect(screen.getByRole('region', { name: 'Installs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Installs' })).toBeInTheDocument();
    expect(screen.getByText('Daily installs')).toBeInTheDocument();
    expect(screen.getByText('legend')).toBeInTheDocument();
  });

  it('allows an explicit accessible name', async () => {
    const { default: ChartFrame } = await import('../../src/components/ui/ChartFrame');
    render(
      <ChartFrame title="Gallery" ariaLabel="Rating trend">
        <p>chart</p>
      </ChartFrame>
    );
    expect(screen.getByRole('region', { name: 'Rating trend' })).toBeInTheDocument();
  });
});

