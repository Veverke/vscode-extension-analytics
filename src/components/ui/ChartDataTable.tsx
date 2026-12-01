import { useId, useState } from 'react';
import type { DataTableSpec } from '../../utils/chartTables';

interface Props {
  spec: DataTableSpec;
}

/**
 * Collapsible data-table alternative for a chart (P9-05).
 *
 * The table is unmounted while collapsed so a screen reader never has to walk
 * dozens of rows of data it did not ask for, and the toggle reports its own
 * state through `aria-expanded`/`aria-controls`. It is a `<button>`, so it is
 * reachable and operable with the keyboard alone.
 */
export default function ChartDataTable({ spec }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const label = `${open ? 'Hide' : 'View'} data table for ${spec.caption}`;

  return (
    <div className="chart-data-table">
      <button
        type="button"
        className="chart-data-table__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? 'Hide data table' : 'View data table'}
      </button>

      {open && (
        <div className="chart-data-table__panel" id={panelId}>
          <table className="chart-data-table__table">
            <caption>{spec.caption}</caption>
            <thead>
              <tr>
                {spec.columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={
                      column.align === 'end' ? 'chart-data-table__cell--end' : undefined
                    }
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spec.rows.length === 0 ? (
                <tr>
                  <td colSpan={spec.columns.length} className="chart-data-table__empty">
                    No rows in the selected range.
                  </td>
                </tr>
              ) : (
                spec.rows.map((row, rowIndex) => (
                  <tr key={`${spec.caption}-row-${rowIndex}`}>
                    {row.map((cell, cellIndex) => {
                      const column = spec.columns[cellIndex];
                      const className =
                        column?.align === 'end' ? 'chart-data-table__cell--end' : undefined;
                      // The first column is the row's header.
                      return cellIndex === 0 ? (
                        <th key={column?.key ?? cellIndex} scope="row" className={className}>
                          {cell}
                        </th>
                      ) : (
                        <td key={column?.key ?? cellIndex} className={className}>
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
