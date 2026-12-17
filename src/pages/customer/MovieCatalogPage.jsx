import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarClock, Clapperboard, SearchX, Star, Ticket, X } from "lucide-react";
import {
  MovieCard,
  PageContainer,
  PageHeader,
  SectionHeading,
} from "../../components/customer";
import { cinemaService } from "../../services/cinemaService";

const ALL = "ALL";

function uniqueValues(list, pick) {
  return Array.from(new Set(list.flatMap((item) => pick(item) || []))).sort();
}

function buildSessionsByMovie(day) {
  const map = new Map();
  for (const hall of day?.halls || []) {
    for (const session of hall.sessions || []) {
      const capacity = Number(hall.capacity || 0);
      const occupancy = Number(session.occupancyPercent || 0);
      const seatsLeft = session.availabilityUnknown
        ? null
        : Number.isFinite(Number(session.availableSeats))
          ? Number(session.availableSeats)
          : Math.max(0, Math.round(capacity * (1 - occupancy / 100)));
      const entry = {
        ...session,
        hallName: hall.hallName,
        hallTag: hall.tag,
        seatsLeft,
      };
      const list = map.get(session.movieId) || [];
      list.push(entry);
      map.set(session.movieId, list);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
  }
  return map;
}

function resolveCardSlots(sessions = []) {
  if (!sessions.length) return { times: [], hallLabel: "", seatsLeft: null };
  const times = sessions.slice(0, 4).map((session) => ({
    time: session.startTime,
    sessionId: session.id,
  }));
  const nextAvailable = sessions.find((session) => session.seatsLeft > 0);
  const availabilityUnknown = sessions.some(
    (session) => session.availabilityUnknown,
  );
  return {
    times,
    hallLabel: sessions[0].hallName || "",
    seatsLeft: availabilityUnknown ? null : nextAvailable ? nextAvailable.seatsLeft : 0,
    availabilityUnknown,
  };
}

function FilterChip({ active, disabled = false, count, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
        active
          ? "border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FFC174]"
          : "border-[#1E2436] bg-[#111622] text-[#94A3B8] hover:border-[#F59E0B]/30 hover:text-[#F8FAFC]"
      } ${disabled ? "cursor-not-allowed opacity-40 hover:border-[#1E2436] hover:text-[#94A3B8]" : ""}`}
    >
      {children}
      {typeof count === "number" && (
        <span className="font-mono text-[10px] font-normal text-[#64748B]">
          {count}
        </span>
      )}
    </button>
  );
}

function SelectFilter({ id, label, value, onChange, options, disabledValues }) {
  return (
    <label
      htmlFor={id}
      className="inline-flex items-center gap-2 rounded-lg border border-[#1E2436] bg-[#111622] px-2.5 py-1.5"
    >
      <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer bg-transparent text-[12px] font-semibold text-[#F8FAFC] outline-none"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={disabledValues?.has(option.value) || false}
            className="bg-[#111622]"
          >
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * T-22 Movie Catalog / Discovery. Navigation (Now Showing / Coming Soon) and search
 * live only in CustomerNavbar; this page consumes ?search= plus genre/format/rating filters.
 */
export default function MovieCatalogPage({ lockTab = null }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramSearch = searchParams.get("search") || "";

  const [movies, setMovies] = useState([]);
  const [sessionsByMovie, setSessionsByMovie] = useState(() => new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [genre, setGenre] = useState(ALL);
  const [format, setFormat] = useState(ALL);
  const [rating, setRating] = useState(ALL);

  // Navigation and search are owned by CustomerNavbar (?search=), never duplicated here.
  const activeTab = lockTab || "NOW_SHOWING";
  const query = paramSearch;

  useEffect(() => {
    let active = true;
    Promise.all([cinemaService.getMovies(), cinemaService.getShowtimes()])
      .then(([movieList, day]) => {
        if (!active) return;
        setMovies(Array.isArray(movieList) ? movieList : []);
        setSessionsByMovie(buildSessionsByMovie(day));
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load the movie catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tabMovies = useMemo(
    () => movies.filter((movie) => movie.status === activeTab),
    [movies, activeTab],
  );

  // Facets come from the whole catalog so the filter bar is identical on both tabs;
  // per-tab counts show what is actually bookable/announced in the active list.
  const genres = useMemo(() => uniqueValues(movies, (movie) => movie.genres), [movies]);
  const formats = useMemo(() => uniqueValues(movies, (movie) => movie.formats), [movies]);
  const ratings = useMemo(() => uniqueValues(movies, (movie) => [movie.rating]), [movies]);

  const genreCounts = useMemo(() => {
    const counts = new Map(genres.map((item) => [item, 0]));
    for (const movie of tabMovies) {
      for (const item of movie.genres || []) {
        if (counts.has(item)) counts.set(item, counts.get(item) + 1);
      }
    }
    return counts;
  }, [genres, tabMovies]);

  const unavailableFormats = useMemo(() => {
    const used = new Set(tabMovies.flatMap((movie) => movie.formats || []));
    return new Set(formats.filter((item) => !used.has(item)));
  }, [formats, tabMovies]);

  const unavailableRatings = useMemo(() => {
    const used = new Set(tabMovies.map((movie) => movie.rating));
    return new Set(ratings.filter((item) => !used.has(item)));
  }, [ratings, tabMovies]);

  const hasActiveFilters =
    Boolean(query.trim()) || genre !== ALL || format !== ALL || rating !== ALL;

  const filteredMovies = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tabMovies.filter((movie) => {
      if (genre !== ALL && !(movie.genres || []).includes(genre)) return false;
      if (format !== ALL && !(movie.formats || []).includes(format)) return false;
      if (rating !== ALL && movie.rating !== rating) return false;
      if (!needle) return true;
      return (
        String(movie.title || "").toLowerCase().includes(needle) ||
        String(movie.director || "").toLowerCase().includes(needle) ||
        String(movie.synopsis || "").toLowerCase().includes(needle) ||
        (movie.genres || []).some((item) => item.toLowerCase().includes(needle))
      );
    });
  }, [tabMovies, query, genre, format, rating]);

  const featured = useMemo(() => {
    if (activeTab !== "NOW_SHOWING" || hasActiveFilters) return null;
    return [...tabMovies].sort(
      (a, b) => Number(b.rottenTomatoesScore || 0) - Number(a.rottenTomatoesScore || 0),
    )[0] || null;
  }, [activeTab, hasActiveFilters, tabMovies]);

  const featuredSlot = useMemo(() => {
    if (!featured) return null;
    const sessions = sessionsByMovie.get(featured.id) || [];
    const next = sessions.find((session) => session.seatsLeft > 0) || sessions[0] || null;
    return { sessions, next };
  }, [featured, sessionsByMovie]);

  const clearSearch = () => {
    if (!paramSearch) return;
    const next = new URLSearchParams(searchParams);
    next.delete("search");
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setGenre(ALL);
    setFormat(ALL);
    setRating(ALL);
    clearSearch();
  };

  const openSeatSelection = (movie, time) => {
    const sessions = sessionsByMovie.get(movie.id) || [];
    const target = sessions.find((session) => session.startTime === time) || sessions[0];
    if (!target) {
      navigate(`/movies/${movie.id}`);
      return;
    }
    navigate(`/showtimes/${target.id}/seats`);
  };

  return (
    <PageContainer className="space-y-7 py-8">
      <PageHeader
        eyebrow={
          activeTab === "COMING_SOON"
            ? "CineLux Discovery / Upcoming"
            : "CineLux Discovery / Now Playing"
        }
        title={activeTab === "COMING_SOON" ? "Upcoming releases" : "Find your next screening"}
        description={
          activeTab === "COMING_SOON"
            ? "Early looks at the next arrivals across our large-format auditoriums. Set your reminder and book the moment tickets open."
            : "Browse tonight's large-format screenings, compare formats and lock your seats in seconds."
        }
      />

      {/* Active search chip (search input lives in the navbar) */}
      {paramSearch && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
            Search:
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-2.5 py-1 text-[12px] font-semibold text-[#FFC174]">
            “{paramSearch}”
            <button
              type="button"
              onClick={clearSearch}
              aria-label={`Clear search for ${paramSearch}`}
              className="text-[#FFC174] transition hover:text-[#F8FAFC]"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        </div>
      )}

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
          Genre:
        </span>
        <FilterChip active={genre === ALL} onClick={() => setGenre(ALL)}>
          All Genres
        </FilterChip>
        {genres.map((item) => {
          const count = genreCounts.get(item) || 0;
          return (
            <FilterChip
              key={item}
              active={genre === item}
              count={count}
              disabled={count === 0}
              onClick={() => setGenre(item)}
            >
              {item}
            </FilterChip>
          );
        })}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <SelectFilter
            id="catalog-format"
            label="Format"
            value={format}
            onChange={setFormat}
            disabledValues={unavailableFormats}
            options={[
              { value: ALL, label: "All Formats" },
              ...formats.map((item) => ({ value: item, label: item })),
            ]}
          />
          <SelectFilter
            id="catalog-rating"
            label="Rating"
            value={rating}
            onChange={setRating}
            disabledValues={unavailableRatings}
            options={[
              { value: ALL, label: "All Ratings" },
              ...ratings.map((item) => ({ value: item, label: item })),
            ]}
          />
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1E2436] px-2.5 py-1.5 text-[11px] font-semibold text-[#94A3B8] transition hover:border-rose-500/40 hover:text-rose-300"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Featured hero */}
      {featured && featuredSlot && (
        <section
          aria-label={`Featured movie ${featured.title}`}
          className="relative overflow-hidden rounded-2xl border border-[#1E2436] bg-[#111622]"
        >
          <img
            src={featured.posterUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-sm"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0B0E14] via-[#0B0E14]/85 to-transparent"
          />
          <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
            <img
              src={featured.posterUrl}
              alt={`${featured.title} poster`}
              className="hidden h-44 w-32 shrink-0 rounded-xl border border-[#1E2436] object-cover shadow-lg sm:block"
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FFC174]">
                {featured.formats?.[0] || "IMAX"} • {featuredSlot.sessions[0]?.hallName || "Hall 1"}
              </p>
              <h2 className="text-xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-2xl">
                {featured.title}
              </h2>
              <p className="line-clamp-2 max-w-2xl text-[12px] leading-relaxed text-[#94A3B8]">
                {featured.synopsis}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#F8FAFC]">
                  <Star className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
                  {(Number(featured.rottenTomatoesScore || 0) / 10).toFixed(1)}
                </span>
                <span>
                  {(featured.genres || []).slice(0, 2).join(" • ")} • {featured.durationMinutes}m
                </span>
                <span className="rounded-md border border-[#1E2436] px-1.5 py-0.5 font-mono text-[10px]">
                  {featured.rating}
                </span>
                {featuredSlot.next && (
                  <span className="inline-flex items-center gap-1.5 text-[#56E5A9]">
                    <CalendarClock className="h-3 w-3" aria-hidden="true" />
                    Next {featuredSlot.next.startTime} • {featuredSlot.next.hallName} •{" "}
                    {featuredSlot.next.availabilityUnknown
                      ? "seat availability unavailable"
                      : `${featuredSlot.next.seatsLeft} seats left`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {featuredSlot.next?.availabilityUnknown ? (
                  <button
                    type="button"
                    disabled
                    title="Live seat availability and seat-map APIs are not available."
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-[12px] font-semibold text-[#0B0E14] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    Seat Map Unavailable
                  </button>
                ) : (
                  <Link
                    to={
                      featuredSlot.next
                        ? `/showtimes/${featuredSlot.next.id}/seats`
                        : `/movies/${featured.id}`
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-[12px] font-semibold text-[#0B0E14] transition hover:bg-[#D97706]"
                  >
                    <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    Reserve Seats
                  </Link>
                )}
                <Link
                  to={`/movies/${featured.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2436] bg-[#151A23] px-3.5 py-2 text-[12px] font-semibold text-[#F8FAFC] transition hover:border-[#F59E0B]/40 hover:text-[#FFC174]"
                >
                  <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                  Movie Details
                </Link>
              </div>
            </div>

            {featuredSlot.sessions.length > 0 && (
              <div className="hidden w-56 shrink-0 rounded-xl border border-[#1E2436] bg-[#0B0E14]/70 p-3 lg:block">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
                  Today's sessions
                </p>
                <ul className="mt-2 space-y-1.5">
                  {featuredSlot.sessions.slice(0, 3).map((session) => {
                  const soldOut =
                    !session.availabilityUnknown && session.seatsLeft <= 0;
                    return (
                      <li key={session.id}>
                        <Link
                          to={`/showtimes/${session.id}/seats`}
                        aria-disabled={soldOut || session.availabilityUnknown}
                        onClick={(event) => {
                          if (session.availabilityUnknown) {
                            event.preventDefault();
                          }
                        }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition ${
                          soldOut
                              ? "pointer-events-none border-[#1E2436] text-[#475569] line-through"
                            : session.availabilityUnknown
                              ? "pointer-events-none border-[#1E2638] text-[#64748B]"
                              : "border-[#1E2436] text-[#F8FAFC] hover:border-[#F59E0B]/45 hover:text-[#FFC174]"
                          }`}
                        >
                          <span className="font-semibold">{session.startTime}</span>
                          <span className="text-[10px] text-[#94A3B8]">{session.hallName}</span>
                          <span
                            className={`text-[10px] ${
                              soldOut
                                ? "text-[#475569]"
                                : session.seatsLeft <= 20
                                  ? "text-[#FFC174]"
                                  : "text-[#56E5A9]"
                            }`}
                          >
                            {session.availabilityUnknown
                              ? "Availability unknown"
                              : soldOut
                                ? "Sold out"
                                : `${session.seatsLeft} left`}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      <SectionHeading
        title={activeTab === "COMING_SOON" ? "Coming Soon" : "Now Showing"}
        meta={`${filteredMovies.length} ${filteredMovies.length === 1 ? "title" : "titles"}`}
        action={
          activeTab !== "COMING_SOON" ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#30C88F]" aria-hidden="true" />
              Green dot denotes live seat availability
            </span>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
              Tickets open on release day
            </span>
          )
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={`skeleton-${index}`}
              className="h-[420px] animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]"
            />
          ))}
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#1E2436] bg-[#111622] px-6 py-14 text-center">
          <SearchX className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#F8FAFC]">No titles match your filters</p>
          <p className="max-w-sm text-[12px] text-[#94A3B8]">
            {activeTab === "COMING_SOON"
              ? "Nothing announced for this selection yet. Check Now Showing for tonight's screenings."
              : "Try a different genre, format or rating, or clear the search to see everything playing."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-3 py-1.5 text-[12px] font-semibold text-[#FFC174] transition hover:bg-[#F59E0B]/20"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMovies.map((movie) => {
            const isComingSoon = movie.status === "COMING_SOON";
            const slot = resolveCardSlots(sessionsByMovie.get(movie.id) || []);
            return (
              <MovieCard
                key={movie.id}
                movie={movie}
                hallLabel={slot.hallLabel}
                showtimes={isComingSoon ? [] : slot.times}
                seatsLeft={isComingSoon ? null : slot.seatsLeft}
                availabilityUnknown={
                  !isComingSoon && slot.availabilityUnknown
                }
                href={`/movies/${movie.id}`}
                ctaLabel={isComingSoon ? "View Details" : "Book Tickets"}
                emptyTimesLabel={
                  isComingSoon
                    ? `In cinemas ${new Date(`${movie.releaseDate}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                    : "Schedule announced soon"
                }
                onBook={isComingSoon ? undefined : openSeatSelection}
              />
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
