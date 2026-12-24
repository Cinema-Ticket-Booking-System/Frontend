import apiClient from "../apiClient";
import { setAccessToken } from "../authStorage";
import { PASSWORD_RESET_TTL_SECONDS } from "../authConstants";
import { mapAuthUser, toAuthResult } from "../authMappers";

function extractApiMessage(error, fallback) {
  return error?.message || fallback;
}

function toPasswordResetResult(data, fallbackMessage) {
  return {
    message:
      (typeof data === "string" && data.trim()) ||
      data?.message ||
      fallbackMessage,
    expiresInSeconds:
      data?.expiresInSeconds ??
      data?.expiresIn ??
      PASSWORD_RESET_TTL_SECONDS,
  };
}

async function loginWithBackend({ email, password }) {
  const { data } = await apiClient.post("/auth/login", { email, password });
  const token = data?.accessToken || data?.token || null;
  if (!token) {
    throw new Error("Login response did not include an access token.");
  }
  // POST /auth/login sets the HttpOnly refresh cookie and may return only
  // { accessToken } (docs) or also { user } (live backend). Hydrate via
  // GET /users/me whenever the body omits the user profile.
  let user = data?.user || null;
  if (!user) {
    const { data: me } = await apiClient.get("/users/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    user = me;
  }
  // Keep the access token in memory only; the refresh token never leaves the
  // browser-managed HttpOnly cookie.
  setAccessToken(token);
  return {
    ...toAuthResult(data),
    token,
    user: mapAuthUser(user || {}),
  };
}

export async function login(credentials = {}) {
  try {
    return await loginWithBackend({
      email: String(credentials.email || "").trim(),
      password: credentials.password,
    });
  } catch (error) {
    throw new Error(extractApiMessage(error, "Invalid email or password"), {
      cause: error,
    });
  }
}

export async function logout() {
  try {
    await apiClient.post("/auth/logout");
  } catch {
    // Sign-out stays local even when the API is unreachable.
  }
}

export async function logoutAll() {
  const { data } = await apiClient.post("/auth/logout-all");
  return data;
}

export async function verifyEmail(token) {
  const { data } = await apiClient.post("/auth/verify-email", {
    token: String(token || "").trim(),
  });
  return data;
}

export async function resendVerification(normalizedEmail) {
  const { data } = await apiClient.post("/auth/resend-verification", {
    email: normalizedEmail,
  });
  return data;
}

export async function register(payload = {}) {
  const trimmedEmail = String(payload.email || "")
    .trim()
    .toLowerCase();

  try {
    // `/auth/register` only returns the created user (no token), so sign in
    // straight after to keep the register tab a one-step flow.
    await apiClient.post("/auth/register", {
      name: String(payload.name || "").trim(),
      email: trimmedEmail,
      password: payload.password,
    });
    return await loginWithBackend({
      email: trimmedEmail,
      password: payload.password,
    });
  } catch (error) {
    throw new Error(
      extractApiMessage(
        error,
        "Unable to create your account. Please try again.",
      ),
      { cause: error },
    );
  }
}

export async function forgotPassword(normalizedEmail) {
  try {
    const { data } = await apiClient.post("/auth/forgot-password", {
      email: normalizedEmail,
    });
    return toPasswordResetResult(
      data,
      "If an account exists for that email, a password reset link has been sent.",
    );
  } catch (error) {
    throw new Error(
      extractApiMessage(
        error,
        "We could not send the reset link. Please try again shortly.",
      ),
      { cause: error },
    );
  }
}

export async function resetPassword({ token, newPassword, confirmPassword }) {
  try {
    const { data } = await apiClient.post("/auth/reset-password", {
      token,
      newPassword,
      confirmPassword: confirmPassword ?? newPassword,
    });
    return toPasswordResetResult(
      data,
      "Your password has been updated. Sign in with your new password.",
    );
  } catch (error) {
    throw new Error(
      extractApiMessage(
        error,
        "We could not reset your password. Request a new link and try again.",
      ),
      { cause: error },
    );
  }
}
