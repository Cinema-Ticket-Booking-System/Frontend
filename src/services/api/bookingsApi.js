import apiClient from "../apiClient";
import { readStoredSession } from "../authStorage";
import { buildDocumentedBookingView } from "../documentedBookingView";
import { toListPayload } from "./helpers";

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

export async function getBookings(params = {}) {
  const { data } = await apiClient.get("/bookings", { params });
  return data;
}

export async function createBooking({ holdGroupId } = {}) {
  const { data } = await apiClient.post("/bookings", { holdGroupId });
  return data;
}

export async function createPosBooking(payload = {}) {
  const { data } = await apiClient.post("/bookings", payload);
  return data;
}

export async function checkInBooking(
  orderId,
  turnstile = "Turnstile A",
  seatId = null,
) {
  const { data } = await apiClient.post(
    `/admin/bookings/${orderId}/verify-qr`,
    { turnstile, seatId: seatId || undefined },
  );
  return data;
}

export async function refundBooking(
  orderId,
  reason = "Box office refund",
  seatIds = null,
) {
  const { data } = await apiClient.post(
    `/admin/bookings/${orderId}/refund`,
    { reason, seatIds: Array.isArray(seatIds) ? seatIds : undefined },
  );
  return data;
}

export async function releaseBookingHold(orderId) {
  const { data } = await apiClient.post(
    `/admin/bookings/${orderId}/release`,
  );
  return data;
}
