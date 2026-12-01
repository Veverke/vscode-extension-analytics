import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import HealthScoreCard from '../../src/components/cards/HealthScoreCard';
import ScoreRing, { scoreTone } from '../../src/components/ui/ScoreRing';
import type { HealthScore } from '../../src/types/analytics';

const health: HealthScore = {
  score: 72,
  grade: 'healthy',
  confidence: 'medium',
  explanation: 'Healthy because installs are growing steadily.',
  insufficientData: false,
  components: [
    { key: 'velocity', label: 'Velocity', score: 0.8, weight: 0.3 },
    { key: 'rating', label: 'Rating quality', score: 0.5, weight: 0.15 },
  ],
};

const preliminary: HealthScore = {
  ...health,
  score: 41,
  grade: 'stable',
  confidence: 'preliminary',
  insufficientData: true,
  explanation: 'Stable because there is not enough install history yet.',
};

describe('scoreTone', () => {
  it('maps scores onto the three visual tones', () => {
    expect(scoreTone(100)).toBe('positive');
    expect(scoreTone(65)).toBe('positive');
    expect(scoreTone(64.9)).toBe('warning');
    expect(scoreTone(45)).toBe('warning');
    expect(scoreTone(44.9)).toBe('negative');
    expect(scoreTone(0)).toBe('negative');
  });

  it('treats a non-finite score as the worst tone', () => {
    expect(scoreTone(Number.NaN)).toBe('negative');
  });
});

describe('ScoreRing', () => {
  it('reports the rounded score through its accessible name', () => {
    render(<ScoreRing score={71.6} label="Health score" gradeLabel="Healthy" />);

    const ring = screen.getByRole('img', { name: 'Health score 72 out of 100' });
    expect(ring).toHaveClass('score-ring--md', 'score-ring--positive');
    expect(ring).not.toHaveAttribute('title');
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
  });

  it('clamps scores below 0, above 100, and NaN', () => {
    const { unmount } = render(<ScoreRing score={150} />);
    expect(screen.getByRole('img', { name: 'Score 100 out of 100' })).toBeInTheDocument();
    unmount();

    const { unmount: unmountLow } = render(<ScoreRing score={-5} size="sm" />);
    const low = screen.getByRole('img', { name: 'Score 0 out of 100' });
    expect(low).toHaveClass('score-ring--sm', 'score-ring--negative');
    unmountLow();

    render(<ScoreRing score={Number.NaN} />);
    expect(screen.getByRole('img', { name: 'Score 0 out of 100' })).toBeInTheDocument();
  });
});

describe('HealthScoreCard', () => {
  it('shows the score, grade, confidence, explanation, and component breakdown', () => {
    render(<HealthScoreCard health={health} asOf="2026-06-01T12:00:00.000Z" />);

    expect(screen.getByRole('region', { name: 'Health score' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Health score 72 out of 100' })).toBeInTheDocument();
    expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    expect(screen.getAllByText('Healthy').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(health.explanation)).toBeInTheDocument();

    const components = screen.getByRole('list', { name: 'Health score components' });
    expect(components).toBeInTheDocument();
    const velocity = screen.getByRole('progressbar', { name: 'Velocity score' });
    expect(velocity).toHaveAttribute('aria-valuenow', '80');
    expect(velocity).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('× 30%')).toBeInTheDocument();
    expect(screen.getByText('× 15%')).toBeInTheDocument();
  });

  it('uses the explanation as the default tooltip', () => {
    render(<HealthScoreCard health={health} />);
    expect(screen.getByRole('region', { name: 'Health score' })).toHaveAttribute(
      'data-tooltip',
      health.explanation
    );
  });

  it('labels a short history as preliminary instead of presenting it as fact', () => {
    render(<HealthScoreCard health={preliminary} />);

    expect(screen.getByRole('status')).toHaveTextContent('Preliminary — more history needed');
    expect(screen.getByText('Preliminary')).toBeInTheDocument();
  });

  it('shows the reference time only for a parsable timestamp', () => {
    const { unmount } = render(<HealthScoreCard health={health} asOf="2026-06-01T12:00:00.000Z" />);
    expect(screen.getByText(/Reference: latest collected point/)).toBeInTheDocument();
    unmount();

    render(<HealthScoreCard health={health} asOf="not-a-date" />);
    expect(screen.queryByText(/Reference: latest collected point/)).toBeNull();
  });

  it('renders without a reference when no timestamp is supplied', () => {
    render(<HealthScoreCard health={health} />);
    expect(screen.queryByText(/Reference: latest collected point/)).toBeNull();
  });
});
