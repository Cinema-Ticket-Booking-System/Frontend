import hallsData from "../../data/halls.json";
import { hallCapacity } from "../../utils/hallLayout";
import { calculateOrderTotals } from "../../utils/pricingCalculator";
import { documentedMockBackend } from "../documentedMockBackend";
import { addDaysToKey, delay } from "./utils";
import {
  HOLD_DURATION_SECONDS,
  buildDayResponse,
  buildSeatMapForShowtime,
  createSeededInventory,
  decorateSession,
  ensureInventory,
  findHall,
  findSession,
  getMockActor,
  getSessionRecords,
  hallLabel,
  invalidateSessionCache,
  mockSeatLabelToNumber,
  mockShowtimeIdToNumber,
  mockShowtimeNumberToId,
  publishedDate,
  runtimeSeatInventory,
  runtimeSessionRegistry,
  scheduleDates,
  sessionOverridesById,
  timelineWindow,
} from "./runtime";

function getMockShowtimeWeek(params = {}) {
  const startDate = params.date || publishedDate;
  return delay({
    weekStart: startDate,
    timelineWindow: { ...timelineWindow },
    days: Array.from({ length: 7 }, (_, index) =>
      buildDayResponse(addDaysToKey(startDate, index)),
    ),
  });
}

function createMockShowtime(payload = {}) {
  const date = payload.date || publishedDate;
  const hallId = payload.hallId || hallsData[0]?.id;
  const hall = findHall(hallId);
  if (!hall) {
    return Promise.reject(new Error("Select a valid auditorium."));
  }
  const id = payload.id || `sess_rt_${Date.now()}`;
  const record = {
    id,
    movieId: payload.movieId,
    date,
    hallId,
    startTime: payload.startTime,
    endTime: payload.endTime,
    basePrice: Number(payload.basePrice) || 0,
    cleaningBufferMinutes: payload.cleaningBufferMinutes,
    vipPodReserve: payload.vipPodReserve,
    noSales: true,
  };
  runtimeSessionRegistry.set(id, record);
  runtimeSeatInventory[id] = createSeededInventory(record);
  invalidateSessionCache();
  return delay(decorateSession(record));
}

function updateMockShowtime(showtimeId, patch = {}) {
  const session = findSession(showtimeId);
  if (!session) {
    return Promise.reject(new Error(`Showtime ${showtimeId} not found.`));
  }
  const allowed = [
    "movieId",
    "date",
    "hallId",
    "startTime",
    "endTime",
    "basePrice",
    "status",
    "statusOverride",
    "cleaningBufferMinutes",
    "vipPodReserve",
  ];
  const nextPatch = {};
  for (const key of allowed) {
    if (patch[key] !== undefined) nextPatch[key] = patch[key];
  }
  if (patch.status !== undefined && nextPatch.statusOverride === undefined) {
    nextPatch.statusOverride = patch.status;
  }
  const previous = sessionOverridesById.get(showtimeId) || {};
  sessionOverridesById.set(showtimeId, { ...previous, ...nextPatch });
  if (nextPatch.hallId && nextPatch.hallId !== session.hallId) {
    delete runtimeSeatInventory[showtimeId];
  }
  invalidateSessionCache();
  const updated = findSession(showtimeId);
  ensureInventory(updated);
  return delay(decorateSession(updated));
}

function deleteMockShowtime(showtimeId) {
  const session = findSession(showtimeId);
  if (!session) {
    return Promise.reject(new Error(`Showtime ${showtimeId} not found.`));
  }
  const previous = sessionOverridesById.get(showtimeId) || {};
  sessionOverridesById.set(showtimeId, {
    ...previous,
    statusOverride: "Cancelled",
  });
  invalidateSessionCache();
  return delay(decorateSession(findSession(showtimeId)));
}

function getMockMovieShowtimes(movieId, params = {}) {
  const records = getSessionRecords().filter(
    (session) => session.movieId === movieId,
  );
  const dates = scheduleDates().map((date) => ({
    date,
    showCount: records.filter((record) => record.date === date).length,
  }));
  const requestedDate =
    params.date && dates.some((entry) => entry.date === params.date)
      ? params.date
      : dates.find((entry) => entry.showCount > 0)?.date ||
        dates[0]?.date ||
        publishedDate;

  const halls = hallsData
    .map((hall) => {
      const sessions = records
        .filter(
          (record) =>
            record.date === requestedDate && record.hallId === hall.id,
        )
        .sort((left, right) => left.startTime.localeCompare(right.startTime))
        .map((record) => {
          const session = decorateSession(record);
          return {
            id: session.id,
            startTime: session.startTime,
            endTime: session.endTime,
            price: session.basePrice,
            occupancyPercent: session.occupancyPercent,
            capacity: session.capacity,
            availableSeats: session.availableSeats,
            status: session.status,
          };
        });
      if (sessions.length === 0) return null;
      return {
        hallId: hall.id,
        hallName: hallLabel(hall),
        tag: hall.tag || "Standard",
        name: hall.name,
        code: hall.code,
        features: hall.features || [],
        specs: hall.specs || {},
        curvedScreenLabel: hall.curvedScreenLabel || "",
        capacity: hallCapacity(hall),
        sessions,
      };
    })
    .filter(Boolean);

  return delay({ movieId, date: requestedDate, dates, halls });
}

async function holdMockSeats(showtimeId, seatIds = []) {
  const session = findSession(showtimeId);
  if (!session) {
    return Promise.reject(new Error("Showtime not found."));
  }
  const seatMap = buildSeatMapForShowtime(showtimeId);
  const selectedSeats = seatIds.map((seatId) =>
    seatMap?.seats?.find((seat) => seat.id === seatId),
  );
  const unavailable = seatIds.filter((seatId, index) => {
    const seat = selectedSeats[index];
    return !seat || seat.status === "SOLD" || seat.status === "BLOCKED";
  });
  if (unavailable.length > 0) {
    return Promise.reject(
      new Error(`Seats no longer available: ${unavailable.join(", ")}`),
    );
  }
  const actor = getMockActor();
  const backendShowtimeId = mockShowtimeIdToNumber(showtimeId);
  const numericSeatIds = seatIds.map((seatId) =>
    mockSeatLabelToNumber(showtimeId, seatId),
  );
  const totals = calculateOrderTotals(
    selectedSeats.map((seat) => ({ ...seat, price: Number(seat.price) || 0 })),
  );
  const seatPrices = Object.fromEntries(
    numericSeatIds.map((seatId, index) => [
      seatId,
      Number(selectedSeats[index]?.price) || 0,
    ]),
  );
  const holds = await documentedMockBackend.createHoldGroup(
    actor,
    { showtimeId: backendShowtimeId, seatIds: numericSeatIds },
    {
      seatLabels: seatIds,
      totalAmount: totals.total,
      currency: "USD",
      seatPrices,
      ttlSeconds: HOLD_DURATION_SECONDS,
    },
  );
  ensureInventory(session);
  return delay(holds);
}

async function releaseMockHoldGroup(holdGroupId) {
  const actor = getMockActor();
  let holds;
  try {
    holds = await documentedMockBackend.getHoldGroup(actor, holdGroupId);
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
  await documentedMockBackend.releaseHoldGroup(actor, holdGroupId);
  for (const hold of holds) {
    if (hold.status === "BOOKED") continue;
    const session = findSession(mockShowtimeNumberToId(hold.showtimeId));
    if (session) ensureInventory(session);
  }
  return null;
}

function getMockUnavailableSeats(showtimeId) {
  const backendShowtimeId = mockShowtimeIdToNumber(showtimeId);
  return documentedMockBackend.getUnavailableSeats(backendShowtimeId);
}

export {
  createMockShowtime,
  deleteMockShowtime,
  getMockMovieShowtimes,
  getMockShowtimeWeek,
  getMockUnavailableSeats,
  holdMockSeats,
  releaseMockHoldGroup,
  updateMockShowtime,
};
