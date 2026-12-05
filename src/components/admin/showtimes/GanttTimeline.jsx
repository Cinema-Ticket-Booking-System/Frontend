import { Fragment } from "react";
import { AlertTriangle, Clapperboard, Clock3 } from "lucide-react";
import {
  formatMinutes,
  getSessionGeometry,
  getWindowBounds,
  normalizeSessionStatus,
} from "./showtimeUtils";

const SESSION_TONES = {
  AVAILABLE: {
    slot: "border-emerald-500/40 bg-emerald-500/[0.14] hover:bg-emerald-500/[0.2]",
    accent: "bg-emerald-400",
    badge: "text-emerald-300",
  },
  FILLING: {
    slot: "border-[#F59E0B]/45 bg-[#F59E0B]/[0.14] hover:bg-[#F59E0B]/[0.2]",
    accent: "bg-[#F59E0B]",
    badge: "text-[#FFC174]",
  },
  SOLD_OUT: {
    slot: "border-rose-500/45 bg-rose-500/[0.14] hover:bg-rose-500/[0.2]",
    accent: "bg-rose-400",
    badge: "text-rose-300",
  },
  SCHEDULED: {
    slot: "border-sky-500/40 bg-sky-500/[0.12] hover:bg-sky-500/[0.18]",
    accent: "bg-sky-400",
    badge: "text-sky-300",
  },
  DEFAULT: {
    slot: "border-[#2A344B] bg-[#181F30] hover:bg-[#1E2638]",
    accent: "bg-[#94A3B8]",
    badge: "text-[#94A3B8]",
  },
};

const LEGEND = [
  { id: "AVAILABLE", label: "Available" },
  { id: "FILLING", label: "Filling" },
  { id: "SOLD_OUT", label: "Sold Out" },
  { id: "SCHEDULED", label: "Scheduled" },
];

function resolveTone(status) {
  return SESSION_TONES[status] || SESSION_TONES.DEFAULT;
}

function Guides({ hourCount }) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 grid pointer-events-none"
      style={{ gridTemplateColumns: `repeat(${hourCount}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: hourCount }).map((_, index) => (
        <div
          key={index}
          className="border-l border-white/[0.055] first:border-l-0"
        />
      ))}
    </div>
  );
}

function SessionSlot({
  session,
  hall,
  timelineWindow,
  selected,
  collision,
  onSelect,
}) {
  const geometry = getSessionGeometry(session, timelineWindow);
  const status = normalizeSessionStatus(session.status);
  const tone = resolveTone(status);
  const compact = geometry.widthPercent < 5.5;
  const occupancy = Math.max(
    0,
    Math.min(100, Number(session.occupancyPercent) || 0),
  );
  const tooltip = `${session.movieTitle} • ${session.startTime}–${session.endTime} • ${occupancy}% occupancy • $${Number(
    session.basePrice ?? 0,
  ).toFixed(2)}`;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(session, hall)}
      aria-pressed={selected}
      aria-label={`${session.movieTitle}, ${session.startTime} to ${session.endTime}, ${occupancy}% occupied${
        collision ? ", turnaround conflict" : ""
      }`}
      title={tooltip}
      style={{
        left: `${geometry.leftPercent}%`,
        width: `calc(${geometry.widthPercent}% - 3px)`,
      }}
      className={`absolute top-1.5 bottom-1.5 rounded-lg border overflow-hidden text-left transition-[background-color,box-shadow] duration-150 ${tone.slot} ${
        selected
          ? "ring-2 ring-[#F59E0B] ring-offset-1 ring-offset-[#0B0E14] z-10"
          : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]/70"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 bottom-0 w-[3px] ${tone.accent}`}
      />
      {compact ? (
        <span className="sr-only">{tooltip}</span>
      ) : (
        <span className="flex h-full flex-col justify-between gap-1 pl-2 pr-1.5 py-1">
          <span className="flex items-start justify-between gap-1 min-w-0">
            <span className="text-[11px] font-semibold leading-tight text-[#F8FAFC] truncate">
              {session.movieTitle}
            </span>
            {collision && (
              <AlertTriangle
                className="w-3 h-3 text-rose-300 shrink-0"
                aria-hidden="true"
              />
            )}
          </span>

          <span className="flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] font-mono text-[#CBD5E1] whitespace-nowrap truncate">
              {session.startTime}–{session.endTime}
            </span>
            <span
              className={`text-[10px] font-mono font-semibold whitespace-nowrap ${tone.badge}`}
            >
              {occupancy}%
            </span>
          </span>

          <span
            aria-hidden="true"
            className="absolute left-2 right-1.5 bottom-0.5 h-[2px] rounded-full bg-black/30 overflow-hidden"
          >
            <span
              className={`block h-full rounded-full ${tone.accent}`}
              style={{ width: `${occupancy}%` }}
            />
          </span>
        </span>
      )}
    </button>
  );
}

function TurnaroundStrip({ session, timelineWindow, turnaroundMinutes }) {
  const { startMinute, endMinute, totalMinutes } = getWindowBounds(timelineWindow);
  const geometry = getSessionGeometry(session, timelineWindow);
  const bufferStart = Math.max(geometry.endMinute, startMinute);
  const bufferEnd = Math.min(bufferStart + turnaroundMinutes, endMinute);
  if (bufferEnd - bufferStart < 5) return null;

  return (
    <span
      aria-hidden="true"
      title={`${turnaroundMinutes}m turnaround buffer`}
      style={{
        left: `${((bufferStart - startMinute) / totalMinutes) * 100}%`,
        width: `${((bufferEnd - bufferStart) / totalMinutes) * 100}%`,
      }}
      className="absolute top-2.5 bottom-2.5 rounded-sm border-l border-dashed border-[#F59E0B]/30 bg-[#F59E0B]/[0.045] pointer-events-none"
    />
  );
}

export default function GanttTimeline({
  halls = [],
  timelineWindow = {},
  selectedSessionId = null,
  collisionSessionIds = [],
  turnaroundMinutes = 30,
  loading = false,
  onSelectSession,
}) {
  const { startHour, endHour } = getWindowBounds(timelineWindow);
  const hourCount = Math.max(1, endHour - startHour);
  const hours = Array.from({ length: hourCount }, (_, index) => startHour + index);
  const collisionSet = new Set(collisionSessionIds);

  return (
    <section className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
      {/* Timeline Control Header & Legend */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 px-4 py-3 border-b border-[#1E2638] bg-[#151A23]/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/25 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Clock3 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Visual Gantt Timeline
            </h2>
            <p className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
              {formatMinutes(startHour * 60)} → {formatMinutes(endHour * 60)} ·{" "}
              {hourCount}h operating window · {turnaroundMinutes}m turnaround
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Session status legend"
          className="flex items-center gap-3 flex-wrap"
        >
          {LEGEND.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${resolveTone(item.id).accent}`}
              />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] whitespace-nowrap">
            <span
              aria-hidden="true"
              className="w-3 h-2 rounded-sm border border-dashed border-[#F59E0B]/50 bg-[#F59E0B]/10"
            />
            Buffer
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[1180px] px-4 pt-3 pb-4">
          {/* Horizontal Time Scale Ruler (10:00 → 00:00) */}
          <div className="flex items-end">
            <div className="sticky left-0 z-20 w-[196px] h-7 shrink-0 pr-3 flex items-end bg-[#111622]">
              <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-slate-500">
                Auditorium
              </span>
            </div>
            <div className="relative flex-1 h-7">
              <div
                className="grid h-full"
                style={{
                  gridTemplateColumns: `repeat(${hourCount}, minmax(0, 1fr))`,
                }}
              >
                {hours.map((hour) => (
                  <div key={hour} className="relative">
                    <span className="absolute left-0 top-0 text-[10px] font-mono text-[#94A3B8] whitespace-nowrap">
                      {formatMinutes(hour * 60)}
                    </span>
                  </div>
                ))}
              </div>
              <span className="absolute right-0 top-0 text-[10px] font-mono font-semibold text-[#94A3B8] whitespace-nowrap">
                {formatMinutes(endHour * 60)}
              </span>
            </div>
          </div>

          {/* Auditorium Rows */}
          <div className="mt-1 space-y-2.5">
            {loading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-stretch rounded-lg border border-[#1E2638] bg-[#161B26]/40 animate-pulse"
                >
                  <div className="w-[196px] shrink-0 p-3 space-y-2">
                    <div className="h-3 w-20 rounded bg-[#181F30]" />
                    <div className="h-2.5 w-16 rounded bg-[#181F30]" />
                  </div>
                  <div className="flex-1 my-1.5 mr-1.5 rounded-md bg-[#181F30]/60 h-16" />
                </div>
              ))
            ) : halls.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#1E2638] py-14 text-center">
                <Clapperboard
                  className="w-7 h-7 text-slate-600 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[#F8FAFC] mt-2">
                  No auditoriums on this date
                </p>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Schedule a showtime to populate the Gantt timeline.
                </p>
              </div>
            ) : (
              halls.map((hall) => {
                const sessions = [...(hall.sessions || [])].sort(
                  (a, b) => getSessionGeometry(a, timelineWindow).startMinute - getSessionGeometry(b, timelineWindow).startMinute,
                );

                return (
                  <div
                    key={hall.hallId}
                    className="flex items-stretch rounded-lg border border-[#1E2638] bg-[#161B26]/40"
                  >
                    {/* Hall Identity */}
                    <div className="sticky left-0 z-20 w-[196px] shrink-0 pr-3 p-3 min-w-0 rounded-l-lg bg-[#111622] shadow-[6px_0_12px_-8px_rgba(0,0,0,0.85)]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[13px] font-semibold text-[#F8FAFC] truncate">
                          {hall.hallName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-[#2A344B] bg-[#111622] text-[#94A3B8] whitespace-nowrap shrink-0">
                          {hall.capacity} seats
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#94A3B8] truncate mt-0.5">
                        {hall.tag}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1 whitespace-nowrap">
                        {sessions.length} shows ·{" "}
                        {sessions.reduce(
                          (sum, session) =>
                            sum +
                            getSessionGeometry(session, timelineWindow)
                              .durationMinutes,
                          0,
                        )}
                        m runtime
                      </div>
                    </div>

                    {/* Track Slots */}
                    <div className="relative flex-1 min-h-[74px] my-1.5 mr-1.5 rounded-md bg-[#0B0E14]/50 overflow-hidden">
                      <Guides hourCount={hourCount} />

                      {sessions.map((session) => (
                        <Fragment key={`buffer-${session.id}`}>
                          <TurnaroundStrip
                            session={session}
                            timelineWindow={timelineWindow}
                            turnaroundMinutes={turnaroundMinutes}
                          />
                        </Fragment>
                      ))}

                      {sessions.map((session) => (
                        <SessionSlot
                          key={session.id}
                          session={session}
                          hall={hall}
                          timelineWindow={timelineWindow}
                          selected={selectedSessionId === session.id}
                          collision={collisionSet.has(session.id)}
                          onSelect={onSelectSession}
                        />
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
