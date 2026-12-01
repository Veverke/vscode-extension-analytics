import type { ReactNode } from 'react';
import type { DataPoint } from '../../types/schema';
import { computeProjection } from '../../metrics/projections';
import { measureTitle } from '../../metrics/measureDocs';

interface Props {
  data: DataPoint[];
  projectionMonths: number;
  currentInstalls: number;
}

function formatProjection(
  projection: NonNullable<ReturnType<typeof computeProjection>>,
  currentInstalls: number
): ReactNode {
  const lastValue = projection.points[projection.points.length - 1]?.value;
  if (lastValue === undefined) return null;
  const gained = Math.round(lastValue - currentInstalls);
  return (
    <span data-tooltip={measureTitle('projectionConfidence')}>
      <strong>{Math.round(lastValue).toLocaleString()}</strong> installs (+
      {gained.toLocaleString()} from today) · R²={projection.r2.toFixed(2)}
    </span>
  );
}

/**
 * Linear/exponential projection summary shown next to the installs chart.
 * Extracted from the legacy `ExtensionDetail` page so the Forecasting
 * workspace (Phase 5) can reuse it.
 */
export default function ProjectionSummary({
  data,
  projectionMonths,
  currentInstalls,
}: Props) {
  const linearProjection = computeProjection(data, 'linear', projectionMonths * 30);
  const exponentialProjection = computeProjection(
    data,
    'exponential',
    projectionMonths * 30
  );

  if (!linearProjection && !exponentialProjection) return null;

  return (
    <div className="projection-summary">
      <div className="projection-summary__item">
        <span className="projection-summary__model" data-tooltip={measureTitle('projection')}>Linear:</span>{' '}
        {linearProjection ? (
          formatProjection(linearProjection, currentInstalls)
        ) : (
          <span className="projection-summary__na">N/A</span>
        )}
      </div>
      <div className="projection-summary__item">
        <span className="projection-summary__model" data-tooltip={measureTitle('projectionExponential')}>Exponential:</span>{' '}
        {exponentialProjection ? (
          formatProjection(exponentialProjection, currentInstalls)
        ) : (
          <span className="projection-summary__na">N/A</span>
        )}
      </div>
    </div>
  );
}
