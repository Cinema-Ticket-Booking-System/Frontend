import apiClient from "../apiClient";
import { mapAuthUser } from "../authMappers";

// Admin user management (live API). Endpoints verified against /v3/api-docs:
//   GET   /users?page&size&search  -> UserPageResponse
//   GET   /users/{id}             -> AdminUserResponse
//   PATCH /users/{id}/role        -> { role: "ADMIN"|"STAFF"|"CUSTOMER" }
//   PATCH /users/{id}/status      -> { enabled: boolean }

export const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "STAFF", label: "Staff / Scanner" },
  { value: "CUSTOMER", label: "Customer" },
];

function mapAdminUser(u = {}) {
  return {
    id: u.id === undefined || u.id === null ? u.id : String(u.id),
    name: u.name || "",
    email: u.email || "",
    role: String(u.role || "CUSTOMER").toUpperCase(),
    enabled: u.enabled !== false,
    emailVerified: Boolean(u.emailVerified),
    emailVerifiedAt: u.emailVerifiedAt || null,
    createdAt: u.createdAt || null,
    avatarUrl: u.avatarUrl || "",
  };
}

export async function getUsers({ page = 0, size = 10, search = "" } = {}) {
  const params = { page, size };
  if (search) params.search = search;
  const { data } = await apiClient.get("/users", { params });
  const content = Array.isArray(data?.content) ? data.content.map(mapAdminUser) : [];
  return {
    content,
    page: Number(data?.page ?? page),
    size: Number(data?.size ?? size),
    totalElements: Number(data?.totalElements ?? content.length),
    totalPages: Number(data?.totalPages ?? 1),
    first: data?.first !== false,
    last: data?.last !== false,
  };
}

export async function getUserById(id) {
  const { data } = await apiClient.get(`/users/${encodeURIComponent(id)}`);
  return mapAdminUser(data);
}

export async function updateUserRole(id, role) {
  const { data } = await apiClient.patch(`/users/${encodeURIComponent(id)}/role`, {
    role: String(role || "").toUpperCase(),
  });
  return mapAdminUser(data);
}

export async function updateUserStatus(id, enabled) {
  const { data } = await apiClient.patch(`/users/${encodeURIComponent(id)}/status`, {
    enabled: Boolean(enabled),
  });
  return mapAdminUser(data);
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
