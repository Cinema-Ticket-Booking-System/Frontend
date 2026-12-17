import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

function mapGenre(raw = {}) {
  return {
    id: raw.id,
    name: raw.name || "",
    description: raw.description || "",
  };
}

function toGenreBody(payload = {}, { includeDescription = true } = {}) {
  const body = { name: String(payload.name || "").trim() };
  if (includeDescription) {
    body.description =
      payload.description === undefined || payload.description === null
        ? ""
        : String(payload.description).trim();
  }
  return body;
}

export async function getGenres() {
  const { data } = await apiClient.get("/genres");
  return toListPayload(data).map(mapGenre);
}

export async function getGenre(genreId) {
  const { data } = await apiClient.get(`/genres/${toLong(genreId)}`);
  return mapGenre(data);
}

export async function createGenre(payload = {}) {
  const { data } = await apiClient.post(
    "/genres",
    toGenreBody(payload, { includeDescription: payload.description !== undefined }),
  );
  return mapGenre(data);
}

export async function updateGenre(genreId, payload = {}) {
  // PUT replaces the resource; always send description so it is not cleared.
  const { data } = await apiClient.put(
    `/genres/${toLong(genreId)}`,
    toGenreBody(payload),
  );
  return mapGenre(data);
}

export async function deleteGenre(genreId) {
  const { data } = await apiClient.delete(`/genres/${toLong(genreId)}`);
  return data;
}
