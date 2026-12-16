import { assetUrl } from "../utils/assets";
import { documentedMockBackend } from "./documentedMockBackend";
import {
  buildSeatMapForShowtime,
  findMovie,
  findShowtimeRecord,
  mockSeatNumberToLabel,
  mockShowtimeNumberToId,
} from "./mock/runtime";
import { round } from "./mock/utils";

function formatIsoClock(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso).slice(11, 19);
  return date.toTimeString().slice(0, 8);
}

export function buildDocumentedBookingView(
  rawBooking = {},
  rawItems = [],
  rawTickets = [],
  { mock = false, viewer = null } = {},
) {
  const rawStatus = String(rawBooking.status || "PENDING_PAYMENT").toUpperCase();
  const showtimeNumber = Number(rawBooking.showtimeId);
  const mockShowtimeId = mock ? mockShowtimeNumberToId(showtimeNumber) : null;
  const record = mock ? findShowtimeRecord(mockShowtimeId) : null;
  const items = rawItems.length > 0 ? rawItems : Array.isArray(rawBooking.items) ? rawBooking.items : [];
  const tickets = rawTickets.length > 0 ? rawTickets : Array.isArray(rawBooking.tickets) ? rawBooking.tickets : [];

  const itemSeatEntries = items.map((item) => {
    const numericSeat = Number(item.seatId);
    const label = mock
      ? mockSeatNumberToLabel(showtimeNumber, numericSeat)
      : String(item.seatId);
    return { item, numericSeat, label };
  });

  const ticketEntries = tickets.map((ticket) => {
    const matched =
      itemSeatEntries.find((entry) => entry.item.id === ticket.bookingItemId) ||
      null;
    const fallbackSeat =
      matched?.label ||
      (mock
        ? mockSeatNumberToLabel(showtimeNumber, ticket.bookingItemId)
        : String(ticket.bookingItemId));
    const ticketCode =
      ticket.ticketCode ||
      (mock ? documentedMockBackend.getTicketCodeInternal(ticket.id) : null) ||
      null;
    return {
      ...ticket,
      ticketCode,
      seatId: fallbackSeat,
    };
  });

  const seats =
    ticketEntries.length > 0
      ? ticketEntries.map((entry) => entry.seatId)
      : itemSeatEntries.map((entry) => entry.label);
  const bookingCode = rawBooking.bookingCode || String(rawBooking.id ?? "");
  const seatMap = mock ? buildSeatMapForShowtime(mockShowtimeId) : null;
  const totalAmount = Number(rawBooking.totalAmount ?? 0);
  const itemPriceByLabel = new Map(
    itemSeatEntries.map((entry) => [entry.label, Number(entry.item.price ?? 0)]),
  );
  const seatDetails = seats.map((seatId, index) => {
    const seatFromMap = seatMap?.seats.find((seat) => seat.id === seatId);
    return {
      id: seatId,
      row: seatFromMap?.row || String(seatId).replace(/\d+/g, ""),
      col: seatFromMap?.col || Number(String(seatId).replace(/\D+/g, "")) || index + 1,
      tier: seatFromMap?.tier || "STANDARD",
      price: Number(
        seatFromMap?.price ?? itemPriceByLabel.get(seatId) ?? (seats.length ? totalAmount / seats.length : 0),
      ),
      status: "SOLD",
      accessible: Boolean(seatFromMap?.accessible),
    };
  });

  const checkedTickets = tickets.filter((ticket) => ticket.checkedIn);
  const allTicketsChecked =
    tickets.length > 0 && checkedTickets.length === tickets.length;
  const checkedInSeats = ticketEntries
    .filter((entry) => entry.checkedIn)
    .map((entry) => entry.seatId);
  const seatValidations = {};
  for (const entry of ticketEntries) {
    if (!entry.checkedIn) continue;
    const stamp = formatIsoClock(entry.checkedInAt);
    seatValidations[entry.seatId] = { timestamp: stamp, turnstile: "Gate Verified" };
  }
  const lastCheckedIn = checkedTickets
    .map((ticket) => ticket.checkedInAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const subtotal = seatDetails.reduce((sum, seat) => sum + Number(seat.price || 0), 0);
  const total = Number.isFinite(totalAmount) ? totalAmount : subtotal;
  const ownerName = viewer?.name || rawBooking.customer?.name || "Guest";
  const ownerEmail = viewer?.email || rawBooking.customer?.email || "";
  const movie = record ? findMovie(record.movieId) : null;
  const displayStatus =
    rawStatus === "CONFIRMED" && allTicketsChecked ? "CHECKED_IN" : rawStatus;

  return {
    ...rawBooking,
    orderId: bookingCode || String(rawBooking.id ?? ""),
    bookingId: rawBooking.id ?? null,
    bookingCode,
    holdCode: rawBooking.holdCode || "",
    ticketCode: rawBooking.ticketCode || ticketEntries[0]?.ticketCode || bookingCode,
    ticketEntries,
    showtimeId: mock ? mockShowtimeId : rawBooking.showtimeId,
    backendShowtimeId: rawBooking.showtimeId,
    seats,
    status: displayStatus,
    backendStatus: rawStatus,
    source: rawBooking.source || "WEB",
    accountId: viewer?.id ? String(viewer.id) : rawBooking.accountId || null,
    accountEmail: ownerEmail || rawBooking.accountEmail || null,
    customer: rawBooking.customer || {
      name: ownerName,
      email: ownerEmail,
      phone: viewer?.phone || "",
    },
    payment: rawBooking.payment || {
      method: "Bakong KHQR",
      transactionId: rawBooking.paymentId ? `PAY-${rawBooking.paymentId}` : "Pending",
      gateway: "Bakong",
    },
    gateValidation: {
      validated: allTicketsChecked,
      timestamp: formatIsoClock(lastCheckedIn),
      turnstile: allTicketsChecked ? "Gate Verified" : "Pending",
      checkedInSeats,
      seatValidations,
    },
    refundedSeats: Array.isArray(rawBooking.refundedSeats) ? rawBooking.refundedSeats : [],
    seatRefunds: rawBooking.seatRefunds || {},
    refundReason: rawBooking.refundReason || "",
    documentedBackend: true,
    canRefund: false,
    movieId: rawBooking.movieId || record?.movieId || null,
    movieTitle: rawBooking.movieTitle || record?.movieTitle || "Screening details pending",
    posterUrl: rawBooking.posterUrl || assetUrl(movie?.posterUrl || ""),
    rating: rawBooking.rating || movie?.rating || "",
    durationMinutes: rawBooking.durationMinutes ?? movie?.durationMinutes ?? null,
    format: rawBooking.format || record?.format || "Standard",
    audioFormat: rawBooking.audioFormat || "Digital Surround",
    hallId: rawBooking.hallId || record?.hallId || null,
    hall: rawBooking.hall || record?.hallLabel || "Hall TBC",
    hallName: rawBooking.hallName || record?.hallName || "Auditorium details pending",
    date: rawBooking.date || record?.date || "",
    showtime: rawBooking.showtime || record?.startTime || "",
    endTime: rawBooking.endTime || record?.endTime || "",
    seatDetails,
    pricingBreakdown: {
      ticketCount: seats.length,
      subtotal: round(subtotal, 2),
      imaxSurcharge: 0,
      serviceFee: 0,
      tax: round(Math.max(0, total - subtotal), 2),
      total: round(total, 2),
    },
    holdExpiresInSeconds: null,
  };
}
