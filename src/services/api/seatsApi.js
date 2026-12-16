import apiClient from "../apiClient";
import { toListPayload, toLong } from "./helpers";

export async function holdSeats(showtimeId, seatIds = []) {
  const { data } = await apiClient.post("/seat-holds", {
    showtimeId: toLong(showtimeId),
    seatIds: seatIds.map(toLong),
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
