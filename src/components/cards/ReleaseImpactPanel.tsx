import { useState } from 'react';
import type { ReleaseImpact } from '../../metrics/releaseCorrelation';
import { computeReleaseCadence } from '../../metrics/releaseCadence';
import {
  buildGithubCompareUrl,
  previousVersionMap,
} from '../../utils/releaseLinks';
import ReleaseImpactChart from '../charts/ReleaseImpactChart';
import { measureTitle } from '../../metrics/measureDocs';

export type SortField = keyof Pick<
  ReleaseImpact,
  | 'installsGained'
  | 'installsPerDay'
  | 'daysElapsed'
  | 'installsAtRelease'
  | 'downloadsPerDay'
>;

interface Props {
  impacts: ReleaseImpact[];
  githubRepo?: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDays(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export default function ReleaseImpactPanel({ impacts, githubRepo }: Props) {
  const [sortField, setSortField] = useState<SortField>('installsGained');
  const [sortAsc, setSortAsc] = useState(false);

  if (impacts.length === 0) {
    return (
      <section className="release-section" aria-label="Release Impact">
        <h2>Release Impact</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>No release data available yet.</p>
      </section>
    );
  }

  const sorted = [...impacts].sort((a, b) => {
    const aVal = a[sortField];
    const bVal = b[sortField];
    // Null values sort last regardless of direction
    if (aVal === null && bVal === null) return 0;
    if (aVal === null) return 1;
    if (bVal === null) return -1;
    const diff = aVal - bVal;
    return sortAsc ? diff : -diff;
  });

  // Version → previous version map (sorted by publish date ascending), shared
  // with the per-release drill-down so both build identical compare links.
  const prevVersionMap = previousVersionMap(impacts);

  const handleSort = (field: SortField) => {
    if (field === sortField) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const sortIndicator = (field: SortField) => {
    if (field !== sortField) return null;
    return sortAsc ? ' ▲' : ' ▼';
  };

  // Release cadence is derived from the same release list the table renders, so
  // the summary and the rows can never disagree.
  const cadence = computeReleaseCadence(impacts);
  const { averageDaysBetweenReleases, longestHiatus } = cadence;

  return (
    <section className="release-section" aria-label="Release Impact">
      <h2>Release Impact</h2>
      <ReleaseImpactChart impacts={impacts} />
      <div className="release-cadence" role="group" aria-label="Release cadence">
        <div className="release-cadence__item">
          <p className="release-cadence__label" data-tooltip={measureTitle('releaseHiatus')}>Longest Hiatus</p>
          <p className="release-cadence__value" data-testid="release-longest-hiatus">
            {longestHiatus ? formatDays(longestHiatus.days) : 'N/A'}
          </p>
          <p className="release-cadence__detail">
            {longestHiatus
              ? `${longestHiatus.fromVersion} → ${longestHiatus.toVersion} · ${formatDate(
                  longestHiatus.fromPublishedAt
                )} → ${formatDate(longestHiatus.toPublishedAt)}`
              : 'Needs at least two releases'}
          </p>
        </div>
        <div className="release-cadence__item">
          <p className="release-cadence__label" data-tooltip={measureTitle('releaseInterval')}>Avg. Release Interval</p>
          <p className="release-cadence__value" data-testid="release-avg-interval">
            {averageDaysBetweenReleases !== null
              ? formatDays(Number(averageDaysBetweenReleases.toFixed(1)))
              : 'N/A'}
          </p>
          <p className="release-cadence__detail">
            {averageDaysBetweenReleases !== null
              ? `Based on ${cadence.releaseCount} releases`
              : 'Needs at least two releases'}
          </p>
        </div>
      </div>
      <table className="release-table">
        <thead>
          <tr>
            <th>Version</th>
            <th>Released</th>
            <th
              style={{ cursor: 'pointer' }}
              onClick={() => handleSort('installsAtRelease')}
              data-tooltip={measureTitle('releaseInstallsAtRelease')}
            >
              Installs at Release{sortIndicator('installsAtRelease')}
            </th>
            <th
              style={{ cursor: 'pointer' }}
              onClick={() => handleSort('installsGained')}
              data-tooltip={measureTitle('releaseInstallsGained')}
            >
              Installs Gained{sortIndicator('installsGained')}
            </th>
            <th
              style={{ cursor: 'pointer' }}
              onClick={() => handleSort('daysElapsed')}
              data-tooltip={measureTitle('releaseDaysActive')}
            >
              Days Active{sortIndicator('daysElapsed')}
            </th>
            <th
              style={{ cursor: 'pointer' }}
              onClick={() => handleSort('installsPerDay')}
              data-tooltip={measureTitle('releaseInstallsPerDay')}
            >
              Installs/Day{sortIndicator('installsPerDay')}
            </th>
            <th
              style={{ cursor: 'pointer' }}
              onClick={() => handleSort('downloadsPerDay')}
              data-tooltip={measureTitle('releaseDownloadsPerDay')}
            >
              Downloads/Day{sortIndicator('downloadsPerDay')}
            </th>
            {githubRepo && <th>Diff</th>}
          </tr>
        </thead>
        <tbody>
          {sorted.map((impact, index) => {
            const isTop = index === 0;
            const prevVersion = prevVersionMap.get(impact.version);
            return (
              <tr
                key={impact.version}
                className={isTop ? 'top-release' : undefined}
                style={
                  isTop
                    ? { backgroundColor: 'rgba(34, 197, 94, 0.15)' }
                    : undefined
                }
              >
                <td>{impact.version}</td>
                <td>{formatDate(impact.publishedAt)}</td>
                <td>{impact.installsAtRelease.toLocaleString()}</td>
                <td>{impact.installsGained.toLocaleString()}</td>
                <td>{impact.daysElapsed}</td>
                <td>{impact.installsPerDay.toFixed(1)}</td>
                <td>
                  {impact.downloadsPerDay === null
                    ? 'N/A'
                    : impact.downloadsPerDay.toFixed(1)}
                </td>
                {githubRepo && (
                  <td>
                    <a
                      href={buildGithubCompareUrl(
                        githubRepo,
                        prevVersion,
                        impact.version
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View diff
                    </a>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
