// Centralized route-level access control for the frontend.
// Define once here; ProtectedRoute and AdminSidebar read from this map.

export const ROUTE_ACCESS = {
  "/admin": ["admin", "scanner"],
  "/admin/dashboard": ["admin", "scanner"],
  "/admin/movies": ["admin"],
  "/admin/auditoriums": ["admin"],
  "/admin/showtimes": ["admin"],
  "/admin/bookings": ["admin", "scanner"],
  "/admin/settings": ["admin"],
};

// Longest matching prefix wins (so /admin/settings beats /admin).
function matchRule(pathname) {
  const path = String(pathname || "/").replace(/\/+$/, "") || "/";
  let best = null;
  let bestLen = -1;
  for (const rule of Object.keys(ROUTE_ACCESS)) {
    if (path === rule || path.startsWith(rule + "/")) {
      if (rule.length > bestLen) { best = rule; bestLen = rule.length; }
    }
  }
  return best;
}

export function getAllowedRolesForPath(pathname) {
  const rule = matchRule(pathname);
  return rule ? ROUTE_ACCESS[rule] : null;
}

export function canAccessRoute(role, pathname) {
  const allowed = getAllowedRolesForPath(pathname);
  if (!allowed) return true; // unlisted routes are not restricted here
  return allowed.includes(String(role || "").toLowerCase());
}

