import type { BenchmarkQuality } from '../../metrics/benchmarks'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  quality: BenchmarkQuality
  className?: string
}

/**
 * Snapshot-quality badge (P7-13).
 *
 * Always states how many snapshots exist and whether the growth window is full,
 * so a chart can never imply precision the data does not have. Low peer coverage
 * is a separate visible note instead of a hidden tooltip.
 */
export default function BenchmarkQualityBadge({ quality, className }: Props) {
  return (
    <span className={['benchmark-quality', className].filter(Boolean).join(' ')}>
      <span
        className={`benchmark-quality__badge benchmark-quality__badge--${quality.status}`}
        role="status"
        data-tooltip={measureTitle('benchmarkQuality')}
      >
        {quality.label}
      </span>
      {quality.lowCoverage && (
        <span className="benchmark-quality__coverage">
          Limited peer coverage
        </span>
      )}
    </span>
  )
}
