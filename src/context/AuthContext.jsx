import { useEffect, useState } from "react";
import { cinemaService, isMockApi } from "../services/cinemaService";
import {
  clearSession as clearStoredSession,
  onAuthSessionEvent,
  persistSession,
  readStoredSession,
} from "../services/authStorage";
import { AuthContext } from "./useAuth";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readStoredSession());

  const clearSession = () => {
    clearStoredSession();
    setSession({
      token: null,
      refreshToken: null,
      user: null,
      remembered: true,
    });
  };

  // The axios interceptor already rotated/cleared tokens; just mirror it here.
  useEffect(() => {
    const unsubscribe = onAuthSessionEvent(() => {
      setSession({
        token: null,
        refreshToken: null,
        user: null,
        remembered: true,
      });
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
          setSession((previous) => ({ ...previous, user }));
        }
      })
      .catch((error) => {
        if (cancelled || error?.status !== 401) return;
        clearStoredSession();
        setSession({
          token: null,
          refreshToken: null,
          user: null,
          remembered: true,
        });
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
