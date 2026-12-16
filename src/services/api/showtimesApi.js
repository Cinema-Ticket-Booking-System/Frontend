import apiClient from "../apiClient";

export async function getShowtimes(params = {}) {
  const { data } = await apiClient.get("/admin/showtimes", { params });
  return data;
}

export async function getShowtimeWeek(params = {}) {
  const { data } = await apiClient.get("/admin/showtimes/week", { params });
  return data;
}

export async function createShowtime(payload = {}) {
  const { data } = await apiClient.post("/admin/showtimes", payload);
  return data;
}

export async function updateShowtime(showtimeId, patch = {}) {
  const { data } = await apiClient.put(`/admin/showtimes/${showtimeId}`, patch);
  return data;
}

export async function deleteShowtime(showtimeId) {
  const { data } = await apiClient.delete(`/admin/showtimes/${showtimeId}`);
  return data;
}

export async function getMovieShowtimes(movieId, params = {}) {
  const { data } = await apiClient.get(`/movies/${movieId}/showtimes`, {
    params,
  });
  return data;
}
