import { useEffect, useState } from "react";
import { cinemaService } from "../services/cinemaService";
import {
  clearSession,
  onAuthSessionEvent,
  persistSession,
  readStoredSession,
} from "../services/authStorage";
import { AuthContext } from "./useAuth";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readStoredSession());

  useEffect(() => {
    return onAuthSessionEvent((detail) => {
      if (detail?.type === "refreshed" && detail.token) {
        setSession((current) => ({
          ...current,
          token: detail.token,
          refreshToken: detail.refreshToken ?? current.refreshToken,
        }));
      } else if (detail?.type === "expired") {
        setSession({
          token: null,
          refreshToken: null,
          user: null,
          remembered: true,
        });
      }
    });
  }, []);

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

  const register = async ({ name, email, password, phone, rememberMe = true }) => {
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

  const logout = () => {
    clearSession();
    setSession({
      token: null,
      refreshToken: null,
      user: null,
      remembered: true,
    });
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
