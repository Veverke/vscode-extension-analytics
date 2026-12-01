import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useExtensionsContext } from '../contexts/ExtensionsContext';
import { useUser } from '../contexts/UserContext';
import { useCollectSchedule } from '../hooks/useCollectSchedule';
import AppSidebar from './layout/AppSidebar';
import CollectSchedule from './layout/CollectSchedule';
import MobileNavToggle from './layout/MobileNavToggle';
import UserBar from './layout/UserBar';

const SIDEBAR_ID = 'app-sidebar';

export default function Layout() {
  const extensions = useExtensionsContext();
  const { username, clearUsername } = useUser();
  const { lastRun, nextRun } = useCollectSchedule(extensions);
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  /**
   * Skip link handler. The app is mounted on a hash router, so a real
   * `#main-content` href would replace the route hash and navigate away.
   * Moving focus to `<main>` gives keyboard users the same result without
   * touching the URL.
   */
  const focusMain = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    mainRef.current?.focus();
  };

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
      <a className="skip-link" href="#main-content" onClick={focusMain}>
        Skip to main content
      </a>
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
        <CollectSchedule lastRun={lastRun} nextRun={nextRun} />
        {username && (
          <UserBar username={username} onSwitchUser={clearUsername} />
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
        <main className="app__main" id="main-content" ref={mainRef} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
