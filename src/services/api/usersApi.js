import apiClient from "../apiClient";
import { mapAuthUser } from "../authMappers";

export async function getUsers() {
  const { data } = await apiClient.get("/users");
  return data;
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
