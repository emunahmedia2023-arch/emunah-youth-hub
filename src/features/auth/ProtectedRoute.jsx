import { Navigate, Outlet } from 'react-router-dom';
import { RefreshCcw, ShieldAlert } from 'lucide-react';

import { useAuth } from './AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

export default function ProtectedRoute({ children }) {
  const { user, authLoading, signOut } = useAuth();
  const {
    selectedChurch,
    churchLoading,
    churchError,
    reloadChurchContext,
  } = useChurch();

  if (authLoading) {
    return <LoadingScreen message="Checking your account..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (churchLoading) {
    return <LoadingScreen message="Preparing your youth ministry workspace..." />;
  }

  if (churchError) {
    return (
      <main className="access-state">
        <div className="access-card">
          <ShieldAlert size={42} />

          <p className="eyebrow">Workspace Error</p>
          <h1>Could not load your youth workspace</h1>
          <p className="muted">{churchError}</p>

          <div className="form-actions">
            <button className="ghost-button" onClick={reloadChurchContext}>
              <RefreshCcw size={17} />
              Try Again
            </button>

            <button className="primary-button small" onClick={signOut}>
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!selectedChurch) {
    return (
      <main className="access-state">
        <div className="access-card">
          <ShieldAlert size={42} />

          <p className="eyebrow">No Workspace Access</p>
          <h1>Your account has no church workspace yet</h1>
          <p className="muted">
            Your login works, but this account does not have an active role in
            any church workspace. Add a role for this user in Supabase, then
            reload.
          </p>

          <div className="form-actions">
            <button className="ghost-button" onClick={reloadChurchContext}>
              <RefreshCcw size={17} />
              Reload
            </button>

            <button className="primary-button small" onClick={signOut}>
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  return children ?? <Outlet />;
}