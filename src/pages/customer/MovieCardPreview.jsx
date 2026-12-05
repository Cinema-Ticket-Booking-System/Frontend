import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGrid } from "lucide-react";
import {
  MovieCard,
  PageContainer,
  PageHeader,
  SectionHeading,
} from "../../components/customer";
import { cinemaService } from "../../services/cinemaService";

function buildSlots(day) {
  const map = new Map();
  for (const hall of day?.halls || []) {
    for (const session of hall.sessions || []) {
      const list = map.get(session.movieId) || [];
      list.push({
        time: session.startTime,
        sessionId: session.id,
        hallName: hall.hallName,
        seatsLeft: Number(session.availableSeats || 0),
      });
      map.set(session.movieId, list);
    }
  }
  for (const list of map.values()) {
    list.sort((left, right) => left.time.localeCompare(right.time));
  }
  return map;
}

/**
 * T-21 dev preview for the base MovieCard UI (mirrors the /dev/seat-grid pattern).
 */
export default function MovieCardPreview() {
  const navigate = useNavigate();
  const [movies, setMovies] = useState([]);
  const [slotsByMovie, setSlotsByMovie] = useState(() => new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([cinemaService.getMovies(), cinemaService.getShowtimes()])
      .then(([list, day]) => {
        if (!active) return;
        setMovies(Array.isArray(list) ? list : []);
        setSlotsByMovie(buildSlots(day));
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load movies.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PageContainer className="space-y-6 py-8">
      <PageHeader
        eyebrow="Component Lab / T-21"
        title="Movie Card & Page Containers"
        description="Base discovery card used by the catalog grid: poster, rating, live seat availability, today's showtimes and the booking CTA."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E2436] bg-[#151A23] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
            <LayoutGrid className="w-3.5 h-3.5 text-[#F59E0B]" />
            Route /dev/movie-cards
          </span>
        }
      />

      <SectionHeading
        title="Now Showing"
        meta={`${movies.length} titles`}
        action={
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#30C88F]" aria-hidden="true" />
            Green dot denotes live seat availability
          </span>
        }
      />

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`skeleton-${index}`}
                className="h-[420px] animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]"
              />
            ))
          : movies.map((movie) => {
              const slots = slotsByMovie.get(movie.id) || [];
              const isComingSoon = movie.status === "COMING_SOON";
              const nextAvailable = slots.find((slot) => slot.seatsLeft > 0);
              return (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  hallLabel={slots[0]?.hallName || ""}
                  showtimes={isComingSoon ? [] : slots}
                  seatsLeft={
                    isComingSoon
                      ? null
                      : nextAvailable
                        ? nextAvailable.seatsLeft
                        : slots.length > 0
                          ? 0
                          : null
                  }
                  href={`/movies/${movie.id}`}
                  onBook={(selected, time) => {
                    const target =
                      slots.find((slot) => slot.time === time) || slots[0];
                    navigate(
                      target
                        ? `/showtimes/${target.sessionId}/seats`
                        : `/movies/${selected.id}`,
                    );
                  }}
                />
              );
            })}
      </div>
    </PageContainer>
  );
}
