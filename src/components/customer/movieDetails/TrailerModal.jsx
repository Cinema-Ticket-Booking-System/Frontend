import { useCallback, useEffect, useRef } from "react";
import { Clapperboard, ExternalLink, Film, X } from "lucide-react";
import {
  youtubeEmbedUrl,
  youtubeSearchUrl,
  youtubeVideoId,
} from "./movieDetailsUtils";

/**
 * T-23 trailer modal: plays the movie's linked YouTube trailer inline.
 * Movies without a `trailerUrl` fall back to a YouTube search hand-off, so the
 * CTA always resolves to real trailer media without hosting video files.
 */
export default function TrailerModal({ open, movie, onClose }) {
  const closeRef = useRef(null);

  const handleClose = useCallback(() => {
    if (onClose) onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") handleClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, handleClose]);

  if (!open || !movie) return null;

  const videoId = youtubeVideoId(movie.trailerUrl);
  const embedUrl = youtubeEmbedUrl(movie.trailerUrl);
  const searchUrl = youtubeSearchUrl(movie.title);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070C]/85 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trailer-modal-title"
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#1E2436] bg-[#111622] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#1E2436] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FFC174]">
              Official Trailer
            </p>
            <h2
              id="trailer-modal-title"
              className="mt-1 truncate text-lg font-bold tracking-tight text-[#F8FAFC]"
            >
              {movie.title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={handleClose}
            aria-label="Close trailer"
            className="rounded-lg border border-[#1E2436] p-2 text-[#94A3B8] transition hover:border-[#F59E0B]/40 hover:text-[#FFC174]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {embedUrl ? (
          <div className="aspect-video w-full bg-[#05070C]">
            <iframe
              src={embedUrl}
              title={`${movie.title} official trailer`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-3 overflow-hidden bg-[#05070C] px-6 text-center">
            {movie.posterUrl && (
              <img
                src={movie.posterUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-md"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#05070C] via-[#05070C]/50 to-transparent"
            />
            <Film className="relative h-7 w-7 text-[#F59E0B]" aria-hidden="true" />
            <p className="relative text-sm font-semibold text-[#F8FAFC]">
              Trailer not linked yet
            </p>
            <p className="relative max-w-sm text-[12px] leading-relaxed text-[#94A3B8]">
              {movie.title} has no YouTube trailer on file. Find the official trailer on
              YouTube, or paste a trailer link from the admin movie catalog.
            </p>
            <a
              href={searchUrl}
              target="_blank"
              rel="noreferrer"
              className="relative inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-[12px] font-semibold text-[#0B0E14] transition hover:bg-[#D97706]"
            >
              <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
              Search on YouTube
            </a>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2436] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
            <span className="rounded-md border border-[#1E2436] px-1.5 py-0.5 text-[#94A3B8]">
              {movie.rating || "NR"}
            </span>
            <span>{movie.durationMinutes ? `${movie.durationMinutes} min` : "Feature"}</span>
            <span aria-hidden="true">•</span>
            <span>{(movie.formats || []).slice(0, 2).join(" • ") || "Standard 2D"}</span>
          </div>
          <a
            href={
              videoId ? `https://www.youtube.com/watch?v=${videoId}` : searchUrl
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#FFC174] transition hover:text-[#F8FAFC]"
          >
            {videoId ? "Open on YouTube" : "Find the official trailer"}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
