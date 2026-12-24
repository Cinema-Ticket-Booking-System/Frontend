import apiClient from "../apiClient";
import { computeHallTotals, makeRows } from "../../utils/hallLayout";
import { toListPayload, toLong } from "./helpers";

const AUDITORIUM_STATUS = {
  ACTIVE: "ACTIVE",
  MAINTENANCE: "MAINTENANCE",
  CLOSED: "CLOSED",
};

const UI_AUDITORIUM_STATUS = {
  ACTIVE: "Active",
  MAINTENANCE: "Maintenance",
  CLOSED: "Closed",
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

function toUiAuditoriumStatus(status) {
  const key = String(status || "").trim().toUpperCase();
  return UI_AUDITORIUM_STATUS[key] || status || "Active";
}

function roundMoney(value) {
  return Number((Number(value) || 0).toFixed(2));
}

function toApiPricingTiers(pricingTiers) {
  if (!pricingTiers || typeof pricingTiers !== "object") return undefined;
  const tiers = {};
  for (const [key, tier] of Object.entries(pricingTiers)) {
    if (!SEAT_TIER_KEYS.has(key) || !tier) continue;
    tiers[key] = {
      label: String(tier.label || key),
      price: roundMoney(tier.price),
    };
  }
  return tiers;
}

function toSpecText(value, unit) {
  if (value === undefined || value === null || value === "") return "";
  const text = String(value).trim();
  if (!text) return "";
  return /[a-z°]/i.test(text) ? text : `${text} ${unit}`;
}

function buildSpecs(raw = {}) {
  const specs = raw.specs && typeof raw.specs === "object" ? { ...raw.specs } : {};
  if (!specs.spacing && raw.seatSpacingMm !== undefined && raw.seatSpacingMm !== null) {
    specs.spacing = toSpecText(raw.seatSpacingMm, "mm");
  }
  if (!specs.aisle && raw.aisleWidthMm !== undefined && raw.aisleWidthMm !== null) {
    specs.aisle = toSpecText(raw.aisleWidthMm, "mm");
  }
  if (
    !specs.incline &&
    raw.inclineDegrees !== undefined &&
    raw.inclineDegrees !== null
  ) {
    specs.incline = `${Number(raw.inclineDegrees)}° Rake`;
  }
  return specs;
}

function normalizePricingTiers(pricingTiers) {
  if (!pricingTiers || typeof pricingTiers !== "object") return {};
  const tiers = {};
  for (const [key, tier] of Object.entries(pricingTiers)) {
    if (!SEAT_TIER_KEYS.has(key) || !tier) continue;
    tiers[key] = {
      label: String(tier.label || key),
      price: Number(tier.price) || 0,
    };
  }
  return tiers;
}

function buildMatrix(raw = {}) {
  const rawRows = Array.isArray(raw.matrix?.rows) ? raw.matrix.rows : [];
  const rawColumns = Number(raw.matrix?.columns) || 0;
  if (rawRows.length > 0 && rawColumns > 0) {
    return {
      rows: rawRows.map((row) => String(row).trim().toUpperCase()).filter(Boolean),
      columns: rawColumns,
      aisleAfterColumn:
        Number(raw.matrix.aisleAfterColumn) || Math.floor(rawColumns / 2),
    };
  }

  const rowCount = Math.min(26, Math.max(1, Number(raw.rowCount) || 8));
  const columns = Math.min(24, Math.max(1, Number(raw.columnCount) || 16));
  const aisle = Number(raw.aisleAfterColumn) || Math.floor(columns / 2);
  return {
    rows: makeRows(rowCount),
    columns,
    aisleAfterColumn: Math.min(Math.max(1, aisle), Math.max(1, columns - 1)),
  };
}

function mapSeats(seats) {
  if (!Array.isArray(seats)) return [];
  return seats
    .filter((seat) => seat && seat.id !== undefined && seat.id !== null)
    .map((seat) => {
      const tier = String(seat.tier || "STANDARD").toUpperCase();
      return {
        ...seat,
        id: String(seat.id),
        row: String(seat.row || String(seat.id).replace(/\d+$/, "")),
        col: Number(seat.col) || Number(String(seat.id).match(/\d+$/)?.[0]) || 0,
        tier,
        price: Number(seat.price) || 0,
        status: String(seat.status || "AVAILABLE").toUpperCase(),
        accessible: Boolean(seat.accessible),
      };
    });
}

/**
 * Normalizes a live AuditoriumView / AuditoriumResponse into the UI hall shape
 * used by halls.json: title-cased status, `specs` label strings, `matrix` and
 * `pricingTiers` (derived from rowCount/columnCount for create/update
 * responses, which omit the stored layout) plus derived totals.
 */
export function mapAuditoriumToHall(raw = {}) {
  const matrix = buildMatrix(raw);
  const pricingTiers = normalizePricingTiers(raw.pricingTiers);
  const seats = mapSeats(raw.seats);
  const totals = computeHallTotals({ matrix, pricingTiers, seats });
  const id = raw.id !== undefined && raw.id !== null ? String(raw.id) : "";
  const hasTotal = raw.totalSeats !== undefined && raw.totalSeats !== null && Number.isFinite(Number(raw.totalSeats));
  const hasBookable =
    raw.bookableSeats !== undefined && raw.bookableSeats !== null && Number.isFinite(Number(raw.bookableSeats));
  const hasMaxGross =
    raw.calculatedMaxGross !== undefined &&
    raw.calculatedMaxGross !== null &&
    Number.isFinite(Number(raw.calculatedMaxGross));

  return {
    ...raw,
    id,
    name: raw.name || raw.auditoriumName || `Hall ${id || ""}`.trim(),
    code: raw.code || "",
    tag: raw.tag || "Standard",
    status: toUiAuditoriumStatus(raw.status),
    features: Array.isArray(raw.features) ? raw.features.map(String) : [],
    curvedScreenLabel: raw.curvedScreenLabel || "",
    specs: buildSpecs(raw),
    matrix,
    pricingTiers,
    seats,
    totalSeats: hasTotal && Number(raw.totalSeats) > 0 ? Number(raw.totalSeats) : totals.total,
    bookableSeats: hasBookable ? Number(raw.bookableSeats) : totals.bookable,
    calculatedMaxGross: hasMaxGross ? Number(raw.calculatedMaxGross) : totals.maxGross,
    utilization: Number(raw.utilization) || 0,
  };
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
      ? payload.features
          .map((feature) => String(feature).trim())
          .filter(Boolean)
      : [];
  }
  if (payload.status !== undefined) {
    request.status = toApiAuditoriumStatus(payload.status);
  }

  const numericFields = [
    ["seatSpacingMm", payload.seatSpacingMm, 0],
    ["aisleWidthMm", payload.aisleWidthMm, 0],
    ["inclineDegrees", payload.inclineDegrees, 1],
    ["aisleAfterColumn", payload.aisleAfterColumn, 0],
    ["rowCount", payload.rowCount, 0],
    ["columnCount", payload.columnCount, 0],
  ];
  for (const [key, value, decimals] of numericFields) {
    if (value === undefined || value === null || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) {
      request[key] = decimals > 0 ? Number(number.toFixed(decimals)) : number;
    }
  }

  const tiers = toApiPricingTiers(payload.pricingTiers);
  if (tiers) request.pricingTiers = tiers;

  return request;
}

/** GET /auditoriums — public AuditoriumView[] (matrix, seats, pricingTiers). */
export async function getHalls() {
  const { data } = await apiClient.get("/auditoriums");
  return toListPayload(data).map(mapAuditoriumToHall);
}

/** GET /auditoriums/{id} — public AuditoriumView. */
export async function getHall(auditoriumId) {
  const { data } = await apiClient.get(`/auditoriums/${toLong(auditoriumId)}`);
  return mapAuditoriumToHall(data);
}

/** POST /auditoriums — ADMIN AuditoriumRequest -> AuditoriumResponse. */
export async function createHall(payload = {}) {
  const { data } = await apiClient.post(
    "/auditoriums",
    toApiAuditoriumRequest(payload),
  );
  return mapAuditoriumToHall(data);
}

/** PUT /auditoriums/{id} — ADMIN AuditoriumRequest -> AuditoriumResponse. */
export async function updateHall(auditoriumId, payload = {}) {
  const { data } = await apiClient.put(
    `/auditoriums/${toLong(auditoriumId)}`,
    toApiAuditoriumRequest(payload),
  );
  return mapAuditoriumToHall(data);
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

  if (layoutPayload.matrix && typeof layoutPayload.matrix === "object") {
    const columns = Number(layoutPayload.matrix.columns) || 0;
    body.matrix = {
      rows: Array.isArray(layoutPayload.matrix.rows)
        ? layoutPayload.matrix.rows.map((row) => String(row).trim().toUpperCase())
        : [],
      columns,
      aisleAfterColumn:
        Number(layoutPayload.matrix.aisleAfterColumn) || Math.floor(columns / 2),
    };
  }

  const tiers = toApiPricingTiers(layoutPayload.pricingTiers);
  if (tiers) body.pricingTiers = tiers;

  if (Array.isArray(layoutPayload.seats)) {
    body.seats = layoutPayload.seats
      .filter((seat) => seat && seat.id !== undefined && seat.id !== null)
      .map((seat) => ({
        id: String(seat.id),
        row: String(seat.row || String(seat.id).replace(/\d+$/, "")).toUpperCase(),
        col: Number(seat.col) || Number(String(seat.id).match(/\d+$/)?.[0]) || 0,
        tier: String(seat.tier || "STANDARD").toUpperCase(),
        status: String(seat.status || "AVAILABLE").toUpperCase() === "BLOCKED" ? "BLOCKED" : "AVAILABLE",
        accessible: Boolean(seat.accessible),
      }));
  }

  for (const key of ["totalSeats", "bookableSeats", "calculatedMaxGross"]) {
    const value = Number(layoutPayload[key]);
    if (layoutPayload[key] !== undefined && Number.isFinite(value)) {
      body[key] = key === "calculatedMaxGross" ? roundMoney(value) : value;
    }
  }

  const { data } = await apiClient.put(
    `/admin/auditoriums/${toLong(hallId)}/layout`,
    body,
  );
  return mapAuditoriumToHall(data);
}
