export const TOKEN_KEY = "cinelux_token";
export const REFRESH_TOKEN_KEY = "cinelux_refresh_token";
export const USER_KEY = "cinelux_user";
export const REMEMBER_KEY = "cinelux_remember";

export const AUTH_SESSION_EVENT = "cinelux:auth-session";

function getStores() {
  if (typeof window === "undefined") return [];
  return [window.localStorage, window.sessionStorage];
}

function getFallbackStore() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REMEMBER_KEY) === "false"
    ? window.sessionStorage
    : window.localStorage;
}

export function readStoredSession() {
  for (const store of getStores()) {
    try {
      const token = store.getItem(TOKEN_KEY);
      const rawUser = store.getItem(USER_KEY);
      if (token && rawUser) {
        return {
          token,
          refreshToken: store.getItem(REFRESH_TOKEN_KEY),
          user: JSON.parse(rawUser),
          remembered: store === window.localStorage,
        };
      }
    } catch {
      // Ignore malformed storage entries
    }
  }
  return { token: null, refreshToken: null, user: null, remembered: true };
}

export function readAccessToken() {
  for (const store of getStores()) {
    const token = store.getItem(TOKEN_KEY);
    if (token) return token;
  }
  return null;
}

export function readRefreshToken() {
  for (const store of getStores()) {
    const token = store.getItem(REFRESH_TOKEN_KEY);
    if (token) return token;
  }
  return null;
}

export function persistSession({ token, refreshToken, user }, rememberMe = true) {
  if (typeof window === "undefined") return;

  clearSession();

  const targetStore = rememberMe ? window.localStorage : window.sessionStorage;
  targetStore.setItem(TOKEN_KEY, token);
  if (refreshToken) targetStore.setItem(REFRESH_TOKEN_KEY, refreshToken);
  targetStore.setItem(USER_KEY, JSON.stringify(user));
  window.localStorage.setItem(REMEMBER_KEY, String(Boolean(rememberMe)));
}

export function updateStoredTokens({ token, refreshToken }) {
  if (typeof window === "undefined" || !token) return;

  const activeStore =
    getStores().find((store) => store.getItem(TOKEN_KEY)) || getFallbackStore();
  if (!activeStore) return;

  activeStore.setItem(TOKEN_KEY, token);
  if (refreshToken) activeStore.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearSession() {
  for (const store of getStores()) {
    store.removeItem(TOKEN_KEY);
    store.removeItem(REFRESH_TOKEN_KEY);
    store.removeItem(USER_KEY);
  }
}

export function notifyAuthSession(detail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_EVENT, { detail }));
}

export function onAuthSessionEvent(handler) {
  if (typeof window === "undefined") return () => {};
  const listener = (event) => handler(event.detail);
  window.addEventListener(AUTH_SESSION_EVENT, listener);
  return () => window.removeEventListener(AUTH_SESSION_EVENT, listener);
}
