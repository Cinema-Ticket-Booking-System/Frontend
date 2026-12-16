import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

export async function createPayment({
  bookingId,
  paymentMethod = "BAKONG_KHQR",
  idempotencyKey,
} = {}) {
  const { data } = await apiClient.post("/payments", {
    bookingId: toLong(bookingId),
    paymentMethod,
    idempotencyKey,
  });
  return data;
}

export async function getPayment(paymentId) {
  const { data } = await apiClient.get(`/payments/me/${toLong(paymentId)}`);
  return data;
}

export async function verifyPayment(paymentId) {
  const { data } = await apiClient.post(
    `/payments/me/${toLong(paymentId)}/verify`,
  );
  return data;
}

export async function getPaymentsForBooking(bookingId) {
  const { data } = await apiClient.get(
    `/payments/me/booking/${toLong(bookingId)}-seats`,
  );
  return toListPayload(data);
}
