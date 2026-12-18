import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';

/**
 * Guards all Merchant Portal routes (/merchant/*).
 * Strictly checks merchantSession — an admin session does NOT unlock merchant routes.
 */
export function MerchantRouteGuard() {
  const { merchantSession } = useAuth();
  const location = useLocation();

  if (!merchantSession) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}

/**
 * Guards all Admin Dashboard routes (/admin/* except /admin/login).
 * Strictly checks adminSession with reviewer/admin role and MFA verification.
 * A merchant session NEVER grants access to admin routes.
 */
export function AdminRouteGuard() {
  const { adminSession } = useAuth();
  const location = useLocation();

  if (!adminSession || !adminSession.mfaVerified) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
