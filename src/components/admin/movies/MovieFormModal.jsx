import { useEffect, useState } from "react";
import { Film, Link2, Plus, Save, X } from "lucide-react";
import PosterThumbnail from "./PosterThumbnail";
import { isYouTubeTrailerUrl } from "../../../utils/youtube";
import {
  FORMAT_OPTIONS,
  GENRE_OPTIONS,
  RATING_OPTIONS,
  STATUS_OPTIONS,
  slugifyTitle,
} from "./movieCatalogUtils";

function buildInitialState(movie) {
  if (!movie) {
    return {
      title: "",
      director: "",
      durationMinutes: "145",
      rating: "PG-13",
      status: "COMING_SOON",
      releaseDate: "2026-12-18",
      rottenTomatoesScore: "88",
      genres: ["Sci-Fi"],
      formats: ["IMAX", "Dolby Atmos"],
      posterUrl: "",
      trailerUrl: "",
      grossVelocity: "0",
      avgOccupancyRate: "0",
      distributor: "Warner Bros",
      hallLabel: "Allocating",
      screeningsPerWeek: "0",
      synopsis: "",
    };
  }

  return {
    title: movie.title || "",
    director: movie.director || "",
    durationMinutes: String(movie.durationMinutes ?? 120),
    rating: movie.rating || "PG-13",
    status: movie.status || "NOW_SHOWING",
    releaseDate: movie.releaseDate || "",
    rottenTomatoesScore: String(movie.rottenTomatoesScore ?? 85),
    genres: Array.isArray(movie.genres) ? movie.genres : [],
    formats: Array.isArray(movie.formats) ? movie.formats : [],
    posterUrl: movie.posterUrl || "",
    trailerUrl: movie.trailerUrl || "",
    grossVelocity: String(movie.grossVelocity ?? 0),
    avgOccupancyRate: String(movie.avgOccupancyRate ?? 0),
    distributor: movie.distributor || "",
    hallLabel: movie.hallLabel || "",
    screeningsPerWeek: String(movie.screeningsPerWeek ?? 0),
    synopsis: movie.synopsis || "",
  };
}

/**
 * Create / Edit Movie Modal for Admin Movie Catalog Management (T-15).
 */
export default function MovieFormModal({ movie = null, onClose, onSave }) {
  const isEditing = Boolean(movie);
  const [form, setForm] = useState(() => buildInitialState(movie));
  const [customGenre, setCustomGenre] = useState("");
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const toggleArrayItem = (field, item) => {
    setForm((prev) => {
      const exists = prev[field].includes(item);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((v) => v !== item)
          : [...prev[field], item],
      };
    });
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleAddCustomGenre = () => {
    const clean = customGenre.trim();
    if (!clean) return;
    if (!form.genres.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({ ...prev, genres: [...prev.genres, clean] }));
      if (errors.genres) setErrors((prev) => ({ ...prev, genres: "" }));
    }
    setCustomGenre("");
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Movie title is required.";
    if (!form.director.trim())
      nextErrors.director = "Director name is required.";
    const duration = Number(form.durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 600) {
      nextErrors.durationMinutes = "Enter runtime between 1 and 600 minutes.";
    }
    const rtScore = Number(form.rottenTomatoesScore);
    if (!Number.isFinite(rtScore) || rtScore < 0 || rtScore > 100) {
      nextErrors.rottenTomatoesScore = "Score must be between 0 and 100.";
    }
    const occupancy = Number(form.avgOccupancyRate);
    if (!Number.isFinite(occupancy) || occupancy < 0 || occupancy > 100) {
      nextErrors.avgOccupancyRate = "Occupancy must be between 0 and 100%.";
    }
    if (form.genres.length === 0) {
      nextErrors.genres = "Select at least one genre.";
    }
    if (form.formats.length === 0) {
      nextErrors.formats = "Select at least one theatrical format.";
    }
    const trailer = form.trailerUrl.trim();
    if (trailer && !isYouTubeTrailerUrl(trailer)) {
      nextErrors.trailerUrl =
        "Paste a YouTube link (watch, youtu.be, embed or Shorts).";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const cleanTitle = form.title.trim();
    const payload = {
      id: movie?.id || `mov_${slugifyTitle(cleanTitle).slice(0, 18)}_${Date.now().toString().slice(-4)}`,
      title: cleanTitle,
      slug: slugifyTitle(cleanTitle) || `movie-${Date.now()}`,
      posterUrl:
        form.posterUrl.trim() ||
        movie?.posterUrl ||
        `/posters/${slugifyTitle(cleanTitle) || "cinelux"}.jpg`,
      trailerUrl: form.trailerUrl.trim(),
      durationMinutes: Number(form.durationMinutes),
      director: form.director.trim(),
      rating: form.rating,
      rottenTomatoesScore: Number(form.rottenTomatoesScore),
      genres: form.genres,
      formats: form.formats,
      status: form.status,
      releaseDate: form.releaseDate || "2026-12-04",
      grossVelocity: Math.max(0, Number(form.grossVelocity) || 0),
      avgOccupancyRate: Math.min(
        100,
        Math.max(0, Number(form.avgOccupancyRate) || 0),
      ),
      synopsis:
        form.synopsis.trim() ||
        `${cleanTitle} directed by ${form.director.trim()}. Scheduled for CineLux theatrical distribution.`,
      ...(form.distributor.trim()
        ? { distributor: form.distributor.trim() }
        : {}),
      ...(form.hallLabel.trim() ? { hallLabel: form.hallLabel.trim() } : {}),
      screeningsPerWeek: Math.max(0, Number(form.screeningsPerWeek) || 0),
    };

    onSave?.(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movie-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#1E2638] bg-[#151A23]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="movie-modal-title"
                className="text-base font-bold text-[#F8FAFC] truncate"
              >
                {isEditing ? `Edit Title: ${movie.title}` : "Add New Movie"}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Configure theatrical metadata, formats, and distribution state.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movie modal"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2436] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-5"
        >
          {/* Title + Poster Preview */}
          <div className="flex items-start gap-4">
            <PosterThumbnail
              src={form.posterUrl}
              title={form.title || "New"}
              size="lg"
            />
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                  Movie Title *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, title: e.target.value }));
                    if (errors.title) setErrors((p) => ({ ...p, title: "" }));
                  }}
                  placeholder="e.g. Dune: Part Two"
                  className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60 ${
                    errors.title ? "border-rose-500/70" : "border-[#1E2638]"
                  }`}
                />
                {errors.title && (
                  <p className="mt-1 text-[11px] text-rose-400">
                    {errors.title}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                  Director *
                </label>
                <input
                  type="text"
                  value={form.director}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, director: e.target.value }));
                    if (errors.director)
                      setErrors((p) => ({ ...p, director: "" }));
                  }}
                  placeholder="e.g. Denis Villeneuve"
                  className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60 ${
                    errors.director ? "border-rose-500/70" : "border-[#1E2638]"
                  }`}
                />
                {errors.director && (
                  <p className="mt-1 text-[11px] text-rose-400">
                    {errors.director}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                  Distributor
                </label>
                <input
                  type="text"
                  value={form.distributor}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, distributor: e.target.value }))
                  }
                  placeholder="e.g. Warner Bros"
                  className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
                />
              </div>
            </div>
          </div>

          {/* Core Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Runtime (min) *
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={form.durationMinutes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, durationMinutes: e.target.value }))
                }
                className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 ${
                  errors.durationMinutes
                    ? "border-rose-500/70"
                    : "border-[#1E2638]"
                }`}
              />
              {errors.durationMinutes && (
                <p className="mt-1 text-[11px] text-rose-400">
                  {errors.durationMinutes}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Rating
              </label>
              <select
                value={form.rating}
                onChange={(e) =>
                  setForm((p) => ({ ...p, rating: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              >
                {RATING_OPTIONS.map((r) => (
                  <option key={r} value={r} className="bg-[#111622]">
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#111622]"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Release Date
              </label>
              <input
                type="date"
                value={form.releaseDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, releaseDate: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>
          </div>

          {/* Telemetry & Financial Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                RT Score (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.rottenTomatoesScore}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    rottenTomatoesScore: e.target.value,
                  }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Gross Velocity ($)
              </label>
              <input
                type="number"
                min={0}
                value={form.grossVelocity}
                onChange={(e) =>
                  setForm((p) => ({ ...p, grossVelocity: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Occupancy (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={form.avgOccupancyRate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, avgOccupancyRate: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Screenings / Wk
              </label>
              <input
                type="number"
                min={0}
                value={form.screeningsPerWeek}
                onChange={(e) =>
                  setForm((p) => ({ ...p, screeningsPerWeek: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>
          </div>

          {/* Genres Multi-select */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                Genres *
              </label>
              {errors.genres && (
                <span className="text-[11px] text-rose-400">
                  {errors.genres}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {Array.from(new Set([...GENRE_OPTIONS, ...form.genres])).map(
                (genre) => {
                  const selected = form.genres.includes(genre);
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => toggleArrayItem("genres", genre)}
                      aria-pressed={selected}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        selected
                          ? "bg-[#F59E0B]/15 text-[#FFC174] border-[#F59E0B]/45"
                          : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {genre}
                    </button>
                  );
                },
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomGenre();
                  }
                }}
                placeholder="Add custom genre..."
                className="flex-1 rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
              />
              <button
                type="button"
                onClick={handleAddCustomGenre}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] hover:border-[#2A344B] text-xs text-[#F8FAFC] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Formats Multi-select */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                Projection Formats *
              </label>
              {errors.formats && (
                <span className="text-[11px] text-rose-400">
                  {errors.formats}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FORMAT_OPTIONS.map((fmt) => {
                const selected = form.formats.includes(fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleArrayItem("formats", fmt)}
                    aria-pressed={selected}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition ${
                      selected
                        ? "bg-sky-500/15 text-sky-300 border-sky-500/40"
                        : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Poster URL + Trailer link + Hall Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Poster URL
              </label>
              <input
                type="text"
                value={form.posterUrl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, posterUrl: e.target.value }))
                }
                placeholder="/posters/movie-slug.jpg"
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Import a hosted link for now. Direct image uploads ship with the media API.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Trailer Link (YouTube)
              </label>
              <div className="relative">
                <Link2
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="url"
                  value={form.trailerUrl}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, trailerUrl: e.target.value }));
                    if (errors.trailerUrl) {
                      setErrors((prev) => ({ ...prev, trailerUrl: "" }));
                    }
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  aria-invalid={Boolean(errors.trailerUrl)}
                  className={`w-full rounded-lg bg-[#161B26] border pl-8 pr-3 py-2 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none ${
                    errors.trailerUrl
                      ? "border-rose-500/60 focus:border-rose-400"
                      : "border-[#1E2638] focus:border-[#F59E0B]/60"
                  }`}
                />
              </div>
              {errors.trailerUrl ? (
                <p className="mt-1 text-[10px] text-rose-400">{errors.trailerUrl}</p>
              ) : (
                <p className="mt-1 text-[10px] text-[#64748B]">
                  Paste a YouTube link — plays inline on the movie details page.
                </p>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Hall Footprint
              </label>
              <input
                type="text"
                value={form.hallLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, hallLabel: e.target.value }))
                }
                placeholder="e.g. 3 Halls (Hall 1, 3, 5)"
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
              />
            </div>
          </div>

          {/* Synopsis */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
              Synopsis
            </label>
            <textarea
              rows={3}
              value={form.synopsis}
              onChange={(e) =>
                setForm((p) => ({ ...p, synopsis: e.target.value }))
              }
              placeholder="Brief theatrical synopsis..."
              className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60 resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1E2638]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] text-xs font-semibold shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isEditing ? "Save Changes" : "Create Movie"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
