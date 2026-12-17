import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

function isNumericId(value) {
  return /^\d+$/.test(String(value ?? "").trim());
}

// ---------------------------------------------------------------------------
// Showtime Seat Map & Holds API (module: cinelux-seats)
// Seat identifiers here are labels such as "A1".
// ---------------------------------------------------------------------------

/** GET /showtimes/{showtimeId}/seats — public SeatMapView. */
export async function getSeatMap(showtimeId) {
  const { data } = await apiClient.get(
    `/showtimes/${toLong(showtimeId)}/seats`,
  );
  return data;
}

/** POST /showtimes/{showtimeId}/hold — Bearer, body { seatIds: string[] } -> HoldView. */
export async function holdShowtimeSeats(showtimeId, seatIds = []) {
  const { data } = await apiClient.post(
    `/showtimes/${toLong(showtimeId)}/hold`,
    { seatIds: seatIds.map((seat) => String(seat)) },
  );
  return data;
}

/** POST /showtimes/{showtimeId}/release — Bearer, body { seatIds: string[] } -> ReleaseView. */
export async function releaseShowtimeSeats(showtimeId, seatIds = []) {
  const { data } = await apiClient.post(
    `/showtimes/${toLong(showtimeId)}/release`,
    { seatIds: seatIds.map((seat) => String(seat)) },
  );
  return data;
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
  const [{ data: showtime }, seatMap] = await Promise.all([
    apiClient.get(`/showtimes/${showtimeKey}`),
    getSeatMap(showtimeKey),
  ]);
  const auditoriumId =
    showtime?.auditoriumId ?? showtime?.hallId ?? seatMap?.hallId;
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
