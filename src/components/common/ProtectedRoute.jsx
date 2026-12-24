import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import { getAllowedRolesForPath } from "../../config/accessControl";

export default function ProtectedRoute({ allowedRoles, currentRole }) {
  const { role } = useAuth();
  const location = useLocation();
  const activeRole = String(currentRole ?? role ?? "").toLowerCase();

  // Route-level rule from the centralized map narrows/overrides the prop.
  const routeRoles = getAllowedRolesForPath(location.pathname);
  const effectiveAllowed = routeRoles ?? allowedRoles;

  if (effectiveAllowed && (!activeRole || !effectiveAllowed.includes(activeRole))) {
    return <Navigate to="/login" state={{ from: location, denied: true }} replace />;
  }

  return <Outlet />;
}

