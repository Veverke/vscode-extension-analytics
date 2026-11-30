import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useExtensionsContext } from '../contexts/ExtensionsContext';
import { useUser } from '../contexts/UserContext';
import {
  useCollectSchedule,
  formatCollectTime,
  COLLECT_SCHEDULE_LABEL,
} from '../hooks/useCollectSchedule';
import AppSidebar from './layout/AppSidebar';
import MobileNavToggle from './layout/MobileNavToggle';

const SIDEBAR_ID = 'app-sidebar';

export default function Layout() {
  const extensions = useExtensionsContext();
  const { username, clearUsername } = useUser();
  const { lastRun, nextRun } = useCollectSchedule(extensions);
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname, location.search]);

  // Escape closes the drawer.
  useEffect(() => {
    if (!navOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navOpen]);

  return (
    <div className="app">
      <header className="app__header">
        <MobileNavToggle
          open={navOpen}
          onToggle={() => setNavOpen((previous) => !previous)}
          controlsId={SIDEBAR_ID}
        />
        <h1 className="app__title">
          <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
            VS Code Extension Analytics
          </Link>
        </h1>
        <div className="app__collect-schedule" title={COLLECT_SCHEDULE_LABEL}>
          <span className="app__collect-schedule-item">
            <span className="app__collect-schedule-label">Last run</span>
            <span className="app__collect-schedule-value">{formatCollectTime(lastRun)}</span>
          </span>
          <span className="app__collect-schedule-separator">·</span>
          <span className="app__collect-schedule-item">
            <span className="app__collect-schedule-label">Next run</span>
            <span className="app__collect-schedule-value">{formatCollectTime(nextRun)}</span>
          </span>
        </div>
        {username && (
          <div className="app__user-bar">
            <span className="app__user-name">{username}</span>
            <Link to="/" className="app__user-switch" onClick={clearUsername}>
              Switch user
            </Link>
            <Link
              to={`/discover/${encodeURIComponent(username)}`}
              className="app__user-discover"
            >
              Discover
            </Link>
          </div>
        )}
      </header>
      <div className="app__body">
        {navOpen && (
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="Close navigation overlay"
            onClick={() => setNavOpen(false)}
          />
        )}
        <AppSidebar
          trackedExtensions={extensions}
          username={username}
          open={navOpen}
          onNavigate={() => setNavOpen(false)}
        />
        <main className="app__main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
