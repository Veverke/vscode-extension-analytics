import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HealthBadge from '../../src/components/cards/HealthBadge';
import PortfolioKpiStrip from '../../src/components/cards/PortfolioKpiStrip';
import TopMovers from '../../src/components/cards/TopMovers';
import type { PortfolioMover, PortfolioSummary } from '../../src/hooks/usePortfolioSummary';
import { momentumGaugeFromSigned } from '../../src/metrics/momentumGauge';

function mover(overrides: Partial<PortfolioMover> & { id: string }): PortfolioMover {
  return {
    displayName: overrides.id,
    currentInstalls: 1_000,
    installsGain30d: 10,
    growth30d: 0.1,
    momentum: 0.2,
    ...overrides,
  };
}

function summary(overrides: Partial<PortfolioSummary> = {}): PortfolioSummary {
  return {
    extensionCount: 2,
    totalInstalls: 1_500,
    totalDownloads: 1_650,
    aggregateMomentum: 0.25,
    aggregateMomentumScore: momentumGaugeFromSigned(0.25).score,
    healthDistribution: [
      { grade: 'excellent', label: 'Excellent', count: 1 },
      { grade: 'healthy', label: 'Healthy', count: 0 },
      { grade: 'stable', label: 'Stable', count: 1 },
      { grade: 'at-risk', label: 'At risk', count: 0 },
      { grade: 'declining', label: 'Declining', count: 0 },
    ],
    fastestGrower: mover({ id: 'alpha', displayName: 'Alpha', growth30d: 0.2 }),
    rising: [mover({ id: 'alpha', displayName: 'Alpha', growth30d: 0.2, installsGain30d: 40 })],
    needsAttention: [],
    kpis: [
      { id: 'tracked', label: 'Tracked extensions', value: '2' },
      { id: 'installs', label: 'Total installs', value: '1,500' },
    ],
    ...overrides,
  };
}

describe('HealthBadge', () => {
  it('shows the score and grade with an accessible name', () => {
    render(<HealthBadge score={72} grade="healthy" />);

    const badge = screen.getByLabelText('health 72 healthy');
    expect(badge).toHaveClass('health-badge--healthy');
    expect(badge).toHaveAttribute('data-tooltip', 'Healthy');
    expect(within(badge).getByText('72')).toBeInTheDocument();
    expect(within(badge).getByText('Healthy')).toBeInTheDocument();
  });

  it('uses the supplied explanation as the tooltip', () => {
    render(<HealthBadge score={30} grade="at-risk" tooltip="At risk because installs are flat." />);
    expect(screen.getByLabelText('health 30 at risk')).toHaveAttribute(
      'data-tooltip',
      'At risk because installs are flat.'
    );
  });

  it('clamps and sanitizes the displayed score', () => {
    const { unmount } = render(<HealthBadge score={150} grade="excellent" />);
    expect(screen.getByLabelText('health 100 excellent')).toBeInTheDocument();
    unmount();

    render(<HealthBadge score={Number.NaN} grade="declining" />);
    expect(screen.getByLabelText('health 0 declining')).toBeInTheDocument();
  });
});

describe('PortfolioKpiStrip', () => {
  it('renders nothing when the portfolio is empty', () => {
    const { container } = render(<PortfolioKpiStrip summary={summary({ extensionCount: 0, kpis: [] })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when there are no KPIs to show', () => {
    const { container } = render(<PortfolioKpiStrip summary={summary({ kpis: [] })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the portfolio KPI list with a distinct accessible name', () => {
    render(<PortfolioKpiStrip summary={summary()} />);

    const list = screen.getByRole('list', { name: 'Portfolio key metrics' });
    expect(within(list).getByText('Tracked extensions')).toBeInTheDocument();
    expect(within(list).getByText('1,500')).toBeInTheDocument();
  });
});

describe('TopMovers', () => {
  function renderMovers(value: PortfolioSummary) {
    return render(
      <MemoryRouter>
        <TopMovers summary={value} />
      </MemoryRouter>
    );
  }

  it('renders nothing when the portfolio is empty', () => {
    const { container } = renderMovers(summary({ extensionCount: 0 }));
    expect(container).toBeEmptyDOMElement();
  });

  it('lists rising extensions with their 30-day growth and links', () => {
    renderMovers(summary());

    const section = screen.getByRole('region', { name: 'Top movers' });
    expect(within(section).getByRole('heading', { name: 'Top movers' })).toBeInTheDocument();
    expect(within(section).getByText('Rising')).toBeInTheDocument();
    expect(within(section).getByText('Alpha')).toBeInTheDocument();
    expect(within(section).getByText('+20.0%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '/extension/alpha/overview'
    );
  });

  it('explains an empty direction instead of leaving a blank column', () => {
    renderMovers(summary());

    expect(screen.getByText('Nothing is losing momentum right now.')).toBeInTheDocument();
  });

  it('lists extensions that need attention with negative growth', () => {
    renderMovers(
      summary({
        needsAttention: [
          mover({ id: 'beta', displayName: 'Beta', growth30d: -0.12, installsGain30d: -30 }),
        ],
      })
    );

    const attention = screen.getByText('Needs attention').closest('.top-movers__column') as HTMLElement;
    expect(within(attention).getByText('Beta')).toBeInTheDocument();
    expect(within(attention).getByText('-12.0%')).toBeInTheDocument();
  });

  it('shows "no 30-day window" when growth cannot be measured', () => {
    renderMovers(summary({ rising: [mover({ id: 'new', displayName: 'New', growth30d: null })] }));

    expect(screen.getByText('no 30-day window')).toBeInTheDocument();
  });

  it('reports an empty rising column when nothing gained installs', () => {
    renderMovers(summary({ rising: [] }));

    expect(screen.getByText('No extension gained installs in the last 30 days.')).toBeInTheDocument();
  });
});
