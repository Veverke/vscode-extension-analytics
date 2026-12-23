import {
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
import type { ReferenceLineProps } from 'recharts'
import type { ChannelGrowthResult } from '../../metrics/channelGrowth'
import { formatDate } from '../../utils/normalize'
import MaxValueLine from './MaxValueLine'

/**
 * Daily or weekly installs/downloads trend (Releases workspace).
 *
 * Two separate channels share one time axis but never one scale: Marketplace
 * installs and Open VSX downloads are additive, yet downloads are usually an
 * order of magnitude smaller, so each line reads off its own Y axis. The
 * downloads line is rendered only when the extension actually collected Open
 * VSX samples — a missing channel must not look like a flat zero.
 *
 * Release and event outcomes are overlaid as vertical reference lines through
 * the same `ReferenceLineProps` every other workspace chart uses, so a version
 * can be matched to the install movement it produced.
 */

export const CHANNEL_GROWTH_EMPTY_MESSAGE =
  'Not enough history to draw install growth yet — the chart needs at least two collected points.'

/** Marketplace installs — the primary channel. */
export const INSTALLS_COLOR = '#8884d8'
/** Open VSX downloads — the second channel, drawn dashed to stay distinct. */
export const DOWNLOADS_COLOR = '#82ca9d'

/** One chart row: a day or week start plus both channel values. */
export interface ChannelGrowthChartPoint {
  /** Epoch ms of the bucket's first UTC day. */
  ts: number
  marketplaceInstalls: number
  openVsxDownloads: number | null
}

/** Shapes the metric buckets into rows Recharts can draw. */
export function buildChannelGrowthChartData(
  result: ChannelGrowthResult
): ChannelGrowthChartPoint[] {
  return result.buckets.map((bucket) => ({
    ts: Date.parse(`${bucket.startDate}T00:00:00.000Z`),
    marketplaceInstalls: bucket.marketplaceInstalls,
    openVsxDownloads: bucket.openVsxDownloads,
  }))
}

/** Tooltip formatting that preserves the channel name and thousands separators. */
export function formatChannelGrowthTooltipValue(
  value: unknown,
  name: string | number | undefined
): [string, string] {
  const formatted =
    typeof value === 'number'
      ? value.toLocaleString('en-US', { maximumFractionDigits: 1 })
      : 'N/A'
  return [formatted, name === undefined ? '' : String(name)]
}

interface Props {
  result: ChannelGrowthResult
  /** Release/event reference lines shared by every chart in the workspace. */
  annotations?: ReferenceLineProps[]
}

export default function ChannelGrowthChart({ result, annotations }: Props) {
  if (result.buckets.length === 0) {
    return <p role="status">{CHANNEL_GROWTH_EMPTY_MESSAGE}</p>
  }

  const data = buildChannelGrowthChartData(result)
  const isWeekly = result.granularity === 'week'
  const bucketLabels = result.buckets.map((bucket) =>
    isWeekly ? `week of ${bucket.label}` : bucket.label
  )

  return (
    <div className={`channel-growth channel-growth--${result.granularity}`}>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(120, 140, 248, 0.1)"
          />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value: number) => formatDate(value)}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickMargin={6}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="installs"
            width={56}
            tickFormatter={(value: number) => value.toLocaleString('en-US')}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          {result.hasOpenVsx && (
            <YAxis
              yAxisId="downloads"
              orientation="right"
              width={56}
              tickFormatter={(value: number) => value.toLocaleString('en-US')}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
            />
          )}
          <Tooltip
            labelFormatter={(label: unknown) => formatDate(label as number)}
            formatter={formatChannelGrowthTooltipValue}
          />
          <Legend />

          <MaxValueLine
            yAxisId="installs"
            values={data.map((point) => point.marketplaceInstalls)}
            labels={bucketLabels}
            name="installs"
          />
          {result.hasOpenVsx && (
            <MaxValueLine
              yAxisId="downloads"
              values={data.map((point) => point.openVsxDownloads)}
              labels={bucketLabels}
              name="downloads"
              labelPosition="insideBottomRight"
            />
          )}

          <Line
            yAxisId="installs"
            type="monotone"
            dataKey="marketplaceInstalls"
            name="Marketplace installs"
            stroke={INSTALLS_COLOR}
            strokeWidth={2}
            dot={isWeekly ? { r: 3 } : false}
            activeDot={{ r: 5 }}
            connectNulls={false}
          />
          {result.hasOpenVsx && (
            <Line
              yAxisId="downloads"
              type="monotone"
              dataKey="openVsxDownloads"
              name="Open VSX downloads"
              stroke={DOWNLOADS_COLOR}
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={isWeekly ? { r: 3 } : false}
              activeDot={{ r: 5 }}
              connectNulls={false}
            />
          )}

          {annotations?.map((props, index) => (
            <ReferenceLine key={`annotation-${index}`} {...props} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>

      {result.hasOpenVsx ? (
        <p className="channel-growth__note">
          Marketplace installs read off the left axis, Open VSX downloads off
          the right axis. The two channels are additive; they are never stacked
          here so neither scale can hide the other.
        </p>
      ) : (
        <p className="channel-growth__note">
          Open VSX downloads are not available for this extension yet, so only
          Marketplace installs are drawn.
        </p>
      )}
    </div>
  )
}
