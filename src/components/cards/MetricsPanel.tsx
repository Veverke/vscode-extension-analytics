import { DataPoint } from '../../types/schema'
import { computeVelocityNormalized } from '../../metrics/velocity'
import { computeAcceleration } from '../../metrics/acceleration'
import { computeProjection } from '../../metrics/projections'
import { computeMomentum } from '../../metrics/momentum'
import { toMomentumScore } from '../../metrics/momentumGauge'
import MeasureTooltip from '../annotations/MeasureTooltip'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  data: DataPoint[]
  projectionMonths?: number
}

export function getMomentumColor(score: number): string {
  if (score > 66) return '#4ade80'
  if (score >= 33) return '#facc15'
  return '#f87171'
}

export function getAccelerationLabel(lastAcceleration: number): string {
  if (lastAcceleration > 0) return '↑ speeding up'
  if (lastAcceleration < 0) return '↓ slowing down'
  return '→ stable'
}

export default function MetricsPanel({ data, projectionMonths = 1 }: Props) {
  if (data.length === 0) return null

  const normalizedVelocity = computeVelocityNormalized(data)
  const currentVelocity = normalizedVelocity.length > 0 ? normalizedVelocity[normalizedVelocity.length - 1] : 0
  const velocitySign = currentVelocity >= 0 ? '+' : ''
  const velocityLabel = `${velocitySign}${currentVelocity.toFixed(1)} /hour`

  const velocityRaw = data.map((p, i) =>
    i === 0 ? 0 : p.marketplace.installs - data[i - 1].marketplace.installs,
  )
  const acceleration = computeAcceleration(velocityRaw)
  const lastAcceleration = acceleration[acceleration.length - 1]
  const accelerationLabel = getAccelerationLabel(lastAcceleration)

  const momentumSigned = computeMomentum(data)
  // `computeMomentum` is signed in [-1, 1]; every displayed value uses the
  // normalized 0–100 score so the badge, gauge, and portfolio agree.
  const momentumScore = toMomentumScore(momentumSigned)
  const momentumColor = getMomentumColor(momentumScore)

  const daysAhead = projectionMonths * 30
  const linearProjection = computeProjection(data, 'linear', daysAhead)
  const projectedValue =
    linearProjection && linearProjection.points.length > 0
      ? Math.round(linearProjection.points[linearProjection.points.length - 1].value)
      : null

  const lastInstalls = data[data.length - 1].marketplace.installs
  const newDownloads = projectedValue !== null ? projectedValue - lastInstalls : null

  const projectionLabel = `${projectionMonths === 1 ? '30-day' : `${projectionMonths}-month`} Projection`

  // Open VSX projection
  const openVsxData = data.filter(p => p.openVsx != null)
  const openVsxProjection = computeProjection(openVsxData, 'linear', daysAhead, (p) => (p.openVsx as NonNullable<DataPoint['openVsx']>).downloads)
  const openVsxProjected =
    openVsxProjection && openVsxProjection.points.length > 0
      ? Math.round(openVsxProjection.points[openVsxProjection.points.length - 1].value)
      : null
  const lastOpenVsxDownloads = openVsxData.length > 0 ? (openVsxData[openVsxData.length - 1].openVsx as NonNullable<DataPoint['openVsx']>).downloads : 0
  const newOpenVsxDownloads = openVsxProjected !== null ? openVsxProjected - lastOpenVsxDownloads : null

  return (
    <div className="metrics-panel" role="region" aria-label="Metrics">
      <div className="metric-card">
        <MeasureTooltip measure="velocityPerHour">
          <p className="metric-label">Current Velocity</p>
        </MeasureTooltip>
        <p className="metric-value" data-testid="metric-velocity">{velocityLabel}</p>
      </div>
      <div className="metric-card">
        <MeasureTooltip measure="accelerationPerInterval">
          <p className="metric-label">Acceleration</p>
        </MeasureTooltip>
        <p className="metric-value" data-testid="metric-acceleration">{accelerationLabel}</p>
      </div>
      <div className="metric-card">
        <MeasureTooltip measure="momentumScore">
          <p className="metric-label">Momentum Score</p>
        </MeasureTooltip>
        <p
          className="metric-value"
          data-testid="metric-momentum"
          style={{ color: momentumColor }}
        >
          {Math.round(momentumScore)}
        </p>
      </div>
      <div className="metric-card">
        <MeasureTooltip measure="projection">
          <p className="metric-label">{projectionLabel}</p>
        </MeasureTooltip>
        {projectedValue !== null ? (
          <>
            <p className="metric-value" data-testid="metric-projection">
              {projectedValue.toLocaleString()} total
            </p>
            <p className="metric-r2" data-tooltip={measureTitle('projectionConfidence')}>
              +{newDownloads!.toLocaleString()} new · R²={linearProjection!.r2.toFixed(2)}
            </p>
          </>
        ) : (
          <p className="metric-value" data-testid="metric-projection">
            Not enough data
          </p>
        )}
      </div>
      <div className="metric-card">
        <MeasureTooltip measure="projection">
          <p className="metric-label">Open VSX {projectionLabel.toLowerCase()}</p>
        </MeasureTooltip>
        {openVsxProjected !== null ? (
          <>
            <p className="metric-value" data-testid="metric-openvsx-projection">
              {openVsxProjected.toLocaleString()} total
            </p>
            <p className="metric-r2" data-tooltip={measureTitle('projectionConfidence')}>
              +{newOpenVsxDownloads!.toLocaleString()} new · R²={openVsxProjection!.r2.toFixed(2)}
            </p>
          </>
        ) : (
          <p className="metric-value" data-testid="metric-openvsx-projection">
            Not enough data
          </p>
        )}
      </div>
    </div>
  )
}
