import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clock, Film, MapPin, Play, Star, Ticket } from "lucide-react";

function initials(title) {
  return String(title || "CL")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("");
}

function availabilityTone(seatsLeft) {
  if (seatsLeft === null || seatsLeft === undefined) return null;
  if (seatsLeft <= 0) return { dot: "bg-[#FB7185]", text: "text-[#FB7185]", label: "Sold out" };
  if (seatsLeft <= 20) return { dot: "bg-[#F59E0B]", text: "text-[#FFC174]", label: `${seatsLeft} seats left` };
  return { dot: "bg-[#30C88F]", text: "text-[#56E5A9]", label: `${seatsLeft} seats left` };
}

/**
 * T-21 base movie card: poster, score/rating, meta, today's times and Book CTA.
 * Reused by the discovery grid (T-22) and the /dev/movie-cards preview.
 */
export default function MovieCard({
  movie,
  hallLabel = "",
  showtimes = [],
  seatsLeft = null,
  availabilityUnknown = false,
  href,
  onBook,
  ctaLabel = "Book Tickets",
  emptyTimesLabel = "Schedule announced soon",
  className = "",
}) {
  const navigate = useNavigate();
  const [failedSrc, setFailedSrc] = useState(null);

  if (!movie) return null;

  const detailsHref = href || `/movies/${movie.id}`;
  const score = Number(movie.rottenTomatoesScore);
  const scoreLabel = Number.isFinite(score) && score > 0 ? (score / 10).toFixed(1) : null;
  const genreLabel = (movie.genres || []).slice(0, 2).join(" • ");
  const metaLine = [genreLabel, movie.durationMinutes ? `${movie.durationMinutes}m` : ""]
    .filter(Boolean)
    .join(" • ");
  const formatLabel = movie.formats?.[0] || "";
  const availability = availabilityTone(seatsLeft);
  const soldOut = seatsLeft !== null && seatsLeft !== undefined && seatsLeft <= 0;
  const bookingUnavailable = soldOut || availabilityUnknown;

  const times = (Array.isArray(showtimes) ? showtimes : [])
    .map((entry) => (typeof entry === "string" ? { time: entry } : entry))
    .filter((entry) => entry?.time);

  const posterSrc = movie.posterUrl;
  const showFallback = !posterSrc || failedSrc === posterSrc;
  const posterInitials = initials(movie.title);

  const handleBook = (entry) => {
    if (bookingUnavailable) return;
    if (onBook) {
      onBook(movie, entry?.time ?? null);
      return;
    }
    navigate(detailsHref);
  };

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border border-[#1E2436] bg-[#111622] transition duration-300 hover:border-[#F59E0B]/35 hover:shadow-[0_20px_45px_-30px_rgba(245,158,11,0.55)] ${className}`}
    >
      <Link
        to={detailsHref}
        className="relative block aspect-[2/3] overflow-hidden bg-[#0B0E14]"
        aria-label={`View details for ${movie.title}`}
      >
        {showFallback ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#181F30] to-[#0B0E14] text-[#FFC174]">
            <Film className="w-6 h-6 text-[#F59E0B]" aria-hidden="true" />
            <span className="font-mono text-[13px] font-bold tracking-[0.2em]">
              {posterInitials || "CL"}
            </span>
          </div>
        ) : (
          <img
            src={posterSrc}
            alt={`${movie.title} poster`}
            loading="lazy"
            onError={() => setFailedSrc(posterSrc)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/10 to-transparent"
        />

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {movie.rating && (
            <span className="rounded-md border border-[#1E2436] bg-[#0B0E14]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F8FAFC] backdrop-blur">
              {movie.rating}
            </span>
          )}
          <span className="rounded-md border border-[#F59E0B]/35 bg-[#0B0E14]/85 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFC174] backdrop-blur">
            {movie.status === "COMING_SOON" ? "Soon" : formatLabel || "2D"}
          </span>
        </div>

        {scoreLabel && (
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-[#1E2436] bg-[#0B0E14]/85 px-2 py-0.5 font-mono text-[11px] font-bold text-[#F8FAFC] backdrop-blur">
            <Star className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
            {scoreLabel}
          </span>
        )}

        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
          {availability ? (
            <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${availability.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${availability.dot}`} aria-hidden="true" />
              {availability.label}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              {movie.status === "COMING_SOON" ? (
                <Star className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Play className="w-3 h-3" aria-hidden="true" />
              )}
              {movie.status === "COMING_SOON" ? "Coming soon" : "In cinemas"}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <div className="space-y-1">
          <Link
            to={detailsHref}
            className="line-clamp-2 text-[14px] font-bold leading-snug text-[#F8FAFC] transition hover:text-[#FFC174]"
          >
            {movie.title}
          </Link>
          <p className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
            <Clock className="w-3 h-3 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span className="truncate">{metaLine || "Feature presentation"}</span>
          </p>
          {(formatLabel || hallLabel) && (
            <p className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
              <MapPin className="w-3 h-3 shrink-0 text-[#64748B]" aria-hidden="true" />
              <span className="truncate">
                {[formatLabel, hallLabel].filter(Boolean).join(" • ")}
              </span>
            </p>
          )}
        </div>

        <div className="mt-auto space-y-2">
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
            {movie.status === "COMING_SOON" ? "Release" : "Today's times"}
          </p>

          {times.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {times.slice(0, 4).map((entry) => (
                <button
                  key={`${movie.id}-${entry.time}`}
                  type="button"
                  disabled={bookingUnavailable}
                  onClick={() => handleBook(entry)}
                  className="rounded-md border border-[#1E2436] bg-[#151A23] px-2 py-1 font-mono text-[11px] font-semibold text-[#F8FAFC] transition hover:border-[#F59E0B]/50 hover:text-[#FFC174] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {entry.time}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[#64748B]">{emptyTimesLabel}</p>
          )}

          {onBook ? (
            <button
              type="button"
              disabled={bookingUnavailable}
              onClick={() => handleBook(times[0] || null)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-2 text-[12px] font-semibold text-[#0B0E14] transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:bg-[#1E2436] disabled:text-[#64748B]"
            >
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
              {availabilityUnknown
                ? "Seat Map Unavailable"
                : soldOut
                  ? "Sold Out"
                  : ctaLabel}
            </button>
          ) : (
            <Link
              to={detailsHref}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#1E2436] bg-[#151A23] px-3 py-2 text-[12px] font-semibold text-[#F8FAFC] transition hover:border-[#F59E0B]/40 hover:text-[#FFC174]"
            >
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
              {ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
