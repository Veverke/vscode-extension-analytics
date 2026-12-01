import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import LifecycleTimeline from '../../src/components/charts/LifecycleTimeline';
import type { LifecycleClassification } from '../../src/metrics/lifecycle';

function classification(
  overrides: Partial<LifecycleClassification> = {}
): LifecycleClassification {
  return {
    stage: 'growth',
    label: 'Growth',
    confidence: 'high',
    evidence: ['History covers 120 days across 121 collected samples.'],
    signals: [],
    recommendedAction: 'Keep the release cadence steady.',
    stageIndex: 1,
    historyDays: 120,
    dataPoints: 121,
    insufficientHistory: false,
    explanation: 'Growth because 3 supporting signals agree with its rule.',
    ...overrides,
  };
}

function stages() {
  return within(screen.getByRole('list', { name: 'Lifecycle stages' })).getAllByRole('listitem');
}

describe('LifecycleTimeline', () => {
  it('renders every stage in order and marks the current one', () => {
    render(<LifecycleTimeline lifecycle={classification()} />);

    const items = stages();
    expect(items.map((item) => item.getAttribute('data-stage'))).toEqual([
      'discovery',
      'growth',
      'expansion',
      'maturity',
      'decline',
    ]);
    expect(within(items[1]).getByText('Current stage')).toBeInTheDocument();
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[1]).toHaveAttribute('data-active', 'true');
    expect(items[0]).toHaveAttribute('data-passed', 'true');
    expect(items[2]).toHaveAttribute('data-passed', 'false');
    expect(items.filter((item) => item.getAttribute('aria-current') === 'step')).toHaveLength(1);
  });

  it('marks no stage when the lifecycle is unknown', () => {
    render(
      <LifecycleTimeline
        lifecycle={classification({
          stage: 'unknown',
          label: 'Unknown',
          stageIndex: -1,
          confidence: 'low',
          explanation: 'No stage is named because the signals disagree.',
        })}
      />
    );

    const items = stages();
    expect(items.every((item) => item.getAttribute('aria-current') === null)).toBe(true);
    expect(items.every((item) => item.getAttribute('data-passed') === 'false')).toBe(true);
    expect(screen.queryByText('Current stage')).not.toBeInTheDocument();
    expect(screen.getByText('No stage is named because the signals disagree.')).toBeInTheDocument();
  });

  it('shows the stage, its confidence and every evidence bullet', () => {
    const evidence = [
      'History covers 120 days across 121 collected samples.',
      '90-day install slope: +10.0 installs/day.',
      'Momentum: 85/100 (Explosive Growth).',
    ];
    render(<LifecycleTimeline lifecycle={classification({ evidence })} />);

    expect(screen.getAllByText('Growth').length).toBeGreaterThan(0);
    const confidence = screen.getByText('High confidence');
    expect(confidence).toHaveAttribute('data-confidence', 'high');
    expect(
      screen.getByText('Growth because 3 supporting signals agree with its rule.')
    ).toBeInTheDocument();

    const list = screen.getByRole('list', { name: 'Lifecycle evidence' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(evidence);
    expect(screen.getByRole('button', { name: /Info about/ })).toBeInTheDocument();
  });

  it('explains the missing history instead of hiding the unknown stage', () => {
    render(
      <LifecycleTimeline
        lifecycle={classification({
          stage: 'unknown',
          label: 'Unknown',
          stageIndex: -1,
          insufficientHistory: true,
          historyDays: 12,
        })}
      />
    );

    expect(screen.getByText(/At least 30 days of history are required/)).toBeInTheDocument();
    expect(screen.getByText(/the collected series covers 12/)).toBeInTheDocument();
  });

  it('always shows the suggested next step and applies a custom class', () => {
    const { container } = render(
      <LifecycleTimeline lifecycle={classification()} className="custom" />
    );

    expect(container.firstElementChild).toHaveClass('lifecycle-timeline', 'custom');
    expect(screen.getByText(/Suggested next step:/)).toBeInTheDocument();
    expect(screen.getByText('Keep the release cadence steady.')).toBeInTheDocument();
    expect(screen.queryByText(/At least 30 days of history are required/)).not.toBeInTheDocument();
  });
});
