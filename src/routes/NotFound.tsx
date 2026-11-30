import { Link } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import WorkspaceShell from '../components/ui/WorkspaceShell';

/** Fallback for unknown routes inside the app shell; the sidebar stays usable. */
export default function NotFound() {
  return (
    <WorkspaceShell>
      <EmptyState
        icon="🔍"
        title="Page not found"
        description="That route does not exist. Use the sidebar to pick a workspace."
      >
        <Link to="/overview">Go to the portfolio</Link>
      </EmptyState>
    </WorkspaceShell>
  );
}
