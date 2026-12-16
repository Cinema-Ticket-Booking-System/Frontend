
import { assetUrl } from "../../utils/assets";
import {
  decorateSession,
  findHall,
  getSessionRecords,
  hallLabel,
  publishedDate,
} from "./runtime";
import { round } from "./utils";
import { computeHallTotals } from "../../utils/hallLayout";

function enrichMovie(movie) {
  const sessions = getSessionRecords()
    .filter((session) => session.movieId === movie.id)
    .map(decorateSession);
  const halls = new Set(sessions.map((session) => session.hallId));
  const hallNames = Array.from(halls)
    .map((hallId) => hallLabel(findHall(hallId)))
    .sort();
  const avgOccupancyRate =
    sessions.length > 0
      ? round(
          sessions.reduce(
            (sum, session) => sum + session.occupancyPercent,
            0,
          ) / sessions.length,
          1,
        )
      : 0;
  const grossVelocity = round(
    sessions.reduce((sum, session) => sum + session.grossRevenue, 0),
  );

  return {
    ...movie,
    posterUrl: assetUrl(movie.posterUrl),
    hallCount: halls.size,
    hallNames,
    screeningsPerWeek: sessions.length,
    avgOccupancyRate,
    grossVelocity,
    nextScreening:
      [...sessions].sort((left, right) =>
        `${left.date} ${left.startTime}`.localeCompare(
          `${right.date} ${right.startTime}`,
        ),
      )[0] || null,
  };
}

function enrichHall(hall) {
  const totals = computeHallTotals(hall);
  const sessions = getSessionRecords()
    .filter((session) => session.hallId === hall.id)
    .map(decorateSession);
  const totalBooked = sessions.reduce(
    (sum, session) => sum + session.bookedSeats,
    0,
  );
  const totalCapacity = sessions.reduce(
    (sum, session) => sum + session.capacity,
    0,
  );

  return {
    ...hall,
    totalSeats: totals.total,
    bookableSeats: totals.bookable,
    calculatedMaxGross: totals.maxGross,
    utilization:
      totalCapacity > 0 ? round((totalBooked / totalCapacity) * 100, 1) : 0,
  };
}

function normalizeMoviePayload(payload = {}) {
  const title = String(payload.title || "").trim();
  return {
    ...payload,
    title,
    slug:
      payload.slug ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, ""),
    posterUrl: payload.posterUrl || "/posters/dune-part-two.jpg",
    durationMinutes:
      payload.durationMinutes === undefined || payload.durationMinutes === null
        ? null
        : Number(payload.durationMinutes),
    cast: Array.isArray(payload.cast) ? payload.cast : [],
    genres: Array.isArray(payload.genres) ? payload.genres : [],
    formats: Array.isArray(payload.formats) ? payload.formats : [],
    releaseDate: payload.releaseDate || publishedDate,
    distributor: payload.distributor || "CineLux Direct",
    revenueSplitPercent:
      payload.revenueSplitPercent === undefined
        ? null
        : payload.revenueSplitPercent,
    dcpStatus: payload.dcpStatus || "Awaiting DCP",
    runWeeks: Number(payload.runWeeks) || 0,
    status: payload.status || "COMING_SOON",
    synopsis: payload.synopsis || `${title} — synopsis coming soon.`,
  };
}

export { enrichMovie, enrichHall, normalizeMoviePayload };
