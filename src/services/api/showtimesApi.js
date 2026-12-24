import apiClient from "../apiClient";
import * as hallsApi from "./hallsApi";
import { toLong } from "./helpers";

const CINEMA_TIME_ZONE = "Asia/Phnom_Penh";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CINEMA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: CINEMA_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function toDateKey(date = new Date()) {
  return dateFormatter.format(date);
}

function dateKeyInCinema(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("The API returned an invalid showtime date.");
  }
  return dateFormatter.format(date);
}

function clockTimeInCinema(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("The API returned an invalid showtime time.");
  }
  return timeFormatter.format(date);
}

// Catalog movie ids are strings ("1"), so keep schedule/session ids as strings
// to make Map lookups by movie.id reliable in live mode.
function toMovieId(value) {
  return value === undefined || value === null ? value : String(value);
}

function toAdminId(value) {
  return value === undefined || value === null ? value : String(value);
}

function toUiStatus(status) {
  switch (String(status || "").toUpperCase()) {
    case "ON_SALE":
      return "Available";
    case "SCHEDULED":
      return "Scheduled";
    case "CANCELLED":
      return "Cancelled";
    case "COMPLETED":
      return "Completed";
    default:
      return status || "Scheduled";
  }
}

function toApiStatus(status) {
  switch (String(status || "").trim().toUpperCase().replace(/[\s-]+/g, "_")) {
    case "AVAILABLE":
    case "FILLING":
    case "SOLD_OUT":
    case "ON_SALE":
      return "ON_SALE";
    case "SCHEDULED":
      return "SCHEDULED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    case "COMPLETED":
      return "COMPLETED";
    default:
      throw new Error(`Unsupported showtime status: ${status}`);
  }
}

export function mapShowtimeResponse(showtime = {}) {
  const startsAt = showtime.startsAt;
  const endsAt = showtime.endsAt;
  return {
    id: showtime.id,
    movieId: toMovieId(showtime.movieId),
    movieTitle: showtime.movieTitle || `Movie ${showtime.movieId}`,
    auditoriumId: showtime.auditoriumId,
    auditoriumName: showtime.auditoriumName || "",
    date: startsAt ? dateKeyInCinema(startsAt) : "",
    hallId: String(showtime.auditoriumId ?? ""),
    hallName: showtime.auditoriumName || "",
    startTime: startsAt ? clockTimeInCinema(startsAt) : "",
    endTime: endsAt ? clockTimeInCinema(endsAt) : "",
    startsAt,
    endsAt,
    basePrice: Number(showtime.basePrice ?? 0),
    price: Number(showtime.basePrice ?? 0),
    status: toUiStatus(showtime.status),
    availabilityUnknown: true,
  };
}

function indexShowtimes(showtimes = []) {
  return new Map(
    showtimes.map((showtime) => [
      String(showtime.id),
      mapShowtimeResponse(showtime),
    ]),
  );
}

// Planner sessions share one UI shape in live and mock mode. The runtime
// backend returns public ShowtimeResponse records (OffsetDateTime + numeric
// movie/auditorium ids) and does not expose admin occupancy/revenue metrics, so
// live sessions are marked availabilityUnknown instead of showing fake zeros.
function mapAdminSessionResponse(session = {}) {
  const startTime =
    session.startTime ||
    (session.startsAt ? clockTimeInCinema(session.startsAt) : "");
  const endTime =
    session.endTime || (session.endsAt ? clockTimeInCinema(session.endsAt) : "");
  const basePrice = Number(session.basePrice ?? session.price ?? 0);
  return {
    ...session,
    id: toAdminId(session.id),
    date: session.date || (session.startsAt ? dateKeyInCinema(session.startsAt) : ""),
    movieId: toAdminId(session.movieId),
    movieTitle: session.movieTitle || "",
    hallId: toAdminId(session.hallId ?? session.auditoriumId ?? ""),
    hallName: session.hallName || session.auditoriumName || "",
    startTime,
    endTime,
    basePrice,
    price: basePrice,
    status: toUiStatus(session.status),
    availabilityUnknown: session.availabilityUnknown ?? true,
    occupancyPercent: session.occupancyPercent ?? null,
    bookedSeats: session.bookedSeats ?? null,
    availableSeats: session.availableSeats ?? null,
    grossRevenue: session.grossRevenue ?? null,
    cleaningBufferMinutes: session.cleaningBufferMinutes ?? null,
    vipPodReserve: session.vipPodReserve ?? null,
    capacity: session.capacity ?? null,
    tag: session.tag || "",
    moviePosterUrl: session.moviePosterUrl || "",
  };
}

const DEFAULT_TIMELINE_WINDOW = { startHour: 10, endHour: 24, stepMinutes: 30 };
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function addDaysToDateKey(dateKey, offset = 0) {
  const value = String(dateKey || toDateKey()).trim();
  if (!DATE_KEY_PATTERN.test(value)) {
    throw new Error("Showtime date must use YYYY-MM-DD.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day) + offset * DAY_MS);
  return date.toISOString().slice(0, 10);
}

function auditoriumCapacity(auditorium = {}) {
  const totalSeats = Number(auditorium.totalSeats);
  if (Number.isFinite(totalSeats) && totalSeats > 0) return totalSeats;
  const rows = Number(auditorium.rowCount);
  const columns = Number(auditorium.columnCount);
  if (Number.isFinite(rows) && Number.isFinite(columns) && rows > 0 && columns > 0) {
    return rows * columns;
  }
  return 0;
}

function buildAdminDayFromShowtimes({
  date,
  showtimes = [],
  auditoriums = [],
  timelineWindow,
}) {
  const halls = auditoriums.map((auditorium) => ({
    hallId: toAdminId(auditorium.id),
    hallName: auditorium.name || `Hall ${auditorium.id}`,
    tag: auditorium.tag || "Standard",
    capacity: auditoriumCapacity(auditorium),
    sessions: [],
  }));
  const hallById = new Map(halls.map((hall) => [String(hall.hallId), hall]));

  for (const rawShowtime of showtimes) {
    const session = mapAdminSessionResponse(mapShowtimeResponse(rawShowtime));
    if (session.date !== date) continue;
    let hall = hallById.get(String(session.hallId));
    if (!hall) {
      hall = {
        hallId: session.hallId,
        hallName: session.hallName || `Hall ${session.hallId}`,
        tag: "Standard",
        capacity: 0,
        sessions: [],
      };
      hallById.set(String(hall.hallId), hall);
      halls.push(hall);
    }
    session.hallName = hall.hallName;
    hall.sessions.push(session);
  }

  for (const hall of halls) {
    hall.sessions.sort((left, right) =>
      left.startTime.localeCompare(right.startTime),
    );
  }

  return {
    date,
    timelineWindow: timelineWindow || { ...DEFAULT_TIMELINE_WINDOW },
    kpis: {},
    halls,
  };
}

/** Raw backend call: GET /api/v1/schedule?from=...&to=... */
export async function getSchedule({ from, to } = {}) {
  const start = from || toDateKey();
  const end = to || start;
  const { data } = await apiClient.get("/schedule", {
    params: { from: start, to: end },
  });
  if (!Array.isArray(data?.days) || !data.timelineWindow) {
    throw new Error("The schedule API returned an invalid response.");
  }
  return data;
}

export function mapScheduleDay(
  schedule,
  { date, auditoriums = [], showtimes = [] } = {},
) {
  const targetDate = date || schedule?.date;
  const day = (schedule?.days || []).find((item) => item.date === targetDate) || {
    date: targetDate,
    halls: [],
  };
  const showtimesById = indexShowtimes(showtimes);
  const auditoriumById = new Map(
    auditoriums.map((auditorium) => [String(auditorium.id), auditorium]),
  );

  return {
    date: day.date,
    timelineWindow: schedule?.timelineWindow,
    halls: (day.halls || []).map((hall) => {
      const auditorium = auditoriumById.get(String(hall.hallId));
      return {
        hallId: String(hall.hallId),
        hallName: auditorium?.name || `Hall ${hall.hallId}`,
        tag: auditorium?.tag || "Standard",
        capacity: Number(auditorium?.totalSeats ?? 0),
        sessions: (hall.sessions || []).map((session) => {
          const details = showtimesById.get(String(session.id));
          const tierPrices = Object.values(auditorium?.pricingTiers || {})
            .map((tier) => Number(tier?.price))
            .filter((price) => Number.isFinite(price) && price > 0);
          const fromPrice = tierPrices.length ? Math.min(...tierPrices) : null;
          const basePrice = Number(session.basePrice ?? details?.basePrice ?? 0);
          return {
            ...details,
            id: details?.id ?? session.id,
            date: day.date,
            movieId: toMovieId(session.movieId),
            movieTitle: details?.movieTitle || `Movie ${session.movieId}`,
            hallId: String(hall.hallId),
            startTime: session.startTime,
            endTime: session.endTime,
            basePrice,
            price: fromPrice !== null ? fromPrice : basePrice,
            status: details?.status || "Scheduled",
            availabilityUnknown: true,
          };
        }),
      };
    }),
  };
}

async function getScheduleContext(from, to) {
  const [schedule, auditoriums, showtimesResponse] = await Promise.all([
    getSchedule({ from, to }),
    hallsApi.getHalls(),
    apiClient.get("/showtimes"),
  ]);
  if (!Array.isArray(showtimesResponse.data)) {
    throw new Error("The showtime API returned an invalid list.");
  }
  return {
    schedule,
    auditoriums,
    showtimes: showtimesResponse.data,
  };
}

/** One day, adapted to the shape your existing UI components read. */
export async function getShowtimes(params = {}) {
  const date = params.from || params.date || toDateKey();
  const end = params.to || date;
  const { schedule, auditoriums, showtimes } = await getScheduleContext(
    date,
    end,
  );
  return mapScheduleDay(schedule, { date, auditoriums, showtimes });
}

const ADMIN_SHOWTIME_READ_FALLBACK = {
  startHour: 10,
  endHour: 24,
  stepMinutes: 30,
};

async function loadLiveScheduleContext(from, to) {
  const [showtimesResponse, auditoriums, schedule] = await Promise.all([
    apiClient.get("/showtimes"),
    hallsApi.getHalls(),
    getSchedule({ from, to }),
  ]);
  if (!Array.isArray(showtimesResponse.data)) {
    throw new Error("The showtime API returned an invalid list.");
  }
  if (!Array.isArray(auditoriums)) {
    throw new Error("The auditorium API returned an invalid list.");
  }
  return {
    showtimes: showtimesResponse.data,
    auditoriums,
    schedule,
  };
}

/**
 * ADMIN day planner view. The runtime backend exposes public GET /showtimes,
 * GET /auditoriums and GET /schedule (no /admin/showtimes planner routes), so
 * the day view is derived from those public records.
 */
export async function getAdminShowtimes(params = {}) {
  const date = params.date || params.from || toDateKey();
  const { showtimes, auditoriums, schedule } = await loadLiveScheduleContext(
    date,
    date,
  );
  return buildAdminDayFromShowtimes({
    date,
    showtimes,
    auditoriums,
    timelineWindow: schedule?.timelineWindow || ADMIN_SHOWTIME_READ_FALLBACK,
  });
}

/** ADMIN 7-day planner view derived from the runtime /showtimes + /schedule APIs. */
export async function getAdminShowtimeWeek(params = {}) {
  const date = params.date || params.from || toDateKey();
  const end = addDaysToDateKey(date, 6);
  const { showtimes, auditoriums, schedule } = await loadLiveScheduleContext(
    date,
    end,
  );
  const timelineWindow = schedule?.timelineWindow || ADMIN_SHOWTIME_READ_FALLBACK;
  return {
    weekStart: date,
    timelineWindow,
    days: Array.from({ length: 7 }, (_, index) =>
      buildAdminDayFromShowtimes({
        date: addDaysToDateKey(date, index),
        showtimes,
        auditoriums,
        timelineWindow,
      }),
    ),
  };
}

/** Legacy alias kept for existing callers; now uses the live week derivation. */
export async function getShowtimeWeek(params = {}) {
  return getAdminShowtimeWeek(params);
}

function toCinemaOffsetIso(value, label = "date") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`The showtime ${label} is invalid.`);
  }
  return `${dateFormatter.format(date)}T${timeFormatter.format(date)}:00+07:00`;
}

/**
 * Maps the UI planner payload to the runtime ShowtimeRequest:
 * { movieId, auditoriumId, startsAt (OffsetDateTime), endsAt (OffsetDateTime), basePrice }.
 */
export function toApiAdminShowtimeRequest(payload = {}, { current = null } = {}) {
  const movieValue = payload.movieId ?? current?.movieId;
  const movieId = toLong(movieValue);
  if (typeof movieId !== "number" || !Number.isInteger(movieId) || movieId <= 0) {
    throw new Error("Select a valid live movie.");
  }

  const hallValue =
    payload.hallId ?? payload.auditoriumId ?? current?.hallId ?? current?.auditoriumId;
  const auditoriumId = toLong(hallValue);
  if (
    typeof auditoriumId !== "number" ||
    !Number.isInteger(auditoriumId) ||
    auditoriumId <= 0
  ) {
    throw new Error("Select a valid auditorium.");
  }

  let startsAt;
  if (
    payload.date !== undefined ||
    payload.startTime !== undefined ||
    (!payload.startsAt && current)
  ) {
    const date = String(payload.date ?? current?.date ?? toDateKey()).trim();
    const time = String(
      payload.startTime ?? current?.startTime ?? "",
    ).trim().slice(0, 5);
    if (!DATE_KEY_PATTERN.test(date)) {
      throw new Error("Schedule date must use YYYY-MM-DD.");
    }
    if (!CLOCK_PATTERN.test(time)) {
      throw new Error("Schedule start time must use HH:mm.");
    }
    // Cinema local time is Asia/Phnom_Penh (UTC+07:00, no DST).
    startsAt = `${date}T${time}:00+07:00`;
  } else if (payload.startsAt !== undefined && payload.startsAt !== null) {
    if (payload.startsAt instanceof Date) {
      if (Number.isNaN(payload.startsAt.getTime())) {
        throw new Error("The showtime start date is invalid.");
      }
      startsAt = payload.startsAt.toISOString();
    } else {
      const text = String(payload.startsAt).trim();
      const parsed = new Date(text);
      if (!text || Number.isNaN(parsed.getTime())) {
        throw new Error("The showtime start date is invalid.");
      }
      startsAt = text;
    }
  } else {
    throw new Error("Schedule date and start time are required.");
  }

  let endsAt;
  const durationMinutes = Number(payload.durationMinutes);
  if (payload.endsAt !== undefined && payload.endsAt !== null) {
    endsAt =
      payload.endsAt instanceof Date
        ? toCinemaOffsetIso(payload.endsAt, "end date")
        : (() => {
            const text = String(payload.endsAt).trim();
            const parsed = new Date(text);
            if (!text || Number.isNaN(parsed.getTime())) {
              throw new Error("The showtime end date is invalid.");
            }
            return text;
          })();
  } else if (Number.isFinite(durationMinutes) && durationMinutes > 0) {
    const startMs = new Date(startsAt).getTime();
    endsAt = toCinemaOffsetIso(startMs + durationMinutes * 60_000, "end date");
  } else if (payload.endTime !== undefined) {
    const endClock = String(payload.endTime).trim().slice(0, 5);
    if (!CLOCK_PATTERN.test(endClock)) {
      throw new Error("Schedule end time must use HH:mm.");
    }
    const startDate = dateKeyInCinema(startsAt);
    const startClock = clockTimeInCinema(startsAt);
    const endDate =
      endClock <= startClock ? addDaysToDateKey(startDate, 1) : startDate;
    endsAt = `${endDate}T${endClock}:00+07:00`;
  } else if (current?.startsAt && current?.endsAt) {
    const prevDurationMs =
      new Date(current.endsAt).getTime() - new Date(current.startsAt).getTime();
    if (Number.isFinite(prevDurationMs) && prevDurationMs > 0) {
      const startMs = new Date(startsAt).getTime();
      endsAt = toCinemaOffsetIso(startMs + prevDurationMs, "end date");
    } else {
      endsAt = current.endsAt;
    }
  } else if (current?.endsAt) {
    endsAt = current.endsAt;
  }

  const priceValue = payload.basePrice ?? payload.price ?? current?.basePrice;
  const basePrice = Number(priceValue);
  if (!Number.isFinite(basePrice) || basePrice < 0) {
    throw new Error("Enter a valid base price.");
  }

  return {
    movieId,
    auditoriumId,
    startsAt,
    ...(endsAt ? { endsAt } : {}),
    basePrice: Number(basePrice.toFixed(2)),
  };
}

export function toApiShowtimeRequest(payload = {}) {
  return toApiAdminShowtimeRequest(payload);
}

export async function createShowtime(payload = {}) {
  const { data } = await apiClient.post(
    "/showtimes",
    toApiAdminShowtimeRequest(payload),
  );
  return mapAdminSessionResponse(mapShowtimeResponse(data));
}

export async function updateShowtime(showtimeId, patch = {}) {
  const supportedFields = new Set([
    "movieId",
    "date",
    "hallId",
    "auditoriumId",
    "startTime",
    "endTime",
    "durationMinutes",
    "startsAt",
    "endsAt",
    "basePrice",
    "price",
    "status",
    "statusOverride",
  ]);
  const unsupported = Object.keys(patch).filter(
    (field) => !supportedFields.has(field) && patch[field] !== undefined,
  );
  if (unsupported.length > 0) {
    throw new Error(
      `The showtime API cannot update: ${unsupported.join(", ")}.`,
    );
  }

  const id = toLong(showtimeId);
  const { data: rawCurrent } = await apiClient.get(`/showtimes/${id}`);
  let latest = rawCurrent;

  const scheduleChanged = [
    "movieId",
    "date",
    "hallId",
    "auditoriumId",
    "startTime",
    "endTime",
    "durationMinutes",
    "startsAt",
    "endsAt",
    "basePrice",
    "price",
  ].some((field) => patch[field] !== undefined);

  if (scheduleChanged) {
    // Runtime PUT /showtimes/{id} validates a full ShowtimeRequest, so merge
    // the patch over the current server record before sending it.
    const request = toApiAdminShowtimeRequest(patch, {
      current: mapShowtimeResponse(rawCurrent),
    });
    const { data } = await apiClient.put(`/showtimes/${id}`, request);
    latest = data;
  }

  const requestedStatus = patch.statusOverride ?? patch.status;
  if (requestedStatus !== undefined) {
    const nextStatus = toApiStatus(requestedStatus);
    if (String(latest.status || "").toUpperCase() !== nextStatus) {
      const { data } = await apiClient.patch(`/showtimes/${id}/status`, {
        status: nextStatus,
      });
      latest = data;
    }
  }

  return mapAdminSessionResponse(mapShowtimeResponse(latest));
}

export async function deleteShowtime(showtimeId) {
  const { data } = await apiClient.delete(`/showtimes/${toLong(showtimeId)}`);
  return data;
}

/**
 * Customer movie schedule. There is no /movies/{id}/showtimes endpoint in the
 * documented API, so this reads the public GET /showtimes list and groups the
 * sessions for the movie by date/auditorium.
 */
export async function getMovieShowtimes(movieId, params = {}) {
  const [response, auditoriums] = await Promise.all([
    apiClient.get("/showtimes"),
    hallsApi.getHalls(),
  ]);
  if (!Array.isArray(response.data)) {
    throw new Error("The showtime API returned an invalid list.");
  }
  const showtimes = response.data
    .map(mapShowtimeResponse)
    .filter((showtime) => String(showtime.movieId) === String(movieId))
    .filter(
      (showtime) =>
        showtime.status !== "Cancelled" && showtime.status !== "Completed",
    );
  const today = toDateKey();
  const dates = Array.from(new Set(showtimes.map((showtime) => showtime.date)))
    .filter((date) => date >= today)
    .sort()
    .map((date) => ({
      date,
      showCount: showtimes.filter((showtime) => showtime.date === date).length,
    }));
  const requestedDate = params.date || dates[0]?.date || today;
  const auditoriumById = new Map(
    auditoriums.map((auditorium) => [String(auditorium.id), auditorium]),
  );
  const sessionsByAuditorium = new Map();

  for (const showtime of showtimes) {
    if (showtime.date !== requestedDate) continue;
    const sessions = sessionsByAuditorium.get(showtime.hallId) || [];
    const auditorium = auditoriumById.get(String(showtime.hallId));
    const tierPrices = Object.values(auditorium?.pricingTiers || {})
      .map((tier) => Number(tier?.price))
      .filter((price) => Number.isFinite(price) && price > 0);
    const fromPrice = tierPrices.length ? Math.min(...tierPrices) : null;
    sessions.push({
      ...showtime,
      price: fromPrice !== null ? fromPrice : showtime.price,
      occupancyPercent: null,
      availableSeats: null,
    });
    sessionsByAuditorium.set(showtime.hallId, sessions);
  }

  const halls = Array.from(sessionsByAuditorium, ([hallId, sessions]) => {
    const auditorium = auditoriumById.get(hallId);
    return {
      hallId,
      hallName: auditorium?.name || `Hall ${hallId}`,
      name: auditorium?.name || `Hall ${hallId}`,
      code: auditorium?.code || "",
      tag: auditorium?.tag || "Standard",
      capacity: Number(auditorium?.totalSeats ?? 0),
      features: auditorium?.features || [],
      curvedScreenLabel: auditorium?.curvedScreenLabel || "",
      sessions: sessions.sort((left, right) =>
        left.startTime.localeCompare(right.startTime),
      ),
    };
  });

  return {
    movieId: toMovieId(movieId),
    date: requestedDate,
    dates,
    halls,
  };
}