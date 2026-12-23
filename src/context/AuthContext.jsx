import { useEffect, useState } from "react";
import { cinemaService, isMockApi } from "../services/cinemaService";
import {
  clearSession as clearStoredSession,
  onAuthSessionEvent,
  persistSession,
  readStoredSession,
  updateSessionUser,
} from "../services/authStorage";
import { AuthContext } from "./useAuth";
import { refreshAccessToken } from "../services/apiClient";
import { queryClient } from "../services/queryClient";

const EMPTY_SESSION = {
  token: null,
  refreshToken: null,
  user: null,
  remembered: true,
};

// Live mode restores the session from the HttpOnly refresh cookie once per page
// load. The shared promise keeps StrictMode from rotating the cookie twice.
let restorePromise = null;

// Not a secret: stops a reload from reviving a session the user signed out of
// when the server logout call failed.
const SIGNED_OUT_KEY = "cinelux_signed_out";

function signedOutFlag(action) {
  try {
    if (action === "set") window.localStorage.setItem(SIGNED_OUT_KEY, "1");
    if (action === "clear") window.localStorage.removeItem(SIGNED_OUT_KEY);
    return window.localStorage.getItem(SIGNED_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function restoreSession() {
  if (signedOutFlag()) return Promise.resolve(null);
  restorePromise ??= refreshAccessToken({ redirect: false })
    .then(async (accessToken) => {
      const user = await cinemaService.fetchMe();
      updateSessionUser(user);
      return { token: accessToken, user };
    })
    .catch(() => null);
  return restorePromise;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readStoredSession());
  const [isRestoring, setIsRestoring] = useState(
    () => !isMockApi && !session.user,
  );

  useEffect(() => {
    if (!isRestoring) return undefined;
    let cancelled = false;
    restoreSession().then((restored) => {
      if (cancelled) return;
      if (restored?.user) {
        setSession((previous) => ({ ...previous, ...restored }));
      } else {
        clearStoredSession();
        setSession(EMPTY_SESSION);
      }
      setIsRestoring(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isRestoring]);

  const clearSession = () => {
    clearStoredSession();
    setSession(EMPTY_SESSION);
    queryClient.clear();
  };

  // The axios interceptor rotates the in-memory token on refresh and clears it
  // (emitting "expired" once) when refresh fails.
  useEffect(() => {
    const unsubscribe = onAuthSessionEvent((detail) => {
      const type = detail?.type || detail?.reason;
      if (type === "refreshed" && detail?.token) {
        setSession((previous) => ({ ...previous, token: detail.token }));
        return;
      }
      if (type === "expired") {
        queryClient.clear();
        setSession(EMPTY_SESSION);
      }
    });
    return unsubscribe;
  }, []);

  // Re-validate a restored access token against the live API (mock sessions
  // already carry their user object).
  useEffect(() => {
    if (isMockApi || !session.token) return undefined;

    let cancelled = false;
    cinemaService
      .fetchMe()
      .then((user) => {
        if (!cancelled && user) {
          updateSessionUser(user);
          setSession((previous) => ({ ...previous, user }));
        }
      })
      .catch((error) => {
        if (cancelled || error?.status !== 401) return;
        clearStoredSession();
        setSession(EMPTY_SESSION);
      });

    return () => {
      cancelled = true;
    };
  }, [session.token]);

  const login = async ({ email, password, rememberMe = true }) => {
    const result = await cinemaService.login({ email, password });
    queryClient.clear();
    persistSession(result, rememberMe);
    signedOutFlag("clear");
    setSession({
      token: result.token,
      refreshToken: result.refreshToken ?? null,
      user: result.user,
      remembered: rememberMe,
    });
    return result;
  };

  const register = async ({
    name,
    email,
    password,
    phone,
    rememberMe = true,
  }) => {
    const result = await cinemaService.register({
      name,
      email,
      password,
      phone,
    });
    queryClient.clear();
    persistSession(result, rememberMe);
    signedOutFlag("clear");
    setSession({
      token: result.token,
      refreshToken: result.refreshToken ?? null,
      user: result.user,
      remembered: rememberMe,
    });
    return result;
  };

  const logout = async () => {
    signedOutFlag("set");
    clearSession();
    try {
      await cinemaService.logout();
    } catch {
      // Sign-out is already complete locally.
    }
  };

  const value = {
    user: session.user,
    token: session.token,
    role: session.user?.role || null,
    isAuthenticated: Boolean(session.user && session.token),
    remembered: session.remembered,
    login,
    register,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {isRestoring ? (
        <div role="status" className="p-8 text-center">
          Restoring your session...
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
