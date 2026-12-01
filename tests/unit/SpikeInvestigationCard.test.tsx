import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import SpikeInvestigationCard from '../../src/components/cards/SpikeInvestigationCard';
import type {
  SpikeInvestigation,
  SpikeInvestigationResult,
} from '../../src/metrics/spikeInvestigation';
import type { InstallSpike } from '../../src/metrics/spikes';

function spike(overrides: Partial<InstallSpike> = {}): InstallSpike {
  return {
    date: '2026-02-10',
    dayOfWeek: 2,
    installs: 300,
    baseline: 12,
    standardDeviation: 2,
    zScore: 144,
    nearbyReleases: [],
    nearbyEvents: [],
    starDelta: null,
    ...overrides,
  };
}

function investigation(overrides: Partial<SpikeInvestigation> = {}): SpikeInvestigation {
  return {
    spike: spike(),
    causes: [
      {
        kind: 'release',
        label: 'Release 1.4.0',
        detail: 'Published Feb 9, 2026, 1 day before the spike.',
        daysBefore: 1,
        occurredAt: '2026-02-09T00:00:00.000Z',
        strength: 0.86,
      },
    ],
    searches: [
      { kind: 'release', label: 'Releases published within 7 days before', found: 1, detail: '1 release found.' },
      { kind: 'event', label: 'Events annotated within 7 days before', found: 0, detail: 'None found.' },
      { kind: 'star-burst', label: 'Weekly star-gain z-score ≥ 1.5 in the same week', found: 0, detail: 'No comparable weekly star history (needs 3 weeks).' },
      { kind: 'release-window', label: 'An active release window covering the spike day', found: 1, detail: 'Release 1.4.0 was the newest version.' },
    ],
    confidence: 'medium',
    verdict: 'Possible contributor: Release 1.4.0.',
    ...overrides,
  };
}

function result(overrides: Partial<SpikeInvestigationResult> = {}): SpikeInvestigationResult {
  return {
    investigations: [investigation()],
    insufficientHistory: false,
    analyzedSpikes: 1,
    analyzedDays: 60,
    historyDays: 60,
    windowDays: 7,
    ...overrides,
  };
}

describe('SpikeInvestigationCard', () => {
  it('distinguishes insufficient history from "no spikes"', () => {
    const { rerender } = render(
      <SpikeInvestigationCard
        result={result({ investigations: [], insufficientHistory: true, historyDays: 12 })}
      />
    );
    expect(screen.getByText('Not enough history for spike investigation')).toBeInTheDocument();
    expect(screen.getByText(/collected series covers 12 days/)).toBeInTheDocument();

    rerender(<SpikeInvestigationCard result={result({ investigations: [], analyzedSpikes: 0 })} />);
    expect(screen.getByText('No statistical spikes in this range')).toBeInTheDocument();
    expect(screen.getByText(/across 60 analyzed days/)).toBeInTheDocument();
  });

  it('summarizes how many spikes were investigated', () => {
    render(<SpikeInvestigationCard result={result()} />);

    expect(screen.getByText(/Investigating the top 1 of 1 spike across 60 analyzed days/)).toBeInTheDocument();
  });

  it('renders the spike, its cause and every searched signal', () => {
    render(<SpikeInvestigationCard result={result()} />);

    expect(screen.getByText('Feb 10, 2026')).toBeInTheDocument();
    expect(screen.getByText('+300 installs')).toBeInTheDocument();
    expect(screen.getByText('z-score 144.0')).toBeInTheDocument();
    expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    expect(screen.getByText('Possible contributor: Release 1.4.0.')).toBeInTheDocument();

    const causes = screen.getByRole('list', { name: 'Possible contributors for 2026-02-10' });
    const cause = within(causes).getAllByRole('listitem')[0];
    expect(within(cause).getByText('Possible contributor')).toBeInTheDocument();
    expect(within(cause).getByText('Release 1.4.0')).toBeInTheDocument();

    const searches = screen.getByRole('list', { name: 'Signals searched for 2026-02-10' });
    const items = within(searches).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items.map((item) => item.textContent)).toEqual([
      'Releases published within 7 days before1 release found.',
      'Events annotated within 7 days beforeNone found.',
      'Weekly star-gain z-score ≥ 1.5 in the same weekNo comparable weekly star history (needs 3 weeks).',
      'An active release window covering the spike dayRelease 1.4.0 was the newest version.',
    ]);
    expect(items[1]).toHaveClass('spike-investigation__search--none');
    expect(items[0]).toHaveClass('spike-investigation__search--found');
  });

  it('never says a spike was caused by something', () => {
    render(<SpikeInvestigationCard result={result()} />);

    expect(document.body.textContent?.toLowerCase()).not.toContain('caused by');
    expect(screen.getByText(/never claims a cause/)).toBeInTheDocument();
  });

  it('renders a spike with no candidate without an empty causes list', () => {
    render(
      <SpikeInvestigationCard
        result={result({
          investigations: [
            investigation({
              causes: [],
              confidence: 'low',
              verdict: 'No possible contributor was found in the searched window.',
            }),
          ],
        })}
      />
    );

    expect(screen.getByText('Low confidence')).toBeInTheDocument();
    expect(
      screen.getByText('No possible contributor was found in the searched window.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Possible contributors for 2026-02-10' })).toBeNull();
  });
});
