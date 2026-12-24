import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

// The runtime backend only accepts the method key "KHQR"; older docs used
// "BAKONG_KHQR". Translate the UI/docs value before sending it live.
function toApiPaymentMethod(paymentMethod = "KHQR") {
  const value = String(paymentMethod || "").trim();
  if (value.toUpperCase() === "BAKONG_KHQR") return "KHQR";
  return value;
}

export async function createPayment({
  bookingId,
  paymentMethod = "KHQR",
  idempotencyKey,
} = {}) {
  const { data } = await apiClient.post("/payments", {
    bookingId: toLong(bookingId),
    paymentMethod: toApiPaymentMethod(paymentMethod),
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
    `/payments/me/booking/${toLong(bookingId)}`,
  );
  return toListPayload(data);
}
