import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import AccelerationWaterfallChart from '../../src/components/charts/AccelerationWaterfallChart';
import type { AccelerationWaterfall, WaterfallContributor } from '../../src/metrics/waterfall';

const LABELS: Record<WaterfallContributor['key'], string> = {
  marketplace: 'Marketplace installs',
  openVsx: 'Open VSX downloads',
  release: 'Release windows',
  github: 'Star-driven installs',
  residual: 'Unexplained variance',
};

function contributor(
  overrides: Partial<WaterfallContributor> & Pick<WaterfallContributor, 'key'>
): WaterfallContributor {
  const kind =
    overrides.key === 'residual'
      ? 'residual'
      : overrides.key === 'release' || overrides.key === 'github'
        ? 'estimate'
        : 'measured';
  return {
    label: LABELS[overrides.key],
    value: 0,
    kind,
    description: `${overrides.key} description`,
    ...overrides,
  };
}

function waterfall(overrides: Partial<AccelerationWaterfall> = {}): AccelerationWaterfall {
  return {
    available: true,
    reason: null,
    windowDays: 30,
    asOf: '2026-03-01T00:00:00.000Z',
    start: 300,
    end: 600,
    delta: 300,
    contributors: [
      contributor({ key: 'marketplace', value: 300 }),
      contributor({ key: 'openVsx', value: 0 }),
      contributor({ key: 'release', value: 100 }),
      contributor({ key: 'github', value: -50 }),
      contributor({ key: 'residual', value: -50 }),
    ],
    residual: -50,
    residualShare: 1 / 6,
    unexplainedVariance: false,
    missingEstimates: [],
    reconciles: true,
    ...overrides,
  };
}

function rows() {
  return within(screen.getByRole('list', { name: 'Waterfall contributors' })).getAllByRole(
    'listitem'
  );
}

describe('AccelerationWaterfallChart', () => {
  it('explains why the waterfall is unavailable', () => {
    render(
      <AccelerationWaterfallChart
        waterfall={waterfall({
          available: false,
          reason: 'No install history has been collected yet.',
        })}
      />
    );

    expect(screen.getByText('Not enough history for the waterfall')).toBeInTheDocument();
    expect(screen.getByText('No install history has been collected yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Waterfall contributors' })).not.toBeInTheDocument();
  });

  it('falls back to the documented window requirement when no reason is given', () => {
    render(
      <AccelerationWaterfallChart waterfall={waterfall({ available: false, reason: null })} />
    );

    expect(
      screen.getByText(/Comparing two 30-day windows needs 60 days of history\./)
    ).toBeInTheDocument();
  });

  it('prints the change and every contributor bar', () => {
    const { container } = render(<AccelerationWaterfallChart waterfall={waterfall()} />);

    expect(screen.getByText('300 → 600')).toBeInTheDocument();
    expect(screen.getByText('+300 in the last 30 days vs the 30 before')).toBeInTheDocument();

    const items = rows();
    expect(items).toHaveLength(5);
    expect(items.map((item) => item.getAttribute('data-contributor'))).toEqual([
      'marketplace',
      'openVsx',
      'release',
      'github',
      'residual',
    ]);
    expect(items.map((item) => item.getAttribute('data-kind'))).toEqual([
      'measured',
      'measured',
      'estimate',
      'estimate',
      'residual',
    ]);
    expect(within(items[0]).getByText('Marketplace installs')).toBeInTheDocument();
    expect(within(items[0]).getByText('measured')).toBeInTheDocument();
    expect(within(items[2]).getByText('estimate')).toBeInTheDocument();
    expect(within(items[4]).getByText('residual')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('data-unexplained', 'false');
  });

  it('signs each bar and scales it against the largest contributor', () => {
    render(<AccelerationWaterfallChart waterfall={waterfall()} />);

    const items = rows();
    const values = items.map((item) => item.querySelector('.waterfall__value')?.textContent);
    expect(values).toEqual(['+300', '0', '+100', '−50', '−50']);

    const widths = items.map((item) => item.querySelector('.waterfall__bar')?.getAttribute('style'));
    expect(widths[0]).toContain('width: 100%');
    expect(widths[1]).toContain('width: 0%');
    expect(widths[3]).toContain('width: 16.666');
    expect(items[3].querySelector('.waterfall__bar--negative')).not.toBeNull();
    expect(items[0].querySelector('.waterfall__bar--positive')).not.toBeNull();
  });

  it('states that the bars reconcile to the change', () => {
    render(<AccelerationWaterfallChart waterfall={waterfall()} />);

    const line = screen.getByText(/Contributors \+ residual reconcile to the change\./);
    expect(line).toHaveTextContent('Unexplained share: 17%.');
  });

  it('says so when the bars do not reconcile', () => {
    render(<AccelerationWaterfallChart waterfall={waterfall({ reconciles: false })} />);

    expect(
      screen.getByText(/Contributors and residual do not reconcile to the change\./)
    ).toBeInTheDocument();
  });

  it('shows the unexplained-variance note only when the residual dominates', () => {
    const { rerender } = render(<AccelerationWaterfallChart waterfall={waterfall()} />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();

    rerender(
      <AccelerationWaterfallChart
        waterfall={waterfall({ residualShare: 0.8, unexplainedVariance: true })}
      />
    );

    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('Unexplained variance:');
    expect(note).toHaveTextContent('80% of the change');
    expect(note).toHaveTextContent('above the 50% threshold');
    expect(note.parentElement).toHaveAttribute('data-unexplained', 'true');
  });

  it('names the estimates it could not compute instead of drawing a silent zero', () => {
    const { rerender } = render(<AccelerationWaterfallChart waterfall={waterfall()} />);
    expect(screen.queryByText(/Not estimated:/)).not.toBeInTheDocument();

    rerender(
      <AccelerationWaterfallChart
        waterfall={waterfall({ missingEstimates: ['release', 'github'] })}
      />
    );

    expect(screen.getByText(/Not estimated: release, github/)).toHaveTextContent(
      'the bar stays at zero instead of being invented'
    );
  });
});
