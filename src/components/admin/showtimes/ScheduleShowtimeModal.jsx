import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Clapperboard,
  Clock3,
  DollarSign,
  Sparkles,
  X,
} from "lucide-react";
import {
  findSessionConflicts,
  formatCurrency,
  formatMinutes,
  formatFriendlyDate,
  getWindowBounds,
  parseClockMinutes,
  suggestBasePrice,
  suggestStartTime,
} from "./showtimeUtils";

const BUFFER_OPTIONS = [0, 15, 30, 45];

function FieldLabel({ htmlFor, children }) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8] mb-1.5"
    >
      {children}
    </label>
  );
}

export default function ScheduleShowtimeModal({
  day,
  movies = [],
  turnaroundMinutes = 30,
  mode = "create",
  initialSession = null,
  onClose,
  onCreate,
}) {
  const halls = day?.halls || [];
  const timelineWindow = useMemo(() => day?.timelineWindow || {}, [day]);
  const { startMinute, endMinute } = getWindowBounds(timelineWindow);
  const isReschedule = mode === "reschedule" && Boolean(initialSession);

  const bookableMovies = useMemo(() => {
    const nowShowing = movies.filter((movie) => movie.status === "NOW_SHOWING");
    return nowShowing.length > 0 ? nowShowing : movies;
  }, [movies]);

  const [movieId, setMovieId] = useState(
    () => initialSession?.movieId || bookableMovies[0]?.id || "",
  );
  const [hallId, setHallId] = useState(
    () => initialSession?.hallId || halls[0]?.hallId || "",
  );
  const [date, setDate] = useState(day?.date || "");
  const [startTime, setStartTime] = useState(() =>
    isReschedule
      ? initialSession.startTime
      : suggestStartTime(
          halls[0]?.sessions || [],
          timelineWindow,
          turnaroundMinutes,
        ),
  );
  const [basePrice, setBasePrice] = useState(() =>
    String(
      isReschedule
        ? initialSession.basePrice
        : suggestBasePrice(halls[0]?.sessions || [], 12.5),
    ),
  );
  const [cleaningBuffer, setCleaningBuffer] = useState(() =>
    Number.isFinite(Number(initialSession?.cleaningBufferMinutes))
      ? Number(initialSession.cleaningBufferMinutes)
      : turnaroundMinutes,
  );
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [openedAtMs] = useState(() => Date.now());

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const activeHall = halls.find((hall) => hall.hallId === hallId) || halls[0];
  const activeMovie = bookableMovies.find((movie) => movie.id === movieId);

  const runtimeMinutes =
    Number(activeMovie?.durationMinutes) ||
    (isReschedule
      ? Math.max(
          1,
          parseClockMinutes(initialSession.endTime) -
            parseClockMinutes(initialSession.startTime),
        )
      : 120);
  const startMinutes = parseClockMinutes(startTime);
  const endMinutes = startMinutes + runtimeMinutes;
  const clearMinutes = endMinutes + Number(cleaningBuffer || 0);
  const endTime = formatMinutes(endMinutes);
  const bufferTime = formatMinutes(clearMinutes);

  const conflicts = useMemo(() => {
    if (!activeHall || !startTime) return [];
    return findSessionConflicts(
      (activeHall.sessions || []).filter(
        (session) => session.id !== initialSession?.id,
      ),
      { startTime, endTime },
      timelineWindow,
      turnaroundMinutes,
      Number(cleaningBuffer),
    );
  }, [
    activeHall,
    startTime,
    endTime,
    timelineWindow,
    turnaroundMinutes,
    cleaningBuffer,
    initialSession?.id,
  ]);

  const outsideWindow =
    startMinutes < startMinute || clearMinutes > endMinute;
  const startsAtMs =
    date && startTime ? new Date(`${date}T${startTime}:00+07:00`).getTime() : NaN;
  const isPastStart = Number.isFinite(startsAtMs) && startsAtMs <= openedAtMs;
  const priceValid = Number(basePrice) > 0;
  const canSubmit =
    Boolean(movieId && hallId && date && startTime) &&
    !outsideWindow &&
    !isPastStart &&
    priceValid &&
    conflicts.length === 0 &&
    !submitting;

  const handleHallChange = (nextHallId) => {
    setHallId(nextHallId);
    const hall = halls.find((item) => item.hallId === nextHallId);
    if (hall) {
      setStartTime(
        suggestStartTime(hall.sessions || [], timelineWindow, turnaroundMinutes),
      );
      setBasePrice(String(suggestBasePrice(hall.sessions || [], 12.5)));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await onCreate?.({
        date,
        hallId,
        movieId,
        movieTitle: activeMovie?.title || "Untitled Feature",
        startTime,
        endTime,
        durationMinutes: runtimeMinutes,
        basePrice: Number(Number(basePrice).toFixed(2)),
        occupancyPercent: 0,
        status: "Scheduled",
        cleaningBufferMinutes: Number(cleaningBuffer),
        grossRevenue: 0,
      });
    } catch (err) {
      setSubmitError(err?.message || "Unable to schedule this showtime.");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-showtime-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#1E2638] bg-[#151A23]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center shrink-0">
              <Clapperboard className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="schedule-showtime-title"
                className="text-sm font-semibold text-[#F8FAFC]"
              >
                {isReschedule ? "Reschedule Session" : "Schedule Showtime"}
              </h2>
              <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                {isReschedule
                  ? `${initialSession.movieTitle} · was ${initialSession.startTime}–${initialSession.endTime}`
                  : `Collision-aware programming · ${formatFriendlyDate(date || day?.date)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule showtime dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#1E2638] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Movie */}
          <div>
            <FieldLabel htmlFor="showtime-movie">Feature</FieldLabel>
            <select
              id="showtime-movie"
              value={movieId}
              onChange={(event) => setMovieId(event.target.value)}
              className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg px-3 py-2 text-xs sm:text-[13px] text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 transition"
            >
              {bookableMovies.map((movie) => (
                <option
                  key={movie.id}
                  value={movie.id}
                  className="bg-[#111622] text-[#F8FAFC]"
                >
                  {movie.title} · {movie.durationMinutes || 120}m
                </option>
              ))}
            </select>
            <p className="text-[11px] font-mono text-[#94A3B8] mt-1.5">
              Runtime {runtimeMinutes}m ·{" "}
              {activeMovie?.formats?.join(" / ") || "Standard projection"}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Hall */}
            <div>
              <FieldLabel htmlFor="showtime-hall">Auditorium</FieldLabel>
              <select
                id="showtime-hall"
                value={hallId}
                onChange={(event) => handleHallChange(event.target.value)}
                className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg px-3 py-2 text-xs sm:text-[13px] text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 transition"
              >
                {halls.map((hall) => (
                  <option
                    key={hall.hallId}
                    value={hall.hallId}
                    className="bg-[#111622] text-[#F8FAFC]"
                  >
                    {hall.hallName} · {hall.tag} ({hall.capacity} seats)
                  </option>
                ))}
              </select>
            </div>

            {/* Date */}
            <div>
              <FieldLabel htmlFor="showtime-date">Show Date</FieldLabel>
              <input
                id="showtime-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={isReschedule}
                aria-describedby={isReschedule ? "showtime-date-hint" : undefined}
                className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg px-3 py-2 text-xs sm:text-[13px] text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 transition [color-scheme:dark] disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {isReschedule && (
                <p
                  id="showtime-date-hint"
                  className="text-[10px] font-mono text-slate-500 mt-1"
                >
                  Same-day reschedule · pick a new slot, hall, or price
                </p>
              )}
            </div>

            {/* Start time */}
            <div>
              <FieldLabel htmlFor="showtime-start">Start Time</FieldLabel>
              <input
                id="showtime-start"
                type="time"
                step="60"
                min={formatMinutes(startMinute)}
                max={formatMinutes(endMinute - 1)}
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg px-3 py-2 text-xs sm:text-[13px] text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60 transition [color-scheme:dark]"
              />
            </div>

            {/* Base price */}
            <div>
              <FieldLabel htmlFor="showtime-price">Base Ticket Price</FieldLabel>
              <div className="relative">
                <DollarSign
                  className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="showtime-price"
                  type="number"
                  min="0"
                  step="0.5"
                  value={basePrice}
                  onChange={(event) => setBasePrice(event.target.value)}
                  className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg pl-8 pr-3 py-2 text-xs sm:text-[13px] text-[#F8FAFC] font-mono focus:outline-none focus:border-[#F59E0B]/60 transition"
                />
              </div>
            </div>

            {/* Cleaning buffer */}
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="showtime-buffer">
                Cleaning Buffer / Turnaround
              </FieldLabel>
              <div
                role="group"
                aria-label="Cleaning buffer minutes"
                className="flex items-center gap-1.5 flex-wrap"
              >
                {BUFFER_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCleaningBuffer(option)}
                    aria-pressed={cleaningBuffer === option}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition whitespace-nowrap ${
                      cleaningBuffer === option
                        ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-semibold"
                        : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC] hover:border-[#2A344B]"
                    }`}
                  >
                    {option === 0 ? "No buffer" : `${option}m`}
                  </button>
                ))}
                <span className="text-[10px] font-mono text-slate-500 ml-1 whitespace-nowrap">
                  house clears at {bufferTime}
                </span>
              </div>
            </div>
          </div>

          {/* Live schedule summary */}
          <div className="rounded-xl border border-[#1E2638] bg-[#151A23]/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.1em] text-[#94A3B8]">
                <Clock3 className="w-3.5 h-3.5" aria-hidden="true" />
                Timeline Slot
              </span>
              <span className="text-xs font-mono text-[#F8FAFC] whitespace-nowrap">
                {startTime || "—"} → {endTime} ({runtimeMinutes}m)
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap text-[11px] font-mono text-[#94A3B8]">
              <span className="whitespace-nowrap">
                {activeHall?.hallName || "—"} · {activeHall?.tag || "—"} ·{" "}
                {activeHall?.capacity || 0} seats
              </span>
              <span className="whitespace-nowrap">
                Max potential gross{" "}
                <span className="text-emerald-300">
                  {formatCurrency((activeHall?.capacity || 0) * (Number(basePrice) || 0))}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
              Auto-turnaround enforces {turnaroundMinutes}m between sessions.
            </div>
          </div>

          {/* Validation */}
          {isPastStart && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-rose-300"
            >
              <CalendarDays className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Start time must be in the future (UTC+07:00). Pick a later time
                or a future date.
              </span>
            </div>
          )}

          {outsideWindow && (
            <div
              role="alert"
              className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#FFC174]"
            >
              <CalendarDays className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                The session plus turnaround must fit inside the{" "}
                {formatMinutes(startMinute)}–{formatMinutes(endMinute)} operating
                window. Try an earlier start time or a shorter buffer.
              </span>
            </div>
          )}

          {conflicts.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-rose-300"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Collision detected in {activeHall?.hallName}
                </p>
                {conflicts.map((session) => (
                  <p key={session.id} className="font-mono">
                    {session.movieTitle} · {session.startTime}–{session.endTime}
                  </p>
                ))}
                <p>
                  Keep the {turnaroundMinutes}m turnaround clear before selecting
                  a start time.
                </p>
              </div>
            </div>
          )}

          {submitError && (
            <p role="alert" className="text-[11px] text-rose-300">
              {submitError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#1E2638] bg-[#151A23]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] shadow-[0_0_18px_-5px_rgba(245,158,11,0.55)] disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <Clapperboard className="w-3.5 h-3.5" aria-hidden="true" />
            {submitting
              ? isReschedule
                ? "Rescheduling…"
                : "Scheduling…"
              : isReschedule
                ? "Confirm Reschedule"
                : "Schedule Showtime"}
          </button>
        </div>
      </form>
    </div>
  );
}
