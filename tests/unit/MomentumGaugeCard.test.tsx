import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MomentumGauge from '../../src/components/charts/MomentumGauge';
import { momentumGaugeFromSigned } from '../../src/metrics/momentumGauge';

describe('MomentumGauge', () => {
  it('reports the score and band through its accessible name', () => {
    render(<MomentumGauge momentum={momentumGaugeFromSigned(0.7)} />);

    const gauge = screen.getByRole('img', { name: 'Momentum 85 out of 100 — Explosive Growth' });
    expect(gauge).toHaveClass('momentum-gauge--explosive-growth');
    expect(screen.getByText('85')).toBeInTheDocument();
    // Band label + scale endpoint both read "Explosive Growth".
    expect(screen.getAllByText('Explosive Growth')).toHaveLength(2);
  });

  it('uses the shared formula hint as the default tooltip', () => {
    render(<MomentumGauge momentum={momentumGaugeFromSigned(0)} />);
    expect(screen.getByRole('img', { name: /^Momentum 50 out of 100/ })).toHaveAttribute(
      'data-tooltip',
      expect.stringContaining('0–100')
    );
  });

  it('marks exactly one band segment active', () => {
    const { container } = render(<MomentumGauge momentum={momentumGaugeFromSigned(-0.3)} />);

    const active = container.querySelectorAll('[data-active="true"]');
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveClass('momentum-gauge__segment--slowing');
    expect(container.querySelectorAll('.momentum-gauge__segment')).toHaveLength(5);
  });

  it('places the marker at the score position', () => {
    const { container } = render(<MomentumGauge momentum={momentumGaugeFromSigned(0.2)} />);
    const marker = container.querySelector('.momentum-gauge__marker') as HTMLElement;

    expect(marker.style.left).toBe('60%');
  });

  it('clamps the displayed score and marker into 0–100', () => {
    const low = { signed: -2, score: -20, band: 'declining' as const, label: 'Declining' };
    const { unmount, container } = render(<MomentumGauge momentum={low} />);

    expect(screen.getByRole('img', { name: 'Momentum 0 out of 100 — Declining' })).toBeInTheDocument();
    expect((container.querySelector('.momentum-gauge__marker') as HTMLElement).style.left).toBe('0%');
    unmount();

    const high = { signed: 2, score: 140, band: 'explosive-growth' as const, label: 'Explosive Growth' };
    render(<MomentumGauge momentum={high} />);
    expect(
      screen.getByRole('img', { name: 'Momentum 100 out of 100 — Explosive Growth' })
    ).toBeInTheDocument();
  });

  it('accepts a custom tooltip', () => {
    render(<MomentumGauge momentum={momentumGaugeFromSigned(0)} tooltip="Custom hint" />);
    expect(screen.getByRole('img', { name: /^Momentum 50/ })).toHaveAttribute(
      'data-tooltip',
      'Custom hint'
    );
  });

  it('keeps the scale labels visible for colour-blind users', () => {
    render(<MomentumGauge momentum={momentumGaugeFromSigned(0)} />);
    expect(screen.getByText('Declining')).toBeInTheDocument();
    expect(screen.getAllByText('Explosive Growth')).toHaveLength(1);
  });
});
