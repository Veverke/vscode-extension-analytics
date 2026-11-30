import { useMemo, useState } from 'react';
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import { useFilteredData } from '../../hooks/useFilteredData';
import InstallsChart from '../../components/charts/InstallsChart';
import VelocityChart from '../../components/charts/VelocityChart';
import MonthlyInstallsChart from '../../components/charts/MonthlyInstallsChart';
import MonthlyTableCard from '../../components/cards/MonthlyTableCard';
import ProjectionSummary from '../../components/cards/ProjectionSummary';
import SectionCard from '../../components/ui/SectionCard';
import WorkspaceShell from '../../components/ui/WorkspaceShell';
import { computeProjection, type ProjectionResult } from '../../metrics/projections';
import { computeVelocity } from '../../metrics/velocity';
import { detectPeaks } from '../../metrics/peaks';
import { exportMonthlyCsv, exportMonthlyJson } from '../../utils/download';

function compactProjections(
  candidates: Array<ProjectionResult | null>
): ProjectionResult[] {
  return candidates.filter(
    (projection): projection is ProjectionResult => projection !== null
  );
}

/**
 * Growth workspace (P1 placeholder containing the legacy install and monthly
 * sections). Phase 3 adds cohorts, milestones, funnel, and spikes around them.
 * The range picker filters the chart history; monthly statistics always use
 * the full history.
 */
export default function GrowthWorkspace() {
  const {
    extension,
    data,
    range,
    annotations,
    releases,
    releasesLoading,
    rollups,
    rollupsLoading,
  } = useExtensionWorkspace();
  const [projectionMonths, setProjectionMonths] = useState(1);

  const filteredData = useFilteredData(data, range);
  const currentInstalls =
    filteredData[filteredData.length - 1]?.marketplace.installs ?? 0;

  const projections = useMemo(
    () =>
      compactProjections([
        computeProjection(filteredData, 'linear', projectionMonths * 30),
        computeProjection(filteredData, 'exponential', projectionMonths * 30),
      ]),
    [filteredData, projectionMonths]
  );

  const openVsxProjections = useMemo(
    () =>
      compactProjections([
        computeProjection(
          filteredData,
          'linear',
          projectionMonths * 30,
          (point) => point.openVsx?.downloads ?? 0
        ),
        computeProjection(
          filteredData,
          'exponential',
          projectionMonths * 30,
          (point) => point.openVsx?.downloads ?? 0
        ),
      ]),
    [filteredData, projectionMonths]
  );

  const peaks = useMemo(
    () => detectPeaks(computeVelocity(filteredData)),
    [filteredData]
  );

  return (
    <WorkspaceShell>
      <SectionCard
        title="Install history"
        description="Marketplace installs and Open VSX downloads for the selected range, with optional projection lines."
        actions={
          <div className="projection-controls">
            <label className="projection-label" htmlFor="projection-months">
              Projection horizon (months):
            </label>
            <input
              id="projection-months"
              className="projection-input"
              type="number"
              min={1}
              max={24}
              value={projectionMonths}
              onChange={(event) => {
                const value = Math.max(1, Math.min(24, Number(event.target.value) || 1));
                setProjectionMonths(value);
              }}
            />
            <button
              type="button"
              className="projection-reset-btn"
              onClick={() => setProjectionMonths(1)}
            >
              Reset
            </button>
          </div>
        }
      >
        <InstallsChart
          data={filteredData}
          projections={projections}
          openVsxProjections={openVsxProjections}
          peaks={peaks}
          annotations={annotations}
        />
        <ProjectionSummary
          data={filteredData}
          projectionMonths={projectionMonths}
          currentInstalls={currentInstalls}
        />
      </SectionCard>

      <SectionCard
        title="Growth Velocity"
        description="Install growth velocity over the selected range."
      >
        <VelocityChart data={filteredData} />
      </SectionCard>

      <SectionCard
        title="Monthly Statistics"
        description="Monthly rollups always cover the full collected history."
        actions={
          <div className="monthly-export-buttons">
            <button
              type="button"
              className="btn btn--sm"
              disabled={rollupsLoading}
              onClick={() => exportMonthlyCsv(rollups, extension.id, releases)}
            >
              Export Report (CSV)
            </button>
            <button
              type="button"
              className="btn btn--sm"
              disabled={rollupsLoading}
              onClick={() => exportMonthlyJson(rollups, extension.id)}
            >
              Export Raw Data (JSON)
            </button>
          </div>
        }
      >
        <MonthlyInstallsChart rollups={rollups} />
        <div style={{ marginTop: 'var(--space-md)' }}>
          <MonthlyTableCard
            rollups={rollups}
            data={data}
            releases={releasesLoading ? undefined : releases}
          />
        </div>
      </SectionCard>
    </WorkspaceShell>
  );
}
