import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Clock,
  FileUp,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import StatusBadge from "../StatusBadge";
import PosterThumbnail from "./PosterThumbnail";
import {
  SAMPLE_IMPORT_CATALOG,
  formatCurrency,
  getMovieMeta,
  slugifyTitle,
} from "./movieCatalogUtils";

/**
 * Confirmation dialog for permanently removing a movie from catalog.
 */
export function DeleteMovieModal({ movie, onClose, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-movie-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#1E2638] bg-[#111622] p-5 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="delete-movie-title"
              className="text-base font-bold text-[#F8FAFC]"
            >
              Remove Movie Asset?
            </h2>
            <p className="mt-1 text-xs sm:text-[13px] text-[#94A3B8] leading-relaxed">
              You are about to remove{" "}
              <span className="font-semibold text-[#F8FAFC]">
                {movie.title}
              </span>{" "}
              from the CineLux distribution catalog. Active showtime references
              should be archived instead if historical sales are needed.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1E2638]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm?.(movie.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Title</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Read-only quick inspection modal for a movie asset.
 */
export function MovieDetailModal({ movie, onClose, onEdit }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!movie) return null;
  const meta = getMovieMeta(movie);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-movie-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E2638] bg-[#151A23]">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#F59E0B]">
              Asset Dossier
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-[11px] font-mono text-[#94A3B8]">
              {movie.id}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movie details"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2436] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-start gap-4">
            <PosterThumbnail
              src={movie.posterUrl}
              title={movie.title}
              size="lg"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={movie.status} dot />
                <span className="px-2 py-0.5 rounded border border-[#1E2638] bg-[#161B26] text-[11px] font-mono text-[#F8FAFC]">
                  {movie.rating}
                </span>
                <span className="px-2 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/10 text-[11px] font-mono text-emerald-400">
                  {movie.rottenTomatoesScore === null ||
                  movie.rottenTomatoesScore === undefined
                    ? "Not scored"
                    : `${movie.rottenTomatoesScore}% RT`}
                </span>
              </div>
              <h2
                id="detail-movie-title"
                className="text-lg font-bold text-[#F8FAFC]"
              >
                {movie.title}
              </h2>
              <div className="flex items-center gap-3 flex-wrap text-xs text-[#94A3B8]">
                <span>Dir. {movie.director}</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {movie.durationMinutes
                    ? `${movie.durationMinutes} min`
                    : "Runtime TBC"}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Calendar className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {movie.releaseDate}
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-[#94A3B8] leading-relaxed">
            {movie.synopsis}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-[#1E2638] bg-[#161B26] p-3.5">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Gross Velocity
              </div>
              <div className="mt-1 text-sm font-mono font-bold text-[#F8FAFC]">
                {formatCurrency(movie.grossVelocity)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Avg Occupancy
              </div>
              <div className="mt-1 text-sm font-mono font-bold text-emerald-400">
                {Number(movie.avgOccupancyRate || 0).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Distributor Terms
              </div>
              <div className="mt-1 text-xs font-mono text-[#FFC174]">
                {meta.distributor} • {meta.splitLabel}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(movie.genres || []).map((g) => (
              <span
                key={g}
                className="px-2 py-0.5 rounded-md border border-[#1E2638] bg-[#161B26] text-[11px] text-[#94A3B8]"
              >
                {g}
              </span>
            ))}
            {(movie.formats || []).map((f) => (
              <span
                key={f}
                className="px-2 py-0.5 rounded-md border border-sky-500/25 bg-sky-500/10 text-[11px] font-mono text-sky-300"
              >
                {f}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1E2638]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onEdit?.(movie);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] text-xs font-semibold transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Movie</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Bulk Import Modal supporting preset Figma theatrical bundle or JSON paste.
 */
export function BulkImportModal({ existingIds = [], onClose, onImport }) {
  const [jsonInput, setJsonInput] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const availableSamples = SAMPLE_IMPORT_CATALOG.filter(
    (item) => !existingIds.includes(item.id),
  );

  const handleLoadSamples = () => {
    const batch =
      availableSamples.length > 0 ? availableSamples : SAMPLE_IMPORT_CATALOG;
    setJsonInput(JSON.stringify(batch, null, 2));
    setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!jsonInput.trim()) {
      setError("Paste a JSON array of movie items or load the studio bundle.");
      return;
    }

    try {
      const parsed = JSON.parse(jsonInput);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setError("JSON must be a non-empty array of movie objects.");
        return;
      }

      const normalized = parsed.map((item, idx) => {
        if (!item?.title || !item?.director) {
          throw new Error(
            `Item at index ${idx} must include "title" and "director".`,
          );
        }
        return {
          ...item,
          id:
            item.id ||
            `mov_import_${slugifyTitle(item.title).slice(0, 14)}_${Date.now()}_${idx}`,
          slug: item.slug || slugifyTitle(item.title),
          posterUrl:
            item.posterUrl || `/posters/${slugifyTitle(item.title)}.jpg`,
          durationMinutes: Number(item.durationMinutes) || 120,
          rating: item.rating || "PG-13",
          rottenTomatoesScore: Number(item.rottenTomatoesScore ?? 85),
          genres: Array.isArray(item.genres) && item.genres.length > 0
            ? item.genres
            : ["Drama"],
          formats: Array.isArray(item.formats) && item.formats.length > 0
            ? item.formats
            : ["Standard 2D"],
          status: item.status || "COMING_SOON",
          releaseDate: item.releaseDate || new Date().toISOString().slice(0, 10),
          distributor: item.distributor || "CineLux Direct",
          revenueSplitPercent:
            item.revenueSplitPercent === undefined
              ? null
              : item.revenueSplitPercent,
          dcpStatus: item.dcpStatus || "Awaiting DCP",
          runWeeks: Number(item.runWeeks) || 0,
          synopsis: item.synopsis || `${item.title} theatrical DCP package.`,
        };
      });

      onImport?.(normalized);
    } catch (err) {
      setError(err?.message || "Invalid JSON payload.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E2638] bg-[#151A23]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center">
              <FileUp className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="bulk-import-title"
                className="text-base font-bold text-[#F8FAFC]"
              >
                Bulk Import DCP Manifest
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Ingest multiple theatrical releases from JSON or studio bundle.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk import modal"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2436] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1E2638] bg-[#161B26] p-3">
            <div className="text-xs text-[#94A3B8]">
              <span className="text-[#F8FAFC] font-medium">
                Studio Distribution Bundle
              </span>{" "}
              ({availableSamples.length} new titles available)
            </div>
            <button
              type="button"
              onClick={handleLoadSamples}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FFC174] hover:bg-[#F59E0B]/25 text-xs font-medium transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Studio Preset
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
              JSON Array Payload
            </label>
            <textarea
              rows={8}
              value={jsonInput}
              onChange={(e) => {
                setJsonInput(e.target.value);
                if (error) setError("");
              }}
              placeholder='[{"title": "Interstellar", "director": "Christopher Nolan", "durationMinutes": 169}]'
              className="w-full rounded-lg bg-[#0B0E14] border border-[#1E2638] p-3 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-600 focus:outline-none focus:border-[#F59E0B]/60"
            />
            {error && <p className="mt-1.5 text-xs text-rose-400">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1E2638]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] text-xs font-semibold transition"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Import Catalog</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
