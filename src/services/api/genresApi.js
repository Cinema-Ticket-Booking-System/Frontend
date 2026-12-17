import apiClient from "../apiClient";
import { toListPayload } from "./helpers";

function mapGenre(raw = {}) {
  return {
    id: raw.id,
    name: raw.name || "",
    description: raw.description || "",
  };
}

export async function getGenres() {
  const { data } = await apiClient.get("/genres");
  return toListPayload(data).map(mapGenre);
}

export async function createGenre(payload = {}) {
  const { data } = await apiClient.post("/genres", {
    name: String(payload.name || "").trim(),
    description: payload.description ? String(payload.description).trim() : undefined,
  });
  return mapGenre(data);
}
