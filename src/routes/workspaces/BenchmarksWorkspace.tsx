import { useMemo } from 'react'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import CompetitorList from '../../components/cards/CompetitorList'
import BenchmarkPeerTable from '../../components/cards/BenchmarkPeerTable'
import BenchmarkQualityBadge from '../../components/cards/BenchmarkQualityBadge'
import LeaderboardTimeline from '../../components/charts/LeaderboardTimeline'
import PercentileBars from '../../components/charts/PercentileBars'
import PositioningMatrix from '../../components/charts/PositioningMatrix'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import EmptyState from '../../components/ui/EmptyState'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { useBenchmarks } from '../../hooks/useBenchmarks'
import {
  buildBenchmarkPeerRows,
  computeBenchmarkPercentiles,
  computeLeaderboardTimeline,
  computePositioningMatrix,
  describeBenchmarkQuality,
} from '../../metrics/benchmarks'
import { resolvePrimaryCategory } from '../../utils/category'
import type { BenchmarkPeer } from '../../types/schema'
import { buildBenchmarkKpis } from './benchmarkKpis'
import { buildBenchmarkTarget } from './benchmarkTarget'
import {
  buildDataTable,
  formatTableCount,
  formatTableDecimal,
  formatTablePercent,
} from '../../utils/chartTables'

/**
 * Benchmarks workspace — "How do I compare to others?" (P7-14/P7-15).
 *
 * L1: category + percentile KPIs and the positioning matrix.
 * L2: percentile bars, growth leaderboard, sortable peer table, and the existing
 *     live competitor comparison.
 * L3: methodology and the snapshot-quality evidence.
 *
 * Benchmark data is optional: a missing index or category file shows the
 * "collecting history" state while the competitor comparison keeps working, and
 * a failure inside this workspace can never blank Growth, Releases or Overview.
 */
export default function BenchmarksWorkspace() {
  const { extension, data, currentInstalls } = useExtensionWorkspace()
  const latest = data[data.length - 1]
  const category = resolvePrimaryCategory(extension)
  const { entry, snapshots, loading, error, missing } = useBenchmarks(category)

  const targetFallback = useMemo<BenchmarkPeer>(
    () => buildBenchmarkTarget(extension, latest),
    [extension, latest]
  )

  const percentiles = useMemo(
    () => computeBenchmarkPercentiles(snapshots, extension.id, targetFallback),
    [snapshots, extension.id, targetFallback]
  )
  const matrix = useMemo(
    () => computePositioningMatrix(snapshots, extension.id, targetFallback),
    [snapshots, extension.id, targetFallback]
  )
  const leaderboard = useMemo(
    () => computeLeaderboardTimeline(snapshots, extension.id),
    [snapshots, extension.id]
  )
  const peerRows = useMemo(
    () => buildBenchmarkPeerRows(snapshots, extension.id, targetFallback),
    [snapshots, extension.id, targetFallback]
  )
  const quality = useMemo(
    () => describeBenchmarkQuality(snapshots, entry),
    [snapshots, entry]
  )
  const kpis = useMemo(
    () => buildBenchmarkKpis({ category, percentiles, quality }),
    [category, percentiles, quality]
  )

  const hasSnapshots = snapshots.length > 0
  const participantCount = quality.peerCount

  // Positioning bubbles as a table (P9-05): the scatter alone is unreadable
  // with a screen reader, so the same points are listed with their numbers.
  const positioningTable = useMemo(
    () =>
      buildDataTable(
        'Extension positioning',
        [
          { key: 'extension', label: 'Extension' },
          { key: 'installs', label: 'Installs', align: 'end' },
          { key: 'growth', label: 'Growth', align: 'end' },
          { key: 'rating', label: 'Rating', align: 'end' },
          { key: 'ratingCount', label: 'Ratings', align: 'end' },
        ],
        matrix.points.map((point) => [
          point.isTarget ? `${point.displayName} (you)` : point.displayName,
          formatTableCount(point.installs),
          formatTablePercent(point.growthPercent),
          formatTableDecimal(point.rating),
          formatTableCount(point.ratingCount),
        ])
      ),
    [matrix.points]
  )

  return (
    <WorkspaceShell>
      {loading && (
        <SectionCard title="Category benchmarks">
          <p role="status">Loading benchmark snapshots…</p>
        </SectionCard>
      )}

      {!loading && error && (
        <SectionCard title="Category benchmarks">
          <p role="alert">
            {error} The competitor comparison below is independent and still works.
          </p>
        </SectionCard>
      )}

      {!loading && !error && (missing || !hasSnapshots) && (
        <SectionCard
          title="Category benchmarks"
          measure="benchmarkCategory"
          description="Weekly snapshots of the top peers in this extension's Marketplace category."
          actions={<BenchmarkQualityBadge quality={quality} />}
        >
          <EmptyState
            icon="🏁"
            title="Benchmark data is being collected"
            description={`No snapshot for ${category} yet. The weekly collector stores this category on its next run; install and rating percentiles appear with the first snapshot, growth and ranking after two snapshots at least 7 days apart.`}
          >
            <p className="benchmark-empty-note">
              {participantCount > 0
                ? `${participantCount} peers are already stored.`
                : 'The competitor comparison below does not depend on this dataset.'}
            </p>
          </EmptyState>
        </SectionCard>
      )}

      {!loading && !error && !missing && hasSnapshots && (
        <>
          <KpiStrip kpis={kpis} ariaLabel="Benchmark key metrics" />

          <SectionCard
            title="Extension positioning"
            measure="benchmarkPositioning"
            description="Where this extension sits by installs (log scale) and growth inside its category. Quadrants split at the category medians."
            actions={<BenchmarkQualityBadge quality={quality} />}
            dataTable={positioningTable}
          >
            <PositioningMatrix matrix={matrix} targetLabel={extension.displayName} />
          </SectionCard>

          <div className="workspace-grid workspace-grid--2">
            <SectionCard
              title="Category percentiles"
              measure="benchmarkInstallsPercentile"
              description="Install, growth, rating and GitHub-star percentiles against the stored category peers. Every row shows its sample size and snapshot date."
            >
              <PercentileBars percentiles={percentiles} />
            </SectionCard>

            <SectionCard
              title="Growth leaderboard"
              measure="benchmarkLeaderboard"
              description="Weekly install ranking of the top peers plus your extension. Ranking history starts after two snapshots at least 7 days apart."
            >
              <LeaderboardTimeline
                leaderboard={leaderboard}
                targetLabel={extension.displayName}
              />
            </SectionCard>
          </div>

          <SectionCard
            title="Peer comparison"
            measure="benchmarkPeerGrowth"
            description="Every stored peer, sortable by installs, common-window growth, rating, rating count and GitHub stars."
          >
            <BenchmarkPeerTable
              rows={peerRows}
              population={quality.population}
            />
          </SectionCard>
        </>
      )}

      <SectionCard
        title="Competitors"
        measure="competitorComparison"
        description="Compare this extension with extensions you add manually. This list is read live from the Marketplace and does not depend on the benchmark dataset."
      >
        <CompetitorList
          key={extension.id}
          extensionId={extension.id}
          yourInstalls={currentInstalls}
          yourRating={latest.marketplace.averageRating}
          yourRatingCount={latest.marketplace.ratingCount}
          yourGithubStars={latest.github?.stars ?? null}
          trackedSince={extension.trackedSince}
        />
      </SectionCard>


      <CollapsibleSection title="Methodology">
        <div className="benchmark-methodology">
          <h3>How to read these numbers</h3>
          <p>
            <strong>Benchmark data is historical.</strong> One snapshot is stored
            per weekly collector run, not every six hours. The index names the
            capture date, and every percentile shows the snapshot it came from.
            Live competitor values are separate and come from the Marketplace
            when you add a competitor.
          </p>
          <p>
            <strong>Percentiles include your extension.</strong> The rank is{' '}
            <code>(peers below + 0.5 × peers equal) / peers × 100</code>, so a
            category with one stored peer reports P50 and a limited-peer note
            instead of pretending a rank. Only the top 25 peers are stored; the
            category population is shown next to the sample size but is not the
            denominator.
          </p>
          <p>
            <strong>Growth is never invented.</strong> A peer needs a sample at
            or before the window start. The window is the shorter of 28 days and
            the collected history, and growth and ranking stay unavailable until
            two snapshots at least 7 days apart exist.
          </p>
          <p>
            <strong>Quadrants</strong> split at the category medians: Emerging
            (low installs, high growth), Rising Stars (high installs, high
            growth), Market Leaders (high installs, stable or low growth) and
            Declining (low installs, low growth). Points outside the
            −50 %/+200 % display range are clamped and counted as off-scale.
          </p>
          <p>
            <strong>Categories come from the registry.</strong> A registry{' '}
            <code>primaryCategory</code> override wins, then the first
            Marketplace category, then <code>Uncategorized</code>. Adding or
            removing a tracked extension changes the collected categories on the
            next weekly run with no UI change.
          </p>
          <p>
            <strong>Failure isolation.</strong> A failed category keeps its
            previous committed file, and the index keeps that row. A benchmark
            failure cannot break Growth, Releases or Overview, and the competitor
            comparison is always available.
          </p>
        </div>
      </CollapsibleSection>
    </WorkspaceShell>
  )
}


