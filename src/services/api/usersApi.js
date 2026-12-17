import apiClient from "../apiClient";
import { mapAuthUser } from "../authMappers";
import { unsupportedLiveApi } from "./helpers";

// No user-directory endpoint is documented (only /users/me).
export async function getUsers() {
  throw unsupportedLiveApi("User directory (GET /users)");
}

export async function updateProfile(payload = {}) {
  const body = {};
  if (payload.name !== undefined) body.name = String(payload.name).trim();
  const { data } = await apiClient.patch("/users/me", body);
  return mapAuthUser(data);
}

export async function changePassword({ currentPassword, newPassword } = {}) {
  const { data } = await apiClient.patch("/users/me/password", {
    currentPassword,
    newPassword,
  });
  return data;
}

export async function fetchMe() {
  const { data } = await apiClient.get("/users/me");
  return mapAuthUser(data);
}
