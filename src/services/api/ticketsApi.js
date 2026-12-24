import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

export async function getMyTickets() {
  const { data } = await apiClient.get("/tickets/me");
  return toListPayload(data);
}

export async function getTicket(ticketId) {
  const { data } = await apiClient.get(`/tickets/${toLong(ticketId)}`);
  return data;
}

export async function getBookingTickets(bookingId) {
  const { data } = await apiClient.get(
    `/bookings/${toLong(bookingId)}/tickets`,
  );
  return toListPayload(data);
}

export async function getBookingItems(bookingId) {
  const { data } = await apiClient.get(
    `/booking-items/booking/${toLong(bookingId)}`,
  );
  return toListPayload(data);
}

export async function getTicketQrImage(ticketId) {
  const { data } = await apiClient.get(
    `/tickets/${toLong(ticketId)}/qr`,
    { responseType: "blob", headers: { Accept: "image/png" } },
  );
  if (typeof data === "string") return data;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read ticket QR image."));
    reader.readAsDataURL(data);
  });
}

export async function checkInTicket(ticketCode) {
  const code = String(ticketCode || "").trim();
  const { data } = await apiClient.post("/tickets/check-in", {
    ticketCode: code,
  });
  return data;
}
