import axios from "axios";
import {
  clearSession,
  notifyAuthSession,
  readAccessToken,
  setAccessToken,
} from "./authStorage";

const ENV = import.meta.env ?? {};
const LOCAL_API_BASE_URL = ENV.DEV
  ? "/api/v1"
  : "http://localhost:8080/api/v1";

const LOCAL_API_URL_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api(\/|$)/i;

function resolveApiBaseUrl() {
  const configured = ENV.VITE_API_BASE_URL;

  if (!configured) return LOCAL_API_BASE_URL;

  // Local-first: a localhost URL in dev is served through the Vite proxy
  // (`/api` -> VITE_API_PROXY_TARGET, default http://localhost:8080) so the
  // HttpOnly refresh cookie + CSRF cookie stay same-origin. Remote deployments
  // use the configured URL unchanged.
  if (ENV.DEV && LOCAL_API_URL_PATTERN.test(configured)) {
    return "/api/v1";
  }

  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();

const AUTH_ENDPOINTS_WITHOUT_REFRESH = [
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/refresh",
  "/auth/csrf",
  "/auth/logout",
  "/auth/logout-all",
  "/auth/verify-email",
  "/auth/resend-verification",
];

// Auth calls that never need an access token (logout-all still does).
const AUTH_ENDPOINTS_WITHOUT_BEARER = [
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/refresh",
  "/auth/csrf",
  "/auth/logout",
  "/auth/verify-email",
  "/auth/resend-verification",
];

// Documented CSRF-protected auth mutations: login/register are exempt.
const CSRF_PROTECTED_AUTH_ENDPOINTS = [
  "/auth/refresh",
  "/auth/logout",
  "/auth/logout-all",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/forgot-password",
  "/auth/reset-password",
];

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  headers: {
    "Content-Type": "application/json",
  },
});

// ---------------------------------------------------------------------------
// Error normalization — backend failures are `{timestamp,status,error,message}`
// ---------------------------------------------------------------------------

export function normalizeApiError(error) {
  const status = error?.response?.status ?? null;
  const payload = error?.response?.data;
  const retryAfter = error?.response?.headers?.["retry-after"] ?? null;
  const message =
    payload?.message ||
    payload?.error ||
    (error?.code === "ERR_NETWORK"
      ? "Cannot reach the CineLux API. Is the backend running?"
      : error?.message) ||
    "Request failed";

  const normalized = new Error(message);
  normalized.name = "ApiError";
  normalized.status = status;
  normalized.data = payload;
  normalized.retryAfter = retryAfter;
  normalized.isApiError = true;
  return normalized;
}

// ---------------------------------------------------------------------------
// CSRF — required by /auth/refresh and /auth/logout
// ---------------------------------------------------------------------------

let csrfToken = null;

async function fetchCsrfToken() {
  if (csrfToken) return csrfToken;
  const { data } = await axios.get(`${API_BASE_URL}/auth/csrf`, {
    withCredentials: true,
    timeout: 10000,
  });
  csrfToken = {
    headerName: data?.headerName || "X-XSRF-TOKEN",
    token: data?.token || null,
  };
  return csrfToken;
}

// ---------------------------------------------------------------------------
// Refresh — single-flight so parallel 401s only rotate the cookie once
// ---------------------------------------------------------------------------

let refreshPromise = null;

async function requestNewAccessToken() {
  const { headerName, token } = await fetchCsrfToken();
  const headers = token ? { [headerName]: token } : {};
  const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, null, {
    withCredentials: true,
    timeout: 10000,
    headers,
  });
  const accessToken = data?.accessToken;
  if (!accessToken) {
    throw new Error("Refresh response did not include an access token.");
  }
  setAccessToken(accessToken);
  notifyAuthSession({ type: "refreshed", reason: "refreshed", token: accessToken });
  return accessToken;
}

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = requestNewAccessToken()
      .catch((error) => {
        // Shared failure path: every waiter sees one expired notification.
        clearSession();
        notifyAuthSession({ type: "expired", reason: "expired" });
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function endpointPath(url = "") {
  return String(url)
    .split("?")[0]
    .replace(/^https?:\/\/[^/]+/i, "");
}

function matchesEndpoint(url, endpoints) {
  const path = endpointPath(url);
  return endpoints.some(
    (endpoint) => path === endpoint || path.endsWith(endpoint),
  );
}

function isAuthEndpoint(url = "") {
  return matchesEndpoint(url, AUTH_ENDPOINTS_WITHOUT_REFRESH);
}

function isBearerExemptEndpoint(url = "") {
  return matchesEndpoint(url, AUTH_ENDPOINTS_WITHOUT_BEARER);
}

function isCsrfProtectedAuthEndpoint(url = "") {
  return matchesEndpoint(url, CSRF_PROTECTED_AUTH_ENDPOINTS);
}

// ---------------------------------------------------------------------------
// Interceptors
// ---------------------------------------------------------------------------

apiClient.interceptors.request.use(async (config) => {
  const token = readAccessToken();
  if (
    token &&
    !isBearerExemptEndpoint(config.url) &&
    !config.headers.Authorization
  ) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const method = (config.method || "get").toLowerCase();
  if (
    ["post", "put", "patch", "delete"].includes(method) &&
    isCsrfProtectedAuthEndpoint(config.url)
  ) {
    try {
      const { headerName, token: csrf } = await fetchCsrfToken();
      if (csrf) config.headers[headerName] = csrf;
    } catch {
      // /auth/csrf re-issues the cookie; failing here lets the request surface
      // its own 403 instead of blocking the UI.
    }
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;

    const canRefresh =
      response?.status === 401 &&
      config &&
      !config.__cineluxRetried &&
      !isAuthEndpoint(config.url) &&
      Boolean(readAccessToken());

    if (!canRefresh) {
      return Promise.reject(normalizeApiError(error));
    }

    config.__cineluxRetried = true;

    try {
      const accessToken = await refreshAccessToken();
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${accessToken}`,
      };
      return apiClient(config);
    } catch {
      return Promise.reject(normalizeApiError(error));
    }
  },
);

export default apiClient;
