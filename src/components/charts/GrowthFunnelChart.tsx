import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  GROWTH_FUNNEL_SERIES,
  type GrowthFunnelResult,
} from '../../metrics/growthFunnel'
import { measureTitle } from '../../metrics/measureDocs'
import MaxValueLine from './MaxValueLine'

interface Props {
  funnel: GrowthFunnelResult
}

export const GROWTH_FUNNEL_EMPTY_MESSAGE =
  'Not enough history to decompose growth yet — the chart needs at least two collected points.'

/** Formats an additive value for the tooltip. */
export function formatFunnelValue(value: unknown): string {
  return typeof value === 'number'
    ? value.toLocaleString('en-US', { maximumFractionDigits: 1 })
    : 'N/A'
}

export function formatFunnelTooltipValue(
  value: unknown,
  name: string | number | undefined
): [string, string] {
  return [formatFunnelValue(value), name === undefined ? '' : String(name)]
}

/**
 * Growth funnel: stacked additive channels with signal overlays.
 *
 * Marketplace installs and Open VSX downloads share one stack because they are
 * additive. GitHub stars live on a separate axis and releases are drawn as
 * vertical markers — both are signals that explain the channels, never values
 * that get stacked on top of them.
 */
export default function GrowthFunnelChart({ funnel }: Props) {
  if (funnel.buckets.length === 0) {
    return <p role="status">{GROWTH_FUNNEL_EMPTY_MESSAGE}</p>
  }

  const releaseBuckets = funnel.buckets.filter((bucket) => bucket.releases > 0)

  return (
    <div className="growth-funnel" data-tooltip={measureTitle('growthFunnel')}>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={funnel.buckets} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
          <YAxis
            yAxisId="channels"
            tickFormatter={(value: number) => value.toLocaleString('en-US')}
          />
          <YAxis
            yAxisId="signals"
            orientation="right"
            tickFormatter={(value: number) => value.toLocaleString('en-US')}
          />
          <Tooltip formatter={formatFunnelTooltipValue} />
          <Legend />

          <MaxValueLine
            yAxisId="channels"
            values={funnel.buckets.map((bucket) => bucket.total)}
            labels={funnel.buckets.map((bucket) => bucket.label)}
            name="additive gains"
          />

          <Bar
            yAxisId="channels"
            dataKey="marketplace"
            name={GROWTH_FUNNEL_SERIES.marketplace.label}
            stackId="additive"
            fill="#8884d8"
          />
          {funnel.hasOpenVsx && (
            <Bar
              yAxisId="channels"
              dataKey="openVsx"
              name={GROWTH_FUNNEL_SERIES.openVsx.label}
              stackId="additive"
              fill="#82ca9d"
            />
          )}
          {funnel.hasGithub && (
            <Line
              yAxisId="signals"
              type="monotone"
              dataKey="starDelta"
              name={`${GROWTH_FUNNEL_SERIES.stars.label} (signal)`}
              stroke="#fbbf24"
              dot={false}
              connectNulls={false}
            />
          )}

          {releaseBuckets.map((bucket) => (
            <ReferenceLine
              key={`release-${bucket.key}`}
              x={bucket.label}
              stroke="#f87171"
              strokeDasharray="4 4"
              label={{
                value: String(bucket.releases),
                position: 'top',
                fill: '#f87171',
                fontSize: 10,
              }}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>

      <p className="growth-funnel__note">
        <span className="growth-funnel__note-item">
          <strong>Additive:</strong> {GROWTH_FUNNEL_SERIES.marketplace.label} +{' '}
          {GROWTH_FUNNEL_SERIES.openVsx.label} stack together.
        </span>{' '}
        <span className="growth-funnel__note-item">
          <strong>Signals (not additive):</strong> {GROWTH_FUNNEL_SERIES.stars.label} and{' '}
          {GROWTH_FUNNEL_SERIES.releases.label} explain the channels; they are never added to
          them.
        </span>
      </p>
    </div>
  )
}
