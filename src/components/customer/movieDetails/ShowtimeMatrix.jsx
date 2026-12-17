import { CalendarDays, Clock3, MonitorPlay, Volume2 } from "lucide-react";
import {
  ALL_FORMATS,
  availabilityInfo,
  formatCurrency,
  hallFlavour,
  pricingPhase,
  toDateParts,
} from "./movieDetailsUtils";

function LegendItem({ dotClass, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {children}
    </span>
  );
}

function DateChip({ dateKey, showCount, active, isToday, onSelect, className = "" }) {
  const parts = toDateParts(dateKey);
  return (
    <button
      type="button"
      onClick={() => onSelect(dateKey)}
      aria-pressed={active}
      aria-label={`${parts.full}${showCount ? `, ${showCount} ${showCount === 1 ? "show" : "shows"}` : ", no shows on sale"}`}
      className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 transition ${className} ${
        active
          ? "border-[#F59E0B]/60 bg-[#F59E0B]/12 text-[#FFC174] shadow-[0_10px_15px_-3px_rgba(255,193,116,0.2)]"
          : "border-[#1E2436] bg-[#111622] text-[#94A3B8] hover:border-[#F59E0B]/35 hover:text-[#F8FAFC]"
      }`}
    >
      <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em]">
        {isToday ? "Today" : parts.weekday}
      </span>
      <span
        className={`text-[13px] font-bold ${active ? "text-[#FFC174]" : "text-[#F8FAFC]"}`}
      >
        {parts.monthDay}
      </span>
      <span
        className={`font-mono text-[9px] ${showCount ? "text-[#64748B]" : "text-[#475569]"}`}
      >
        {showCount ? `${showCount} ${showCount === 1 ? "Show" : "Shows"}` : "Not on sale"}
      </span>
    </button>
  );
}

function ShowtimeSlot({ session, hall, selected, onSelect }) {
  const availability = availabilityInfo(session.availableSeats);
  const soldOut = availability.key === "sold-out";
  const statusUpper = String(session.status || "").toUpperCase();
  const unavailable =
    statusUpper === "CANCELLED" || statusUpper === "COMPLETED";

  return (
    <button
      type="button"
      disabled={soldOut || unavailable}
      aria-pressed={selected}
      onClick={() => onSelect(session, hall)}
      aria-label={`${session.startTime} ${hall.hallName} — ${availability.label}`}
      className={`group flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition ${
        soldOut || unavailable
          ? "cursor-not-allowed border-[#1E2436] bg-[#0B0E14]/50 opacity-60"
          : selected
            ? "border-[#F59E0B]/70 bg-[#F59E0B]/10 shadow-[0_10px_15px_-3px_rgba(255,193,116,0.2)]"
            : "border-[#1E2436] bg-[#151A23] hover:border-[#F59E0B]/45 hover:bg-[#181F30]"
      }`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span
          className={`font-mono text-[15px] font-bold ${soldOut ? "text-[#64748B] line-through" : "text-[#F8FAFC]"}`}
        >
          {session.startTime}
        </span>
        <span
          className={`font-mono text-[11px] font-semibold ${soldOut ? "text-[#475569]" : "text-[#FFC174]"}`}
        >
          {soldOut ? "Sold out" : formatCurrency(session.price)}
        </span>
      </span>
      <span className={`text-[10px] font-semibold ${availability.text}`}>
        {availability.label}
      </span>
      <span className="font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
        {pricingPhase(session.startTime)}
      </span>
    </button>
  );
}

function HallCard({ hall, selectedSessionId, onSelectSession }) {
  const audio =
    (hall.features || []).find((feature) => /dolby|atmos|surround/i.test(feature)) ||
    (hall.features || [])[0];
  const aspect = (hall.features || []).find((feature) => /aspect/i.test(feature));

  return (
    <article className="rounded-2xl border border-[#1E2436] bg-[#111622]">
      <header className="space-y-2 border-b border-[#1E2436] px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#FFC174]">
            {hallFlavour(hall)}
          </span>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#64748B]">
            {hall.code}
          </span>
        </div>
        <h3 className="text-[14px] font-bold tracking-tight text-[#F8FAFC]">
          {hall.hallName} — {hall.name}
        </h3>
        <p className="text-[11px] leading-relaxed text-[#94A3B8]">
          {(hall.features || []).join(" • ") || hall.curvedScreenLabel}
          {hall.capacity ? ` • ${hall.capacity} seats` : ""}
        </p>
        <div className="flex flex-wrap gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2436] bg-[#0B0E14]/60 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
            <Volume2 className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
            {audio || "Dolby Atmos"}
          </span>
          {aspect && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2436] bg-[#0B0E14]/60 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#94A3B8]">
              <MonitorPlay className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
              {aspect}
            </span>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
        {hall.sessions.map((session) => (
          <ShowtimeSlot
            key={session.id}
            session={session}
            hall={hall}
            selected={selectedSessionId === session.id}
            onSelect={onSelectSession}
          />
        ))}
      </div>
    </article>
  );
}

/**
 * T-23 section 3 + 4: date strip, experience/format filter, availability
 * legend and the auditorium schedule matrix cards.
 */
export default function ShowtimeMatrix({
  schedule,
  selectedDate,
  onSelectDate,
  format,
  onSelectFormat,
  selectedSessionId,
  onSelectSession,
  loading = false,
}) {
  const dates = schedule?.dates || [];
  const halls = schedule?.halls || [];
  const activeDate = selectedDate || schedule?.date;
  const activeFormat = halls.some((hall) => hall.hallId === format) ? format : ALL_FORMATS;
  const visibleHalls =
    activeFormat === ALL_FORMATS
      ? halls
      : halls.filter((hall) => hall.hallId === activeFormat);

  return (
    <section aria-labelledby="showtime-matrix-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="showtime-matrix-title"
            className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-[#F8FAFC]"
          >
            <CalendarDays className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            Select Date &amp; Showtime
          </h2>
          <p className="max-w-2xl text-[12px] text-[#94A3B8]">
            Times adjust in real-time. Pick an auditorium experience to lock your reserved seats.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <LegendItem dotClass="bg-[#30C88F]">Available (&gt;20)</LegendItem>
          <LegendItem dotClass="bg-[#F59E0B]">Filling Fast (&lt;10)</LegendItem>
          <LegendItem dotClass="bg-[#FB7185]">Sold Out</LegendItem>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0">
        {dates.map((entry, index) => (
          <DateChip
            key={entry.date}
            dateKey={entry.date}
            showCount={entry.showCount}
            active={entry.date === activeDate}
            isToday={index === 0}
            onSelect={onSelectDate}
            className="min-w-[76px] shrink-0 sm:min-w-0 sm:shrink"
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[#1E2436] pt-3.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
          Format:
        </span>
        <button
          type="button"
          onClick={() => onSelectFormat(ALL_FORMATS)}
          aria-pressed={activeFormat === ALL_FORMATS}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
            activeFormat === ALL_FORMATS
              ? "border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FFC174]"
              : "border-[#1E2436] bg-[#111622] text-[#94A3B8] hover:border-[#F59E0B]/30 hover:text-[#F8FAFC]"
          }`}
        >
          All Formats
        </button>
        {halls.map((hall) => (
          <button
            key={hall.hallId}
            type="button"
            onClick={() => onSelectFormat(hall.hallId)}
            aria-pressed={activeFormat === hall.hallId}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
              activeFormat === hall.hallId
                ? "border-[#F59E0B]/40 bg-[#F59E0B]/12 text-[#FFC174]"
                : "border-[#1E2436] bg-[#111622] text-[#94A3B8] hover:border-[#F59E0B]/30 hover:text-[#F8FAFC]"
            }`}
          >
            {hall.tag}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={`showtime-skeleton-${index}`}
              className="h-52 animate-pulse rounded-2xl border border-[#1E2436] bg-[#111622]"
            />
          ))}
        </div>
      ) : visibleHalls.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#1E2436] bg-[#111622] px-6 py-12 text-center">
          <Clock3 className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#F8FAFC]">
            No sessions on sale for this date
          </p>
          <p className="max-w-sm text-[12px] text-[#94A3B8]">
            Pick another date above and we will show every auditorium experience currently
            scheduled.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {visibleHalls.map((hall) => (
            <HallCard
              key={hall.hallId}
              hall={hall}
              selectedSessionId={selectedSessionId}
              onSelectSession={onSelectSession}
            />
          ))}
        </div>
      )}
    </section>
  );
}
