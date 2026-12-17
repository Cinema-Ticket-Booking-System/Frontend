import { assetUrl } from "../../utils/assets";

const STATUS_TO_API = {
  COMING_SOON: "COMING_SOON",
  NOW_SHOWING: "NOW_SHOWING",
  ARCHIVED: "ENDED",
  ENDED: "ENDED",
};

const STATUS_FROM_API = {
  COMING_SOON: "COMING_SOON",
  NOW_SHOWING: "NOW_SHOWING",
  ENDED: "ARCHIVED",
};

const DCP_STATUS_TO_API = {
  "Awaiting DCP": "AWAITING_DCP",
  "Media Loaded": "MEDIA_LOADED",
  "KDM Pending": "MEDIA_LOADED",
  Ingested: "INGESTED",
  AWAITING_DCP: "AWAITING_DCP",
  MEDIA_LOADED: "MEDIA_LOADED",
  INGESTED: "INGESTED",
};

const DCP_STATUS_FROM_API = {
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
  const raw = String(status || "").trim();
  return (
    DCP_STATUS_TO_API[raw] ||
    DCP_STATUS_TO_API[raw.toUpperCase()] ||
    "AWAITING_DCP"
  );
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function mapApiMovie(raw = {}) {
  const score = toFiniteNumber(raw.movieScore);
  const genreEntries = Array.isArray(raw.genres) ? raw.genres : [];
  const genres = genreEntries
    .map((entry) => (typeof entry === "string" ? entry : entry?.name))
    .filter(Boolean);
  const genreIds = genreEntries
    .map((entry) =>
      typeof entry === "object" && entry !== null ? toFiniteNumber(entry.id) : null,
    )
    .filter((id) => id !== null);
  const status = STATUS_FROM_API[raw.status] || raw.status || "COMING_SOON";
  const dcpStatus =
    DCP_STATUS_FROM_API[raw.dcpStatus] || raw.dcpStatus || "Awaiting DCP";
  const title = raw.title || "";

  return {
    ...raw,
    id: raw.id,
    title,
    slug: raw.slug || slugify(title),
    posterUrl: raw.posterUrl ? assetUrl(raw.posterUrl) : "",
    durationMinutes: raw.durationMinutes ?? null,
    director: raw.director || "",
    cast: Array.isArray(raw.cast) ? raw.cast : [],
    rating: raw.classificationCode || raw.classificationName || raw.rating || "",
    rottenTomatoesScore:
      score === null ? null : Number((score * 10).toFixed(1)),
    movieScore: score,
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
    runWeeks: Number(raw.runWeeks) || 0,
    hallCount: 0,
    hallNames: [],
    screeningsPerWeek: 0,
    avgOccupancyRate: 0,
    grossVelocity: 0,
    nextScreening: null,
  };
}

export function toApiMovieRequest(payload = {}) {
  const request = {
    title: String(payload.title || "").trim(),
    description: String(payload.description ?? payload.synopsis ?? "").trim(),
    status: toApiMovieStatus(payload.status),
    director: String(payload.director || "").trim(),
    dcpStatus: toApiDcpStatus(payload.dcpStatus),
  };

  const duration = toFiniteNumber(payload.durationMinutes);
  if (duration !== null && duration > 0) {
    request.durationMinutes = Math.round(duration);
  }

  const posterUrl = String(payload.posterUrl || "").trim();
  if (posterUrl) request.posterUrl = posterUrl;

  const trailerUrl = String(payload.trailerUrl || "").trim();
  if (trailerUrl) request.trailerUrl = trailerUrl;

  let movieScore = toFiniteNumber(payload.movieScore);
  if (movieScore === null) {
    const rtScore = toFiniteNumber(payload.rottenTomatoesScore);
    if (rtScore !== null) movieScore = rtScore / 10;
  }
  if (movieScore !== null) {
    request.movieScore = Number(
      Math.min(10, Math.max(0, movieScore)).toFixed(2),
    );
  }

  const releaseDate = String(payload.releaseDate || "").trim();
  if (releaseDate) request.releaseDate = releaseDate;

  const classificationId = toFiniteNumber(payload.classificationId);
  if (classificationId !== null) request.classificationId = classificationId;

  if (Array.isArray(payload.genreIds)) {
    const ids = payload.genreIds
      .map((id) => toFiniteNumber(id))
      .filter((id) => id !== null);
    if (ids.length > 0) request.genreIds = Array.from(new Set(ids));
  }

  return request;
}
