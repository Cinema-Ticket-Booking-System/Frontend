import apiClient from "../apiClient";
import { readStoredSession } from "../authStorage";
import { buildDocumentedBookingView } from "../documentedBookingView";
import { mapShowtimeResponse } from "./showtimesApi";
import { toListPayload, toLong, unsupportedLiveApi } from "./helpers";

function createMetadataLoader() {
  const showtimeCache = new Map();
  const auditoriumCache = new Map();
  const layoutCache = new Map();

  const loadShowtime = (showtimeId) => {
    if (showtimeId === undefined || showtimeId === null || showtimeId === "") {
      return Promise.resolve(null);
    }
    const key = String(showtimeId);
    if (!showtimeCache.has(key)) {
      showtimeCache.set(
        key,
        apiClient
          .get(`/showtimes/${toLong(showtimeId)}`)
          .then(({ data }) => (data ? { raw: data, mapped: mapShowtimeResponse(data) } : null))
          .catch(() => null),
      );
    }
    return showtimeCache.get(key);
  };

  const loadAuditorium = (auditoriumId) => {
    if (auditoriumId === undefined || auditoriumId === null || auditoriumId === "") {
      return Promise.resolve(null);
    }
    const key = String(auditoriumId);
    if (!auditoriumCache.has(key)) {
      auditoriumCache.set(
        key,
        apiClient
          .get(`/auditoriums/${toLong(auditoriumId)}`)
          .then(({ data }) => data || null)
          .catch(() => null),
      );
    }
    return auditoriumCache.get(key);
  };

  const loadLayout = (auditoriumId) => {
    if (auditoriumId === undefined || auditoriumId === null || auditoriumId === "") {
      return Promise.resolve(null);
    }
    const key = String(auditoriumId);
    if (!layoutCache.has(key)) {
      layoutCache.set(
        key,
        apiClient
          .get(`/auditoriums/${toLong(auditoriumId)}/seat-layout`)
          .then(({ data }) => data || null)
          .catch(() => null),
      );
    }
    return layoutCache.get(key);
  };

  return async function resolveBookingMetadata(booking) {
    const showtimeEntry = await loadShowtime(booking?.showtimeId);
    const auditoriumId =
      showtimeEntry?.raw?.auditoriumId ??
      showtimeEntry?.raw?.hallId ??
      booking?.auditoriumId ??
      booking?.hallId;
    const [auditorium, seatLayout] = await Promise.all([
      loadAuditorium(auditoriumId),
      loadLayout(auditoriumId),
    ]);
    return {
      showtime: showtimeEntry?.mapped || null,
      auditorium,
      seatLayout,
    };
  };
}

async function hydrateDocumentedBooking(booking, viewer, resolveMetadata) {
  const bookingId = booking.id ?? booking.bookingId;
  const [itemsRes, ticketsRes, metadata] = await Promise.all([
    apiClient
      .get(`/booking-items/booking/${toLong(bookingId)}`)
      .then((res) => ({ ok: true, data: toListPayload(res.data) }))
      .catch(() => ({ ok: false, data: [] })),
    apiClient
      .get(`/bookings/${toLong(bookingId)}/tickets`)
      .then((res) => ({ ok: true, data: toListPayload(res.data) }))
      .catch(() => ({ ok: false, data: [] })),
    resolveMetadata(booking),
  ]);

  return buildDocumentedBookingView(booking, itemsRes.data, ticketsRes.data, {
    mock: false,
    viewer,
    showtime: metadata.showtime,
    auditorium: metadata.auditorium,
    seatLayout: metadata.seatLayout,
    itemsLoadFailed: !itemsRes.ok,
    ticketsLoadFailed: !ticketsRes.ok,
  });
}

export async function getMyBookings() {
  const viewer = readStoredSession()?.user || null;
  const { data } = await apiClient.get("/bookings/me");
  const rawBookings = toListPayload(data);
  const resolveMetadata = createMetadataLoader();
  return Promise.all(
    rawBookings.map((booking) =>
      hydrateDocumentedBooking(booking, viewer, resolveMetadata),
    ),
  );
}

/** GET /bookings/me/{bookingId} — own booking detail. */
export async function getMyBooking(bookingId) {
  const viewer = readStoredSession()?.user || null;
  const { data } = await apiClient.get(
    `/bookings/me/${toLong(bookingId)}`,
  );
  const resolveMetadata = createMetadataLoader();
  return hydrateDocumentedBooking(data, viewer, resolveMetadata);
}

// The documented backend has no admin bookings ledger route (only /bookings/me).
export async function getBookings() {
  throw unsupportedLiveApi("Admin bookings ledger (GET /bookings)");
}

export async function createBooking({ holdGroupId } = {}) {
  const { data } = await apiClient.post("/bookings", { holdGroupId });
  return data;
}

// POS/manual sale is not documented; live /bookings only accepts { holdGroupId }.
export async function createPosBooking() {
  throw unsupportedLiveApi("POS manual booking");
}

// Gate check-in must use the documented POST /tickets/check-in { ticketCode }.
export async function checkInBooking() {
  throw unsupportedLiveApi(
    "Booking-level gate check-in (use checkInTicket with /tickets/check-in)",
  );
}

// No refund route is documented by the backend.
export async function refundBooking() {
  throw unsupportedLiveApi("Booking refunds");
}

// No admin hold-release route is documented; holds release via /seat-holds/group.
export async function releaseBookingHold() {
  throw unsupportedLiveApi("Admin booking hold release");
}
