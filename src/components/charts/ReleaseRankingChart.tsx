import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReleaseImpact } from '../../metrics/releaseCorrelation'

/**
 * Release impact ranking (P4-04, L1 primary visualization).
 *
 * Horizontal bars sorted by installs gained while each version was the newest
 * release, with the top three highlighted and repeated as an accessible podium
 * list (a chart alone is not readable by a screen reader).
 */

export const RELEASE_RANKING_EMPTY_MESSAGE = 'No release impact data available yet'

/** How many releases the podium highlights. */
export const RELEASE_RANKING_TOP = 3

export const RELEASE_RANKING_TOP_COLOR = '#4ade80'
export const RELEASE_RANKING_COLOR = '#7c8cf8'

const MEDALS = ['🥇', '🥈', '🥉']

export interface ReleaseRankingDatum {
  version: string
  publishedAt: string
  installsGained: number
  installsPerDay: number
  rank: number
  isTop: boolean
}

/**
 * Ranks impacts by installs gained (descending). Ties resolve to the earlier
 * publish date so the order is stable across renders.
 */
export function buildReleaseRankingData(
  impacts: readonly ReleaseImpact[]
): ReleaseRankingDatum[] {
  return [...impacts]
    .sort(
      (a, b) =>
        b.installsGained - a.installsGained ||
        a.publishedAt.localeCompare(b.publishedAt) ||
        a.version.localeCompare(b.version)
    )
    .map((impact, index) => ({
      version: impact.version,
      publishedAt: impact.publishedAt,
      installsGained: impact.installsGained,
      installsPerDay: impact.installsPerDay,
      rank: index + 1,
      isTop: index < RELEASE_RANKING_TOP,
    }))
}

/** `+123` / `-4` — the sign matters when a marketplace correction lowers a window. */
export function formatRankingGain(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toLocaleString('en-US')}`
}

interface TooltipProps {
  active?: boolean
  payload?: Array<{ payload?: ReleaseRankingDatum }>
}

function RankingTooltip({ active, payload }: TooltipProps) {
  const datum = payload?.[0]?.payload
  if (!active || !datum) return null

  return (
    <div className="release-chart-tooltip">
      <div className="release-chart-tooltip__title">
        {datum.version} · rank {datum.rank}
      </div>
      <div className="release-chart-tooltip__row">
        Installs gained: <strong>{datum.installsGained.toLocaleString('en-US')}</strong>
      </div>
      <div className="release-chart-tooltip__meta">
        {datum.installsPerDay.toFixed(1)} installs/day while newest
      </div>
    </div>
  )
}

interface Props {
  impacts: ReleaseImpact[]
}

export default function ReleaseRankingChart({ impacts }: Props) {
  if (impacts.length === 0) {
    return <p role="status">{RELEASE_RANKING_EMPTY_MESSAGE}</p>
  }

  const data = buildReleaseRankingData(impacts)
  const podium = data.slice(0, RELEASE_RANKING_TOP)

  return (
    <div className="release-ranking">
      <ol className="release-ranking__podium" aria-label="Top releases">
        {podium.map((datum) => (
          <li
            key={datum.version}
            className="release-ranking__podium-item"
            data-rank={datum.rank}
          >
            <span className="release-ranking__medal" aria-hidden="true">
              {MEDALS[datum.rank - 1]}
            </span>
            <span className="release-ranking__version">{datum.version}</span>
            <span className="release-ranking__gain">
              {formatRankingGain(datum.installsGained)} installs
            </span>
          </li>
        ))}
      </ol>

      <figure className="release-ranking__chart">
        <figcaption className="release-ranking__hint">
          Bars: installs gained while each version was the newest release. The top{' '}
          {podium.length} {podium.length === 1 ? 'release is' : 'releases are'} highlighted.
        </figcaption>
        <ResponsiveContainer width="100%" height={Math.max(200, data.length * 38)}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 4, left: 0 }}
          >
            <XAxis
              type="number"
              tickFormatter={(value: number) => value.toLocaleString('en-US')}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
            />
            <YAxis
              type="category"
              dataKey="version"
              width={72}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
            />
            <Tooltip content={<RankingTooltip />} />
            <Bar
              dataKey="installsGained"
              name="Installs gained"
              radius={[0, 4, 4, 0]}
              maxBarSize={26}
            >
              {data.map((datum) => (
                <Cell
                  key={datum.version}
                  fill={
                    datum.isTop ? RELEASE_RANKING_TOP_COLOR : RELEASE_RANKING_COLOR
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </figure>
    </div>
  )
}
