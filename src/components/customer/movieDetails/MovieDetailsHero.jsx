import { useState } from "react";
import { Clapperboard, Film, Play, Star } from "lucide-react";
import {
  fanCountLabel,
  formatReleaseYear,
  formatRuntime,
  scoreLabel,
} from "./movieDetailsUtils";

function initials(title) {
  return String(title || "CL")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("");
}

function MetaChip({ children, tone = "default" }) {
  const tones = {
    default: "border-[#1E2436] bg-[#0B0E14]/70 text-[#E1E2EB]",
    accent: "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FFC174]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider backdrop-blur ${tones[tone] || tones.default}`}
    >
      {children}
    </span>
  );
}

/**
 * T-23 split hero banner: poster column with trailer trigger plus the metadata,
 * rating, synopsis, genre, credits and quick-spec blocks from the Figma frame.
 */
export default function MovieDetailsHero({ movie, onWatchTrailer }) {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!movie) return null;

  const formats = Array.isArray(movie.formats) ? movie.formats : [];
  const genres = Array.isArray(movie.genres) ? movie.genres : [];
  const cast = Array.isArray(movie.cast) ? movie.cast : [];
  const score = scoreLabel(movie.rottenTomatoesScore);
  const fans = fanCountLabel(movie.rottenTomatoesScore);
  const year = formatReleaseYear(movie.releaseDate);
  const runtime = formatRuntime(movie.durationMinutes);
  const nowScreening = movie.status !== "COMING_SOON";
  const showFallback = !movie.posterUrl || failedSrc === movie.posterUrl;
  const metaChips = [movie.rating, runtime, year].filter(Boolean);

  return (
    <section
      aria-labelledby="movie-details-title"
      className="relative overflow-hidden rounded-2xl border border-[#1E2436] bg-[#111622]"
    >
      {!showFallback && (
        <img
          src={movie.posterUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0B0E14] via-[#0B0E14]/90 to-[#0B0E14]/55"
      />

      <div className="relative grid gap-6 p-5 sm:p-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        {/* Poster column */}
        <div className="mx-auto w-44 shrink-0 sm:w-52 lg:mx-0 lg:w-full">
          <div className="relative overflow-hidden rounded-xl border border-[#1E2436] bg-[#0B0E14] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)]">
            <div className="aspect-[2/3] w-full">
              {showFallback ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#181F30] to-[#0B0E14] text-[#FFC174]">
                  <Film className="h-7 w-7 text-[#F59E0B]" aria-hidden="true" />
                  <span className="font-mono text-[14px] font-bold tracking-[0.2em]">
                    {initials(movie.title) || "CL"}
                  </span>
                </div>
              ) : (
                <img
                  src={movie.posterUrl}
                  alt={`${movie.title} poster`}
                  onError={() => setFailedSrc(movie.posterUrl)}
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#0B0E14]/85 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#FFC174] backdrop-blur">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${nowScreening ? "animate-pulse bg-[#30C88F]" : "bg-[#94A3B8]"}`}
              />
              {nowScreening ? "Now Screening" : "Coming Soon"}
            </span>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0E14] to-transparent"
            />
          </div>

          <button
            type="button"
            onClick={onWatchTrailer}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2.5 text-[12px] font-semibold text-[#FFC174] transition hover:border-[#F59E0B]/70 hover:bg-[#F59E0B]/20"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Watch Official Trailer
          </button>
        </div>

        {/* Metadata & details column */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {formats[0] && (
              <MetaChip tone="accent">
                <Clapperboard className="h-3 w-3" aria-hidden="true" />
                Official {formats[0]} Release
              </MetaChip>
            )}
            {metaChips.map((chip) => (
              <MetaChip key={chip}>{chip}</MetaChip>
            ))}
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <h1
                id="movie-details-title"
                className="text-2xl font-extrabold leading-tight tracking-tight text-[#F8FAFC] sm:text-3xl lg:text-4xl"
              >
                {movie.title}
              </h1>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#94A3B8]">
                <span>{movie.director || "Director TBA"}</span>
                {genres.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#475569]">
                      •
                    </span>
                    <span>{genres.slice(0, 3).join(" • ")}</span>
                  </>
                )}
                {formats.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#475569]">
                      •
                    </span>
                    <span className="text-[#D8C3AD]">{formats.slice(0, 2).join(" • ")}</span>
                  </>
                )}
              </p>
            </div>

            {score && (
              <div className="rounded-xl border border-[#1E2436] bg-[#0B0E14]/70 px-3.5 py-2.5 text-right">
                <p className="flex items-baseline justify-end gap-1 font-mono text-[22px] font-bold leading-none text-[#F8FAFC]">
                  <Star className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                  {score}
                  <span className="text-[11px] font-normal text-[#64748B]">/10</span>
                </p>
                {fans && (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
                    {fans}
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="max-w-3xl text-[13px] leading-relaxed text-[#CBD5E1]">
            {movie.synopsis || "Synopsis coming soon."}
          </p>

          {genres.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Genres">
              {genres.map((genre) => (
                <li key={genre}>
                  <span className="inline-flex rounded-full border border-[#1E2436] bg-[#151A23] px-2.5 py-1 text-[11px] font-semibold text-[#E1E2EB]">
                    {genre}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <dl className="grid gap-3 border-t border-[#1E2436] pt-4 sm:grid-cols-2">
            <div className="space-y-1">
              <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
                Director
              </dt>
              <dd className="text-[13px] font-semibold text-[#F8FAFC]">
                {movie.director || "To be announced"}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
                Starring
              </dt>
              <dd className="text-[13px] leading-relaxed text-[#CBD5E1]">
                {cast.length > 0 ? cast.join(", ") : "Cast to be announced"}
              </dd>
            </div>
          </dl>

          <dl className="grid grid-cols-2 gap-2 rounded-xl border border-[#1E2436] bg-[#0B0E14]/60 p-3 sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
                Formats
              </dt>
              <dd className="mt-0.5 truncate text-[11px] font-semibold text-[#E1E2EB]">
                {formats.join(" • ") || "Standard 2D"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
                Runtime
              </dt>
              <dd className="mt-0.5 truncate text-[11px] font-semibold text-[#E1E2EB]">
                {runtime || "TBC"}
                {movie.rating ? ` • ${movie.rating}` : ""}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
                Released
              </dt>
              <dd className="mt-0.5 truncate text-[11px] font-semibold text-[#E1E2EB]">
                {year || "TBC"}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
