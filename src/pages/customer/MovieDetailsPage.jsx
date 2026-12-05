import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Film,
  SearchX,
  Ticket,
} from "lucide-react";
import PageContainer from "../../components/customer/PageContainer";
import {
  ALL_FORMATS,
  MovieDetailsHero,
  PolicyAccordion,
  SelectionBar,
  ShowtimeMatrix,
  TrailerModal,
  toDateParts,
} from "../../components/customer/movieDetails";
import { cinemaService } from "../../services/cinemaService";

function Breadcrumbs({ title }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5">
      <Link
        to="/movies"
        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#94A3B8] transition hover:text-[#FFC174]"
      >
        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
        Back to Movies
      </Link>
      <ChevronRight className="h-3 w-3 text-[#334155]" aria-hidden="true" />
      <Link
        to="/"
        className="font-mono text-[11px] text-[#64748B] transition hover:text-[#FFC174]"
      >
        Home
      </Link>
      <ChevronRight className="h-3 w-3 text-[#334155]" aria-hidden="true" />
      <Link
        to="/movies"
        className="font-mono text-[11px] text-[#64748B] transition hover:text-[#FFC174]"
      >
        All Movies
      </Link>
      <ChevronRight className="h-3 w-3 text-[#334155]" aria-hidden="true" />
      <span aria-current="page" className="font-mono text-[11px] text-[#F8FAFC]">
        {title || "Movie"}
      </span>
    </nav>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-[420px] animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]" />
      <div className="h-16 animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]" />
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={`details-skeleton-${index}`}
            className="h-52 animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]"
          />
        ))}
      </div>
    </div>
  );
}

function ComingSoonNotice({ movie }) {
  const parts = toDateParts(movie.releaseDate);
  return (
    <section className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#1E2436] bg-[#111622] px-6 py-12 text-center">
      <CalendarClock className="h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
      <p className="text-sm font-semibold text-[#F8FAFC]">Tickets open on release day</p>
      <p className="max-w-md text-[12px] leading-relaxed text-[#94A3B8]">
        {parts.full
          ? `${movie.title} opens ${parts.full}. Showtimes and auditorium experiences unlock as soon as the schedule is published.`
          : "Showtimes and auditorium experiences unlock as soon as the schedule is published."}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <Link
          to="/coming-soon"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-3.5 py-2 text-[12px] font-semibold text-[#FFC174] transition hover:bg-[#F59E0B]/20"
        >
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
          Explore Coming Soon
        </Link>
        <Link
          to="/now-showing"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2436] bg-[#151A23] px-3.5 py-2 text-[12px] font-semibold text-[#F8FAFC] transition hover:border-[#F59E0B]/40 hover:text-[#FFC174]"
        >
          <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
          Book Tonight
        </Link>
      </div>
    </section>
  );
}

/**
 * T-23 Movie Details & Showtimes (`/movies/:id`): split hero banner with the
 * trailer modal, a rolling 7-day date strip with format filters, grouped
 * auditorium schedule cards and a floating screening summary bar.
 */
export default function MovieDetailsPage() {
  const { id } = useParams();

  const [movie, setMovie] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateLoading, setDateLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [format, setFormat] = useState(ALL_FORMATS);
  const [selection, setSelection] = useState(null);
  const [trailerOpen, setTrailerOpen] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    let active = true;
    requestRef.current += 1;
    const requestId = requestRef.current;

    Promise.all([cinemaService.getMovieById(id), cinemaService.getMovieShowtimes(id)])
      .then(([movieData, scheduleData]) => {
        if (!active || requestRef.current !== requestId) return;
        if (!movieData) {
          setError("We couldn't find that movie. It may have left the schedule.");
          return;
        }
        setMovie(movieData);
        setSchedule(scheduleData);
        setSelectedDate(scheduleData?.date || "");
        setFormat(ALL_FORMATS);
        setSelection(null);
        setError("");
      })
      .catch((err) => {
        if (!active || requestRef.current !== requestId) return;
        setError(err?.message || "Unable to load this movie's schedule.");
      })
      .finally(() => {
        if (active && requestRef.current === requestId) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const handleSelectDate = async (dateKey) => {
    if (!dateKey || dateKey === schedule?.date) return;
    requestRef.current += 1;
    const requestId = requestRef.current;
    setSelectedDate(dateKey);
    setSelection(null);
    setDateLoading(true);
    try {
      const next = await cinemaService.getMovieShowtimes(id, { date: dateKey });
      if (requestRef.current !== requestId) return;
      setSchedule(next);
      setSelectedDate(next?.date || dateKey);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(err?.message || "Unable to load that date's schedule.");
    } finally {
      if (requestRef.current === requestId) setDateLoading(false);
    }
  };

  const handleSelectSession = (session, hall) => {
    setSelection({ session, hall });
  };

  const activeDate = selectedDate || schedule?.date;
  const scheduleHasSessions =
    (schedule?.halls || []).length > 0 ||
    (schedule?.dates || []).some((entry) => entry.showCount > 0);
  const isToday = Boolean(
    activeDate && schedule?.dates?.[0]?.date === activeDate,
  );

  return (
    <PageContainer
      className={`space-y-5 py-6 ${selection ? "pb-28" : "pb-12"}`}
    >
      <Breadcrumbs title={movie?.title} />

      {error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#1E2436] bg-[#111622] px-6 py-14 text-center">
          <SearchX className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#F8FAFC]">{error}</p>
          <Link
            to="/movies"
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-3.5 py-2 text-[12px] font-semibold text-[#FFC174] transition hover:bg-[#F59E0B]/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Browse all movies
          </Link>
        </div>
      ) : loading ? (
        <LoadingSkeleton />
      ) : (
        movie && (
          <>
            <MovieDetailsHero
              movie={movie}
              onWatchTrailer={() => setTrailerOpen(true)}
            />

            {scheduleHasSessions ? (
              <ShowtimeMatrix
                schedule={schedule}
                selectedDate={activeDate}
                onSelectDate={handleSelectDate}
                format={format}
                onSelectFormat={setFormat}
                selectedSessionId={selection?.session?.id || null}
                onSelectSession={handleSelectSession}
                loading={dateLoading}
              />
            ) : (
              <ComingSoonNotice movie={movie} />
            )}

            <PolicyAccordion />
          </>
        )
      )}

      <TrailerModal
        open={trailerOpen}
        movie={movie}
        onClose={() => setTrailerOpen(false)}
      />

      <SelectionBar
        selection={selection}
        dateKey={activeDate}
        isToday={isToday}
        onClear={() => setSelection(null)}
      />
    </PageContainer>
  );
}
