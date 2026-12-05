import axios from "axios";
import {
  clearSession,
  notifyAuthSession,
  readAccessToken,
  readRefreshToken,
  updateStoredTokens,
} from "./authStorage";

const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

const AUTH_FREE_PATHS = ["/auth/login", "/auth/register", "/auth/refresh"];

function isAuthFreePath(url = "") {
  return AUTH_FREE_PATHS.some((path) => url.includes(path));
}

function readTokenPair(payload = {}) {
  const body = payload?.data ?? payload;
  return {
    token: body?.token || body?.accessToken || null,
    refreshToken: body?.refreshToken || null,
  };
}

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Bare instance used for the refresh call so the 401 interceptor cannot recurse.
const refreshClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise = null;

async function requestTokenRefresh() {
  const refreshToken = readRefreshToken();
  if (!refreshToken) {
    throw new Error("No refresh token available");
  }

  const { data } = await refreshClient.post("/auth/refresh", { refreshToken });
  const nextTokens = readTokenPair(data);
  if (!nextTokens.token) {
    throw new Error("Refresh response did not include an access token");
  }

  const nextRefreshToken = nextTokens.refreshToken || refreshToken;
  updateStoredTokens({ token: nextTokens.token, refreshToken: nextRefreshToken });
  notifyAuthSession({
    type: "refreshed",
    token: nextTokens.token,
    refreshToken: nextRefreshToken,
  });

  return nextTokens.token;
}

apiClient.interceptors.request.use((config) => {
  const token = readAccessToken();
  if (token && !isAuthFreePath(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;

    if (
      !response ||
      response.status !== 401 ||
      !config ||
      config._retry ||
      isAuthFreePath(config.url)
    ) {
      return Promise.reject(error);
    }

    config._retry = true;

    try {
      // Concurrent 401s share one refresh request and all retry with the new token.
      if (!refreshPromise) {
        refreshPromise = requestTokenRefresh().finally(() => {
          refreshPromise = null;
        });
      }
      const token = await refreshPromise;

      config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
      return apiClient(config);
    } catch (refreshError) {
      clearSession();
      notifyAuthSession({ type: "expired" });
      return Promise.reject(refreshError);
    }
  },
);

export default apiClient;
