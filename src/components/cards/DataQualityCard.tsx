import { Link } from 'react-router-dom';
import type { DataQualityCheck, DataQualityReport } from '../../metrics/dataQuality';
import { measureTitle } from '../../metrics/measureDocs';
import { extensionWorkspaceHref } from '../../routes/workspaces';

interface Props {
  report: DataQualityReport;
  /** Extension the workspace links point at. */
  extensionId: string;
  /** Current query string, so the `?range=` selection survives the link. */
  search?: string;
  className?: string;
}

const STATUS_LABELS: Readonly<Record<DataQualityCheck['status'], string>> = {
  ok: 'OK',
  warning: 'Warning',
  critical: 'Critical',
};

const LEVEL_LABELS: Readonly<Record<DataQualityReport['level'], string>> = {
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
};

/**
 * Data-quality report: every checked signal with its status, the consequence of
 * the gap, and a link to the workspace that explains it.
 *
 * The score is a summary, not the message — the per-signal rows are, so a reader
 * never has to guess which channel is missing or why a number looks odd.
 */
export default function DataQualityCard({ report, extensionId, search, className }: Props) {
  return (
    <div className={['data-quality', className].filter(Boolean).join(' ')} data-level={report.level}>
      <div className="data-quality__summary">
        <span className="data-quality__score" data-tooltip={measureTitle('dataQuality')}>
          {report.score}
          <span className="data-quality__score-max">/100</span>
        </span>
        <span className={`data-quality__level data-quality__level--${report.level}`}>
          {LEVEL_LABELS[report.level]}
        </span>
        <span className="data-quality__meta">
          {report.dataPoints} samples · {Math.round(report.spanDays)} days
          {report.referenceAt ? ` · latest ${report.referenceAt.slice(0, 10)}` : ''}
        </span>
      </div>

      <ul className="data-quality__checks" aria-label="Data quality checks">
        {report.checks.map((check, index) => (
          <li
            key={`${check.id}-${index}`}
            className={`data-quality__check data-quality__check--${check.status}`}
            data-status={check.status}
          >
            <span className="data-quality__check-header">
              <span className="data-quality__check-label">{check.label}</span>
              <span className={`data-quality__status data-quality__status--${check.status}`}>
                {STATUS_LABELS[check.status]}
              </span>
            </span>
            <span className="data-quality__check-detail">{check.detail}</span>
            {check.status !== 'ok' && (
              <Link
                className="data-quality__check-link"
                to={extensionWorkspaceHref(extensionId, check.workspace, search)}
              >
                Open {check.workspace}
              </Link>
            )}
          </li>
        ))}
      </ul>

      {report.missingChannels.length > 0 && (
        <p className="data-quality__missing">
          Missing channels: {report.missingChannels.join(', ')}.
        </p>
      )}
    </div>
  );
}
