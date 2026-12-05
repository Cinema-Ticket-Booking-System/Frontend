import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Clapperboard, Clock3, GripVertical } from "lucide-react";
import {
  formatMinutes,
  getSessionBufferMinutes,
  getSessionGeometry,
  getTodayKey,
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
  CANCELLED: {
    slot: "border-slate-500/40 bg-slate-500/[0.08] hover:bg-slate-500/[0.14]",
    accent: "bg-slate-500",
    badge: "text-slate-400",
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

const DRAG_THRESHOLD_PX = 4;
const MOVE_STEP_MINUTES = 1;

function readClock() {
  const now = new Date();
  return {
    minuteOfDay: now.getHours() * 60 + now.getMinutes(),
    seconds: now.getSeconds(),
    label: `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes(),
    ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`,
  };
}

function resolveTone(status) {
  return SESSION_TONES[status] || SESSION_TONES.DEFAULT;
}

function percentForMinute(minute, window) {
  const { startMinute, totalMinutes } = getWindowBounds(window);
  return ((minute - startMinute) / totalMinutes) * 100;
}

/**
 * Resolves a drag target to the nearest legal whole minute.
 * A slot is legal when it stays inside the operating window and keeps every
 * sibling's cleaning buffer intact (never a 29m near-miss against a 30m buffer).
 * Illegal drops snap to the closest buffer boundary instead of creating a conflict.
 */
function resolveDragStart({
  rawStart,
  durationMinutes,
  targetHall,
  draggedSession,
  halls,
  timelineWindow,
  defaultBuffer,
}) {
  const { startMinute, endMinute } = getWindowBounds(timelineWindow);
  const latestStart = endMinute - durationMinutes;
  const clamp = (value) => Math.min(Math.max(value, startMinute), latestStart);
  const raw = clamp(Math.round(rawStart));

  const draggedBuffer = getSessionBufferMinutes(draggedSession, defaultBuffer);
  const targetHallEntry = halls.find((hall) => hall.hallId === targetHall);
  const obstacles = (targetHallEntry?.sessions || [])
    .filter((session) => session.id !== draggedSession?.id)
    .map((session) => {
      const geometry = getSessionGeometry(session, timelineWindow);
      return {
        start: geometry.startMinute,
        end: geometry.endMinute,
        buffer: getSessionBufferMinutes(session, defaultBuffer),
      };
    });

  const isLegal = (start) => {
    const end = start + durationMinutes;
    if (start < startMinute || end > endMinute) return false;
    return obstacles.every(
      (obstacle) =>
        start >= obstacle.end + obstacle.buffer ||
        end + draggedBuffer <= obstacle.start,
    );
  };

  if (isLegal(raw)) return raw;

  const boundaries = [startMinute, latestStart];
  for (const obstacle of obstacles) {
    boundaries.push(obstacle.end + obstacle.buffer);
    boundaries.push(obstacle.start - draggedBuffer - durationMinutes);
  }

  const legal = boundaries.map(clamp).filter(isLegal);
  if (legal.length === 0) return raw;
  return legal.reduce(
    (best, candidate) =>
      Math.abs(candidate - raw) < Math.abs(best - raw) ? candidate : best,
    legal[0],
  );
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
  previewStart = null,
  ghost = false,
  dimmed = false,
  draggable = false,
  onSelect,
  onDragStart,
}) {
  const base = getSessionGeometry(session, timelineWindow);
  const geometry =
    previewStart === null
      ? base
      : {
          durationMinutes: base.durationMinutes,
          leftPercent: percentForMinute(previewStart, timelineWindow),
          widthPercent: base.widthPercent,
        };
  const status = normalizeSessionStatus(session.status);
  const tone = resolveTone(status);
  const compact = geometry.widthPercent < 5.5;
  const occupancy = Math.max(
    0,
    Math.min(100, Number(session.occupancyPercent) || 0),
  );
  const displayStart =
    previewStart === null ? session.startTime : formatMinutes(previewStart);
  const displayEnd =
    previewStart === null
      ? session.endTime
      : formatMinutes(previewStart + base.durationMinutes);
  const tooltip = `${session.movieTitle} • ${displayStart}–${displayEnd} • ${occupancy}% occupancy • $${Number(
    session.basePrice ?? 0,
  ).toFixed(2)}`;

  return (
    <button
      type="button"
      onPointerDown={(event) => onDragStart?.(event, session, hall)}
      onClick={() => onSelect?.(session, hall)}
      aria-pressed={selected}
      aria-label={`${session.movieTitle}, ${displayStart} to ${displayEnd}, ${occupancy}% occupied${
        collision ? ", turnaround conflict" : ""
      }`}
      title={tooltip}
      style={{
        left: `${geometry.leftPercent}%`,
        width: `calc(${geometry.widthPercent}% - 3px)`,
      }}
      className={`absolute top-1.5 bottom-1.5 rounded-lg border overflow-hidden text-left transition-[background-color,box-shadow] duration-150 select-none ${
        draggable ? "cursor-grab active:cursor-grabbing touch-none" : ""
      } ${tone.slot} ${
        ghost
          ? "z-30 shadow-[0_18px_35px_-12px_rgba(0,0,0,0.9)] ring-2 ring-[#F59E0B] ring-offset-1 ring-offset-[#0B0E14]"
          : ""
      } ${dimmed ? "opacity-25" : ""} ${
        selected && !ghost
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
            {collision ? (
              <AlertTriangle
                className="w-3 h-3 text-rose-300 shrink-0"
                aria-hidden="true"
              />
            ) : draggable ? (
              <GripVertical
                className="w-3 h-3 text-white/40 shrink-0"
                aria-hidden="true"
              />
            ) : null}
          </span>

          <span className="flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] font-mono text-[#CBD5E1] whitespace-nowrap truncate">
              {displayStart}–{displayEnd}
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
      className="absolute top-2.5 bottom-2.5 rounded-sm border border-dashed border-[#F59E0B]/45 bg-[#F59E0B]/[0.14] pointer-events-none"
    />
  );
}

function NowCursor({ timelineWindow, nowMinute }) {
  return (
    <span
      aria-hidden="true"
      data-testid="gantt-now-cursor"
      style={{ left: `${percentForMinute(nowMinute, timelineWindow)}%` }}
      className="absolute top-0 bottom-0 z-20 pointer-events-none"
    >
      <span className="absolute top-0 bottom-0 -left-px w-px bg-[#38BDF8]" />
      <span className="absolute -top-0.5 -left-1 w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.9)]" />
    </span>
  );
}

export default function GanttTimeline({
  halls = [],
  timelineWindow = {},
  date = "",
  selectedSessionId = null,
  collisionSessionIds = [],
  turnaroundMinutes = 30,
  loading = false,
  onSelectSession,
  onMoveSession,
}) {
  const { startHour, endHour, startMinute, endMinute, totalMinutes } =
    getWindowBounds(timelineWindow);
  const hourCount = Math.max(1, endHour - startHour);
  const hours = Array.from({ length: hourCount }, (_, index) => startHour + index);
  const collisionSet = new Set(collisionSessionIds);

  const trackRefs = useRef(new Map());
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const dragPreviewRef = useRef(null);
  const [dragState, setDragState] = useState(null);
  const [dragPreview, setDragPreview] = useState(null);
  const [hoverMinute, setHoverMinute] = useState(null);
  const [nowClock, setNowClock] = useState(() => readClock());

  // Live playhead: tick every second so the cursor actually runs in real time.
  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(readClock()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isToday = Boolean(date) && date === getTodayKey();
  const liveMinuteFloat =
    nowClock.minuteOfDay + nowClock.seconds / 60 < startMinute
      ? nowClock.minuteOfDay + nowClock.seconds / 60 + 1440
      : nowClock.minuteOfDay + nowClock.seconds / 60;
  const liveMinuteLabel = formatMinutes(Math.floor(nowClock.minuteOfDay));
  const showNow =
    isToday &&
    liveMinuteFloat >= startMinute &&
    liveMinuteFloat <= endMinute;

  const updatePreview = useCallback((next) => {
    dragPreviewRef.current = next;
    setDragPreview(next);
  }, []);

  const beginDrag = useCallback(
    (event, session, hall) => {
      if (!onMoveSession || event.button !== 0) return;
      const track = trackRefs.current.get(hall.hallId);
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const geometry = getSessionGeometry(session, timelineWindow);
      dragRef.current = {
        session,
        hallId: hall.hallId,
        originX: event.clientX,
        originY: event.clientY,
        startMinute: geometry.startMinute,
        durationMinutes: geometry.durationMinutes,
        trackWidth: rect.width,
        moved: false,
      };
      setDragState({ sessionId: session.id, hallId: hall.hallId });
      dragPreviewRef.current = null;
      setDragPreview(null);
    },
    [onMoveSession, timelineWindow],
  );

  useEffect(() => {
    if (!dragState) return undefined;

    const handleMove = (event) => {
      const state = dragRef.current;
      if (!state) return;
      const dx = event.clientX - state.originX;
      const dy = event.clientY - state.originY;
      if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      state.moved = true;

      const rawDelta = (dx / Math.max(1, state.trackWidth)) * totalMinutes;

      let nextHall = state.hallId;
      const hovered = document.elementFromPoint(event.clientX, event.clientY);
      const hoveredTrack = hovered?.closest?.("[data-hall-id]");
      if (hoveredTrack) {
        nextHall = hoveredTrack.getAttribute("data-hall-id") || nextHall;
      } else {
        for (const [hallId, element] of trackRefs.current.entries()) {
          const bounds = element.getBoundingClientRect();
          if (event.clientY >= bounds.top && event.clientY <= bounds.bottom) {
            nextHall = hallId;
            break;
          }
        }
      }

      // 1-minute precision, then snap out of buffer collisions instead of
      // leaving a 29m near-miss against a 30m cleaning buffer.
      const nextStart = resolveDragStart({
        rawStart: state.startMinute + rawDelta,
        durationMinutes: state.durationMinutes,
        targetHall: nextHall,
        draggedSession: state.session,
        halls,
        timelineWindow,
        defaultBuffer: turnaroundMinutes,
      });

      updatePreview({ hallId: nextHall, startMinute: nextStart });
    };

    const finish = () => {
      const state = dragRef.current;
      const preview = dragPreviewRef.current;
      dragRef.current = null;
      dragPreviewRef.current = null;
      setDragState(null);
      setDragPreview(null);
      if (!state?.moved || !preview) return;

      const timeChanged = preview.startMinute !== state.startMinute;
      const hallChanged = preview.hallId !== state.hallId;
      if (!timeChanged && !hallChanged) return;

      suppressClickRef.current = true;
      onMoveSession?.(state.session.id, {
        hallId: preview.hallId,
        startTime: formatMinutes(preview.startMinute),
        endTime: formatMinutes(preview.startMinute + state.durationMinutes),
      });
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [
    dragState,
    halls,
    onMoveSession,
    startMinute,
    totalMinutes,
    turnaroundMinutes,
    timelineWindow,
    updatePreview,
  ]);

  const handleSelect = (session, hall) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onSelectSession?.(session, hall);
  };

  const handleTrackPointerMove = (event) => {
    if (dragState) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    const rawMinute = startMinute + ratio * totalMinutes;
    const minute = Math.round(rawMinute / MOVE_STEP_MINUTES) * MOVE_STEP_MINUTES;
    const next = Math.min(Math.max(minute, startMinute), endMinute);
    setHoverMinute((previous) => (previous === next ? previous : next));
  };

  const draggingSessionId = dragState?.sessionId || null;

  return (
    <section className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
      {/* Timeline Control Header & Legend */}
      <div className="flex flex-col gap-3 px-4 py-3 border-b border-[#1E2638] bg-[#151A23]/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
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

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {showNow && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-sky-300 whitespace-nowrap">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"
                />
                Now <span className="tabular-nums">{nowClock.label}</span>
              </span>
            )}

            {onMoveSession && (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#2A344B] bg-[#111622] px-2 py-0.5 text-[10px] font-mono text-slate-400 whitespace-nowrap">
                <GripVertical className="w-3 h-3" aria-hidden="true" />
                1m precision · snaps to buffers
              </span>
            )}
          </div>
        </div>

        <div
          role="group"
          aria-label="Session status legend"
          className="flex items-center gap-x-3.5 gap-y-2 flex-wrap border-t border-white/[0.06] pt-2.5"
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

          <span
            aria-hidden="true"
            className="hidden sm:block h-3 w-px bg-[#2A344B]"
          />

          <span className="inline-flex items-center gap-1 text-[11px] text-[#CBD5E1] whitespace-nowrap">
            <span
              aria-hidden="true"
              className="font-mono text-[13px] leading-none tracking-[0.15em] text-[#F59E0B]/70"
            >
              ⋯
            </span>
            <span
              aria-hidden="true"
              className="w-4 h-2.5 rounded-sm border border-dashed border-[#F59E0B]/80 bg-[#F59E0B]/30 shadow-[0_0_10px_-2px_rgba(245,158,11,0.65)]"
            />
            <span className="font-medium">Buffer</span>
            <span
              aria-hidden="true"
              className="font-mono text-[13px] leading-none tracking-[0.15em] text-[#F59E0B]/70"
            >
              ⋯
            </span>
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

              {showNow && (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${percentForMinute(liveMinuteFloat, timelineWindow)}%`,
                  }}
                  className="absolute bottom-0 -translate-x-1/2 rounded-full bg-[#38BDF8] px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#0B0E14] tabular-nums whitespace-nowrap z-10"
                >
                  {liveMinuteLabel}
                </span>
              )}

              {hoverMinute !== null && !dragState && (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${percentForMinute(hoverMinute, timelineWindow)}%`,
                  }}
                  className="absolute bottom-0 -translate-x-1/2 rounded-full border border-[#2A344B] bg-[#161B26] px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[#E2E8F0] whitespace-nowrap z-10"
                >
                  {formatMinutes(hoverMinute)}
                </span>
              )}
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
                const isDropTarget =
                  Boolean(dragPreview) && dragPreview.hallId === hall.hallId;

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
                    <div
                      ref={(element) => {
                        if (element) trackRefs.current.set(hall.hallId, element);
                        else trackRefs.current.delete(hall.hallId);
                      }}
                      data-hall-id={hall.hallId}
                      onPointerMove={handleTrackPointerMove}
                      onPointerLeave={() => {
                        if (!dragState) setHoverMinute(null);
                      }}
                      className={`relative flex-1 min-h-[74px] my-1.5 mr-1.5 rounded-md bg-[#0B0E14]/50 overflow-hidden transition-colors ${
                        isDropTarget
                          ? "ring-1 ring-[#F59E0B]/60 bg-[#F59E0B]/[0.06]"
                          : ""
                      }`}
                    >
                      <Guides hourCount={hourCount} />

                      {sessions.map((session) => (
                        <Fragment key={`buffer-${session.id}`}>
                          <TurnaroundStrip
                            session={session}
                            timelineWindow={timelineWindow}
                            turnaroundMinutes={getSessionBufferMinutes(
                              session,
                              turnaroundMinutes,
                            )}
                          />
                        </Fragment>
                      ))}

                      {showNow && (
                        <NowCursor
                          timelineWindow={timelineWindow}
                          nowMinute={liveMinuteFloat}
                        />
                      )}

                      {hoverMinute !== null && !dragState && (
                        <span
                          aria-hidden="true"
                          style={{
                            left: `${percentForMinute(hoverMinute, timelineWindow)}%`,
                          }}
                          className="absolute top-0 bottom-0 w-px bg-[#94A3B8]/40 pointer-events-none"
                        />
                      )}

                      {sessions.map((session) => {
                        const isDragging =
                          draggingSessionId === session.id &&
                          Boolean(dragPreview);
                        const showGhost =
                          isDragging && dragPreview?.hallId === hall.hallId;
                        return (
                          <Fragment key={session.id}>
                            <SessionSlot
                              session={session}
                              hall={hall}
                              timelineWindow={timelineWindow}
                              selected={selectedSessionId === session.id}
                              collision={collisionSet.has(session.id)}
                              draggable={Boolean(onMoveSession)}
                              dimmed={isDragging}
                              onSelect={handleSelect}
                              onDragStart={beginDrag}
                            />

                            {showGhost && (
                              <SessionSlot
                                session={session}
                                hall={hall}
                                timelineWindow={timelineWindow}
                                selected={false}
                                collision={false}
                                previewStart={dragPreview.startMinute}
                                ghost
                                onSelect={() => {}}
                              />
                            )}
                          </Fragment>
                        );
                      })}

                      {isDropTarget && dragPreview && (
                        <span
                          aria-hidden="true"
                          title={`Drop at ${formatMinutes(dragPreview.startMinute)}`}
                          style={{
                            left: `${percentForMinute(dragPreview.startMinute, timelineWindow)}%`,
                          }}
                          className="absolute -top-1 text-[9px] font-mono font-bold text-[#FFC174] pointer-events-none z-20 whitespace-nowrap"
                        >
                          {formatMinutes(dragPreview.startMinute)}
                        </span>
                      )}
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
