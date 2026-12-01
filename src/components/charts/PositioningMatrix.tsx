import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  PositioningMatrixData,
  PositioningPoint,
  PositioningQuadrant,
} from '../../metrics/benchmarks'
import { measureTitle } from '../../metrics/measureDocs'

/**
 * Extension positioning matrix (P7-13, L1 primary visualization).
 *
 * X is installs on a log scale, Y is common-window growth percent, and the
 * bubble radius encodes rating count. Quadrant medians are drawn as dashed
 * lines and repeated as text counts, because a scatter alone is unreadable with
 * a screen reader. With one snapshot the component says growth is being
 * collected and shows an install ranking instead of inventing y values.
 */

const QUADRANT_LABELS: Record<
  Exclude<PositioningQuadrant, 'unknown'>,
  string
> = {
  'rising-stars': 'Rising stars',
  'market-leaders': 'Market leaders',
  emerging: 'Emerging',
  declining: 'Declining',
}

const PEER_COLOR = '#7c8cf8'
const TARGET_COLOR = '#4ade80'

export function formatMatrixInstalls(value: number): string {
  return value.toLocaleString('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  })
}

function formatGrowth(value: number | null): string {
  if (value === null) return 'collecting history'
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`
}

function truncate(value: string, length = 20): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value
}

interface BubbleShapeProps {
  cx?: number
  cy?: number
  payload?: PositioningPoint
}

export function PeerBubble({ cx, cy, payload }: BubbleShapeProps) {
  if (cx === undefined || cy === undefined || !payload) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.bubble}
      fill={PEER_COLOR}
      fillOpacity={0.55}
      stroke={PEER_COLOR}
      strokeOpacity={0.9}
    />
  )
}

export function TargetBubble({ cx, cy, payload }: BubbleShapeProps) {
  if (cx === undefined || cy === undefined || !payload) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.bubble + 3}
      fill={TARGET_COLOR}
      fillOpacity={0.75}
      stroke="#f8fafc"
      strokeWidth={2}
    />
  )
}

interface TooltipProps {
  active?: boolean
  payload?: Array<{ payload?: PositioningPoint }>
}

export function MatrixTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  return (
    <div className="benchmark-chart-tooltip">
      <div className="benchmark-chart-tooltip__title">
        {point.displayName}
        {point.isTarget ? ' · your extension' : ''}
      </div>
      <div className="benchmark-chart-tooltip__row">
        Installs: <strong>{point.installs.toLocaleString('en-US')}</strong>
      </div>
      <div className="benchmark-chart-tooltip__row">
        Growth: <strong>{formatGrowth(point.growthPercent)}</strong>
      </div>
      <div className="benchmark-chart-tooltip__meta">
        Rating: {point.rating !== null ? point.rating.toFixed(2) : 'none'} ·{' '}
        {point.ratingCount.toLocaleString('en-US')} ratings
        {point.offScale ? ' · off-scale' : ''}
      </div>
    </div>
  )
}

interface Props {
  matrix: PositioningMatrixData
  targetLabel?: string
}

export default function PositioningMatrix({ matrix, targetLabel }: Props) {
  if (!matrix.growthReady || matrix.points.length === 0) {
    const ranked = [...matrix.points].sort((a, b) => b.installs - a.installs)
    return (
      <div className="positioning-matrix positioning-matrix--installs">
        <p className="positioning-matrix__hint" role="status">
          Growth positioning is being collected
          {matrix.windowDays !== null
            ? ` (${matrix.windowDays.toFixed(0)}-day window)`
            : ''}
          .{ranked.length > 0
            ? ' The category install ranking is shown instead.'
            : ' No peer data is stored for this category yet.'}
        </p>

        {ranked.length > 0 && (
          <ol
            className="positioning-matrix__ranking"
            aria-label="Category install ranking"
          >
            {ranked.map((point) => (
              <li
                key={point.id}
                className="positioning-matrix__ranking-row"
                data-target={point.isTarget ? 'true' : undefined}
              >
                <span className="positioning-matrix__ranking-name">
                  {point.displayName}
                  {point.isTarget ? ' (you)' : ''}
                </span>
                <span className="positioning-matrix__ranking-value">
                  {point.installs.toLocaleString('en-US')}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    )
  }

  const peers = matrix.points.filter((point) => !point.isTarget)
  const target = matrix.points.find((point) => point.isTarget)


  return (
    <div
      className="positioning-matrix"
      data-tooltip={measureTitle('benchmarkPositioning')}
    >
      <p className="positioning-matrix__hint">
        Installs on a log scale (x), growth over the last{' '}
        {matrix.windowDays?.toFixed(0)} days on the y axis. Bubble size is the
        rating count. Dashed lines split the category at its medians.
      </p>

      <ResponsiveContainer width="100%" height={340}>
        <ScatterChart margin={{ top: 16, right: 28, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.12)" />
          <XAxis
            type="number"
            dataKey="x"
            name="Installs (log scale)"
            domain={matrix.xDomain}
            tickFormatter={(value: number) => formatMatrixInstalls(10 ** value)}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="Growth"
            domain={matrix.yDomain}
            tickFormatter={(value: number) => `${Math.round(value)}%`}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            width={52}
          />
          <Tooltip content={<MatrixTooltip />} cursor={{ strokeDasharray: '3 3' }} />
          {matrix.medians && (
            <>
              <ReferenceLine
                x={matrix.medians.x}
                stroke="#64748b"
                strokeDasharray="4 4"
              />
              <ReferenceLine
                y={matrix.medians.y}
                stroke="#64748b"
                strokeDasharray="4 4"
              />
            </>
          )}
          <Scatter
            name="Category peers"
            data={peers}
            shape={PeerBubble}
            isAnimationActive={false}
          />
          {target && (
            <Scatter
              name={targetLabel ?? 'Your extension'}
              data={[target]}
              shape={TargetBubble}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="displayName"
                position="right"
                formatter={(value: unknown) => truncate(String(value))}
                fill="#f8fafc"
                fontSize={11}
              />
            </Scatter>
          )}
        </ScatterChart>
      </ResponsiveContainer>

      <ul className="positioning-matrix__quadrants" aria-label="Positioning quadrants">
        {(Object.keys(QUADRANT_LABELS) as Array<keyof typeof QUADRANT_LABELS>).map(
          (key) => (
            <li key={key} data-quadrant={key}>
              <span className="positioning-matrix__quadrant-label">
                {QUADRANT_LABELS[key]}
              </span>
              <span className="positioning-matrix__quadrant-count">
                {matrix.quadrantCounts[key]}
              </span>
            </li>
          )
        )}
      </ul>

      <p className="positioning-matrix__meta">
        {matrix.peerCount} peers plotted out of the stored set
        {matrix.excludedCount > 0
          ? ` · ${matrix.excludedCount} without a growth baseline are listed in the peer table`
          : ''}
        {matrix.offScaleCount > 0
          ? ` · ${matrix.offScaleCount} off-scale point(s) are clamped to the display range`
          : ''}
        . {truncate(targetLabel ?? 'Your extension', 40)} is drawn last with a ring.
      </p>
    </div>
  )
}
