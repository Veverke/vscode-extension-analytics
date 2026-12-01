import { useState, useMemo } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useExtensionsContext } from '../contexts/ExtensionsContext'
import {
  useAllExtensionsData,
  type ExtensionSummary,
} from '../hooks/useAllExtensionsData'
import {
  usePortfolioSummary,
  formatGrowthPercent,
} from '../hooks/usePortfolioSummary'
import { toMomentumScore } from '../metrics/momentumGauge'
import { measureTitle } from '../metrics/measureDocs'
import { useUser } from '../contexts/UserContext'
import { useRegistry } from '../contexts/RegistryContext'
import Sparkline from '../components/charts/Sparkline'
import VelocityBadge from '../components/cards/VelocityBadge'
import MomentumBadge from '../components/cards/MomentumBadge'
import HealthBadge from '../components/cards/HealthBadge'
import PortfolioKpiStrip from '../components/cards/PortfolioKpiStrip'
import TopMovers from '../components/cards/TopMovers'

export type OverviewSortField =
  | 'displayName'
  | 'currentInstalls'
  | 'currentDownloads'
  | 'health'
  | 'growth30d'
  | 'velocity'
  | 'momentum'

const SKELETON_ROW_COUNT = 3

function SkeletonRow() {
  return (
    <tr className="overview__skeleton-row" aria-hidden="true">
      <td>
        <span
          className="skeleton skeleton--text"
          style={{
            width: 120,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--text"
          style={{
            width: 60,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--text"
          style={{
            width: 60,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--badge"
          style={{
            width: 70,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--badge"
          style={{
            width: 50,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--sparkline"
          style={{
            width: 80,
            height: 28,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--badge"
          style={{
            width: 50,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
      <td>
        <span
          className="skeleton skeleton--badge"
          style={{
            width: 40,
            height: 14,
            display: 'inline-block',
            background: '#e5e7eb',
            borderRadius: 4,
          }}
        />
      </td>
    </tr>
  )
}

export function sortSummaries(
  summaries: ExtensionSummary[],
  field: OverviewSortField,
  asc: boolean
): ExtensionSummary[] {
  // Unknown health/growth always sorts last, in both directions: "not collected
  // yet" must never be presented as better or worse than a measured value.
  const compareOptional = (a: number | null, b: number | null): number => {
    if (a === null && b === null) return 0
    if (a === null) return 1
    if (b === null) return -1
    const diff = a - b
    return asc ? diff : -diff
  }

  return [...summaries].sort((a, b) => {
    switch (field) {
      case 'displayName': {
        const diff = a.extension.displayName.localeCompare(
          b.extension.displayName
        )
        return asc ? diff : -diff
      }
      case 'currentInstalls':
        return asc
          ? a.currentInstalls - b.currentInstalls
          : b.currentInstalls - a.currentInstalls
      case 'currentDownloads':
        return asc
          ? a.currentDownloads - b.currentDownloads
          : b.currentDownloads - a.currentDownloads
      case 'health':
        return compareOptional(a.health?.score ?? null, b.health?.score ?? null)
      case 'growth30d':
        return compareOptional(a.growth30d ?? null, b.growth30d ?? null)
      case 'velocity':
        return asc ? a.velocity - b.velocity : b.velocity - a.velocity
      case 'momentum':
      default:
        return asc ? a.momentum - b.momentum : b.momentum - a.momentum
    }
  })
}

interface SortableThProps {
  field: OverviewSortField
  label: string
  tooltip?: string
  sortField: OverviewSortField
  sortAsc: boolean
  onSort: (field: OverviewSortField) => void
}

/**
 * Sortable column header (P9-03). The sort control is a real `<button>` inside
 * the `<th>` so the column can be sorted with the keyboard, and the current
 * direction is exposed through `aria-sort` instead of an arrow glyph alone.
 */
function SortableTh({
  field,
  label,
  tooltip,
  sortField,
  sortAsc,
  onSort,
}: SortableThProps) {
  const active = sortField === field
  return (
    <th
      scope="col"
      aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'}
      data-tooltip={tooltip}
    >
      <button
        type="button"
        className="overview-table__sort"
        onClick={() => onSort(field)}
      >
        {label}
        {active && <span aria-hidden="true">{sortAsc ? ' ▲' : ' ▼'}</span>}
      </button>
    </th>
  )
}

export default function Overview() {
  const userExtensions = useExtensionsContext()
  const { username } = useUser()
  const { all: allExtensions } = useRegistry()
  const [showAll, setShowAll] = useState(false)

  // Determine which extensions to display.
  // Only fall back to "all extensions" when there is no session user
  // (e.g. landing page) or the user explicitly toggles "show all".
  // When a username IS set, always show ONLY that user's extensions —
  // never fall back to all users' extensions just because this user
  // has none tracked yet (otherwise switching users would show the
  // previous user's extensions).
  const displayExtensions =
    showAll || !username ? allExtensions : userExtensions

  // If user has no extensions and there are tracked ones, default to showing all
  const hasTrackedExtensions = allExtensions.length > 0
  const hasUserExtensions = userExtensions.length > 0

  const { results, loading, errors } = useAllExtensionsData(displayExtensions)

  const navigate = useNavigate()

  const [sortField, setSortField] = useState<OverviewSortField>('momentum')
  const [sortAsc, setSortAsc] = useState(false)

  const sorted = useMemo(
    () => sortSummaries(results, sortField, sortAsc),
    [results, sortField, sortAsc]
  )

  const portfolio = usePortfolioSummary(results)

  // Empty registry: no table and no KPI cards, because either would imply data
  // exists. The empty state below explains how to add extensions.
  const isEmpty = !loading && displayExtensions.length === 0

  // Single-extension shortcut: navigate directly to detail page
  if (!loading && displayExtensions.length === 1 && results.length === 1) {
    return <Navigate to={`/extension/${displayExtensions[0].id}`} replace />
  }

  const handleSort = (field: OverviewSortField) => {
    if (field === sortField) {
      setSortAsc((prev) => !prev)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  return (
    <div className="overview-wrapper">
      <div className="overview-header-row">
        <h1 className="overview-header">Your Extensions</h1>
        {hasTrackedExtensions && (
          <label className="overview__toggle">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
            />
            <span className="overview__toggle-label">
              Show all tracked extensions ({allExtensions.length})
            </span>
          </label>
        )}
      </div>

      {!hasUserExtensions && !loading && (
        <div className="overview__empty">
          <p className="overview__empty-text">
            No extensions found for your GitHub username.
          </p>
          <p className="overview__empty-hint">
            {hasTrackedExtensions ? (
              <>
                <button
                  className="overview__empty-toggle"
                  onClick={() => setShowAll(true)}
                >
                  View all tracked extensions
                </button>{' '}
                or{' '}
              </>
            ) : null}
            <Link
              to={username ? `/discover/${encodeURIComponent(username)}` : '/'}
            >
              discover extensions
            </Link>{' '}
            for your account.
          </p>
        </div>
      )}

      {!isEmpty && <PortfolioKpiStrip summary={portfolio} />}

      {!isEmpty && (
        <div className="card">
          <table className="overview-table" aria-label="Extensions overview">
            <thead>
              <tr>
                <SortableTh
                  field="displayName"
                  label="Extension"
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <SortableTh
                  field="currentInstalls"
                  label="Installs"
                  tooltip={measureTitle('marketplaceInstalls')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <SortableTh
                  field="currentDownloads"
                  label="Downloads"
                  tooltip={measureTitle('openVsxDownloads')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <SortableTh
                  field="health"
                  label="Health"
                  tooltip={measureTitle('healthScore')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <SortableTh
                  field="growth30d"
                  label="30d growth"
                  tooltip={measureTitle('growth30d')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <th scope="col" data-tooltip={measureTitle('sparkline')}>
                  Trend
                </th>
                <SortableTh
                  field="velocity"
                  label="Velocity"
                  tooltip={measureTitle('velocity')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
                <SortableTh
                  field="momentum"
                  label="Momentum"
                  tooltip={measureTitle('momentumScore')}
                  sortField={sortField}
                  sortAsc={sortAsc}
                  onSort={handleSort}
                />
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: SKELETON_ROW_COUNT }).map((_, i) => (
                    <SkeletonRow key={`skeleton-${i}`} />
                  ))
                : sorted.map((summary) => (
                    <tr
                      key={summary.extension.id}
                      className="overview__row"
                      onClick={() =>
                        navigate(`/extension/${summary.extension.id}`)
                      }
                    >
                      <td>
                        <Link
                          to={`/extension/${summary.extension.id}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {summary.extension.displayName}
                        </Link>
                      </td>
                      <td>{summary.currentInstalls.toLocaleString()}</td>
                      <td>{summary.currentDownloads.toLocaleString()}</td>
                      <td>
                        {summary.health ? (
                          <HealthBadge
                            score={summary.health.score}
                            grade={summary.health.grade}
                            tooltip={summary.health.explanation}
                          />
                        ) : (
                          <span className="overview__cell-muted">—</span>
                        )}
                      </td>
                      <td>
                        {summary.growth30d === null ? (
                          <span className="overview__cell-muted">—</span>
                        ) : (
                          <span
                            className={`overview__growth overview__growth--${
                              summary.growth30d > 0
                                ? 'positive'
                                : summary.growth30d < 0
                                  ? 'negative'
                                  : 'neutral'
                            }`}
                            data-tooltip={formatGrowthPercent(summary.growth30d)}
                          >
                            {formatGrowthPercent(summary.growth30d)}
                          </span>
                        )}
                      </td>
                      <td>
                        <Sparkline points={summary.sparklinePoints} />
                      </td>
                      <td>
                        <VelocityBadge velocity={summary.velocity} />
                      </td>
                      <td>
                        <MomentumBadge
                          score={toMomentumScore(summary.momentum)}
                        />
                      </td>
                    </tr>
                  ))}
              {/* Per-row error state for extensions that failed to load */}
              {!loading &&
                Object.entries(errors).map(([extId, message]) => {
                  const ext = displayExtensions.find((e) => e.id === extId)
                  return (
                    <tr
                      key={`error-${extId}`}
                      className="overview__error-row"
                      onClick={() => ext && navigate(`/extension/${extId}`)}
                    >
                      <td>
                        {ext ? (
                          <Link
                            to={`/extension/${extId}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {ext.displayName}
                          </Link>
                        ) : (
                          extId
                        )}
                      </td>
                      <td colSpan={7}>
                        <span
                          className="overview__error-icon"
                          role="img"
                          aria-label="error"
                          data-tooltip={message}
                        >
                          ⚠️
                        </span>{' '}
                        <span className="overview__error-message">
                          {message}
                        </span>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      )}

      {!isEmpty && <TopMovers summary={portfolio} />}

      {hasUserExtensions && (
        <div className="overview__discover-cta">
          <Link
            to={username ? `/discover/${encodeURIComponent(username)}` : '/'}
            className="overview__cta-link"
          >
            ← Add more extensions to track
          </Link>
          <span className="overview__cta-hint">
            Found new extensions? Click to discover and request tracking.
          </span>
        </div>
      )}
      {!hasUserExtensions && showAll && hasTrackedExtensions && (
        <div className="overview__discover-cta">
          <Link
            to={username ? `/discover/${encodeURIComponent(username)}` : '/'}
            className="overview__cta-link"
          >
            ← Discover extensions for your GitHub account
          </Link>
        </div>
      )}
    </div>
  )
}
