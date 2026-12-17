import apiClient from "../apiClient";
import { readStoredSession } from "../authStorage";
import { buildDocumentedBookingView } from "../documentedBookingView";
import { toListPayload, toLong, unsupportedLiveApi } from "./helpers";

export async function getMyBookings() {
  const viewer = readStoredSession()?.user || null;
  const { data } = await apiClient.get("/bookings/me");
  const rawBookings = toListPayload(data);
  return Promise.all(
    rawBookings.map(async (booking) => {
      const bookingId = booking.id ?? booking.bookingId;
      const [itemsRes, ticketsRes] = await Promise.allSettled([
        apiClient.get(`/booking-items/booking/${bookingId}`),
        apiClient.get(`/bookings/${bookingId}/tickets`),
      ]);
      const items =
        itemsRes.status === "fulfilled" ? toListPayload(itemsRes.value.data) : [];
      const tickets =
        ticketsRes.status === "fulfilled" ? toListPayload(ticketsRes.value.data) : [];
      return buildDocumentedBookingView(booking, items, tickets, {
        mock: false,
        viewer,
      });
    }),
  );
}

/** GET /bookings/me/{bookingId} — own booking detail. */
export async function getMyBooking(bookingId) {
  const { data } = await apiClient.get(
    `/bookings/me/${toLong(bookingId)}`,
  );
  return data;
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
