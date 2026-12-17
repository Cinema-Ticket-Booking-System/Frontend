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

function mapShowtimeResponse(showtime = {}) {
  const startsAt = showtime.startsAt;
  const endsAt = showtime.endsAt;
  return {
    id: showtime.id,
    movieId: toMovieId(showtime.movieId),
    movieTitle: showtime.movieTitle || `Movie ${showtime.movieId}`,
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

// ADMIN planner DTOs (GET/POST/PUT/DELETE /admin/showtimes*) use string ids and
// clock strings instead of the public ShowtimeResponse OffsetDateTime shape.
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

function mapAdminDayResponse(day = {}) {
  return {
    ...day,
    date: day.date || "",
    timelineWindow: day.timelineWindow || {},
    kpis: day.kpis || {},
    halls: (Array.isArray(day.halls) ? day.halls : []).map((hall) => ({
      ...hall,
      hallId: toAdminId(hall.hallId ?? hall.id ?? ""),
      hallName: hall.hallName || "",
      tag: hall.tag || "",
      capacity: Number(hall.capacity ?? 0),
      sessions: (Array.isArray(hall.sessions) ? hall.sessions : []).map(
        mapAdminSessionResponse,
      ),
    })),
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
          return {
            ...details,
            id: details?.id ?? session.id,
            date: day.date,
            movieId: toMovieId(session.movieId),
            movieTitle: details?.movieTitle || `Movie ${session.movieId}`,
            hallId: String(hall.hallId),
            startTime: session.startTime,
            endTime: session.endTime,
            basePrice: Number(session.basePrice ?? details?.basePrice ?? 0),
            price: Number(session.basePrice ?? details?.basePrice ?? 0),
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

/** ADMIN day planner view: GET /admin/showtimes?date=yyyy-MM-dd. */
export async function getAdminShowtimes(params = {}) {
  const date = params.date || params.from || toDateKey();
  const { data } = await apiClient.get("/admin/showtimes", {
    params: { date },
  });
  return mapAdminDayResponse(data || { date, halls: [] });
}

/** ADMIN 7-day planner view: GET /admin/showtimes/week?date=yyyy-MM-dd. */
export async function getAdminShowtimeWeek(params = {}) {
  const date = params.date || params.from || toDateKey();
  const { data } = await apiClient.get("/admin/showtimes/week", {
    params: { date },
  });
  return {
    weekStart: data?.weekStart || date,
    timelineWindow: data?.timelineWindow || {},
    days: (Array.isArray(data?.days) ? data.days : []).map(mapAdminDayResponse),
  };
}

/** Legacy alias kept for existing callers; now uses the ADMIN week endpoint. */
export async function getShowtimeWeek(params = {}) {
  return getAdminShowtimeWeek(params);
}

/**
 * Maps the UI schedule payload to the documented ShowtimeUpsertRequest used by
 * POST /admin/showtimes (and partially by PUT /admin/showtimes/{id}).
 * Ignored/computed UI fields (movieTitle, occupancyPercent, grossRevenue) are
 * not sent.
 */
export function toApiAdminShowtimeRequest(payload = {}, { partial = false } = {}) {
  const request = {};

  if (payload.movieId !== undefined) {
    const movieId = toLong(payload.movieId);
    if (typeof movieId !== "number" || !Number.isInteger(movieId) || movieId <= 0) {
      throw new Error("Select a valid live movie.");
    }
    request.movieId = movieId;
  } else if (!partial) {
    throw new Error("Select a valid live movie.");
  }

  const hallValue = payload.hallId ?? payload.auditoriumId;
  if (hallValue !== undefined) {
    const hallId = toLong(hallValue);
    if (typeof hallId !== "number" || !Number.isInteger(hallId) || hallId <= 0) {
      throw new Error("Select a valid auditorium.");
    }
    request.hallId = hallId;
  } else if (!partial) {
    throw new Error("Select a valid auditorium.");
  }

  const startsAtDate = payload.startsAt
    ? dateKeyInCinema(payload.startsAt)
    : undefined;
  const startsAtTime = payload.startsAt
    ? clockTimeInCinema(payload.startsAt)
    : undefined;

  if (payload.date !== undefined || startsAtDate !== undefined) {
    request.date = payload.date || startsAtDate;
  } else if (!partial) {
    request.date = toDateKey();
  }

  if (payload.startTime !== undefined || startsAtTime !== undefined) {
    request.startTime = String(payload.startTime || startsAtTime).trim().slice(0, 5);
  } else if (!partial) {
    throw new Error("Schedule date and start time are required.");
  }

  if (payload.endTime !== undefined) {
    request.endTime = String(payload.endTime).trim().slice(0, 5);
  } else if (payload.endsAt !== undefined) {
    request.endTime = clockTimeInCinema(payload.endsAt);
  }

  if (payload.basePrice !== undefined || payload.price !== undefined) {
    const basePrice = Number(payload.basePrice ?? payload.price);
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      throw new Error("Enter a valid base price.");
    }
    request.basePrice = Number(basePrice.toFixed(2));
  } else if (!partial) {
    throw new Error("Enter a valid base price.");
  }

  if (payload.cleaningBufferMinutes !== undefined) {
    const buffer = Number(payload.cleaningBufferMinutes);
    if (Number.isFinite(buffer) && buffer >= 0) {
      request.cleaningBufferMinutes = Math.round(buffer);
    }
  }
  if (payload.vipPodReserve !== undefined) {
    const pods = Number(payload.vipPodReserve);
    if (Number.isFinite(pods) && pods >= 0) {
      request.vipPodReserve = Math.round(pods);
    }
  }
  // status/statusOverride is documented as an update-only override label;
  // create always stores SCHEDULED and clears overrides.
  if (partial) {
    if (payload.statusOverride !== undefined) {
      request.statusOverride = String(payload.statusOverride);
    } else if (payload.status !== undefined) {
      request.status = toApiStatus(payload.status);
    }
  }

  return request;
}

export function toApiShowtimeRequest(payload = {}) {
  return toApiAdminShowtimeRequest(payload);
}

export async function createShowtime(payload = {}) {
  const { data } = await apiClient.post(
    "/admin/showtimes",
    toApiAdminShowtimeRequest(payload),
  );
  return mapAdminSessionResponse(data);
}

export async function updateShowtime(showtimeId, patch = {}) {
  const supportedFields = new Set([
    "movieId",
    "date",
    "hallId",
    "auditoriumId",
    "startTime",
    "endTime",
    "startsAt",
    "endsAt",
    "basePrice",
    "price",
    "status",
    "statusOverride",
    "cleaningBufferMinutes",
    "vipPodReserve",
  ]);
  const unsupported = Object.keys(patch).filter(
    (field) => !supportedFields.has(field) && patch[field] !== undefined,
  );
  if (unsupported.length > 0) {
    throw new Error(
      `The showtime API cannot update: ${unsupported.join(", ")}.`,
    );
  }

  // PUT /admin/showtimes/{id} is a documented partial update; omitted fields
  // keep their current values, so no read-modify-write GET is needed.
  const request = toApiAdminShowtimeRequest(patch, { partial: true });
  const { data } = await apiClient.put(
    `/admin/showtimes/${toLong(showtimeId)}`,
    request,
  );
  return mapAdminSessionResponse(data);
}

export async function deleteShowtime(showtimeId) {
  const { data } = await apiClient.delete(
    `/admin/showtimes/${toLong(showtimeId)}`,
  );
  return mapAdminSessionResponse(data);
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
    sessions.push({
      ...showtime,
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
