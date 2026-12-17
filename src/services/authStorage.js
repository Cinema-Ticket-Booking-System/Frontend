export const TOKEN_KEY = "cinelux_token";
export const REFRESH_TOKEN_KEY = "cinelux_refresh_token";
export const USER_KEY = "cinelux_user";
export const REMEMBER_KEY = "cinelux_remember";

const MOCK_SESSION_KEY = "cinelux_mock_session";
const LEGACY_SESSION_KEYS = [TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY];

export const AUTH_SESSION_EVENT = "cinelux:auth-session";

const USE_MOCK_API = import.meta.env?.VITE_USE_MOCK_API !== "false";

// Live access JWTs live only in module memory. The HttpOnly refresh cookie is
// managed by the browser and is never read or copied into JavaScript.
let liveAccessToken = null;
let liveUser = null;
let liveRemembered = true;

function getStores() {
  if (typeof window === "undefined") return [];
  const stores = [];
  try {
    if (window.localStorage) stores.push(window.localStorage);
  } catch {
    // Storage can be blocked in hardened browser modes.
  }
  try {
    if (window.sessionStorage) stores.push(window.sessionStorage);
  } catch {
    // Storage can be blocked in hardened browser modes.
  }
  return stores;
}

function readRememberPreference() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(REMEMBER_KEY) !== "false";
  } catch {
    return true;
  }
}

function removeKeysFromStores(keys) {
  for (const store of getStores()) {
    for (const key of keys) {
      try {
        store.removeItem(key);
      } catch {
        // Ignore storage access errors.
      }
    }
  }
}

/** Delete token/profile artifacts written by pre-in-memory builds and old demos. */
export function purgePersistedAuth() {
  removeKeysFromStores([...LEGACY_SESSION_KEYS, MOCK_SESSION_KEY]);
}

function readMockSessionFromStore(store) {
  try {
    const raw = store.getItem(MOCK_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    return {
      token: parsed.token,
      refreshToken: parsed.refreshToken || null,
      user: parsed.user,
      remembered: store === window.localStorage,
    };
  } catch {
    return null;
  }
}

function readMockSession() {
  for (const store of getStores()) {
    const session = readMockSessionFromStore(store);
    if (session) return session;
  }
  return null;
}

function migrateLegacyMockSession() {
  for (const store of getStores()) {
    try {
      const token = store.getItem(TOKEN_KEY);
      const rawUser = store.getItem(USER_KEY);
      if (!token || !rawUser || !String(token).startsWith("mock-jwt-")) {
        continue;
      }
      const user = JSON.parse(rawUser);
      const session = {
        token,
        refreshToken: store.getItem(REFRESH_TOKEN_KEY) || null,
        user,
        remembered: store === window.localStorage,
      };
      store.setItem(
        MOCK_SESSION_KEY,
        JSON.stringify({
          token: session.token,
          refreshToken: session.refreshToken,
          user: session.user,
        }),
      );
      return session;
    } catch {
      // Ignore malformed or inaccessible legacy entries.
    }
  }
  return null;
}

function writeMockSession({ token, refreshToken, user }, rememberMe) {
  if (typeof window === "undefined") return;
  purgePersistedAuth();
  const targetStore = rememberMe ? window.localStorage : window.sessionStorage;
  try {
    targetStore.setItem(
      MOCK_SESSION_KEY,
      JSON.stringify({
        token,
        refreshToken: refreshToken || null,
        user,
      }),
    );
    window.localStorage.setItem(REMEMBER_KEY, String(Boolean(rememberMe)));
  } catch {
    // Ignore storage access errors (private mode / quota).
  }
}

export function readStoredSession() {
  const empty = {
    token: null,
    refreshToken: null,
    user: null,
    remembered: readRememberPreference(),
  };

  if (USE_MOCK_API) {
    const mockSession = readMockSession() || migrateLegacyMockSession();
    if (mockSession) {
      removeKeysFromStores(LEGACY_SESSION_KEYS);
      return mockSession;
    }
    removeKeysFromStores(LEGACY_SESSION_KEYS);
    return empty;
  }

  purgePersistedAuth();
  return {
    token: liveAccessToken,
    refreshToken: null,
    user: liveUser,
    remembered: liveRemembered,
  };
}

export function readAccessToken() {
  if (USE_MOCK_API) return readMockSession()?.token || null;
  return liveAccessToken;
}

/** Mock-only demo token read; live sessions never expose a refresh token to JS. */
export function readRefreshToken() {
  if (!USE_MOCK_API) return null;
  return readMockSession()?.refreshToken || null;
}

export function setAccessToken(token) {
  liveAccessToken = token || null;
}

export function clearAccessToken() {
  liveAccessToken = null;
}

export function updateSessionUser(user) {
  if (USE_MOCK_API) {
    const current = readMockSession();
    if (!current) return;
    const store = getStores().find((candidate) =>
      Boolean(readMockSessionFromStore(candidate)),
    );
    if (!store) return;
    try {
      store.setItem(
        MOCK_SESSION_KEY,
        JSON.stringify({
          token: current.token,
          refreshToken: current.refreshToken,
          user,
        }),
      );
    } catch {
      // Ignore storage access errors.
    }
    return;
  }
  liveUser = user || null;
}

export function persistSession({ token, refreshToken, user }, rememberMe = true) {
  if (USE_MOCK_API) {
    writeMockSession({ token, refreshToken, user }, rememberMe);
    return;
  }

  purgePersistedAuth();
  liveAccessToken = token || null;
  liveUser = user || null;
  liveRemembered = Boolean(rememberMe);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(REMEMBER_KEY, String(Boolean(rememberMe)));
    } catch {
      // Remember-me is a non-sensitive UI preference only.
    }
  }
}

export function updateStoredTokens({ token }) {
  if (!token) return;

  if (USE_MOCK_API) {
    const current = readMockSession();
    if (!current) return;
    const store = getStores().find((candidate) =>
      Boolean(readMockSessionFromStore(candidate)),
    );
    if (!store) return;
    try {
      store.setItem(
        MOCK_SESSION_KEY,
        JSON.stringify({
          token,
          refreshToken: current.refreshToken,
          user: current.user,
        }),
      );
    } catch {
      // Ignore storage access errors.
    }
    return;
  }

  setAccessToken(token);
}

export function clearSession() {
  liveAccessToken = null;
  liveUser = null;
  purgePersistedAuth();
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

if (typeof window !== "undefined") {
  liveRemembered = readRememberPreference();
  if (!USE_MOCK_API) purgePersistedAuth();
}
