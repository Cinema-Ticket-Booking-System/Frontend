// Backend roles (ADMIN | STAFF | CUSTOMER) vs UI roles (admin | scanner | customer).
const ROLE_MAP = { ADMIN: "admin", STAFF: "scanner", CUSTOMER: "customer" };

export function sanitizeUser(user) {
  const safeUser = { ...user };
  delete safeUser.password;
  delete safeUser.refreshToken;
  return safeUser;
}

function normalizeRole(role) {
  const key = String(role || "").toUpperCase();
  return ROLE_MAP[key] || String(role || "").toLowerCase() || "customer";
}

export function mapAuthUser(user = {}) {
  return {
    ...user,
    id: user.id === undefined || user.id === null ? user.id : String(user.id),
    role: normalizeRole(user.role),
  };
}

/**
 * Backend `AuthResponse` -> `{ user, token }`. The refresh token stays in the
 * HttpOnly cookie, so live responses never read or expose one to JavaScript.
 */
export function toAuthResult(data = {}) {
  return {
    token: data.accessToken || data.token || null,
    user: mapAuthUser(data.user || {}),
  };
}
