import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Archive,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileUp,
  Film,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Ticket,
  Trash2,
} from "lucide-react";
import { KpiCard, SearchFilterBar, StatusBadge } from "../../components/admin";
import { cinemaService } from "../../services/cinemaService";
import MovieFormModal from "../../components/admin/movies/MovieFormModal";
import {
  BulkImportModal,
  DeleteMovieModal,
  MovieDetailModal,
} from "../../components/admin/movies/MovieActionModals";
import MovieTelemetryWidgets from "../../components/admin/movies/MovieTelemetryWidgets";
import PosterThumbnail from "../../components/admin/movies/PosterThumbnail";
import {
  RATING_OPTIONS,
  formatCompactCurrency,
  formatCurrency,
  getMovieMeta,
  getPrimaryFormatBadge,
} from "../../components/admin/movies/movieCatalogUtils";

const PAGE_SIZE = 6;

const FORMAT_FILTER_OPTIONS = [
  { value: "ALL", label: "Any" },
  { value: "IMAX", label: "IMAX" },
  { value: "Dolby Atmos", label: "Dolby Atmos" },
  { value: "70mm", label: "70mm" },
  { value: "4DX", label: "4DX" },
  { value: "Standard 2D", label: "Standard 2D" },
];

const RATING_FILTER_OPTIONS = [
  { value: "ALL", label: "All Ratings" },
  ...RATING_OPTIONS.map((r) => ({ value: r, label: r })),
];

function getOccupancyToneClass(percent) {
  if (percent >= 90) return "bg-emerald-400";
  if (percent >= 70) return "bg-[#F59E0B]";
  if (percent > 0) return "bg-sky-400";
  return "bg-slate-600";
}

/**
 * Admin Movie Catalog Management (/admin/movies) — T-15.
 */
export default function AdminMoviesPage() {
  const outletContext = useOutletContext() || {};
  const globalSearch = outletContext.searchQuery || "";

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [ratingFilter, setRatingFilter] = useState("ALL");
  const [formatFilter, setFormatFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState("table");
  const [currentPage, setCurrentPage] = useState(1);

  const [modalState, setModalState] = useState({ type: null, movie: null });
  const [feedback, setFeedback] = useState(null);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    cinemaService
      .getMovies()
      .then((data) => {
        if (!active) return;
        setMovies(Array.isArray(data) ? data : []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load theatrical movie catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const showToast = useCallback((message, tone = "emerald") => {
    setFeedback({ message, tone });
  }, []);

  // KPI metrics derived from live catalog state
  const kpiMetrics = useMemo(() => {
    const nowShowing = movies.filter((m) => m.status === "NOW_SHOWING");
    const comingSoon = movies.filter((m) => m.status === "COMING_SOON");
    const archived = movies.filter((m) => m.status === "ARCHIVED");

    const presaleGross = comingSoon.reduce(
      (sum, m) => sum + Number(m.grossVelocity || 0),
      0,
    );

    const avgUtilization =
      nowShowing.length > 0
        ? Number(
            (
              nowShowing.reduce(
                (sum, m) => sum + Number(m.avgOccupancyRate || 0),
                0,
              ) / nowShowing.length
            ).toFixed(1),
          )
        : 0;

    return {
      total: movies.length,
      nowShowingCount: nowShowing.length,
      comingSoonCount: comingSoon.length,
      archivedCount: archived.length,
      presaleGross,
      avgUtilization,
    };
  }, [movies]);

  const statusFilters = useMemo(
    () => [
      { id: "ALL", label: "All Titles", count: kpiMetrics.total },
      {
        id: "NOW_SHOWING",
        label: "Now Showing",
        count: kpiMetrics.nowShowingCount,
      },
      {
        id: "COMING_SOON",
        label: "Coming Soon",
        count: kpiMetrics.comingSoonCount,
      },
      { id: "ARCHIVED", label: "Archived", count: kpiMetrics.archivedCount },
    ],
    [kpiMetrics],
  );

  const combinedSearch = (searchQuery || globalSearch).trim().toLowerCase();

  const filteredMovies = useMemo(() => {
    return movies.filter((movie) => {
      if (statusFilter !== "ALL" && movie.status !== statusFilter) {
        return false;
      }
      if (ratingFilter !== "ALL" && movie.rating !== ratingFilter) {
        return false;
      }
      if (formatFilter !== "ALL") {
        const target = formatFilter.toLowerCase();
        const hasFormat = (movie.formats || []).some((f) =>
          f.toLowerCase().includes(target),
        );
        if (!hasFormat) return false;
      }
      if (!combinedSearch) return true;
      return (
        movie.title.toLowerCase().includes(combinedSearch) ||
        movie.director.toLowerCase().includes(combinedSearch) ||
        (movie.genres || []).some((g) =>
          g.toLowerCase().includes(combinedSearch),
        ) ||
        (movie.formats || []).some((f) =>
          f.toLowerCase().includes(combinedSearch),
        )
      );
    });
  }, [movies, statusFilter, ratingFilter, formatFilter, combinedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredMovies.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedMovies = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMovies.slice(start, start + PAGE_SIZE);
  }, [filteredMovies, safePage]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "ALL" ||
    ratingFilter !== "ALL" ||
    formatFilter !== "ALL";

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setRatingFilter("ALL");
    setFormatFilter("ALL");
    setCurrentPage(1);
  };

  // CRUD handlers — the mock service persists changes for the session.
  const handleSaveMovie = async (payload) => {
    const isUpdate = movies.some((m) => m.id === payload.id);
    try {
      const saved = isUpdate
        ? await cinemaService.updateMovie(payload.id, payload)
        : await cinemaService.createMovie(payload);
      setMovies((prev) =>
        isUpdate
          ? prev.map((movie) => (movie.id === saved.id ? saved : movie))
          : [saved, ...prev],
      );
      setModalState({ type: null, movie: null });
      if (!isUpdate) setCurrentPage(1);
      showToast(
        isUpdate
          ? `Updated "${saved.title}" in catalog.`
          : `Added "${saved.title}" to theatrical catalog.`,
      );
    } catch (err) {
      showToast(err?.message || "Unable to save the movie.", "rose");
    }
  };

  const handleToggleArchive = async (movie) => {
    const nextStatus =
      movie.status === "ARCHIVED" ? "NOW_SHOWING" : "ARCHIVED";
    try {
      const updated = await cinemaService.updateMovieStatus(
        movie.id,
        nextStatus,
      );
      setMovies((prev) =>
        prev.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
      showToast(
        nextStatus === "ARCHIVED"
          ? `Archived "${updated.title}" to vault.`
          : `Restored "${updated.title}" to active showing.`,
        "amber",
      );
    } catch (err) {
      showToast(err?.message || "Unable to update the movie status.", "rose");
    }
  };

  const handleDeleteMovie = async (movieId) => {
    const target = movies.find((movie) => movie.id === movieId);
    try {
      await cinemaService.deleteMovie(movieId);
      setMovies((prev) => prev.filter((movie) => movie.id !== movieId));
      setModalState({ type: null, movie: null });
      showToast(
        target ? `Removed "${target.title}" from catalog.` : "Movie removed.",
        "amber",
      );
    } catch (err) {
      showToast(err?.message || "Unable to remove the movie.", "rose");
    }
  };

  const handleBulkImport = async (importedList) => {
    try {
      const imported = await cinemaService.importMovies(importedList);
      setMovies((prev) => {
        const byId = new Map(prev.map((movie) => [movie.id, movie]));
        for (const movie of imported) byId.set(movie.id, movie);
        return Array.from(byId.values());
      });
      setModalState({ type: null, movie: null });
      setCurrentPage(1);
      showToast(`Imported ${imported.length} theatrical title(s).`);
    } catch (err) {
      showToast(err?.message || "Bulk import failed.", "rose");
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Operational Banner & Global Actions */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
                aria-hidden="true"
              />
              LIVE
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-[#F59E0B] font-semibold">
              CATALOG CORE V2.4
            </span>
            <span className="text-slate-600 hidden sm:inline">•</span>
            <span className="text-[#94A3B8] hidden sm:inline">
              Global Distribution Network
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#F8FAFC]">
            Movie Management
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setModalState({ type: "import", movie: null })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2638] bg-[#111622] hover:border-[#2A344B] text-[#F8FAFC] font-medium text-xs sm:text-[13px] px-3.5 py-2 transition whitespace-nowrap"
          >
            <FileUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
            <span>Bulk Import</span>
          </button>

          <button
            type="button"
            onClick={() => setModalState({ type: "form", movie: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-semibold text-xs sm:text-[13px] px-3.5 py-2 shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add New Movie</span>
          </button>
        </div>
      </header>

      {/* Live Toast Feedback */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-[13px] ${
            feedback.tone === "amber"
              ? "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FFC174]"
              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="text-xs sm:text-sm text-rose-300">{error}</div>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium transition self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Section 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading && movies.length === 0}
          label="Now Showing"
          value={kpiMetrics.nowShowingCount}
          delta="Active"
          deltaTone="emerald"
          subtext="Licensed active runs"
          icon={Film}
          accent="amber"
        />

        <KpiCard
          loading={loading && movies.length === 0}
          label="Presales Active"
          value={kpiMetrics.comingSoonCount}
          delta={formatCompactCurrency(kpiMetrics.presaleGross)}
          deltaTone="sky"
          subtext="Pre-release box office"
          icon={Ticket}
          accent="sky"
        />

        <KpiCard
          loading={loading && movies.length === 0}
          label="Avg Hall Utilization"
          value={`${kpiMetrics.avgUtilization}%`}
          delta="+4.2%"
          deltaTone="emerald"
          progress={{
            value: kpiMetrics.avgUtilization,
            max: 100,
            tone: "emerald",
          }}
          metaLeft="8 Projection Booths"
          metaRight="Target: 80%"
          icon={BarChart3}
          accent="emerald"
        />

        <KpiCard
          loading={loading && movies.length === 0}
          label="Archived Catalog"
          value={kpiMetrics.archivedCount}
          delta="Vaulted"
          deltaTone="slate"
          subtext="KDM keys & SAN cold store"
          icon={Archive}
          accent="default"
        />
      </div>

      {/* Section 2: Search, Filter & Grid/Table Toggle Bar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by title, director, or genre..."
        searchAriaLabel="Search movies by title, director, or genre"
        filters={statusFilters}
        activeFilter={statusFilter}
        onFilterChange={(next) => {
          setStatusFilter(next);
          setCurrentPage(1);
        }}
        selects={[
          {
            id: "rating",
            label: "Rating",
            value: ratingFilter,
            onChange: (val) => {
              setRatingFilter(val);
              setCurrentPage(1);
            },
            options: RATING_FILTER_OPTIONS,
          },
          {
            id: "format",
            label: "Format",
            value: formatFilter,
            onChange: (val) => {
              setFormatFilter(val);
              setCurrentPage(1);
            },
            options: FORMAT_FILTER_OPTIONS,
          },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}

            <div
              role="group"
              aria-label="Catalog layout view"
              className="inline-flex items-center rounded-lg border border-[#1E2638] bg-[#161B26] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-pressed={viewMode === "table"}
                aria-label="Table view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  viewMode === "table"
                    ? "bg-[#F59E0B] text-[#0B0E14] font-semibold"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                aria-label="Grid view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  viewMode === "grid"
                    ? "bg-[#F59E0B] text-[#0B0E14] font-semibold"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          </div>
        }
      />

      {/* Section 3: Primary Movie Management Data Matrix (Table or Grid) */}
      <section
        aria-label="Movie Catalog Matrix"
        className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden"
      >
        {loading && movies.length === 0 ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-16 rounded-lg bg-[#161B26] animate-pulse"
              />
            ))}
          </div>
        ) : filteredMovies.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl border border-[#1E2638] bg-[#161B26] text-[#94A3B8] flex items-center justify-center mx-auto">
              <Film className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                No movies match the active criteria
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Adjust your search, rating, or format filters, or add a new
                title to the distribution catalog.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-3 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#F8FAFC] hover:border-[#2A344B] transition"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setModalState({ type: "form", movie: null })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] text-xs font-semibold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New Movie
              </button>
            </div>
          </div>
        ) : viewMode === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E2638] bg-[#151A23] text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                  <th className="py-3.5 px-4">Title &amp; Feature Metadata</th>
                  <th className="py-3.5 px-4">Classification</th>
                  <th className="py-3.5 px-4">Theatrical Footprint</th>
                  <th className="py-3.5 px-4">Gross Velocity</th>
                  <th className="py-3.5 px-4">Deployment Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638]">
                {paginatedMovies.map((movie) => {
                  const meta = getMovieMeta(movie);
                  const primaryBadge = getPrimaryFormatBadge(movie.formats);
                  const occupancyPct = Number(movie.avgOccupancyRate || 0);
                  const isArchived = movie.status === "ARCHIVED";

                  return (
                    <tr
                      key={movie.id}
                      className="hover:bg-[#161B26]/70 transition-colors"
                    >
                      {/* Title & Feature Metadata */}
                      <td className="py-3.5 px-4 min-w-[270px]">
                        <div className="flex items-start gap-3">
                          <PosterThumbnail
                            src={movie.posterUrl}
                            title={movie.title}
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[10px] font-mono font-bold text-[#FFC174]">
                                {primaryBadge}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setModalState({ type: "detail", movie })
                                }
                                className="text-sm font-semibold text-[#F8FAFC] hover:text-[#FFC174] transition text-left truncate"
                              >
                                {movie.title}
                              </button>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-xs text-[#94A3B8]">
                              <span className="font-mono">
                                {movie.durationMinutes
                                  ? `${movie.durationMinutes} min`
                                  : "Runtime TBC"}
                              </span>
                              <span className="text-slate-600">•</span>
                              <span>{movie.director}</span>
                              <span className="text-slate-600">•</span>
                              <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                                <Star className="w-3 h-3 fill-emerald-400" />
                                {movie.rottenTomatoesScore === null ||
                                movie.rottenTomatoesScore === undefined
                                  ? "Not scored"
                                  : `${movie.rottenTomatoesScore}%`}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                              {(movie.genres || []).slice(0, 3).map((g) => (
                                <span
                                  key={g}
                                  className="px-1.5 py-0.5 rounded bg-[#161B26] border border-[#1E2638] text-[10px] text-[#94A3B8]"
                                >
                                  {g}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Classification */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <div className="space-y-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#1E2638] bg-[#161B26] text-xs font-mono font-semibold text-[#F8FAFC]">
                            {movie.rating}
                          </span>
                          <div className="text-[11px] font-mono text-[#94A3B8]">
                            Rel: {movie.releaseDate}
                          </div>
                        </div>
                      </td>

                      {/* Theatrical Footprint */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <div className="space-y-1">
                          <div className="text-xs font-medium text-[#F8FAFC]">
                            {meta.hallLabel}{" "}
                            <span className="text-[#94A3B8] font-normal">
                              ({meta.hallDetail})
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#94A3B8]">
                            {meta.screeningsPerWeek > 0
                              ? `${meta.screeningsPerWeek} screenings / week`
                              : "Presale / Unscheduled"}
                          </div>
                        </div>
                      </td>

                      {/* Gross Velocity */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top min-w-[160px]">
                        <div className="space-y-1.5">
                          <div className="text-sm font-mono font-bold text-[#F8FAFC] tabular-nums">
                            {formatCurrency(movie.grossVelocity)}
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
                              <span>{occupancyPct.toFixed(1)}% avg occ</span>
                            </div>
                            <div className="w-28 h-1.5 rounded-full bg-[#181F30] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${getOccupancyToneClass(occupancyPct)}`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, occupancyPct))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Deployment Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <div className="space-y-1.5">
                          <StatusBadge status={movie.status} dot />
                          <div className="text-[11px] text-[#94A3B8]">
                            {meta.runLabel}
                          </div>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 whitespace-nowrap align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ type: "detail", movie })
                            }
                            aria-label={`Inspect ${movie.title}`}
                            title="Inspect Asset"
                            className="p-1.5 rounded-lg border border-transparent text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2436] transition"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ type: "form", movie })
                            }
                            aria-label={`Edit ${movie.title}`}
                            title="Edit Movie"
                            className="p-1.5 rounded-lg border border-transparent text-[#94A3B8] hover:text-[#FFC174] hover:bg-[#1E2436] transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(movie)}
                            aria-label={
                              isArchived
                                ? `Restore ${movie.title}`
                                : `Archive ${movie.title}`
                            }
                            title={
                              isArchived ? "Restore to Showing" : "Archive Title"
                            }
                            className="p-1.5 rounded-lg border border-transparent text-[#94A3B8] hover:text-sky-300 hover:bg-[#1E2436] transition"
                          >
                            {isArchived ? (
                              <RotateCcw className="w-4 h-4" />
                            ) : (
                              <Archive className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ type: "delete", movie })
                            }
                            aria-label={`Delete ${movie.title}`}
                            title="Delete Movie"
                            className="p-1.5 rounded-lg border border-transparent text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Grid View */
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {paginatedMovies.map((movie) => {
              const meta = getMovieMeta(movie);
              const primaryBadge = getPrimaryFormatBadge(movie.formats);
              const occupancyPct = Number(movie.avgOccupancyRate || 0);
              const isArchived = movie.status === "ARCHIVED";

              return (
                <article
                  key={movie.id}
                  className="rounded-xl border border-[#1E2638] bg-[#151A23] hover:border-[#2A344B] p-4 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <PosterThumbnail
                          src={movie.posterUrl}
                          title={movie.title}
                          size="lg"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[10px] font-mono font-bold text-[#FFC174]">
                              {primaryBadge}
                            </span>
                            <span className="px-1.5 py-0.5 rounded border border-[#1E2638] bg-[#111622] text-[10px] font-mono text-[#F8FAFC]">
                              {movie.rating}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-[#F8FAFC] leading-snug line-clamp-2">
                            {movie.title}
                          </h3>
                          <p className="text-xs text-[#94A3B8] truncate">
                            {movie.director}
                          </p>
                        </div>
                      </div>

                      <StatusBadge status={movie.status} dot />
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                        {movie.durationMinutes
                          ? `${movie.durationMinutes} min`
                          : "Runtime TBC"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                        <Star className="w-3 h-3 fill-emerald-400" />
                        {movie.rottenTomatoesScore === null ||
                        movie.rottenTomatoesScore === undefined
                          ? "Not scored"
                          : `${movie.rottenTomatoesScore}% RT`}
                      </span>
                      <span className="ml-auto font-mono text-[11px]">
                        {meta.hallLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(movie.genres || []).map((g) => (
                        <span
                          key={g}
                          className="px-2 py-0.5 rounded bg-[#111622] border border-[#1E2638] text-[10px] text-[#94A3B8]"
                        >
                          {g}
                        </span>
                      ))}
                      {(movie.formats || []).slice(0, 2).map((f) => (
                        <span
                          key={f}
                          className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/25 text-[10px] font-mono text-sky-300"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#1E2638]">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Gross Velocity
                        </div>
                        <div className="text-sm font-mono font-bold text-[#F8FAFC] tabular-nums">
                          {formatCurrency(movie.grossVelocity)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Occupancy
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#FFC174] tabular-nums">
                          {occupancyPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-[#181F30] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${getOccupancyToneClass(occupancyPct)}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, occupancyPct))}%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({ type: "detail", movie })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#111622] hover:border-[#2A344B] text-xs text-[#F8FAFC] transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#94A3B8]" />
                        Inspect
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ type: "form", movie })
                          }
                          aria-label={`Edit ${movie.title}`}
                          className="p-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-[#FFC174] hover:border-[#F59E0B]/40 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(movie)}
                          aria-label={
                            isArchived
                              ? `Restore ${movie.title}`
                              : `Archive ${movie.title}`
                          }
                          className="p-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-sky-300 transition"
                        >
                          {isArchived ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ type: "delete", movie })
                          }
                          aria-label={`Delete ${movie.title}`}
                          className="p-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-rose-400 hover:border-rose-500/40 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Data Matrix Pagination & Fleet Metadata */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#1E2638] bg-[#151A23] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 flex-wrap text-[#94A3B8]">
            <span>
              Displaying{" "}
              <span className="font-mono font-semibold text-[#F8FAFC]">
                {paginatedMovies.length}
              </span>{" "}
              of{" "}
              <span className="font-mono font-semibold text-[#F8FAFC]">
                {filteredMovies.length}
              </span>{" "}
              licensed theatrical assets
            </span>
            <span className="hidden md:inline text-slate-600">•</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5" />
              All DCP Keys Ingested &amp; Validated
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="text-[11px] font-mono text-[#94A3B8] mr-1">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40 disabled:pointer-events-none transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40 disabled:pointer-events-none transition"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Section 4: 3 Bottom Telemetry Widgets (DCP, Genre, Terms) */}
      <MovieTelemetryWidgets movies={movies} loading={loading} />

      {/* CRUD Modals */}
      {modalState.type === "form" && (
        <MovieFormModal
          key={modalState.movie?.id || "create"}
          movie={modalState.movie}
          onClose={() => setModalState({ type: null, movie: null })}
          onSave={handleSaveMovie}
        />
      )}

      {modalState.type === "detail" && (
        <MovieDetailModal
          movie={modalState.movie}
          onClose={() => setModalState({ type: null, movie: null })}
          onEdit={(movie) => setModalState({ type: "form", movie })}
        />
      )}

      {modalState.type === "delete" && (
        <DeleteMovieModal
          movie={modalState.movie}
          onClose={() => setModalState({ type: null, movie: null })}
          onConfirm={handleDeleteMovie}
        />
      )}

      {modalState.type === "import" && (
        <BulkImportModal
          existingIds={movies.map((m) => m.id)}
          onClose={() => setModalState({ type: null, movie: null })}
          onImport={handleBulkImport}
        />
      )}
    </div>
  );
}
