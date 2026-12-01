import { useMemo } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import type { ExtensionEntry } from '../../types/schema';
import { getExtensionIconUrl } from '../../utils/icons';
import {
  DEFAULT_WORKSPACE_PATH,
  extensionWorkspaceHref,
  getWorkspaceByPath,
  matchExtensionRoute,
} from '../../routes/workspaces';
import CollapsibleSection from '../ui/CollapsibleSection';
import ExtensionSwitcher from './ExtensionSwitcher';
import WorkspaceNav from './WorkspaceNav';

interface Props {
  /** Extensions tracked by the current session user (scoped registry). */
  trackedExtensions: readonly ExtensionEntry[];
  username: string | null;
  /** True while the mobile drawer is open. */
  open: boolean;
  onNavigate: () => void;
}

interface TrackedListProps {
  extensions: readonly ExtensionEntry[];
  hrefFor: (extensionId: string) => string;
  onNavigate: () => void;
  className?: string;
}

function sortExtensions(extensions: readonly ExtensionEntry[]): ExtensionEntry[] {
  return [...extensions].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
  );
}

/** One tracked-extension link (icon + display name). */
function TrackedExtensionList({
  extensions,
  hrefFor,
  onNavigate,
  className,
}: TrackedListProps) {
  return (
    <ul className={['sidebar__list', className].filter(Boolean).join(' ')}>
      {extensions.map((extension) => (
        <li key={extension.id} className="sidebar__item">
          <NavLink
            to={hrefFor(extension.id)}
            data-tooltip={extension.displayName}
            className={({ isActive }) =>
              ['sidebar__link', isActive ? 'sidebar__link--active' : '']
                .filter(Boolean)
                .join(' ')
            }
            onClick={onNavigate}
          >
            <span className="sidebar__link-icon">
              <img
                src={getExtensionIconUrl(extension.namespace, extension.name)}
                alt=""
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
              />
            </span>
            <span className="sidebar__link-label">{extension.displayName}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * Application sidebar.
 *
 * - Portfolio routes: portfolio links + the user's tracked extensions.
 * - Extension routes: extension switcher + workspace links + collapsible
 *   "All extensions" list.
 * - Zero tracked extensions: portfolio only; the sidebar stays usable.
 *
 * The count shown next to "Your tracked extensions" is always derived from the
 * provided list — never a constant.
 */
export default function AppSidebar({
  trackedExtensions,
  username,
  open,
  onNavigate,
}: Props) {
  const location = useLocation();
  const match = matchExtensionRoute(location.pathname);
  const activeWorkspace = getWorkspaceByPath(match?.workspacePath);
  const sortedExtensions = useMemo(
    () => sortExtensions(trackedExtensions),
    [trackedExtensions]
  );
  const activeWorkspacePath = activeWorkspace?.path ?? DEFAULT_WORKSPACE_PATH;
  const discoverHref = username ? `/discover/${encodeURIComponent(username)}` : '/';

  return (
    <nav
      id="app-sidebar"
      className={['app__sidebar', open ? 'sidebar--open' : ''].filter(Boolean).join(' ')}
      aria-label="Extension navigation"
    >
      {match ? (
        <>
          <div className="sidebar__section">
            <Link
              to={`/overview${location.search}`}
              className="sidebar__back-link"
              onClick={onNavigate}
            >
              ← Back to portfolio
            </Link>
          </div>

          <div className="sidebar__section">
            <ExtensionSwitcher
              currentExtensionId={match.extensionId}
              trackedExtensions={sortedExtensions}
              activeWorkspacePath={activeWorkspacePath}
              search={location.search}
              onNavigate={onNavigate}
            />
          </div>

          <WorkspaceNav
            extensionId={match.extensionId}
            activeWorkspaceId={activeWorkspace?.id}
            search={location.search}
            onNavigate={onNavigate}
          />

          {sortedExtensions.length > 0 && (
            <CollapsibleSection
              title={`All extensions (${sortedExtensions.length})`}
              className="sidebar__section"
            >
              <TrackedExtensionList
                extensions={sortedExtensions}
                hrefFor={(extensionId) =>
                  extensionWorkspaceHref(extensionId, activeWorkspacePath, location.search)
                }
                onNavigate={onNavigate}
                className="sidebar__sublist"
              />
            </CollapsibleSection>
          )}
        </>
      ) : (
        <>
          <div className="sidebar__section">
            <span className="sidebar__section-title">Portfolio</span>
            <ul className="sidebar__list">
              <li className="sidebar__item">
                <NavLink
                  to="/overview"
                  end
                  className={({ isActive }) =>
                    ['sidebar__link', isActive ? 'sidebar__link--active' : '']
                      .filter(Boolean)
                      .join(' ')
                  }
                  onClick={onNavigate}
                >
                  <span className="sidebar__link-icon" aria-hidden="true">
                    📊
                  </span>
                  <span className="sidebar__link-label">Overview</span>
                </NavLink>
              </li>
              <li className="sidebar__item">
                <Link to={discoverHref} className="sidebar__link" onClick={onNavigate}>
                  <span className="sidebar__link-icon" aria-hidden="true">
                    🔍
                  </span>
                  <span className="sidebar__link-label">Discover</span>
                </Link>
              </li>
            </ul>
          </div>

          {sortedExtensions.length > 0 && (
            <div className="sidebar__section">
              <span className="sidebar__section-title">
                Your tracked extensions ({sortedExtensions.length})
              </span>
              <TrackedExtensionList
                extensions={sortedExtensions}
                hrefFor={(extensionId) =>
                  extensionWorkspaceHref(
                    extensionId,
                    DEFAULT_WORKSPACE_PATH,
                    location.search
                  )
                }
                onNavigate={onNavigate}
              />
            </div>
          )}
        </>
      )}
    </nav>
  );
}
