import { useEffect, useState } from "react";
import { Film, Link2, Plus, Save, X } from "lucide-react";
import PosterThumbnail from "./PosterThumbnail";
import { isYouTubeTrailerUrl } from "../../../utils/youtube";
import { cinemaService, isMockApi } from "../../../services/cinemaService";
import {
  FORMAT_OPTIONS,
  STATUS_OPTIONS,
  slugifyTitle,
} from "./movieCatalogUtils";

const HTTP_URL_PATTERN = /^https?:\/\/\S+$/i;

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
      genreIds: [],
      classificationId: "",
      formats: ["IMAX", "Dolby Atmos"],
      posterUrl: "",
      trailerUrl: "",
      distributor: "Warner Bros",
      revenueSplitPercent: "50",
      dcpStatus: "Awaiting DCP",
      synopsis: "",
    };
  }

  return {
    title: movie.title || "",
    director: movie.director || "",
    durationMinutes: String(movie.durationMinutes ?? 120),
    rating: movie.rating || "",
    status: movie.status || "NOW_SHOWING",
    releaseDate: movie.releaseDate || "",
    rottenTomatoesScore: String(movie.rottenTomatoesScore ?? 85),
    genres: Array.isArray(movie.genres) ? movie.genres : [],
    genreIds: Array.isArray(movie.genreIds) ? movie.genreIds : [],
    classificationId:
      movie.classificationId !== undefined && movie.classificationId !== null
        ? String(movie.classificationId)
        : "",
    formats: Array.isArray(movie.formats) ? movie.formats : [],
    posterUrl: movie.posterUrl || "",
    trailerUrl: movie.trailerUrl || "",
    distributor: movie.distributor || "",
    revenueSplitPercent: String(movie.revenueSplitPercent ?? ""),
    dcpStatus: movie.dcpStatus || "Awaiting DCP",
    synopsis: movie.synopsis ?? movie.description ?? "",
  };
}

/**
 * Create / Edit Movie Modal for Admin Movie Catalog Management (T-15).
 */
export default function MovieFormModal({ movie = null, onClose, onSave }) {
  const isEditing = Boolean(movie);
  const liveMode = !isMockApi;
  const [form, setForm] = useState(() => buildInitialState(movie));
  const [customGenre, setCustomGenre] = useState("");
  const [errors, setErrors] = useState({});
  const [genreOptions, setGenreOptions] = useState([]);
  const [classificationOptions, setClassificationOptions] = useState([]);
  const [lookupLoading, setLookupLoading] = useState(true);
  const [lookupError, setLookupError] = useState("");
  const [genreSaving, setGenreSaving] = useState(false);
  const [classificationSaving, setClassificationSaving] = useState(false);
  const [showClassificationForm, setShowClassificationForm] = useState(false);
  const [classificationDraft, setClassificationDraft] = useState({
    code: "",
    name: "",
    description: "",
  });

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    Promise.all([
      cinemaService.getGenres(),
      cinemaService.getClassifications(),
    ])
      .then(([genres, classifications]) => {
        if (!active) return;
        const nextGenres = Array.isArray(genres) ? genres : [];
        const nextClassifications = Array.isArray(classifications)
          ? classifications
          : [];
        setGenreOptions(nextGenres);
        setClassificationOptions(nextClassifications);
        setLookupError("");
        setForm((prev) => {
          const next = { ...prev };
          const selectedIds =
            Array.isArray(prev.genreIds) && prev.genreIds.length > 0
              ? prev.genreIds.map(String)
              : (prev.genres || [])
                  .map((name) =>
                    nextGenres.find(
                      (genre) =>
                        String(genre.name).toLowerCase() ===
                        String(name).toLowerCase(),
                    ),
                  )
                  .filter(Boolean)
                  .map((genre) => String(genre.id));
          next.genreIds = selectedIds;
          next.genres = nextGenres
            .filter((genre) => selectedIds.includes(String(genre.id)))
            .map((genre) => genre.name);

          if (!prev.classificationId) {
            const matched =
              nextClassifications.find(
                (item) =>
                  String(item.code).toLowerCase() ===
                    String(prev.rating).toLowerCase() ||
                  String(item.name).toLowerCase() ===
                    String(prev.rating).toLowerCase(),
              ) ||
              (!isEditing
                ? nextClassifications.find(
                    (item) =>
                      String(item.code).toLowerCase() === "pg-13",
                  )
                : null);
            if (matched) {
              next.classificationId = String(matched.id);
              next.rating = matched.code || next.rating;
            }
          }
          return next;
        });
      })
      .catch((err) => {
        if (!active) return;
        setLookupError(
          err?.message || "Unable to load genres and classifications.",
        );
      })
      .finally(() => {
        if (active) setLookupLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEditing]);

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

  const selectGenre = (genre) => {
    const key = String(genre.id);
    setForm((prev) => {
      const selected = prev.genreIds.map(String);
      const exists = selected.includes(key);
      const nextIds = exists
        ? prev.genreIds.filter((id) => String(id) !== key)
        : [...prev.genreIds, genre.id];
      const nextNames = genreOptions
        .filter((option) =>
          nextIds.map(String).includes(String(option.id)),
        )
        .map((option) => option.name);
      return { ...prev, genreIds: nextIds, genres: nextNames };
    });
    if (errors.genres) setErrors((prev) => ({ ...prev, genres: "" }));
  };

  const handleAddCustomGenre = async () => {
    const clean = customGenre.trim();
    if (!clean || genreSaving) return;

    const existing = genreOptions.find(
      (genre) => String(genre.name).toLowerCase() === clean.toLowerCase(),
    );
    if (existing) {
      if (!form.genreIds.map(String).includes(String(existing.id))) {
        selectGenre(existing);
      }
      setCustomGenre("");
      return;
    }

    setGenreSaving(true);
    try {
      const created = await cinemaService.createGenre({ name: clean });
      const option = {
        id: created.id,
        name: created.name || clean,
        description: created.description || "",
      };
      setGenreOptions((prev) => [...prev, option]);
      setForm((prev) => {
        const nextIds = [...prev.genreIds, option.id];
        const nextNames = [...new Set([...(prev.genres || []), option.name])];
        return { ...prev, genreIds: nextIds, genres: nextNames };
      });
      setCustomGenre("");
      if (errors.genres) setErrors((prev) => ({ ...prev, genres: "" }));
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        genres: err?.message || "Unable to create genre.",
      }));
    } finally {
      setGenreSaving(false);
    }
  };

  const handleCreateClassification = async () => {
    const code = classificationDraft.code.trim();
    const name = classificationDraft.name.trim();
    if (!code || !name) {
      setErrors((prev) => ({
        ...prev,
        classificationId: "Classification code and name are required.",
      }));
      return;
    }
    if (classificationSaving) return;
    setClassificationSaving(true);
    try {
      const created = await cinemaService.createClassification({
        code,
        name,
        description: classificationDraft.description.trim(),
      });
      const option = {
        id: created.id,
        code: created.code || code,
        name: created.name || name,
        description: created.description || "",
      };
      setClassificationOptions((prev) => [...prev, option]);
      setForm((prev) => ({
        ...prev,
        classificationId: String(option.id),
        rating: option.code || prev.rating,
      }));
      setClassificationDraft({ code: "", name: "", description: "" });
      setShowClassificationForm(false);
      if (errors.classificationId) {
        setErrors((prev) => ({ ...prev, classificationId: "" }));
      }
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        classificationId:
          err?.message || "Unable to create classification.",
      }));
    } finally {
      setClassificationSaving(false);
    }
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
      nextErrors.rottenTomatoesScore = liveMode
        ? "Movie score must be between 0 and 10."
        : "Score must be between 0 and 100.";
    }
    if (!liveMode && form.revenueSplitPercent !== "") {
      const split = Number(form.revenueSplitPercent);
      if (!Number.isFinite(split) || split < 0 || split > 100) {
        nextErrors.revenueSplitPercent =
          "Revenue split must be between 0 and 100%.";
      }
    }
    if (form.genreIds.length === 0) {
      nextErrors.genres = "Select at least one genre.";
    }
    if (!form.classificationId) {
      nextErrors.classificationId = "Select a classification.";
    }
    if (!liveMode && form.formats.length === 0) {
      nextErrors.formats = "Select at least one theatrical format.";
    }
    const poster = form.posterUrl.trim();
    if (liveMode && poster && !HTTP_URL_PATTERN.test(poster)) {
      nextErrors.posterUrl =
        "Poster URL must start with http:// or https://.";
    }
    const trailer = form.trailerUrl.trim();
    if (trailer) {
      if (liveMode && !HTTP_URL_PATTERN.test(trailer)) {
        nextErrors.trailerUrl =
          "Trailer URL must start with http:// or https://.";
      } else if (!liveMode && !isYouTubeTrailerUrl(trailer)) {
        nextErrors.trailerUrl =
          "Paste a YouTube link (watch, youtu.be, embed or Shorts).";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const cleanTitle = form.title.trim();
    const selectedGenres = genreOptions.filter((genre) =>
      form.genreIds.map(String).includes(String(genre.id)),
    );
    const selectedClassification = classificationOptions.find(
      (item) => String(item.id) === String(form.classificationId),
    );
    const synopsis =
      form.synopsis.trim() ||
      `${cleanTitle} directed by ${form.director.trim()}. Scheduled for CineLux theatrical distribution.`;
    const posterUrl = liveMode
      ? form.posterUrl.trim()
      : form.posterUrl.trim() ||
        movie?.posterUrl ||
        `/posters/${slugifyTitle(cleanTitle) || "cinelux"}.jpg`;
    const payload = {
      id:
        movie?.id ||
        `mov_${slugifyTitle(cleanTitle).slice(0, 18)}_${Date.now().toString().slice(-4)}`,
      title: cleanTitle,
      slug: slugifyTitle(cleanTitle) || `movie-${Date.now()}`,
      posterUrl,
      trailerUrl: form.trailerUrl.trim(),
      durationMinutes: Number(form.durationMinutes),
      director: form.director.trim(),
      rating: selectedClassification?.code || form.rating,
      classificationId: Number(form.classificationId),
      rottenTomatoesScore: Number(form.rottenTomatoesScore),
      movieScore: Number(form.rottenTomatoesScore) / 10,
      genres: selectedGenres.map((genre) => genre.name),
      genreIds: selectedGenres.map((genre) => genre.id),
      status: form.status,
      releaseDate: form.releaseDate || "",
      synopsis,
      description: synopsis,
      dcpStatus: form.dcpStatus,
      ...(liveMode
        ? {}
        : {
            formats: form.formats,
            distributor: form.distributor.trim(),
            revenueSplitPercent:
              form.revenueSplitPercent === ""
                ? null
                : Number(form.revenueSplitPercent),
          }),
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
                {liveMode
                  ? "Configure the movie record sent to the live catalog API."
                  : "Configure theatrical metadata, formats, and distribution state."}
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
          {lookupError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
              {lookupError}
            </div>
          )}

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

              {!liveMode && (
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
              )}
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
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                  Classification *
                </label>
                {liveMode &&
                  classificationOptions.length > 0 &&
                  !showClassificationForm && (
                    <button
                      type="button"
                      onClick={() => setShowClassificationForm(true)}
                      className="text-[10px] font-medium text-[#FFC174] hover:text-[#F59E0B] transition"
                    >
                      + New
                    </button>
                  )}
              </div>
              <select
                value={form.classificationId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const matched = classificationOptions.find(
                    (item) => String(item.id) === String(nextId),
                  );
                  setForm((p) => ({
                    ...p,
                    classificationId: nextId,
                    rating: matched?.code || p.rating,
                  }));
                  if (errors.classificationId) {
                    setErrors((p) => ({ ...p, classificationId: "" }));
                  }
                }}
                disabled={lookupLoading}
                aria-invalid={Boolean(errors.classificationId)}
                className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 ${
                  errors.classificationId
                    ? "border-rose-500/70"
                    : "border-[#1E2638]"
                }`}
              >
                <option value="" className="bg-[#111622]">
                  {lookupLoading
                    ? "Loading classifications..."
                    : "Select classification"}
                </option>
                {classificationOptions.map((item) => (
                  <option
                    key={item.id}
                    value={String(item.id)}
                    className="bg-[#111622]"
                  >
                    {item.code}
                    {item.name ? ` — ${item.name}` : ""}
                  </option>
                ))}
              </select>
              {errors.classificationId && (
                <p className="mt-1 text-[11px] text-rose-400">
                  {errors.classificationId}
                </p>
              )}
              {liveMode &&
                (showClassificationForm ||
                  (!lookupLoading && classificationOptions.length === 0)) && (
                  <div className="mt-2 space-y-2 rounded-lg border border-[#1E2638] bg-[#161B26] p-2.5">
                    <p className="text-[10px] text-[#94A3B8]">
                      {classificationOptions.length === 0
                        ? "No classifications exist yet. Create one to continue."
                        : "Create a new classification"}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={10}
                        value={classificationDraft.code}
                        onChange={(e) =>
                          setClassificationDraft((p) => ({
                            ...p,
                            code: e.target.value,
                          }))
                        }
                        placeholder="Code (e.g. PG-13)"
                        className="rounded-lg bg-[#0B0E14] border border-[#1E2638] px-2.5 py-1.5 text-[11px] font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={classificationDraft.name}
                        onChange={(e) =>
                          setClassificationDraft((p) => ({
                            ...p,
                            name: e.target.value,
                          }))
                        }
                        placeholder="Name"
                        className="rounded-lg bg-[#0B0E14] border border-[#1E2638] px-2.5 py-1.5 text-[11px] text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={255}
                      value={classificationDraft.description}
                      onChange={(e) =>
                        setClassificationDraft((p) => ({
                          ...p,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Description (optional)"
                      className="w-full rounded-lg bg-[#0B0E14] border border-[#1E2638] px-2.5 py-1.5 text-[11px] text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
                    />
                    <div className="flex items-center justify-end gap-2">
                      {classificationOptions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowClassificationForm(false)}
                          className="px-2.5 py-1 rounded-md border border-[#1E2638] text-[10px] text-[#94A3B8] hover:text-[#F8FAFC] transition"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCreateClassification}
                        disabled={classificationSaving}
                        className="px-2.5 py-1 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[10px] font-semibold text-[#0B0E14] disabled:opacity-50 transition"
                      >
                        {classificationSaving ? "Saving..." : "Create & select"}
                      </button>
                    </div>
                  </div>
                )}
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
                {liveMode ? "Movie Score (/10)" : "RT Score (%)"}
              </label>
              <input
                type="number"
                min={0}
                max={liveMode ? 10 : 100}
                step={liveMode ? "0.1" : undefined}
                value={
                  liveMode
                    ? form.rottenTomatoesScore === ""
                      ? ""
                      : Number(form.rottenTomatoesScore) / 10
                    : form.rottenTomatoesScore
                }
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    rottenTomatoesScore:
                      liveMode && e.target.value !== ""
                        ? String(Number(e.target.value) * 10)
                        : e.target.value,
                  }))
                }
                className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 ${
                  errors.rottenTomatoesScore
                    ? "border-rose-500/70"
                    : "border-[#1E2638]"
                }`}
              />
              {errors.rottenTomatoesScore && (
                <p className="mt-1 text-[10px] text-rose-400">
                  {errors.rottenTomatoesScore}
                </p>
              )}
            </div>

            {!liveMode && (
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                  Revenue Split (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.revenueSplitPercent}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      revenueSplitPercent: e.target.value,
                    }))
                  }
                  placeholder="e.g. 55"
                  className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60"
                />
                {errors.revenueSplitPercent && (
                  <p className="mt-1 text-[10px] text-rose-400">
                    {errors.revenueSplitPercent}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                DCP / Media Status
              </label>
              <select
                value={form.dcpStatus}
                onChange={(e) =>
                  setForm((p) => ({ ...p, dcpStatus: e.target.value }))
                }
                className="w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              >
                {Array.from(
                  new Set([
                    "Awaiting DCP",
                    "Media Loaded",
                    "Ingested",
                    ...(liveMode ? [] : ["KDM Pending"]),
                    form.dcpStatus,
                  ].filter(Boolean)),
                ).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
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
              {lookupLoading ? (
                <span className="text-xs text-[#94A3B8]">
                  Loading genres...
                </span>
              ) : genreOptions.length === 0 ? (
                <span className="text-xs text-[#94A3B8]">
                  No genres found. Add one below.
                </span>
              ) : (
                genreOptions.map((genre) => {
                  const selected = form.genreIds
                    .map(String)
                    .includes(String(genre.id));
                  return (
                    <button
                      key={genre.id}
                      type="button"
                      onClick={() => selectGenre(genre)}
                      aria-pressed={selected}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                        selected
                          ? "bg-[#F59E0B]/15 text-[#FFC174] border-[#F59E0B]/45"
                          : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {genre.name}
                    </button>
                  );
                })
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
                disabled={genreSaving}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] hover:border-[#2A344B] text-xs text-[#F8FAFC] disabled:opacity-50 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                {genreSaving ? "Adding..." : "Add"}
              </button>
            </div>
          </div>

          {/* Formats Multi-select */}
          {!liveMode && (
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
          )}

          {/* Poster URL + Trailer link + Hall Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
                Poster URL
              </label>
              <input
                type="text"
                value={form.posterUrl}
                onChange={(e) => {
                  setForm((p) => ({ ...p, posterUrl: e.target.value }));
                  if (errors.posterUrl) {
                    setErrors((prev) => ({ ...prev, posterUrl: "" }));
                  }
                }}
                placeholder={
                  liveMode
                    ? "https://example.com/poster.jpg"
                    : "/posters/movie-slug.jpg"
                }
                aria-invalid={Boolean(errors.posterUrl)}
                className={`w-full rounded-lg bg-[#161B26] border px-3 py-2 text-xs font-mono text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none ${
                  errors.posterUrl
                    ? "border-rose-500/60 focus:border-rose-400"
                    : "border-[#1E2638] focus:border-[#F59E0B]/60"
                }`}
              />
              {errors.posterUrl ? (
                <p className="mt-1 text-[10px] text-rose-400">
                  {errors.posterUrl}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-[#64748B]">
                  {liveMode
                    ? "Optional hosted URL starting with http:// or https://."
                    : "Import a hosted link for now. Direct image uploads ship with the media API."}
                </p>
              )}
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
                  {liveMode
                    ? "Optional hosted trailer URL (http:// or https://)."
                    : "Paste a YouTube link — plays inline on the movie details page."}
                </p>
              )}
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
              disabled={
                lookupLoading || genreSaving || classificationSaving
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] text-xs font-semibold shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] disabled:opacity-50 disabled:pointer-events-none transition"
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
