import { assetUrl } from "../../utils/assets";

const STATUS_TO_API = {
  COMING_SOON: "COMING_SOON",
  NOW_SHOWING: "NOW_SHOWING",
  ARCHIVED: "ARCHIVED",
  ENDED: "ARCHIVED",
};

const STATUS_FROM_API = {
  COMING_SOON: "COMING_SOON",
  NOW_SHOWING: "NOW_SHOWING",
  ARCHIVED: "ARCHIVED",
  ENDED: "ARCHIVED",
};

const DCP_STATUS_TO_LABEL = {
  "Awaiting DCP": "Awaiting DCP",
  "Media Loaded": "Media Loaded",
  "KDM Pending": "Media Loaded",
  Ingested: "Ingested",
  AWAITING_DCP: "Awaiting DCP",
  MEDIA_LOADED: "Media Loaded",
  INGESTED: "Ingested",
};

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function toApiMovieStatus(status) {
  const key = String(status || "").trim().toUpperCase();
  return STATUS_TO_API[key] || "COMING_SOON";
}

export function toApiDcpStatus(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "Awaiting DCP";
  return (
    DCP_STATUS_TO_LABEL[raw] ||
    DCP_STATUS_TO_LABEL[raw.toUpperCase()] ||
    raw
  );
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function mapApiMovie(raw = {}) {
  const genreEntries = Array.isArray(raw.genres) ? raw.genres : [];
  const genres = genreEntries
    .map((entry) => (typeof entry === "string" ? entry : entry?.name))
    .filter(Boolean);
  const genreIds = genreEntries
    .map((entry) =>
      typeof entry === "object" && entry !== null ? toFiniteNumber(entry.id) : null,
    )
    .filter((id) => id !== null);
  const rawRt = toFiniteNumber(raw.rottenTomatoesScore);
  const rawScore = toFiniteNumber(raw.movieScore);
  const movieScore =
    rawScore ?? (rawRt === null ? null : Number((rawRt / 10).toFixed(1)));
  const rottenTomatoesScore =
    rawRt ?? (movieScore === null ? null : Number((movieScore * 10).toFixed(1)));
  const status =
    STATUS_FROM_API[String(raw.status || "").toUpperCase()] ||
    raw.status ||
    "COMING_SOON";
  const dcpStatus = toApiDcpStatus(raw.dcpStatus);
  const title = raw.title || "";

  return {
    ...raw,
    id: raw.id !== undefined && raw.id !== null ? String(raw.id) : raw.id,
    title,
    slug: raw.slug || slugify(title),
    posterUrl: raw.posterUrl ? assetUrl(raw.posterUrl) : "",
    durationMinutes: raw.durationMinutes ?? null,
    director: raw.director || "",
    cast: Array.isArray(raw.cast) ? raw.cast : [],
    rating:
      raw.rating || raw.classificationCode || raw.classificationName || "",
    rottenTomatoesScore,
    movieScore,
    genres,
    genreIds,
    formats: Array.isArray(raw.formats) ? raw.formats : [],
    status,
    releaseDate: raw.releaseDate || "",
    synopsis: raw.description ?? raw.synopsis ?? "",
    description: raw.description ?? raw.synopsis ?? "",
    trailerUrl: raw.trailerUrl || "",
    distributor: raw.distributor || "",
    revenueSplitPercent: raw.revenueSplitPercent ?? null,
    dcpStatus,
    dcpStatusCode: raw.dcpStatus || toApiDcpStatus(dcpStatus),
    classificationId: raw.classificationId ?? null,
    classificationCode: raw.classificationCode || "",
    classificationName: raw.classificationName || "",
    runWeeks: Number(raw.runWeeks ?? 0) || 0,
    hallCount: Number(raw.hallCount ?? 0) || 0,
    hallNames: Array.isArray(raw.hallNames) ? raw.hallNames : [],
    screeningsPerWeek: Number(raw.screeningsPerWeek ?? 0) || 0,
    avgOccupancyRate: Number(raw.avgOccupancyRate ?? 0) || 0,
    grossVelocity: Number(raw.grossVelocity ?? 0) || 0,
    nextScreening: raw.nextScreening ?? null,
  };
}

/**
 * Maps the UI movie shape to the documented admin MovieRequest /
 * MovieUpdateRequest body. Omitted UI fields stay omitted so PUT
 * /admin/movies/{id} remains a partial update.
 */
export function toApiMovieRequest(payload = {}) {
  const request = {};

  if (payload.title !== undefined) {
    request.title = String(payload.title || "").trim();
  }
  if (payload.director !== undefined) {
    request.director = String(payload.director || "").trim();
  }
  const description = payload.description ?? payload.synopsis;
  if (description !== undefined) {
    request.description = String(description || "").trim();
  }
  if (payload.durationMinutes !== undefined) {
    const duration = toFiniteNumber(payload.durationMinutes);
    if (duration !== null) request.durationMinutes = Math.round(duration);
  }
  if (payload.posterUrl !== undefined) {
    request.posterUrl = String(payload.posterUrl || "").trim();
  }
  if (payload.trailerUrl !== undefined) {
    request.trailerUrl = String(payload.trailerUrl || "").trim();
  }
  if (payload.status !== undefined) {
    request.status = toApiMovieStatus(payload.status);
  }

  let movieScore = toFiniteNumber(payload.movieScore);
  if (movieScore === null) {
    const rtScore = toFiniteNumber(payload.rottenTomatoesScore);
    if (rtScore !== null) movieScore = rtScore / 10;
  }
  if (movieScore !== null) {
    request.movieScore = Number(
      Math.min(10, Math.max(0, movieScore)).toFixed(1),
    );
  }

  const rtScore = toFiniteNumber(payload.rottenTomatoesScore);
  if (rtScore !== null) {
    request.rottenTomatoesScore = Math.round(
      Math.min(100, Math.max(0, rtScore)),
    );
  }

  if (payload.releaseDate !== undefined) {
    request.releaseDate = String(payload.releaseDate || "").trim();
  }
  if (payload.dcpStatus !== undefined) {
    request.dcpStatus = toApiDcpStatus(payload.dcpStatus);
  }
  if (payload.distributor !== undefined) {
    request.distributor = String(payload.distributor || "").trim();
  }
  if (payload.rating !== undefined) {
    request.rating = String(payload.rating || "").trim();
  }
  if (Array.isArray(payload.cast)) {
    request.cast = payload.cast.map(String).filter(Boolean);
  }
  if (Array.isArray(payload.formats)) {
    request.formats = payload.formats.map(String).filter(Boolean);
  }
  if (Array.isArray(payload.genres)) {
    request.genres = payload.genres.map(String).filter(Boolean);
  }

  const revenueSplitPercent = toFiniteNumber(payload.revenueSplitPercent);
  if (revenueSplitPercent !== null) {
    request.revenueSplitPercent = Math.min(
      100,
      Math.max(0, revenueSplitPercent),
    );
  }

  const runWeeks = toFiniteNumber(payload.runWeeks);
  if (runWeeks !== null) {
    request.runWeeks = Math.max(0, Math.round(runWeeks));
  }

  const classificationId = toFiniteNumber(payload.classificationId);
  if (classificationId !== null) request.classificationId = classificationId;

  if (Array.isArray(payload.genreIds)) {
    const ids = payload.genreIds
      .map((id) => toFiniteNumber(id))
      .filter((id) => id !== null);
    request.genreIds = Array.from(new Set(ids));
  }

  return request;
}
