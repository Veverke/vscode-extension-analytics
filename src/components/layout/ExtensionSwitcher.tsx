import { useNavigate } from 'react-router-dom';
import type { ExtensionEntry } from '../../types/schema';
import {
  DEFAULT_WORKSPACE_PATH,
  extensionWorkspaceHref,
} from '../../routes/workspaces';

interface Props {
  currentExtensionId: string;
  /** Display name when the extension is outside the user's tracked list. */
  currentExtensionName?: string;
  trackedExtensions: readonly ExtensionEntry[];
  /** Workspace kept when switching, e.g. `growth`. */
  activeWorkspacePath?: string;
  search?: string;
  onNavigate?: () => void;
}

/**
 * Native `<select>` switcher: keyboard operable and type-to-filter for free.
 * Switching keeps the current workspace and query string, and an extension
 * opened outside the user's tracked list is pinned as "Currently viewing".
 */
export default function ExtensionSwitcher({
  currentExtensionId,
  currentExtensionName,
  trackedExtensions,
  activeWorkspacePath = DEFAULT_WORKSPACE_PATH,
  search = '',
  onNavigate,
}: Props) {
  const navigate = useNavigate();
  const isTracked = trackedExtensions.some(
    (extension) => extension.id === currentExtensionId
  );

  return (
    <label className="extension-switcher">
      <span className="extension-switcher__label">
        Your tracked extensions ({trackedExtensions.length})
      </span>
      <select
        className="extension-switcher__select"
        aria-label="Switch extension"
        value={currentExtensionId}
        onChange={(event) => {
          const nextId = event.target.value;
          if (nextId === currentExtensionId) return;
          navigate(extensionWorkspaceHref(nextId, activeWorkspacePath, search));
          onNavigate?.();
        }}
      >
        {!isTracked && (
          <option value={currentExtensionId}>
            {currentExtensionName ?? currentExtensionId} — Currently viewing
          </option>
        )}
        {trackedExtensions.map((extension) => (
          <option key={extension.id} value={extension.id}>
            {extension.displayName}
          </option>
        ))}
      </select>
    </label>
  );
}
