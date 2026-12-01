import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DataQualityCard from '../../src/components/cards/DataQualityCard';
import type { DataQualityCheck, DataQualityReport } from '../../src/metrics/dataQuality';

function check(overrides: Partial<DataQualityCheck> & Pick<DataQualityCheck, 'id'>): DataQualityCheck {
  return {
    label: overrides.id,
    status: 'ok',
    detail: `${overrides.id} detail`,
    workspace: 'overview',
    ...overrides,
  };
}

function report(overrides: Partial<DataQualityReport> = {}): DataQualityReport {
  return {
    checks: [
      check({ id: 'staleness', label: 'Data freshness', detail: 'The latest sample is 3 h old.' }),
      check({ id: 'gaps', label: 'Collector cadence', status: 'warning', detail: '1 gap longer than 24 h.', workspace: 'growth' }),
      check({ id: 'github', label: 'GitHub channel', status: 'warning', detail: 'No GitHub data.', workspace: 'github' }),
    ],
    score: 80,
    level: 'good',
    missingChannels: ['GitHub'],
    stale: false,
    largestGapHours: 48,
    gapCount: 1,
    dataPoints: 33,
    spanDays: 32,
    referenceAt: '2026-02-02T00:00:00.000Z',
    ...overrides,
  };
}

function renderCard(props: Parameters<typeof DataQualityCard>[0]) {
  return render(
    <MemoryRouter>
      <DataQualityCard {...props} />
    </MemoryRouter>
  );
}

describe('DataQualityCard', () => {
  it('summarizes the score, level and coverage', () => {
    const { container } = renderCard({ report: report(), extensionId: 'test.ext' });

    expect(container.firstElementChild).toHaveAttribute('data-level', 'good');
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('/100')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
    expect(screen.getByText('33 samples · 32 days · latest 2026-02-02')).toBeInTheDocument();
  });

  it('renders every check with its status', () => {
    renderCard({ report: report(), extensionId: 'test.ext' });

    const list = screen.getByRole('list', { name: 'Data quality checks' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.getAttribute('data-status'))).toEqual(['ok', 'warning', 'warning']);
    expect(within(items[0]).getByText('OK')).toBeInTheDocument();
    expect(within(items[1]).getByText('Warning')).toBeInTheDocument();
    expect(within(items[1]).getByText('1 gap longer than 24 h.')).toBeInTheDocument();
  });

  it('links only the checks that need action, keeping the range', () => {
    renderCard({
      report: report(),
      extensionId: 'test.ext',
      search: '?range=30d',
    });

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Open growth');
    expect(links[0]).toHaveAttribute('href', '/extension/test.ext/growth?range=30d');
    expect(links[1]).toHaveTextContent('Open github');
    expect(links[1]).toHaveAttribute('href', '/extension/test.ext/github?range=30d');
  });

  it('names the missing channels', () => {
    const { rerender } = renderCard({ report: report(), extensionId: 'test.ext' });
    expect(screen.getByText('Missing channels: GitHub.')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <DataQualityCard report={report({ missingChannels: [] })} extensionId="test.ext" />
      </MemoryRouter>
    );
    expect(screen.queryByText(/Missing channels:/)).not.toBeInTheDocument();
  });

  it('omits the reference date when none is known', () => {
    renderCard({ report: report({ referenceAt: '', spanDays: 0, dataPoints: 0 }), extensionId: 'x' });

    expect(screen.getByText('0 samples · 0 days')).toBeInTheDocument();
  });

  it('applies a custom class', () => {
    const { container } = renderCard({
      report: report(),
      extensionId: 'test.ext',
      className: 'custom',
    });

    expect(container.firstElementChild).toHaveClass('data-quality', 'custom');
  });
});
