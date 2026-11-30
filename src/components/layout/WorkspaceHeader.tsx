import type { WorkspaceDefinition } from '../../routes/workspaces';
import { useRangeParam } from '../../hooks/useRangeParam';
import RangePicker from './RangePicker';

interface Props {
  workspace: WorkspaceDefinition;
}

/**
 * Workspace title, the question it answers, and the shared range picker.
 * The range is written to the URL so it survives workspace navigation.
 */
export default function WorkspaceHeader({ workspace }: Props) {
  const { range, setRange } = useRangeParam();

  return (
    <header className="workspace-header">
      <div className="workspace-header__text">
        <h2 className="workspace-header__title">
          <span className="workspace-header__icon" aria-hidden="true">
            {workspace.icon}
          </span>
          {workspace.label}
        </h2>
        <p className="workspace-header__goal">{workspace.goal}</p>
      </div>
      <RangePicker value={range} onChange={setRange} />
    </header>
  );
}
