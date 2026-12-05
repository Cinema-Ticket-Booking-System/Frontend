import { CalendarRange, ChevronRight } from "lucide-react";
import {
  dateKeyToDate,
  formatCurrency,
  formatWeekRange,
  getSessionGeometry,
  getSessionGross,
  normalizeSessionStatus,
} from "./showtimeUtils";

const CHIP_TONES = {
  AVAILABLE: "border-emerald-500/40 bg-emerald-500/[0.12] text-emerald-200",
  FILLING: "border-[#F59E0B]/40 bg-[#F59E0B]/[0.12] text-[#FFC174]",
  SOLD_OUT: "border-rose-500/40 bg-rose-500/[0.12] text-rose-200",
  SCHEDULED: "border-sky-500/40 bg-sky-500/[0.12] text-sky-200",
};

function getChipTone(status) {
  return CHIP_TONES[status] || "border-[#2A344B] bg-[#181F30] text-[#94A3B8]";
}

function DayColumn({ dateKey, sessions, active, onSelectDay }) {
  const date = dateKeyToDate(dateKey);
  const gross = sessions.reduce(
    (sum, { session, hall }) => sum + getSessionGross(session, hall.capacity),
    0,
  );

  return (
    <div
      className={`p-2 space-y-1.5 min-h-[132px] ${active ? "bg-[#F59E0B]/[0.055]" : ""}`}
    >
      {sessions.length === 0 ? (
        <p className="text-[10px] font-mono text-slate-500 py-2">
          No sessions
        </p>
      ) : (
        sessions.map(({ session, hall }) => (
          <div
            key={`${dateKey}-${hall.hallId}-${session.id}`}
            className={`rounded-md border px-1.5 py-1 ${getChipTone(
              normalizeSessionStatus(session.status),
            )}`}
            title={`${session.movieTitle} • ${hall.hallName} • ${session.startTime}–${session.endTime}`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono font-semibold whitespace-nowrap">
                {session.startTime}
              </span>
              <span className="text-[9px] font-mono opacity-80 whitespace-nowrap">
                {session.occupancyPercent ?? 0}%
              </span>
            </div>
            <div className="text-[10px] leading-tight truncate">
              {session.movieTitle}
            </div>
          </div>
        ))
      )}

      {sessions.length > 0 && (
        <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between gap-1 text-[9px] font-mono text-slate-500">
          <span className="whitespace-nowrap">{sessions.length} shows</span>
          <span className="whitespace-nowrap">{formatCurrency(gross)}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => onSelectDay?.(dateKey)}
        aria-label={`Open ${date.toDateString()} in the timeline`}
        className="w-full inline-flex items-center justify-center gap-0.5 rounded-md border border-[#1E2638] bg-[#111622] px-1.5 py-1 text-[9px] font-mono text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] transition"
      >
        Open day
        <ChevronRight className="w-2.5 h-2.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function WeeklyGrid({
  halls = [],
  weekDays = [],
  date,
  onSelectDay,
  timelineWindow,
  loading = false,
}) {
  const activeIndex = weekDays.indexOf(date);

  const sessionsByHall = (hall) =>
    (hall.sessions || [])
      .map((session) => ({ session, hall }))
      .sort(
        (a, b) =>
          getSessionGeometry(a.session, timelineWindow).startMinute -
          getSessionGeometry(b.session, timelineWindow).startMinute,
      );

  const dayTotals = weekDays.map((dayKey) => {
    let shows = 0;
    let gross = 0;
    for (const hall of halls) {
      for (const session of hall.sessions || []) {
        shows += 1;
        gross += getSessionGross(session, hall.capacity);
      }
    }
    return { dayKey, shows, gross };
  });

  return (
    <section className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-[#1E2638] bg-[#151A23]/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/25 text-sky-300 flex items-center justify-center shrink-0">
            <CalendarRange className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Weekly Programming Grid
            </h2>
            <p className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
              Week of {formatWeekRange(weekDays)}
            </p>
          </div>
        </div>
        <p className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
          {halls.length} halls · {dayTotals[0]?.shows ?? 0} shows / day
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-[#1E2638] bg-[#161B26]/70">
              <th className="w-[170px] py-2.5 px-3 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8] whitespace-nowrap">
                Auditorium
              </th>
              {weekDays.map((dayKey, index) => {
                const day = dateKeyToDate(dayKey);
                const isActive = index === activeIndex;
                return (
                  <th
                    key={dayKey}
                    scope="col"
                    className={`p-0 border-l border-[#1E2638] ${
                      isActive ? "bg-[#F59E0B]/[0.08]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDay?.(dayKey)}
                      aria-pressed={isActive}
                      className="w-full px-2 py-2 text-left hover:bg-white/[0.03] transition"
                    >
                      <span
                        className={`block text-[10px] font-mono uppercase tracking-[0.1em] ${
                          isActive ? "text-[#F59E0B]" : "text-[#94A3B8]"
                        }`}
                      >
                        {day.toLocaleDateString("en-US", { weekday: "short" })}
                      </span>
                      <span
                        className={`block text-sm font-semibold whitespace-nowrap ${
                          isActive ? "text-[#F8FAFC]" : "text-[#CBD5E1]"
                        }`}
                      >
                        {day.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#1E2638]">
            {loading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <tr key={index} className="animate-pulse">
                  <td colSpan={8} className="p-3">
                    <div className="h-20 rounded bg-[#181F30]" />
                  </td>
                </tr>
              ))
            ) : halls.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 px-4 text-center">
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    No auditoriums available
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    Schedule a showtime to populate the weekly grid.
                  </p>
                </td>
              </tr>
            ) : (
              halls.map((hall) => (
                <tr key={hall.hallId}>
                  <th
                    scope="row"
                    className="py-2.5 px-3 align-top text-left bg-[#161B26]/30"
                  >
                    <span className="block text-[13px] font-semibold text-[#F8FAFC] truncate">
                      {hall.hallName}
                    </span>
                    <span className="block text-[11px] font-mono text-[#94A3B8] truncate mt-0.5">
                      {hall.tag}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500 mt-0.5 whitespace-nowrap">
                      {hall.capacity} seats
                    </span>
                  </th>
                  {weekDays.map((dayKey, index) => (
                    <td
                      key={dayKey}
                      className={`p-0 align-top border-l border-[#1E2638] ${
                        index === activeIndex ? "bg-[#F59E0B]/[0.04]" : ""
                      }`}
                    >
                      <DayColumn
                        dateKey={dayKey}
                        sessions={sessionsByHall(hall)}
                        active={index === activeIndex}
                        onSelectDay={onSelectDay}
                      />
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>

          {!loading && halls.length > 0 && (
            <tfoot>
              <tr className="border-t border-[#1E2638] bg-[#161B26]/60">
                <td className="py-2.5 px-3 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                  Day Totals
                </td>
                {dayTotals.map(({ dayKey, shows, gross }) => (
                  <td
                    key={dayKey}
                    className="py-2.5 px-2 border-l border-[#1E2638]"
                  >
                    <div className="text-[10px] font-mono text-[#F8FAFC] whitespace-nowrap">
                      {shows} shows
                    </div>
                    <div className="text-[10px] font-mono text-[#94A3B8] whitespace-nowrap">
                      {formatCurrency(gross)}
                    </div>
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
