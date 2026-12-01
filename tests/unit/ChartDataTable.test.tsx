import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ChartDataTable from '../../src/components/ui/ChartDataTable';
import ChartFrame from '../../src/components/ui/ChartFrame';
import SectionCard from '../../src/components/ui/SectionCard';
import { buildDataTable } from '../../src/utils/chartTables';

const spec = buildDataTable(
  'Installs in the selected range',
  [
    { key: 'date', label: 'Date' },
    { key: 'installs', label: 'Marketplace installs', align: 'end' },
  ],
  [
    ['2026-06-01', '1,200'],
    ['2026-06-02', '1,260'],
  ]
);

describe('ChartDataTable', () => {
  it('collapses the table until the toggle is pressed', () => {
    render(<ChartDataTable spec={spec} />);

    const toggle = screen.getByRole('button', { name: /^view data table for/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    const controls = toggle.getAttribute('aria-controls');
    expect(controls).toBeTruthy();

    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: /^hide data table for/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    const table = screen.getByRole('table');
    const panel = document.getElementById(controls as string);
    expect(panel).not.toBeNull();
    expect(within(panel as HTMLElement).getByRole('table')).toBe(table);
    expect(within(table).getByText(spec.caption)).toBeInTheDocument();
  });

  it('renders the header row, row headers and right-aligned numbers', () => {
    render(<ChartDataTable spec={spec} />);
    fireEvent.click(screen.getByRole('button', { name: /^view data table for/i }));

    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((header) => header.textContent)).toEqual([
      'Date',
      'Marketplace installs',
    ]);
    expect(headers[1]).toHaveClass('chart-data-table__cell--end');

    // The first cell of every row is the row header, so the numbers stay
    // associated with their date in a screen reader.
    const rowHeaders = within(table).getAllByRole('rowheader');
    expect(rowHeaders.map((header) => header.textContent)).toEqual([
      '2026-06-01',
      '2026-06-02',
    ]);
  });

  it('says the range is empty instead of rendering an empty table body', () => {
    render(<ChartDataTable spec={buildDataTable('Empty', [{ key: 'a', label: 'A' }], [])} />);
    fireEvent.click(screen.getByRole('button', { name: /^view data table for/i }));

    expect(screen.getByText('No rows in the selected range.')).toBeInTheDocument();
  });

  it('puts the toggle in the tab order and toggles it from the keyboard', () => {
    render(<ChartDataTable spec={spec} />);

    const toggle = screen.getByRole('button', { name: /^view data table for/i });
    // A native <button> is focusable and activates on Enter/Space; the E2E suite
    // presses the key for real, this asserts the element type that makes it so.
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle).toHaveAttribute('type', 'button');

    toggle.focus();
    expect(toggle).toHaveFocus();
    fireEvent.click(toggle);
    expect(screen.getByRole('table')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('ChartFrame and SectionCard data-table slot', () => {
  it('ChartFrame renders the toggle under its chart body', () => {
    render(
      <ChartFrame title="Installs" dataTable={spec}>
        <svg role="img" aria-label="chart" />
      </ChartFrame>
    );

    expect(
      screen.getByRole('button', { name: /^view data table for Installs in the selected range/i })
    ).toBeInTheDocument();
  });

  it('SectionCard renders the toggle inside its body', () => {
    render(
      <SectionCard title="Velocity" dataTable={spec}>
        <p>chart</p>
      </SectionCard>
    );

    const section = screen.getByRole('region', { name: 'Velocity' });
    expect(
      within(section).getByRole('button', {
        name: /^view data table for Installs in the selected range/i,
      })
    ).toBeInTheDocument();
  });

  it('renders no toggle when a section has no data table', () => {
    render(
      <SectionCard title="Top insights">
        <p>list</p>
      </SectionCard>
    );

    expect(screen.queryByRole('button', { name: /data table/i })).not.toBeInTheDocument();
  });
});
