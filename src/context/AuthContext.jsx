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

const EMPTY_SESSION = {
  token: null,
  refreshToken: null,
  user: null,
  remembered: true,
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readStoredSession());

  const clearSession = () => {
    clearStoredSession();
    setSession(EMPTY_SESSION);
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
    persistSession(result, rememberMe);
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
    persistSession(result, rememberMe);
    setSession({
      token: result.token,
      refreshToken: result.refreshToken ?? null,
      user: result.user,
      remembered: rememberMe,
    });
    return result;
  };

  const logout = async () => {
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

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
