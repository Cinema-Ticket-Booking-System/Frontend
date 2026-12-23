import axios from "axios";
import {
  clearSession,
  notifyAuthSession,
  readAccessToken,
  setAccessToken,
} from "./authStorage";
import { createCsrfStore } from "./csrf";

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
  // One XSRF mechanism: the /auth/csrf token, not axios cookie mirroring.
  xsrfCookieName: null,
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
  const fieldErrors = Array.isArray(payload?.errors)
    ? payload.errors
        .map((item) => item?.defaultMessage || item?.message || String(item))
        .filter(Boolean)
        .join("; ")
    : payload?.errors && typeof payload.errors === "object"
      ? Object.entries(payload.errors)
          .map(([field, msg]) => `${field}: ${msg}`)
          .join("; ")
      : "";
  const message =
    [payload?.message || payload?.detail || payload?.error, fieldErrors]
      .filter(Boolean)
      .join(" — ") ||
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

const csrfStore = createCsrfStore(async () => {
  const { data } = await axios.get(`${API_BASE_URL}/auth/csrf`, {
    withCredentials: true,
    timeout: 10000,
  });
  return data;
});

export const invalidateCsrfToken = () => csrfStore.invalidate();

// These calls start, rotate or end a session, so the cached token is stale.
const SESSION_BOUNDARY_ENDPOINTS = [
  "/auth/login",
  "/auth/logout",
  "/auth/logout-all",
  "/auth/reset-password",
];

// ---------------------------------------------------------------------------
// Refresh — isRefreshing + failedQueue so concurrent 401s share one refresh
// ---------------------------------------------------------------------------

let isRefreshing = false;
let failedQueue = [];

function processQueue(error, token = null) {
  for (const pending of failedQueue) {
    if (error) {
      pending.reject(error);
    } else {
      pending.resolve(token);
    }
  }
  failedQueue = [];
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

async function requestNewAccessToken() {
  const { headerName, token } = await csrfStore.get();
  const headers = { [headerName]: token };
  const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, null, {
    withCredentials: true,
    timeout: 10000,
    headers,
    xsrfCookieName: null,
  });
  csrfStore.invalidate();
  const accessToken = data?.accessToken;
  if (!accessToken) {
    throw new Error("Refresh response did not include an access token.");
  }
  setAccessToken(accessToken);
  notifyAuthSession({ type: "refreshed", reason: "refreshed", token: accessToken });
  return accessToken;
}

export async function refreshAccessToken({ redirect = true } = {}) {
  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    });
  }

  isRefreshing = true;
  try {
    const accessToken = await requestNewAccessToken();
    processQueue(null, accessToken);
    return accessToken;
  } catch (error) {
    const normalized = error?.isApiError ? error : normalizeApiError(error);
    csrfStore.invalidate();
    processQueue(normalized, null);
    clearSession();
    notifyAuthSession({ type: "expired", reason: "expired" });
    if (redirect) redirectToLogin();
    throw normalized;
  } finally {
    isRefreshing = false;
  }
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
    // A bootstrap failure rejects the mutation; it is not sent or retried.
    const csrf = await csrfStore.get();
    config.headers[csrf.headerName] = csrf.token;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    if (matchesEndpoint(response.config?.url, SESSION_BOUNDARY_ENDPOINTS)) {
      csrfStore.invalidate();
    }
    return response;
  },
  async (error) => {
    const { response, config: originalRequest } = error;

    if (
      response?.status === 403 &&
      isCsrfProtectedAuthEndpoint(originalRequest?.url)
    ) {
      csrfStore.invalidate();
    }

    const canRefresh =
      response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint(originalRequest.url) &&
      Boolean(readAccessToken());

    if (!canRefresh) {
      return Promise.reject(normalizeApiError(error));
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({
          resolve: (newToken) => {
            originalRequest._retry = true;
            originalRequest.headers = {
              ...originalRequest.headers,
              Authorization: `Bearer ${newToken}`,
            };
            resolve(apiClient(originalRequest));
          },
          reject,
        });
      });
    }

    originalRequest._retry = true;

    try {
      const accessToken = await refreshAccessToken();
      originalRequest.headers = {
        ...originalRequest.headers,
        Authorization: `Bearer ${accessToken}`,
      };
      return apiClient(originalRequest);
    } catch (refreshError) {
      return Promise.reject(
        refreshError?.isApiError ? refreshError : normalizeApiError(refreshError),
      );
    }
  },
);

export default apiClient;
