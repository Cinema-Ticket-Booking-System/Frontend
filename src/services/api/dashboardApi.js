import apiClient from "../apiClient";

export async function getDashboardMetrics(params = {}) {
  const { data } = await apiClient.get("/admin/dashboard/metrics", { params });
  return data;
}
