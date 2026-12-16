import apiClient from "../apiClient";

export async function getHalls() {
  const { data } = await apiClient.get("/auditoriums");
  return data;
}

export async function updateHallLayout(hallId, layoutPayload) {
  const { data } = await apiClient.put(
    `/admin/auditoriums/${hallId}/layout`,
    layoutPayload,
  );
  return data;
}
