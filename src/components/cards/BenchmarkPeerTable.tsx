import { useMemo, useState } from 'react'
import type { BenchmarkPeerRow } from '../../metrics/benchmarks'
import { measureTitle } from '../../metrics/measureDocs'

/**
 * Sortable peer table (P7-13, L2).
 *
 * This is the evidence behind the matrix and the percentiles: every stored peer
 * with its installs, common-window growth, rating and stars. Growth cells say
 * "collecting" when the peer has no baseline; they are never filled with 0 %.
 */

type SortKey =
  | 'displayName'
  | 'installs'
  | 'growth'
  | 'averageRating'
  | 'ratingCount'
  | 'githubStars'

type SortDirection = 'asc' | 'desc'

const COLUMNS: Array<{ key: SortKey; label: string; numeric: boolean }> = [
  { key: 'displayName', label: 'Extension', numeric: false },
  { key: 'installs', label: 'Installs', numeric: true },
  { key: 'growth', label: 'Growth', numeric: true },
  { key: 'averageRating', label: 'Rating', numeric: true },
  { key: 'ratingCount', label: 'Ratings', numeric: true },
  { key: 'githubStars', label: 'GitHub', numeric: true },
]

function compareRows(
  a: BenchmarkPeerRow,
  b: BenchmarkPeerRow,
  key: SortKey,
  direction: SortDirection
): number {
  const multiplier = direction === 'asc' ? 1 : -1
  const left = a[key]
  const right = b[key]

  // Unknown values go last in both directions: "collecting" is not the lowest
  // growth rate, it is the absence of one.
  if (left === null && right === null) return a.id.localeCompare(b.id)
  if (left === null) return 1
  if (right === null) return -1

  if (typeof left === 'string' || typeof right === 'string') {
    return multiplier * String(left).localeCompare(String(right))
  }
  return multiplier * (left - right) || a.id.localeCompare(b.id)
}

function formatGrowth(value: number | null): string {
  if (value === null) return 'collecting'
  return `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`
}

interface Props {
  rows: BenchmarkPeerRow[]
  population?: number | null
}

export default function BenchmarkPeerTable({ rows, population }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'installs',
    direction: 'desc',
  })

  const sorted = useMemo(
    () => [...rows].sort((a, b) => compareRows(a, b, sort.key, sort.direction)),
    [rows, sort]
  )

  if (rows.length === 0) {
    return <p role="status">No peers are stored for this category yet.</p>
  }

  const toggle = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? {
            key,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          }
        : { key, direction: key === 'displayName' ? 'asc' : 'desc' }
    )
  }

  return (
    <div className="peer-table">
      <p className="peer-table__hint">
        {rows.length} stored peers
        {population !== null && population !== undefined
          ? ` out of ${population.toLocaleString('en-US')} in the category`
          : ''}
        . Growth uses the same common window as the percentiles.
      </p>

      <div className="peer-table__wrap">
        <table className="peer-table__table" aria-label="Category peers">
          <thead>
            <tr>
              {COLUMNS.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sort.key === column.key
                      ? sort.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    className="peer-table__sort"
                    onClick={() => toggle(column.key)}
                    data-tooltip={
                      column.key === 'growth'
                        ? measureTitle('benchmarkPeerGrowth')
                        : undefined
                    }
                  >
                    {column.label}
                    <span aria-hidden="true">
                      {sort.key === column.key
                        ? sort.direction === 'asc'
                          ? ' ▲'
                          : ' ▼'
                        : ''}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr
                key={row.id}
                data-target={row.isTarget ? 'true' : undefined}
              >
                <th scope="row">
                  <a
                    href={`https://marketplace.visualstudio.com/items?itemName=${encodeURIComponent(
                      row.id
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {row.displayName}
                  </a>
                  {row.isTarget && <span className="peer-table__you"> (you)</span>}
                  <span className="peer-table__id">{row.id}</span>
                </th>
                <td>{row.installs.toLocaleString('en-US')}</td>
                <td data-missing={row.growth === null ? 'true' : undefined}>
                  {formatGrowth(row.growth)}
                </td>
                <td>{row.averageRating !== null ? row.averageRating.toFixed(2) : '—'}</td>
                <td>{row.ratingCount.toLocaleString('en-US')}</td>
                <td>
                  {row.githubStars !== null
                    ? row.githubStars.toLocaleString('en-US')
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
