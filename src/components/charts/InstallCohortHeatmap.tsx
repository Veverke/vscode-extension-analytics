import {
  COHORT_INTENSITIES,
  COHORT_MODE_LABELS,
  COHORT_MODES,
  type CohortCell,
  type CohortMatrix,
  type CohortMode,
} from '../../metrics/cohorts'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  /** Precomputed matrices, one per mode (the workspace owns the toggle state). */
  matrices: Readonly<Record<CohortMode, CohortMatrix>>
  mode: CohortMode
  onModeChange: (mode: CohortMode) => void
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Tooltip/accessible name for a cell; missing days are explicitly neutral. */
export function cohortCellTitle(cell: CohortCell): string {
  if (cell.installs === null) {
    return `${cell.date ?? 'Unavailable day'} — no data collected`
  }
  return `${cell.date}: ${NUMBER_FORMAT.format(cell.installs)} installs`
}

/**
 * Install cohort heatmap with a calendar/weekday toggle.
 *
 * The matrix is rendered as a real `<table>`: the intensity color is a visual
 * aid only, while the row/column headers and per-cell labels carry the same
 * information for screen readers. Intensity comes from quantile buckets
 * computed in `src/metrics/cohorts.ts`, so one extreme day cannot wash out the
 * rest of the grid.
 */
export default function InstallCohortHeatmap({ matrices, mode, onModeChange }: Props) {
  const matrix = matrices[mode]

  return (
    <div className="cohort-heatmap" data-mode={mode}>
      <div className="cohort-heatmap__toolbar">
        <div className="cohort-heatmap__toggle" role="group" aria-label="Heatmap layout">
          {COHORT_MODES.map((option) => (
            <button
              key={option}
              type="button"
              className={[
                'cohort-heatmap__toggle-button',
                option === mode ? 'cohort-heatmap__toggle-button--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={option === mode}
              onClick={() => onModeChange(option)}
            >
              {COHORT_MODE_LABELS[option]}
            </button>
          ))}
        </div>

        {matrix.rows.length > 0 && (
          <div className="cohort-heatmap__legend" role="group" aria-label="Intensity legend">
            <span>Fewer</span>
            {COHORT_INTENSITIES.map((intensity) => (
              <span
                key={intensity}
                className={`cohort-heatmap__swatch cohort-heatmap__swatch--i${intensity}`}
                aria-hidden="true"
              />
            ))}
            <span>More</span>
          </div>
        )}
      </div>

      {matrix.rows.length === 0 ? (
        <p role="status">
          No daily install history yet — the heatmap needs at least two collected points.
        </p>
      ) : (
        <div className="cohort-heatmap__scroll">
          <table
            className="cohort-heatmap__grid"
            aria-label={`Install cohort heatmap — ${COHORT_MODE_LABELS[mode].toLowerCase()} view`}
          >
            <thead>
              <tr>
                <th scope="col" data-tooltip={measureTitle('cohortInstalls')}>{matrix.columnHeading}</th>
                {matrix.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" data-tooltip={row.title}>
                    {row.label}
                  </th>
                  {row.cells.map((cell) => (
                    <td
                      key={cell.column}
                      className={`cohort-heatmap__cell cohort-heatmap__cell--i${cell.intensity}`}
                      data-intensity={cell.intensity}
                      data-tooltip={cohortCellTitle(cell)}
                      aria-label={cohortCellTitle(cell)}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
