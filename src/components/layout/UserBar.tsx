import { Link } from 'react-router-dom';

interface Props {
  /** GitHub handle of the signed-in session user. */
  username: string;
  /** Clears the persisted session and returns to the landing page. */
  onSwitchUser: () => void;
}

/**
 * Signed-in user cluster in the top-right of the header.
 *
 * Styled as a single pill that matches the product theme: glass surface, glow
 * border, `--radius-full` corners, a gradient monogram avatar, and a stacked
 * "Signed in as / <handle>" identity — the same label-over-value rhythm as the
 * collection-schedule badge, but a quieter surface so the two badges do not
 * compete for attention. The two session commands live inside the cluster:
 * "Switch user" as a ghost pill and "Discover" as the primary (tinted) action.
 *
 * `data-tooltip` exposes the full handle, which matters below 640px where the
 * identity text collapses to keep the header on one line.
 */
export default function UserBar({ username, onSwitchUser }: Props) {
  // GitHub handles are ASCII, but trim/guard so a blank session never renders
  // an empty avatar circle.
  const initial = username.trim().charAt(0).toUpperCase() || '?';

  return (
    <div
      className="app__user-bar"
      role="group"
      aria-label={`Signed in as ${username}`}
      data-tooltip={username}
    >
      <span className="app__user-avatar" aria-hidden="true">
        {initial}
      </span>
      <span className="app__user-identity">
        <span className="app__user-label">Signed in as</span>
        <span className="app__user-name">{username}</span>
      </span>
      <span className="app__user-separator" aria-hidden="true" />
      <Link
        to="/"
        className="app__user-action app__user-switch"
        onClick={onSwitchUser}
      >
        <span className="app__user-action-icon" aria-hidden="true">
          ⇄
        </span>
        Switch user
      </Link>
      <Link
        to={`/discover/${encodeURIComponent(username)}`}
        className="app__user-action app__user-discover"
      >
        <span className="app__user-action-icon" aria-hidden="true">
          🔍
        </span>
        Discover
      </Link>
    </div>
  );
}
