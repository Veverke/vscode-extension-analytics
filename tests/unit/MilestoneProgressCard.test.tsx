import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MilestoneProgressCard from '../../src/components/cards/MilestoneProgressCard';
import type { Milestone } from '../../src/types/analytics';

const milestones: Milestone[] = [
  { target: 100, reached: true, crossedAt: '2026-01-02T00:00:00.000Z', daysFromStart: 1, progressPct: 100 },
  { target: 500, reached: true, crossedAt: '2026-01-10T00:00:00.000Z', daysFromStart: 9, progressPct: 100 },
  { target: 1_000, reached: true, crossedAt: '2026-02-01T00:00:00.000Z', daysFromStart: 31, progressPct: 100 },
  { target: 5_000, reached: false, progressPct: 16.84 },
  { target: 10_000, reached: false, progressPct: 8.42 },
];

describe('MilestoneProgressCard', () => {
  it('renders nothing when no milestones are configured', () => {
    const { container } = render(<MilestoneProgressCard milestones={[]} currentInstalls={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows progress toward the next unreached target', () => {
    render(<MilestoneProgressCard milestones={milestones} currentInstalls={842} />);

    expect(screen.getByRole('region', { name: 'Milestone progress' })).toBeInTheDocument();
    expect(screen.getByText('842 / 5,000')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 reached')).toBeInTheDocument();
    expect(screen.getByText('4,158 installs to go')).toBeInTheDocument();

    const bar = screen.getByRole('progressbar', { name: 'Progress to 5,000 installs' });
    expect(bar).toHaveAttribute('aria-valuenow', '17');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('reports completion once every target is reached', () => {
    const allReached = milestones.map((milestone) => ({ ...milestone, reached: true }));
    render(<MilestoneProgressCard milestones={allReached} currentInstalls={12_000} />);

    expect(
      screen.getByText('Every tracked milestone reached — next target above 10,000.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('clamps out-of-range progress and never shows a negative remainder', () => {
    const overshoot: Milestone[] = [{ target: 1_000, reached: false, progressPct: 140 }];
    render(<MilestoneProgressCard milestones={overshoot} currentInstalls={1_400} />);

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText('0 installs to go')).toBeInTheDocument();
  });

  it('accepts an extra class name', () => {
    render(
      <MilestoneProgressCard milestones={milestones} currentInstalls={842} className="extra" />
    );
    expect(screen.getByRole('region', { name: 'Milestone progress' })).toHaveClass('extra');
  });
});
