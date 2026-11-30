import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import MeasureTooltip from '../../src/components/annotations/MeasureTooltip';
import FormulaTooltip from '../../src/components/annotations/FormulaTooltip';
import KpiStrip from '../../src/components/ui/KpiStrip';
import SectionCard from '../../src/components/ui/SectionCard';
import ChartFrame from '../../src/components/ui/ChartFrame';
import {
  MEASURE_DOCS,
  measureDoc,
  measureTitle,
  type MeasureDoc,
  type MeasureKey,
} from '../../src/metrics/measureDocs';

const KEYS = Object.keys(MEASURE_DOCS) as MeasureKey[];

describe('MEASURE_DOCS', () => {
  it('documents every measure with a label and a description', () => {
    expect(KEYS.length).toBeGreaterThan(0);
    for (const key of KEYS) {
      const doc: MeasureDoc = MEASURE_DOCS[key];
      expect(doc.label.trim()).not.toBe('');
      expect(doc.description.trim()).not.toBe('');
      // A tooltip must explain the metric, not just repeat its name.
      expect(doc.description.length).toBeGreaterThan(40);
    }
  });

  it('keeps formulas to a single line so they fit the popover', () => {
    for (const key of KEYS) {
      const doc: MeasureDoc = MEASURE_DOCS[key];
      if (doc.formula === undefined) continue;
      expect(doc.formula.trim()).not.toBe('');
      expect(doc.formula).not.toContain('\n');
    }
  });

  it('covers every measure the panels reference', () => {
    // Guards against adding a panel label without a documented explanation.
    const required: MeasureKey[] = [
      'velocity',
      'velocityPerHour',
      'acceleration',
      'accelerationPerInterval',
      'momentum',
      'momentumScore',
      'healthScore',
      'dataFreshness',
      'growth30d',
      'installsPerDay',
      'projection',
      'projectionExponential',
      'projectionConfidence',
      'milestoneProgress',
      'milestoneVelocity',
      'cohortInstalls',
      'installSpike',
      'growthFunnel',
      'sparkline',
      'averageRating',
      'ratingCount',
      'githubStars',
      'githubForks',
      'githubContributions',
      'marketplaceInstalls',
      'openVsxDownloads',
      'totalDownloads',
      'trackingStarted',
      'releaseInstallsGained',
      'releaseInstallsPerDay',
      'releaseInterval',
      'releaseAdoption',
      'releaseTimeline',
      'releaseFrequency',
      'monthlyGained',
      'competitorComparison',
      'topMovers',
    ];
    for (const key of required) {
      expect(MEASURE_DOCS[key]).toBeDefined();
    }
  });

  it('exposes measureDoc as a direct lookup', () => {
    expect(measureDoc('velocity')).toBe(MEASURE_DOCS.velocity);
  });

  it('flattens a measure into a single line for native titles', () => {
    const title = measureTitle('velocityPerHour');
    expect(title).toContain(MEASURE_DOCS.velocityPerHour.label);
    expect(title).toContain(MEASURE_DOCS.velocityPerHour.description);
    expect(title).toContain(MEASURE_DOCS.velocityPerHour.formula);
    expect(title).not.toContain('\n');
  });

  it('omits the formula clause when a measure has no formula', () => {
    expect(measureTitle('trackingStarted')).not.toContain('Formula:');
  });
});

describe('MeasureTooltip', () => {
  it('renders its label plus an accessible info button', () => {
    render(<MeasureTooltip measure="velocity">Velocity</MeasureTooltip>);
    expect(screen.getByText('Velocity')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Info about ${MEASURE_DOCS.velocity.label}` })
    ).toBeInTheDocument();
  });

  it('shows the measure, its formula, and its explanation on hover', () => {
    render(<MeasureTooltip measure="acceleration">Acceleration</MeasureTooltip>);
    fireEvent.mouseEnter(
      screen.getByRole('button', { name: `Info about ${MEASURE_DOCS.acceleration.label}` })
    );

    const popover = screen.getByRole('tooltip');
    expect(popover).toHaveTextContent(MEASURE_DOCS.acceleration.label);
    expect(popover).toHaveTextContent(MEASURE_DOCS.acceleration.formula);
    expect(popover).toHaveTextContent(MEASURE_DOCS.acceleration.description);
  });

  it('renders only the icon when no label is supplied', () => {
    const { container } = render(<MeasureTooltip measure="momentum" />);
    expect(container.querySelector('.formula-tooltip-icon')).toBeInTheDocument();
    // The label must not be duplicated next to a heading that already has it.
    expect(screen.queryByText(MEASURE_DOCS.momentum.label)).not.toBeInTheDocument();
  });
});

describe('FormulaTooltip', () => {
  it('renders the formula block when a formula is given', () => {
    render(
      <FormulaTooltip label="Custom" formula="y = mx + b" description="A custom measure">
        <span>42</span>
      </FormulaTooltip>
    );
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Info about Custom' }));
    expect(screen.getByText('y = mx + b')).toBeInTheDocument();
  });

  it('skips the formula block when the formula is omitted', () => {
    const { container } = render(
      <FormulaTooltip label="Custom" description="A custom measure">
        <span>42</span>
      </FormulaTooltip>
    );
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Info about Custom' }));
    expect(container.querySelector('.formula-tooltip-formula')).toBeNull();
    expect(screen.getByText('A custom measure')).toBeInTheDocument();
  });
});

describe('measure wiring in layout primitives', () => {
  it('KpiStrip explains a KPI that declares a measure', () => {
    render(
      <KpiStrip
        kpis={[{ id: 'growth', label: '30-day growth', value: '+12.0%', measure: 'growth30d' }]}
      />
    );

    fireEvent.mouseEnter(
      screen.getByRole('button', { name: `Info about ${MEASURE_DOCS.growth30d.label}` })
    );
    expect(screen.getByRole('tooltip')).toHaveTextContent(MEASURE_DOCS.growth30d.formula);
  });

  it('KpiStrip leaves a KPI without a measure as plain text', () => {
    render(<KpiStrip kpis={[{ id: 'plain', label: 'Plain', value: '1' }]} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Plain')).toBeInTheDocument();
  });

  it('SectionCard renders the info icon for its measure', () => {
    render(
      <SectionCard title="Growth Velocity" measure="velocity">
        <p>body</p>
      </SectionCard>
    );
    expect(
      screen.getByRole('button', { name: `Info about ${MEASURE_DOCS.velocity.label}` })
    ).toBeInTheDocument();
    // The section name stays the visible title, not the tooltip heading.
    expect(screen.getByRole('region', { name: 'Growth Velocity' })).toBeInTheDocument();
  });

  it('SectionCard omits the info icon without a measure', () => {
    render(
      <SectionCard title="Top insights">
        <p>body</p>
      </SectionCard>
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('ChartFrame renders the info icon for its measure', () => {
    render(
      <ChartFrame title="Installs over time" measure="marketplaceInstalls">
        <svg role="img" aria-label="chart" />
      </ChartFrame>
    );
    expect(
      screen.getByRole('button', {
        name: `Info about ${MEASURE_DOCS.marketplaceInstalls.label}`,
      })
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Installs over time' })).toBeInTheDocument();
  });
});

