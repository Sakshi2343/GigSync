import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { homeFor, useAuth } from '../../context/AuthContext';
import type { Role } from '../../types';
import { PageLoader } from '../ui/Feedback';

/** Requires a logged-in user, optionally with a specific role (RBAC on the client; the API enforces it too). */
export function ProtectedRoute({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}

/** Pages like login/register redirect a logged-in user to their dashboard. */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}
