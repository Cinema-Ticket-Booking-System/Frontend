import apiClient from "../apiClient";
import { toListPayload } from "./helpers";

function mapClassification(raw = {}) {
  return {
    id: raw.id,
    code: raw.code || "",
    name: raw.name || "",
    description: raw.description || "",
  };
}

export async function getClassifications() {
  const { data } = await apiClient.get("/classifications");
  return toListPayload(data).map(mapClassification);
}

export async function createClassification(payload = {}) {
  const { data } = await apiClient.post("/classifications", {
    code: String(payload.code || "").trim(),
    name: String(payload.name || "").trim(),
    description: payload.description
      ? String(payload.description).trim()
      : undefined,
  });
  return mapClassification(data);
}
