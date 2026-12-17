import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

const AUDITORIUM_STATUS = {
  ACTIVE: "ACTIVE",
  MAINTENANCE: "MAINTENANCE",
  CLOSED: "CLOSED",
};

const SEAT_TIER_KEYS = new Set([
  "STANDARD",
  "SWEET_SPOT",
  "VIP_RECLINER",
  "ADA_ACCESSIBLE",
]);

function toApiAuditoriumStatus(status) {
  const key = String(status || "").trim().toUpperCase();
  return AUDITORIUM_STATUS[key] || key || undefined;
}

/**
 * Maps UI hall fields to the documented AuditoriumRequest body. UI halls keep
 * spacing/aisle/incline in `specs`, while the API expects the numeric fields.
 */
function toApiAuditoriumRequest(payload = {}) {
  const request = {};
  if (payload.name !== undefined) request.name = String(payload.name).trim();
  if (payload.code !== undefined) request.code = String(payload.code || "").trim();
  if (payload.tag !== undefined) request.tag = String(payload.tag || "").trim();
  if (payload.curvedScreenLabel !== undefined) {
    request.curvedScreenLabel = String(payload.curvedScreenLabel || "").trim();
  }
  if (payload.features !== undefined) {
    request.features = Array.isArray(payload.features)
      ? payload.features.map(String).filter(Boolean)
      : [];
  }
  if (payload.status !== undefined) {
    request.status = toApiAuditoriumStatus(payload.status);
  }

  const numericFields = [
    ["seatSpacingMm", payload.seatSpacingMm],
    ["aisleWidthMm", payload.aisleWidthMm],
    ["inclineDegrees", payload.inclineDegrees],
    ["aisleAfterColumn", payload.aisleAfterColumn],
    ["rowCount", payload.rowCount],
    ["columnCount", payload.columnCount],
  ];
  for (const [key, value] of numericFields) {
    if (value === undefined || value === null || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) request[key] = number;
  }

  if (payload.pricingTiers && typeof payload.pricingTiers === "object") {
    const tiers = {};
    for (const [key, tier] of Object.entries(payload.pricingTiers)) {
      if (!SEAT_TIER_KEYS.has(key) || !tier) continue;
      tiers[key] = {
        label: String(tier.label || key),
        price: Number(tier.price ?? 0),
      };
    }
    request.pricingTiers = tiers;
  }

  return request;
}

/** GET /auditoriums — public AuditoriumView[] (matrix, seats, pricingTiers). */
export async function getHalls() {
  const { data } = await apiClient.get("/auditoriums");
  return toListPayload(data);
}

/** GET /auditoriums/{id} — public AuditoriumView. */
export async function getHall(auditoriumId) {
  const { data } = await apiClient.get(`/auditoriums/${toLong(auditoriumId)}`);
  return data;
}

/** POST /auditoriums — ADMIN AuditoriumRequest -> AuditoriumResponse. */
export async function createHall(payload = {}) {
  const { data } = await apiClient.post(
    "/auditoriums",
    toApiAuditoriumRequest(payload),
  );
  return data;
}

/** PUT /auditoriums/{id} — ADMIN AuditoriumRequest -> AuditoriumResponse. */
export async function updateHall(auditoriumId, payload = {}) {
  const { data } = await apiClient.put(
    `/auditoriums/${toLong(auditoriumId)}`,
    toApiAuditoriumRequest(payload),
  );
  return data;
}

/** DELETE /auditoriums/{id} — ADMIN. */
export async function deleteHall(auditoriumId) {
  const { data } = await apiClient.delete(
    `/auditoriums/${toLong(auditoriumId)}`,
  );
  return data;
}

/** GET /auditoriums/{auditoriumId}/seat-layout — public SeatLayoutResponse. */
export async function getHallSeatLayout(auditoriumId) {
  const { data } = await apiClient.get(
    `/auditoriums/${toLong(auditoriumId)}/seat-layout`,
  );
  return data;
}

/** GET /catalog/auditoriums — ADMIN AuditoriumCatalogResponse[]. */
export async function getCatalogAuditoriums() {
  const { data } = await apiClient.get("/catalog/auditoriums");
  return toListPayload(data);
}

/** GET /catalog/auditoriums/{id} — ADMIN AuditoriumCatalogResponse. */
export async function getCatalogAuditorium(auditoriumId) {
  const { data } = await apiClient.get(
    `/catalog/auditoriums/${toLong(auditoriumId)}`,
  );
  return data;
}

/** PUT /admin/auditoriums/{id}/layout — ADMIN LayoutRequest -> AuditoriumView. */
export async function updateHallLayout(hallId, layoutPayload = {}) {
  const body = {};
  const allowed = [
    "matrix",
    "pricingTiers",
    "seats",
    "totalSeats",
    "bookableSeats",
    "calculatedMaxGross",
  ];
  for (const key of allowed) {
    if (layoutPayload[key] !== undefined) body[key] = layoutPayload[key];
  }
  const { data } = await apiClient.put(
    `/admin/auditoriums/${toLong(hallId)}/layout`,
    body,
  );
  return data;
}
