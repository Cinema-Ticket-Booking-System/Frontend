import apiClient from "../apiClient";

export async function getMovies(params = {}) {
  const { data } = await apiClient.get("/movies", { params });
  return data;
}

export async function getMovieById(id) {
  const { data } = await apiClient.get(`/movies/${id}`);
  return data;
}

export async function createMovie(payload = {}) {
  const { data } = await apiClient.post("/admin/movies", payload);
  return data;
}

export async function updateMovie(id, payload = {}) {
  const { data } = await apiClient.put(`/admin/movies/${id}`, payload);
  return data;
}

export async function deleteMovie(id) {
  const { data } = await apiClient.delete(`/admin/movies/${id}`);
  return data;
}

export async function importMovies(list = []) {
  const { data } = await apiClient.post("/admin/movies/import", {
    movies: list,
  });
  return data;
}
