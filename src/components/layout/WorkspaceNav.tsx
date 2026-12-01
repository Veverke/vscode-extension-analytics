import { NavLink } from 'react-router-dom';
import type { WorkspaceId } from '../../routes/workspaces';
import { WORKSPACES, extensionWorkspaceHref } from '../../routes/workspaces';

interface Props {
  extensionId: string;
  /** Workspace currently displayed; drives `aria-current="page"`. */
  activeWorkspaceId?: WorkspaceId;
  /** Current query string, preserved so `?range=` survives navigation. */
  search?: string;
  onNavigate?: () => void;
}

/**
 * The seven extension workspaces, driven entirely by the frozen `WORKSPACES`
 * metadata. Adds a second navigation landmark named "Workspace navigation"
 * next to the existing "Extension navigation" landmark.
 */
export default function WorkspaceNav({
  extensionId,
  activeWorkspaceId,
  search = '',
  onNavigate,
}: Props) {
  return (
    <nav className="workspace-nav" aria-label="Workspace navigation">
      <ul className="workspace-nav__list">
        {WORKSPACES.map((workspace) => (
          <li key={workspace.id}>
            <NavLink
              to={extensionWorkspaceHref(extensionId, workspace.path, search)}
              end
              className={({ isActive }) =>
                ['workspace-nav__link', isActive ? 'workspace-nav__link--active' : '']
                  .filter(Boolean)
                  .join(' ')
              }
              aria-current={workspace.id === activeWorkspaceId ? 'page' : undefined}
              data-tooltip={`${workspace.label} — ${workspace.goal}`}
              onClick={onNavigate}
            >
              <span className="workspace-nav__icon" aria-hidden="true">
                {workspace.icon}
              </span>
              <span className="workspace-nav__label">{workspace.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
