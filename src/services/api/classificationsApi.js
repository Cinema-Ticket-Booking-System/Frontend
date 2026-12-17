import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

function mapClassification(raw = {}) {
  return {
    id: raw.id,
    code: raw.code || "",
    name: raw.name || "",
    description: raw.description || "",
  };
}

function toClassificationBody(payload = {}, { includeDescription = true } = {}) {
  const body = {
    code: String(payload.code || "").trim(),
    name: String(payload.name || "").trim(),
  };
  if (includeDescription) {
    body.description =
      payload.description === undefined || payload.description === null
        ? ""
        : String(payload.description).trim();
  }
  return body;
}

export async function getClassifications() {
  const { data } = await apiClient.get("/classifications");
  return toListPayload(data).map(mapClassification);
}

export async function getClassification(classificationId) {
  const { data } = await apiClient.get(
    `/classifications/${toLong(classificationId)}`,
  );
  return mapClassification(data);
}

export async function createClassification(payload = {}) {
  const { data } = await apiClient.post(
    "/classifications",
    toClassificationBody(payload, {
      includeDescription: payload.description !== undefined,
    }),
  );
  return mapClassification(data);
}

export async function updateClassification(classificationId, payload = {}) {
  const { data } = await apiClient.put(
    `/classifications/${toLong(classificationId)}`,
    toClassificationBody(payload),
  );
  return mapClassification(data);
}

export async function deleteClassification(classificationId) {
  const { data } = await apiClient.delete(
    `/classifications/${toLong(classificationId)}`,
  );
  return data;
}
