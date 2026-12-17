import apiClient from "../apiClient";
import * as hallsApi from "./hallsApi";

const CINEMA_TIME_ZONE = "Asia/Phnom_Penh";
const CINEMA_UTC_OFFSET = "+07:00";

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

function addDays(dateKey, amount) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount, 12));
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

function toMovieId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : value;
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

/** Seven-day data for the Weekly Grid. */
export async function getShowtimeWeek(params = {}) {
  const from = params.from || params.date || toDateKey();
  const to = params.to || addDays(from, 6);
  const { schedule, auditoriums, showtimes } = await getScheduleContext(
    from,
    to,
  );

  return {
    weekStart: from,
    timelineWindow: schedule.timelineWindow,
    days: (schedule.days || []).map((day) =>
      mapScheduleDay(schedule, { date: day.date, auditoriums, showtimes }),
    ),
  };
}

export function toApiShowtimeRequest(payload = {}) {
  const movieId = Number(payload.movieId);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    throw new Error("Select a valid live movie.");
  }

  const auditoriumId = Number(payload.auditoriumId ?? payload.hallId);
  if (!Number.isInteger(auditoriumId) || auditoriumId <= 0) {
    throw new Error("Select a valid auditorium.");
  }

  const date = payload.date || (payload.startsAt && dateKeyInCinema(payload.startsAt));
  const startTime =
    payload.startTime || (payload.startsAt && clockTimeInCinema(payload.startsAt));
  if (!payload.startsAt && (!date || !startTime)) {
    throw new Error("Schedule date and start time are required.");
  }

  const startsAt =
    payload.startsAt ||
    `${date}T${String(startTime).trim()}${String(startTime).trim().length === 5 ? ":00" : ""}${CINEMA_UTC_OFFSET}`;
  const basePrice = Number(payload.basePrice ?? payload.price);
  if (!Number.isFinite(basePrice) || basePrice < 0) {
    throw new Error("Enter a valid base price.");
  }

  const request = {
    movieId,
    auditoriumId,
    startsAt,
    basePrice: Number(basePrice.toFixed(2)),
  };
  if (payload.endsAt) request.endsAt = payload.endsAt;
  return request;
}

export async function createShowtime(payload = {}) {
  const { data } = await apiClient.post(
    "/showtimes",
    toApiShowtimeRequest(payload),
  );
  return mapShowtimeResponse(data);
}

async function getRawShowtime(showtimeId) {
  const { data } = await apiClient.get(`/showtimes/${showtimeId}`);
  return data;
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
  ]);
  const unsupported = Object.keys(patch).filter(
    (field) => !supportedFields.has(field),
  );
  if (unsupported.length > 0) {
    throw new Error(
      `The showtime API cannot update: ${unsupported.join(", ")}.`,
    );
  }

  if (patch.status !== undefined) {
    if (Object.keys(patch).some((field) => field !== "status")) {
      throw new Error("Update showtime status separately from other fields.");
    }
    const { data } = await apiClient.patch(`/showtimes/${showtimeId}/status`, {
      status: toApiStatus(patch.status),
    });
    return mapShowtimeResponse(data);
  }

  const current = await getRawShowtime(showtimeId);
  const currentMapped = mapShowtimeResponse(current);
  const request = toApiShowtimeRequest({
    movieId: patch.movieId ?? current.movieId,
    auditoriumId:
      patch.auditoriumId ?? patch.hallId ?? current.auditoriumId,
    date: patch.date ?? currentMapped.date,
    startTime: patch.startTime ?? currentMapped.startTime,
    startsAt: patch.startsAt,
    endsAt: patch.endsAt,
    basePrice: patch.basePrice ?? patch.price ?? current.basePrice,
  });
  const { data } = await apiClient.put(`/showtimes/${showtimeId}`, request);
  return mapShowtimeResponse(data);
}

export async function deleteShowtime(showtimeId) {
  const { data } = await apiClient.delete(`/showtimes/${showtimeId}`);
  return data;
}

export async function getMovieShowtimes(movieId, params = {}) {
  const [response, auditoriums] = await Promise.all([
    apiClient.get(`/movies/${movieId}/showtimes`),
    hallsApi.getHalls(),
  ]);
  if (!Array.isArray(response.data)) {
    throw new Error("The movie showtimes API returned an invalid list.");
  }
  const showtimes = response.data
    .map(mapShowtimeResponse)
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
      showCount: showtimes.filter(
        (showtime) => showtime.date === date && showtime.status === "Available",
      ).length,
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
