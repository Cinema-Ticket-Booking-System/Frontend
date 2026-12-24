import apiClient from "../apiClient";
import { toListPayload, toLong, unsupportedLiveApi } from "./helpers";
import { mapShowtimeResponse } from "./showtimesApi";

const SEAT_TIER_KEYS = new Set([
  "STANDARD",
  "SWEET_SPOT",
  "VIP_RECLINER",
  "ADA_ACCESSIBLE",
]);

const TIER_FALLBACK_LABELS = {
  STANDARD: "Standard",
  SWEET_SPOT: "Sweet Spot",
  VIP_RECLINER: "VIP Recliner",
  ADA_ACCESSIBLE: "ADA Accessible",
};

function isNumericId(value) {
  return /^\d+$/.test(String(value ?? "").trim());
}

// ---------------------------------------------------------------------------
// Showtime Seat Map & Holds API (module: cinelux-seats)
// Seat identifiers here are labels such as "A1".
// ---------------------------------------------------------------------------

/**
 * Live SeatMapView built from the runtime backend contract:
 * GET /showtimes/{id} + GET /auditoriums/{auditoriumId}/seat-layout +
 * GET /seat-holds/showtimes/{id}/unavailable-seats.
 *
 * The runtime has no per-showtime /seats endpoint and no per-seat pricing on
 * the showtime, so every seat is priced at the showtime base price (what the
 * backend charges per booking item) and unavailable seats are marked as
 * "SOLD" ("Sold / Reserved") because the API does not distinguish active holds
 * from booked seats.
 */
export async function getSeatMap(showtimeId) {
  const id = toLong(showtimeId);
  const { data: rawShowtime } = await apiClient.get(`/showtimes/${id}`);
  const showtime = mapShowtimeResponse(rawShowtime);
  const auditoriumId = rawShowtime?.auditoriumId ?? rawShowtime?.hallId;
  if (auditoriumId === undefined || auditoriumId === null || auditoriumId === "") {
    throw new Error("This showtime is not linked to an auditorium.");
  }

  let auditorium;
  let seatLayout;
  let unavailableIds;
  try {
    [{ data: auditorium }, seatLayout, unavailableIds] = await Promise.all([
      apiClient
        .get(`/auditoriums/${toLong(auditoriumId)}`)
        .catch(() => ({ data: null })),
      getAuditoriumSeatLayout(auditoriumId),
      getUnavailableSeats(id),
    ]);
  } catch (error) {
    if (error?.status === 401 || error?.status === 403) {
      const authError = new Error(
        "Sign in to view live seat availability for this showtime.",
      );
      authError.status = error.status;
      authError.isApiError = true;
      throw authError;
    }
    throw error;
  }

  const rows = Array.isArray(seatLayout?.rows) ? seatLayout.rows : [];
  const unavailable = new Set(
    toListPayload(unavailableIds)
      .map((seatId) => Number(seatId))
      .filter((seatId) => Number.isFinite(seatId)),
  );
  const basePrice = Number(showtime.basePrice ?? showtime.price ?? 0);
  const auditoriumTiers =
    auditorium?.pricingTiers && typeof auditorium.pricingTiers === "object"
      ? auditorium.pricingTiers
      : {};
  const tierKeys = Object.keys(auditoriumTiers).filter((key) =>
    SEAT_TIER_KEYS.has(key),
  );
  const fallbackTier = tierKeys.includes("STANDARD")
    ? "STANDARD"
    : tierKeys[0] || "STANDARD";

  const usedTiers = new Set();
  const seats = [];
  let maxSeatNumber = 0;

  for (const row of rows) {
    const rowLabel = String(row?.row || "");
    const rowSeats = Array.isArray(row?.seats) ? row.seats : [];
    rowSeats.forEach((seat, index) => {
      const seatNumber = Number(seat?.number);
      const column =
        Number.isFinite(seatNumber) && seatNumber > 0 ? seatNumber : index + 1;
      maxSeatNumber = Math.max(maxSeatNumber, column);

      const rawType = String(seat?.seatType || "").toUpperCase();
      let tier = SEAT_TIER_KEYS.has(rawType) ? rawType : fallbackTier;
      if (seat?.accessible && auditoriumTiers.ADA_ACCESSIBLE) {
        tier = "ADA_ACCESSIBLE";
      }
      if (!SEAT_TIER_KEYS.has(tier)) tier = "STANDARD";
      usedTiers.add(tier);

      const numericSeatId = Number(seat?.id);
      seats.push({
        id: String(seat?.label || `${rowLabel}${column}`),
        row: rowLabel,
        col: column,
        tier,
        price: Number(auditoriumTiers[tier]?.price) || basePrice,
        status: unavailable.has(numericSeatId) ? "SOLD" : "AVAILABLE",
        accessible: Boolean(seat?.accessible),
      });
    });
  }

  const columns =
    Number(auditorium?.columnCount) ||
    maxSeatNumber ||
    Math.max(
      1,
      ...rows.map((row) => (Array.isArray(row?.seats) ? row.seats.length : 0)),
    );
  const pricingTiers = {};
  for (const tier of usedTiers) {
    const meta = auditoriumTiers[tier];
    pricingTiers[tier] = {
      label: meta?.label || TIER_FALLBACK_LABELS[tier] || tier,
      price: Number(meta?.price) || basePrice,
    };
  }
  if (Object.keys(pricingTiers).length === 0) {
    pricingTiers[fallbackTier] = {
      label:
        auditoriumTiers[fallbackTier]?.label ||
        TIER_FALLBACK_LABELS[fallbackTier] ||
        fallbackTier,
      price: Number(auditoriumTiers[fallbackTier]?.price) || basePrice,
    };
  }

  const hallName =
    auditorium?.name ||
    rawShowtime?.auditoriumName ||
    showtime.hallName ||
    `Hall ${auditoriumId}`;
  const showtimeLabel = [showtime.movieTitle, showtime.date, showtime.startTime]
    .filter(Boolean)
    .join(" • ");

  return {
    showtimeId: String(showtime.id ?? id),
    movieId: showtime.movieId,
    movieTitle: showtime.movieTitle,
    hallId: String(auditoriumId),
    hallName,
    curvedScreenLabel: auditorium?.curvedScreenLabel || "",
    showtimeLabel,
    holdDurationSeconds: 300,
    status: showtime.status,
    matrix: {
      rows: rows.map((row) => String(row?.row || "")),
      columns,
      aisleAfterColumn:
        Number(auditorium?.aisleAfterColumn) || Math.floor(columns / 2),
    },
    pricingTiers,
    seats,
  };
}

// The documented Showtime hold/release routes (/showtimes/{id}/hold|release)
// are not exposed by the runtime backend, so live callers must use the
// numeric-id Seat Holds API below. These names are kept only so an accidental
// call fails clearly instead of hitting a missing route.
export async function holdShowtimeSeats() {
  throw unsupportedLiveApi("Showtime seat hold (use holdSeats)");
}

export async function releaseShowtimeSeats() {
  throw unsupportedLiveApi("Showtime seat release (use releaseHoldGroup)");
}

// ---------------------------------------------------------------------------
// Seat Holds API (module: seat-holds) — numeric Long seat IDs + holdGroupId,
// required by POST /bookings { holdGroupId }.
// ---------------------------------------------------------------------------

async function resolveNumericSeatIds(showtimeId, seatIds = []) {
  if (seatIds.length > 0 && seatIds.every(isNumericId)) {
    return seatIds.map(toLong);
  }

  const showtimeKey = toLong(showtimeId);
  const { data: showtime } = await apiClient.get(`/showtimes/${showtimeKey}`);
  const auditoriumId = showtime?.auditoriumId ?? showtime?.hallId;
  if (auditoriumId === undefined || auditoriumId === null || auditoriumId === "") {
    throw new Error("This showtime is not linked to an auditorium.");
  }
  const layout = await getAuditoriumSeatLayout(auditoriumId);

  const idByLabel = new Map();
  for (const row of layout?.rows || []) {
    for (const seat of row.seats || []) {
      if (seat?.label !== undefined && seat?.id !== undefined) {
        idByLabel.set(String(seat.label).toUpperCase(), seat.id);
      }
    }
  }

  return seatIds.map((seat) => {
    const label = String(seat).toUpperCase();
    const id = idByLabel.get(label);
    if (id === undefined) {
      throw new Error(`Seat ${label} is not part of this auditorium layout.`);
    }
    return toLong(id);
  });
}

async function getAuditoriumSeatLayout(auditoriumId) {
  const { data } = await apiClient.get(
    `/auditoriums/${toLong(auditoriumId)}/seat-layout`,
  );
  return data;
}

export async function holdSeats(showtimeId, seatIds = []) {
  const numericSeatIds = await resolveNumericSeatIds(showtimeId, seatIds);
  const { data } = await apiClient.post("/seat-holds", {
    showtimeId: toLong(showtimeId),
    seatIds: numericSeatIds,
  });
  return data;
}

export async function releaseHoldGroup(holdGroupId) {
  await apiClient.delete(`/seat-holds/group/${holdGroupId}`);
  return null;
}

export async function getMySeatHolds() {
  const { data } = await apiClient.get("/seat-holds/me");
  return toListPayload(data);
}

export async function getSeatHoldGroup(holdGroupId) {
  const { data } = await apiClient.get(`/seat-holds/group/${holdGroupId}`);
  return toListPayload(data);
}

export async function getUnavailableSeats(showtimeId) {
  const { data } = await apiClient.get(
    `/seat-holds/showtimes/${toLong(showtimeId)}/unavailable-seats`,
  );
  return toListPayload(data);
}

// ---------------------------------------------------------------------------
// Seats API (module: seats) — stored auditorium seats / ADMIN CRUD.
// ---------------------------------------------------------------------------

function toSeatRequest(payload = {}) {
  const body = {};
  if (payload.auditoriumId !== undefined) {
    body.auditoriumId = toLong(payload.auditoriumId);
  }
  if (payload.rowLabel !== undefined) {
    body.rowLabel = String(payload.rowLabel).trim().toUpperCase();
  }
  if (payload.seatNumber !== undefined) {
    body.seatNumber = Number(payload.seatNumber);
  }
  if (payload.seatType !== undefined) body.seatType = payload.seatType;
  if (payload.accessible !== undefined) {
    body.accessible = Boolean(payload.accessible);
  }
  return body;
}

/** GET /seats — any authenticated role. */
export async function getSeats() {
  const { data } = await apiClient.get("/seats");
  return toListPayload(data);
}

/** GET /seats/auditorium/{auditoriumId} — any authenticated role. */
export async function getSeatsByAuditorium(auditoriumId) {
  const { data } = await apiClient.get(
    `/seats/auditorium/${toLong(auditoriumId)}`,
  );
  return toListPayload(data);
}

/** GET /seats/{id} — ADMIN. */
export async function getSeat(seatId) {
  const { data } = await apiClient.get(`/seats/${toLong(seatId)}`);
  return data;
}

/** POST /seats — ADMIN SeatRequest -> SeatResponse. */
export async function createSeat(payload = {}) {
  const { data } = await apiClient.post("/seats", toSeatRequest(payload));
  return data;
}

/** POST /seats/bulk — ADMIN SeatBulkRequest -> SeatResponse[]. */
export async function bulkCreateSeats(payload = {}) {
  const body = {};
  if (payload.auditoriumId !== undefined) {
    body.auditoriumId = toLong(payload.auditoriumId);
  }
  if (payload.seatsPerRow !== undefined) {
    body.seatsPerRow = Number(payload.seatsPerRow);
  }
  if (Array.isArray(payload.rowGroups)) {
    body.rowGroups = payload.rowGroups.map((group) => ({
      fromRow: String(group.fromRow || "").trim().toUpperCase(),
      toRow: String(group.toRow || "").trim().toUpperCase(),
      seatType: group.seatType,
    }));
  }
  if (Array.isArray(payload.accessibleSeats)) {
    body.accessibleSeats = payload.accessibleSeats.map(String);
  }
  const { data } = await apiClient.post("/seats/bulk", body);
  return toListPayload(data);
}

/** PUT /seats/{id} — ADMIN SeatRequest -> SeatResponse. */
export async function updateSeat(seatId, payload = {}) {
  const { data } = await apiClient.put(
    `/seats/${toLong(seatId)}`,
    toSeatRequest(payload),
  );
  return data;
}

/** DELETE /seats/{id} — ADMIN. */
export async function deleteSeat(seatId) {
  const { data } = await apiClient.delete(`/seats/${toLong(seatId)}`);
  return data;
}

/** DELETE /seats/auditorium/{auditoriumId} — ADMIN. */
export async function deleteAuditoriumSeats(auditoriumId) {
  const { data } = await apiClient.delete(
    `/seats/auditorium/${toLong(auditoriumId)}`,
  );
  return data;
}