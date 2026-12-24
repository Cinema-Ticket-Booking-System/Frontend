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

/** GET /bookings/me/{bookingId} Ã¢â‚¬â€ own booking detail. */
export async function getMyBooking(bookingId) {
  const viewer = readStoredSession()?.user || null;
  const { data } = await apiClient.get(
    `/bookings/me/${toLong(bookingId)}`,
  );
  const resolveMetadata = createMetadataLoader();
  return hydrateDocumentedBooking(data, viewer, resolveMetadata);
}

function buildSeatHoldLedgerEntry(
  holdGroupId,
  holds,
  viewer,
  metadata = {},
) {
  const first = holds[0] || {};
  const showtime = metadata.showtime || null;
  const auditorium = metadata.auditorium || null;
  const seatLayout = metadata.seatLayout || null;

  const layoutSeatById = new Map();
  for (const row of seatLayout?.rows || []) {
    const rowLabel = String(row?.row || "");
    const rowSeats = Array.isArray(row?.seats) ? row.seats : [];
    rowSeats.forEach((seat, index) => {
      const numericId = Number(seat?.id);
      if (!Number.isFinite(numericId)) return;
      const col = Number(seat?.number);
      layoutSeatById.set(numericId, {
        label: String(
          seat?.label ||
            `${rowLabel}${Number.isFinite(col) && col > 0 ? col : index + 1}`,
        ),
        row: rowLabel,
        col: Number.isFinite(col) && col > 0 ? col : index + 1,
        tier: String(seat?.seatType || "STANDARD").toUpperCase(),
        accessible: Boolean(seat?.accessible),
      });
    });
  }

  const basePrice = Number(showtime?.basePrice ?? showtime?.price ?? 0);
  const seatDetails = holds.map((hold, index) => {
    const numericSeatId = Number(hold.seatId);
    const layoutSeat = layoutSeatById.get(numericSeatId);
    const label = layoutSeat?.label || String(hold.seatId ?? index + 1);
    return {
      id: label,
      row: layoutSeat?.row ?? "",
      col: layoutSeat?.col ?? null,
      tier: layoutSeat?.tier || "STANDARD",
      price: basePrice,
      status: "HELD",
      accessible: Boolean(layoutSeat?.accessible),
    };
  });
  const seats = seatDetails.map((seat) => seat.id);
  const subtotal = seatDetails.reduce(
    (sum, seat) => sum + Number(seat.price || 0),
    0,
  );
  const expiresAtMs = first.expiresAt ? new Date(first.expiresAt).getTime() : 0;
  const holdExpiresInSeconds =
    expiresAtMs > 0
      ? Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000))
      : 300;
  const shortGroup = String(holdGroupId || "").slice(0, 8).toUpperCase();

  return {
    orderId: `HLD-${shortGroup || first.id || "ACTIVE"}`,
    bookingId: null,
    bookingCode: "",
    holdGroupId,
    holdCode: `#HLD-${shortGroup || first.id || "ACTIVE"}`,
    ticketCode: "",
    ticketEntries: [],
    showtimeId: first.showtimeId ?? null,
    backendShowtimeId: first.showtimeId ?? null,
    seats,
    status: "HELD",
    backendStatus: String(first.status || "ACTIVE").toUpperCase(),
    source: "WEB",
    accountId: viewer?.id ? String(viewer.id) : null,
    accountEmail: viewer?.email || null,
    customer: {
      name: viewer?.name || "Guest",
      email: viewer?.email || "",
      phone: viewer?.phone || "",
    },
    payment: {
      method: "Bakong KHQR",
      transactionId: "Seat Hold",
      gateway: "Bakong",
    },
    gateValidation: {
      validated: false,
      timestamp: "",
      turnstile: "Pending",
      checkedInSeats: [],
      seatValidations: {},
    },
    refundedSeats: [],
    seatRefunds: {},
    refundReason: "",
    documentedBackend: true,
    isSeatHold: true,
    canRefund: false,
    movieId: showtime?.movieId || null,
    movieTitle: showtime?.movieTitle || "Screening details pending",
    posterUrl: "",
    rating: "",
    durationMinutes: null,
    format: showtime?.format || "Standard",
    audioFormat: "Digital Surround",
    hallId: showtime?.hallId || auditorium?.id || null,
    hall: auditorium?.name || showtime?.hallName || "Hall TBC",
    hallName: auditorium?.name || showtime?.hallName || "Auditorium details pending",
    date: showtime?.date || "",
    showtime: showtime?.startTime || "",
    endTime: showtime?.endTime || "",
    seatDetails,
    pricingBreakdown: {
      ticketCount: seats.length,
      subtotal,
      imaxSurcharge: 0,
      serviceFee: 0,
      tax: 0,
      total: subtotal,
    },
    createdAt: first.createdAt || new Date().toISOString(),
    expiresAt: first.expiresAt || null,
    holdExpiresInSeconds,
  };
}

/**
 * Live bookings ledger: the backend documents GET /bookings/me (all booking
 * statuses: PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED) and
 * GET /seat-holds/me (active seat holds on the payment stage) rather than an
 * all-users /bookings endpoint. Combine both so /admin/bookings displays all
 * booking types and active seat holds for the signed-in account.
 */
export async function getBookings() {
  const viewer = readStoredSession()?.user || null;
  const resolveMetadata = createMetadataLoader();

  const [bookingsRes, holdsRes] = await Promise.all([
    apiClient.get("/bookings/me"),
    apiClient
      .get("/seat-holds/me")
      .then((res) => toListPayload(res.data))
      .catch(() => []),
  ]);

  const rawBookings = toListPayload(bookingsRes.data);
  const hydratedBookings = await Promise.all(
    rawBookings.map((booking) =>
      hydrateDocumentedBooking(booking, viewer, resolveMetadata),
    ),
  );

  const nowMs = Date.now();
  const activeHoldsByGroup = new Map();
  for (const hold of holdsRes) {
    const status = String(hold?.status || "ACTIVE").toUpperCase();
    const expiresMs = hold?.expiresAt ? new Date(hold.expiresAt).getTime() : 0;
    const isUnexpired = !expiresMs || expiresMs > nowMs;
    if (status !== "ACTIVE" || !isUnexpired || !hold?.holdGroupId) continue;
    const groupKey = String(hold.holdGroupId);
    if (!activeHoldsByGroup.has(groupKey)) {
      activeHoldsByGroup.set(groupKey, []);
    }
    activeHoldsByGroup.get(groupKey).push(hold);
  }

  const heldEntries = await Promise.all(
    Array.from(activeHoldsByGroup.entries()).map(async ([holdGroupId, holds]) => {
      const metadata = await resolveMetadata(holds[0]);
      return buildSeatHoldLedgerEntry(holdGroupId, holds, viewer, metadata);
    }),
  );

  return [...heldEntries, ...hydratedBookings].sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    return timeB - timeA;
  });
}

export async function createBooking({ holdGroupId } = {}) { const normalizedHoldGroupId = String(holdGroupId ?? "").trim(); if (!normalizedHoldGroupId) throw new Error("holdGroupId is required to create a booking.");
  const { data } = await apiClient.post("/bookings", { holdGroupId: normalizedHoldGroupId });
  return data;
}

// POS/manual sale is not documented; live /bookings only accepts { holdGroupId: normalizedHoldGroupId }.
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
