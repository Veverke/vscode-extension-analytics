import MeasureTooltip from '../annotations/MeasureTooltip'
import {
  formatForecastValue,
  type ForecastModelComparison,
  type ForecastModelRow,
} from '../../metrics/forecastCone'

/**
 * Forecast model comparison (P5-05, L2).
 *
 * Every candidate model is fitted on the same samples and shown with its R²,
 * projected value, and band — then the table states *why* one of them was
 * selected. Presenting the rejected models is the point: it turns "trust the
 * line" into "here is the evidence for this line".
 */

/** Capitalised model name, e.g. `Exponential`. */
export function modelLabel(model: ForecastModelRow['model']): string {
  return model.charAt(0).toUpperCase() + model.slice(1)
}

interface Props {
  comparison: ForecastModelComparison
}

export default function ModelComparisonTable({ comparison }: Props) {
  if (comparison.rows.length === 0) {
    return <p role="status">No model could be fitted to this history yet.</p>
  }

  return (
    <div className="model-comparison">
      <table className="model-comparison__table" aria-label="Forecast models">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col">R²</th>
            <th scope="col">Projected</th>
            <th scope="col">Band</th>
            <th scope="col">Selected</th>
          </tr>
        </thead>
        <tbody>
          {comparison.rows.map((row) => (
            <tr
              key={row.model}
              data-selected={row.model === comparison.selected ? 'true' : 'false'}
            >
              <th scope="row">{modelLabel(row.model)}</th>
              <td>{row.r2.toFixed(2)}</td>
              <td>{formatForecastValue(row.expectedAtHorizon)}</td>
              <td>
                {formatForecastValue(row.lowerAtHorizon)} –{' '}
                {formatForecastValue(row.upperAtHorizon)}
              </td>
              <td>{row.model === comparison.selected ? '✓' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="model-comparison__reason">
        <MeasureTooltip measure="forecastModel">Why this model</MeasureTooltip>
        <span>{comparison.reason}</span>
      </p>
    </div>
  )
}
