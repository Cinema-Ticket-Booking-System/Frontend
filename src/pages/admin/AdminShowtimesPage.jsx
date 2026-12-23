import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock3,
  DollarSign,
  List,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import {
  KpiCard,
  SearchFilterBar,
  SplitInspectorLayout,
  StatusBadge,
} from "../../components/admin";
import { cinemaService, isMockApi } from "../../services/cinemaService";
import GanttTimeline from "../../components/admin/showtimes/GanttTimeline";
import WeeklyGrid from "../../components/admin/showtimes/WeeklyGrid";
import SessionListTable from "../../components/admin/showtimes/SessionListTable";
import SessionInspector from "../../components/admin/showtimes/SessionInspector";
import ScheduleShowtimeModal from "../../components/admin/showtimes/ScheduleShowtimeModal";
import {
  TURNAROUND_MINUTES,
  addDaysToKey,
  findCollisions,
  formatCurrency,
  formatFriendlyDate,
  formatMinutes,
  formatSyncAge,
  getSessionGross,
  getSessionStatusProps,
  getTodayKey,
  getWeekDays,
  normalizeSessionStatus,
} from "../../components/admin/showtimes/showtimeUtils";

const VIEWS = [
  { id: "gantt", label: "Timeline Gantt", icon: Clock3 },
  { id: "weekly", label: "Weekly Grid", icon: CalendarRange },
  { id: "list", label: "List Table", icon: List },
];

/**
 * Showtime Master Scheduler (/admin/showtimes) — T-26 + FIX-05.
 */
export default function AdminShowtimesPage() {
  const [selectedDate, setSelectedDate] = useState("");
  const [day, setDay] = useState(null);
  const [week, setWeek] = useState(null);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [view, setView] = useState("gantt");
  const [extraSessions, setExtraSessions] = useState([]);
  const [sessionOverrides, setSessionOverrides] = useState({});
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [rescheduleSessionId, setRescheduleSessionId] = useState(null);
  const [turnaroundEnabled, setTurnaroundEnabled] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [syncAgeSeconds, setSyncAgeSeconds] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [hallFilter, setHallFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const dateInputRef = useRef(null);
  const publishTimerRef = useRef(null);
  const navigate = useNavigate();

  const activeDate = selectedDate || day?.date || "";
  const turnaroundMinutes = turnaroundEnabled ? TURNAROUND_MINUTES : 0;

  const showToast = useCallback((message, tone = "emerald") => {
    setFeedback({ message, tone });
  }, []);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  // Keeps the "POS Matrix synced Xs ago" footnote live.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSyncAgeSeconds((previous) => previous + 5);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(
    () => () => {
      if (publishTimerRef.current) {
        window.clearTimeout(publishTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const params = selectedDate ? { date: selectedDate } : {};
    Promise.all([
      cinemaService.getAdminShowtimes(params),
      cinemaService.getMovies(),
      cinemaService.getShowtimeWeek(params),
    ])
      .then(([showtimesRes, moviesRes, weekRes]) => {
        if (!active) return;
        setDay(showtimesRes || null);
        setWeek(weekRes || null);
        setMovies(Array.isArray(moviesRes) ? moviesRes : []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load the showtime scheduler.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, refreshTick]);

  // Merge in-session scheduled sessions and inspector edits onto a fetched day.
  const buildHallsFor = useCallback(
    (rawDay) => {
      if (!rawDay) return [];
      const extras = extraSessions.filter(
        (entry) => entry.date === rawDay.date,
      );
      const keyFor = (session) => `${rawDay.date}:${session.id}`;
      const withOverride = (session) => {
        const override = sessionOverrides[keyFor(session)];
        if (!override) return session;
        const patch = { ...override };
        delete patch.hidden;
        delete patch.previousStatus;
        return { ...session, ...patch };
      };

      return (rawDay.halls || []).map((hall) => {
        const own = (hall.sessions || [])
          .filter((session) => {
            const override = sessionOverrides[keyFor(session)];
            if (override?.hidden) return false;
            return !override?.hallId || override.hallId === hall.hallId;
          })
          .map(withOverride);

        const movedIn = (rawDay.halls || [])
          .filter((source) => source.hallId !== hall.hallId)
          .flatMap((source) => source.sessions || [])
          .filter((session) => {
            const override = sessionOverrides[keyFor(session)];
            return override?.hallId === hall.hallId && !override?.hidden;
          })
          .map(withOverride);

        return {
          ...hall,
          sessions: [
            ...own,
            ...movedIn,
            ...extras
              .filter((entry) => entry.hallId === hall.hallId)
              .map((entry) => entry.session),
          ],
        };
      });
    },
    [extraSessions, sessionOverrides],
  );

  const halls = useMemo(() => buildHallsFor(day), [buildHallsFor, day]);

  // Weekly Grid columns read each date's own schedule, not the active day's copy.
  const weekHalls = useMemo(() => {
    const result = {};
    for (const entry of week?.days || []) {
      result[entry.date] = buildHallsFor(entry);
    }
    return result;
  }, [week, buildHallsFor]);

  const timelineWindow = useMemo(
    () => day?.timelineWindow || {},
    [day],
  );

  const collisions = useMemo(
    () => findCollisions(halls, timelineWindow, turnaroundMinutes),
    [halls, timelineWindow, turnaroundMinutes],
  );
  const collisionSessionIds = useMemo(
    () => collisions.map((collision) => collision.sessionId),
    [collisions],
  );

  const allSessions = useMemo(
    () =>
      halls.flatMap((hall) =>
        (hall.sessions || []).map((session) => ({ session, hall })),
      ),
    [halls],
  );

  const selectedSession = useMemo(() => {
    if (!selectedSessionId) return null;
    return (
      allSessions.find(({ session }) => session.id === selectedSessionId) || null
    );
  }, [allSessions, selectedSessionId]);

  const selectedMovie = useMemo(() => {
    if (!selectedSession) return null;
    return (
      movies.find(
        (movie) =>
          String(movie.id) === String(selectedSession.session.movieId),
      ) || null
    );
  }, [movies, selectedSession]);

  const selectedHasCollision = useMemo(
    () =>
      Boolean(selectedSessionId) &&
      collisionSessionIds.includes(selectedSessionId),
    [collisionSessionIds, selectedSessionId],
  );

  const rescheduleTarget = useMemo(() => {
    if (!rescheduleSessionId) return null;
    return (
      allSessions.find(({ session }) => session.id === rescheduleSessionId) ||
      null
    );
  }, [allSessions, rescheduleSessionId]);

  const baseSessionIds = useMemo(() => {
    const ids = new Set();
    for (const hall of day?.halls || []) {
      for (const session of hall.sessions || []) ids.add(session.id);
    }
    return ids;
  }, [day]);

  // Day-gross deltas from inspector price edits and cancellations.
  const grossAdjustment = useMemo(() => {
    let priceDelta = 0;
    let cancelledGross = 0;
    for (const hall of day?.halls || []) {
      for (const session of hall.sessions || []) {
        if (!baseSessionIds.has(session.id)) continue;
        const override = sessionOverrides[`${day.date}:${session.id}`];
        if (!override) continue;
        const baseGross = getSessionGross(session, hall.capacity);
        if (normalizeSessionStatus(override.status) === "CANCELLED") {
          cancelledGross += baseGross;
        } else if (Number.isFinite(Number(override.grossRevenue))) {
          priceDelta += Number(override.grossRevenue) - baseGross;
        }
      }
    }
    return { priceDelta, cancelledGross };
  }, [day, sessionOverrides, baseSessionIds]);

  const kpis = useMemo(() => {
    const base = day?.kpis || {};
    const showtimeMetricsAvailable = allSessions.every(
      ({ session }) => !session.availabilityUnknown,
    );
    const totalCapacity = allSessions.reduce(
      (sum, { hall }) => sum + (hall.capacity || 0),
      0,
    );
    const bookedSeats = allSessions.reduce(
      (sum, { session, hall }) =>
        sum +
        Math.round(
          ((hall.capacity || 0) * (Number(session.occupancyPercent) || 0)) / 100,
        ),
      0,
    );
    const addedGross = allSessions.reduce(
      (sum, { session, hall }) =>
        baseSessionIds.has(session.id) ||
        normalizeSessionStatus(session.status) === "CANCELLED"
          ? sum
          : sum + getSessionGross(session, hall.capacity),
      0,
    );

    const occupancyPercent =
      typeof base.occupancyPercent === "number"
        ? base.occupancyPercent
        : showtimeMetricsAvailable
          ? totalCapacity > 0
            ? Math.round((bookedSeats / totalCapacity) * 100)
            : 0
          : null;
    const dayGross =
      typeof base.dayGross === "number"
        ? base.dayGross +
          addedGross +
          grossAdjustment.priceDelta -
          grossAdjustment.cancelledGross
        : showtimeMetricsAvailable
          ? addedGross + grossAdjustment.priceDelta - grossAdjustment.cancelledGross
          : null;

    return {
      sessionCount:
        Number.isFinite(Number(base.scheduledShows)) &&
        Number(base.scheduledShows) > 0
          ? Number(base.scheduledShows) +
            allSessions.filter(({ session }) => !baseSessionIds.has(session.id))
              .length
          : allSessions.length,
      timelineSlots: allSessions.length,
      collisionCount: collisions.length,
      occupancyPercent,
      dayGross,
      sanitizationPercent:
        typeof base.sanitizationPercent === "number"
          ? base.sanitizationPercent
          : showtimeMetricsAvailable
            ? 100
            : null,
      totalCapacity,
      bookedSeats: showtimeMetricsAvailable ? bookedSeats : null,
    };
  }, [day, allSessions, collisions, baseSessionIds, grossAdjustment]);

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: allSessions.length,
      AVAILABLE: 0,
      FILLING: 0,
      SOLD_OUT: 0,
      SCHEDULED: 0,
      CANCELLED: 0,
    };
    for (const { session } of allSessions) {
      const status = normalizeSessionStatus(session.status);
      if (status === "AVAILABLE") counts.AVAILABLE += 1;
      else if (status === "FILLING") counts.FILLING += 1;
      else if (status === "SOLD_OUT") counts.SOLD_OUT += 1;
      else if (status === "SCHEDULED") counts.SCHEDULED += 1;
      else if (status === "CANCELLED") counts.CANCELLED += 1;
    }
    return counts;
  }, [allSessions]);

  const filteredSessions = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();
    return allSessions.filter(({ session, hall }) => {
      if (hallFilter !== "ALL" && hall.hallId !== hallFilter) return false;
      if (
        statusFilter !== "ALL" &&
        normalizeSessionStatus(session.status) !== statusFilter
      ) {
        return false;
      }
      if (!search) return true;
      return (
        String(session.movieTitle || "").toLowerCase().includes(search) ||
        String(session.movieId || "").toLowerCase().includes(search) ||
        String(hall.hallName || "").toLowerCase().includes(search) ||
        String(hall.tag || "").toLowerCase().includes(search) ||
        String(session.startTime || "").includes(search)
      );
    });
  }, [allSessions, hallFilter, statusFilter, searchQuery]);

  const weekDays = useMemo(() => {
    const dates = (week?.days || []).map((entry) => entry.date);
    return dates.length === 7 ? dates : getWeekDays(activeDate || getTodayKey());
  }, [week, activeDate]);

  const syncLabel = formatSyncAge(syncAgeSeconds);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((previous) => previous + 1);
  }, []);

  const handleDateChange = (nextDate) => {
    if (!nextDate || nextDate === activeDate) return;
    setSelectedDate(nextDate);
    setSelectedSessionId(null);
    setLoading(true);
    setError("");
  };

  const handleShiftDate = (offset) => {
    handleDateChange(addDaysToKey(activeDate || getTodayKey(), offset));
  };

  const openDatePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  };

  const handleSelectSession = (session) => {
    setSelectedSessionId((previous) =>
      previous === session.id ? null : session.id,
    );
  };

  const handleCreateShowtime = async (payload) => {
    const created = await cinemaService.createShowtime(payload);
    const session = {
      ...payload,
      ...created,
      hallId: created?.hallId || payload.hallId,
      id: created?.id || `sess_${Date.now()}`,
    };

    if (isMockApi) {
      setExtraSessions((previous) => [
        ...previous,
        { date: payload.date, hallId: payload.hallId, session },
      ]);
    } else if (payload.date === day?.date) {
      setLoading(true);
      setRefreshTick((previous) => previous + 1);
    }
    setSelectedSessionId(session.id);
    setScheduleModalOpen(false);
    setView("gantt");
    setSyncAgeSeconds(0);

    if (payload.date !== day?.date) {
      setSelectedDate(payload.date);
      showToast(
        `Scheduled ${payload.movieTitle} on ${formatFriendlyDate(payload.date)} at ${payload.startTime}.`,
      );
      return;
    }

    showToast(
      `Scheduled ${payload.movieTitle} at ${payload.startTime} in ${halls.find((hall) => hall.hallId === payload.hallId)?.hallName || "hall"}.`,
    );
  };

  // T-27 Session Inspector: inline price / buffer / pod / status edits.
  const handleUpdateSession = useCallback(
    async (sessionId, patch) => {
      if (!day?.date) return false;
      try {
        const updated = await cinemaService.updateShowtime(sessionId, patch);
        const acceptedPatch = isMockApi
          ? patch
          : {
              hallId: updated.hallId,
              movieId: updated.movieId,
              movieTitle: updated.movieTitle,
              startTime: updated.startTime,
              endTime: updated.endTime,
              basePrice: updated.basePrice,
              status: updated.status,
              cleaningBufferMinutes: updated.cleaningBufferMinutes,
              vipPodReserve: updated.vipPodReserve,
            };
        const key = `${day.date}:${sessionId}`;
        setSessionOverrides((previous) => ({
          ...previous,
          [key]: { ...previous[key], ...acceptedPatch },
        }));
        setSyncAgeSeconds(0);
        return true;
      } catch (err) {
        showToast(err?.message || "Unable to update this showtime.", "rose");
        return false;
      }
    },
    [day, showToast],
  );

  // Weekly Grid chips are inspectable: switching days keeps the clicked session selected.
  const handleSelectWeekSession = useCallback(
    ({ session, dateKey }) => {
      if (!session?.id) return;
      if (dateKey && dateKey !== activeDate) {
        setSelectedDate(dateKey);
        setLoading(true);
        setError("");
      }
      setSelectedSessionId(session.id);
    },
    [activeDate],
  );

  // Gantt drag & drop: move a session in time (and optionally across halls).
  const handleMoveSession = useCallback(
    async (sessionId, { hallId, startTime, endTime }) => {
      if (!day?.date) return;
      const entry = allSessions.find((item) => item.session.id === sessionId);
      const targetHall = halls.find((hall) => hall.hallId === hallId);
      const updated = await handleUpdateSession(sessionId, {
        hallId,
        startTime,
        endTime,
      });
      if (!updated) return;
      const hallMoved = Boolean(entry) && entry.hall.hallId !== hallId;
      showToast(
        hallMoved
          ? `Moved ${entry.session.movieTitle} to ${targetHall?.hallName || "hall"} · ${startTime}–${endTime}.`
          : `Moved ${entry?.session.movieTitle || "Session"} to ${startTime}–${endTime}.`,
      );
    },
    [allSessions, day, halls, handleUpdateSession, showToast],
  );

  const handleCancelSession = useCallback(
    async (sessionId) => {
      if (!day?.date) return;
      const session = allSessions.find(
        (entry) => entry.session.id === sessionId,
      )?.session;
      try {
        await cinemaService.updateShowtime(sessionId, { status: "Cancelled" });
      } catch (err) {
        showToast(err?.message || "Unable to cancel this showtime.", "rose");
        return;
      }
      const key = `${day.date}:${sessionId}`;
      setSessionOverrides((previous) => ({
        ...previous,
        [key]: {
          ...previous[key],
          status: "Cancelled",
          previousStatus:
            previous[key]?.previousStatus || session?.status || "Available",
        },
      }));
      setSyncAgeSeconds(0);
      showToast(
        isMockApi
          ? `${session?.movieTitle || "Session"} cancelled · refunds queue in the Bookings ledger.`
          : `${session?.movieTitle || "Session"} cancelled. Process any booking refunds separately.`,
        "amber",
      );
    },
    [allSessions, day, showToast],
  );

  const handleRestoreSession = useCallback(
    (sessionId) => {
      if (!day?.date) return;
      if (!isMockApi) {
        showToast(
          "Cancelled showtimes cannot be restored by the live API. Schedule a new showtime instead.",
          "rose",
        );
        return;
      }
      const key = `${day.date}:${sessionId}`;
      setSessionOverrides((previous) => ({
        ...previous,
        [key]: {
          ...previous[key],
          status: previous[key]?.previousStatus || "Available",
        },
      }));
      showToast("Session restored to the timeline.");
    },
    [day, showToast],
  );

  const handleOpenForSale = useCallback(
    async (sessionId) => {
      if (!day?.date) return;
      try {
        await cinemaService.updateShowtime(sessionId, { status: "Available" });
      } catch (err) {
        showToast(err?.message || "Unable to open this showtime for booking.", "rose");
        return;
      }
      const key = `${day.date}:${sessionId}`;
      setSessionOverrides((previous) => ({
        ...previous,
        [key]: { ...previous[key], status: "Available" },
      }));
      setSyncAgeSeconds(0);
      showToast("Session is now open for booking.");
    },
    [day, showToast],
  );

  const handleOpenSeatMap = useCallback(
    (session) => {
      if (!session?.id) return;
      navigate(`/showtimes/${session.id}/seats`);
    },
    [navigate],
  );

  const handleReschedule = useCallback((session) => {
    setSelectedSessionId(session.id);
    setRescheduleSessionId(session.id);
  }, []);

  const closeScheduleModal = useCallback(() => {
    setScheduleModalOpen(false);
    setRescheduleSessionId(null);
  }, []);

  const handleRescheduleSubmit = async (payload) => {
    if (!rescheduleSessionId || !day?.date) return;
    const updated = await cinemaService.updateShowtime(rescheduleSessionId, {
      hallId: payload.hallId,
      movieId: payload.movieId,
      date: payload.date || day.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      durationMinutes: payload.durationMinutes,
      basePrice: payload.basePrice,
    });
    const key = `${payload.date || day.date}:${rescheduleSessionId}`;
    setSessionOverrides((previous) => ({
      ...previous,
      [key]: {
        ...previous[key],
        hallId: payload.hallId,
        movieId: payload.movieId,
        movieTitle: payload.movieTitle,
        startTime: updated.startTime || payload.startTime,
        endTime: updated.endTime || payload.endTime,
        basePrice: updated.basePrice ?? payload.basePrice,
      },
    }));
    setSelectedSessionId(rescheduleSessionId);
    closeScheduleModal();
    setSyncAgeSeconds(0);
    if (payload.date && payload.date !== day.date) {
      setSelectedDate(payload.date);
    }
    showToast(
      `Rescheduled ${payload.movieTitle} to ${payload.startTime}–${payload.endTime}.`,
    );
  };

  const handlePublish = () => {
    if (publishing) return;
    setPublishing(true);
    publishTimerRef.current = window.setTimeout(() => {
      setPublishing(false);
      setSyncAgeSeconds(0);
      showToast(
        `Published ${kpis.sessionCount} sessions to kiosks and the POS matrix.`,
      );
    }, 700);
  };

  const handleToggleTurnaround = () => {
    setTurnaroundEnabled((previous) => !previous);
  };

  const hallFilterSelects = [
    {
      id: "showtime-hall",
      label: "Hall",
      value: hallFilter,
      onChange: setHallFilter,
      options: [
        { value: "ALL", label: "All halls" },
        ...halls.map((hall) => ({
          value: hall.hallId,
          label: `${hall.hallName} · ${hall.tag}`,
        })),
      ],
    },
  ];

  const filterPills = [
    { id: "ALL", label: "All", count: statusCounts.ALL },
    { id: "AVAILABLE", label: "Available", count: statusCounts.AVAILABLE },
    { id: "FILLING", label: "Filling", count: statusCounts.FILLING },
    { id: "SOLD_OUT", label: "Sold Out", count: statusCounts.SOLD_OUT },
    ...(statusCounts.SCHEDULED > 0
      ? [
          {
            id: "SCHEDULED",
            label: "Scheduled",
            count: statusCounts.SCHEDULED,
          },
        ]
      : []),
    ...(statusCounts.CANCELLED > 0
      ? [
          {
            id: "CANCELLED",
            label: "Cancelled",
            count: statusCounts.CANCELLED,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Top Control Ribbon & Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            Showtime Programming / Master Planner
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
            Showtime Master Scheduler
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Horizontal{" "}
            <span className="font-mono text-[#CBD5E1] whitespace-nowrap">
              {formatMinutes((timelineWindow.startHour ?? 10) * 60)}–
              {formatMinutes((timelineWindow.endHour ?? 24) * 60)}
            </span>{" "}
            timeline across {halls.length || 3} auditoriums ·{" "}
            <span className="whitespace-nowrap">{formatFriendlyDate(activeDate)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-[0.1em] whitespace-nowrap ${
              kpis.collisionCount > 0
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"
            />
            {kpis.collisionCount > 0
              ? `${kpis.collisionCount} Collision`
              : "Collision Engine Active"}
          </span>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="Refresh showtime scheduler"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] disabled:opacity-50 transition"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin text-[#F59E0B]" : ""}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || loading || !isMockApi}
            title={!isMockApi ? "The live API does not provide schedule publishing." : undefined}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#F8FAFC] hover:border-[#2A344B] disabled:opacity-50 transition whitespace-nowrap"
          >
            <Send
              className={`w-3.5 h-3.5 text-[#94A3B8] ${publishing ? "animate-pulse" : ""}`}
              aria-hidden="true"
            />
            <span>{publishing ? "Publishing…" : "Publish to Kiosks"}</span>
          </button>

          <button
            type="button"
            onClick={() => setScheduleModalOpen(true)}
            disabled={loading || !day}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] shadow-[0_0_18px_-5px_rgba(245,158,11,0.55)] disabled:opacity-40 transition whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Schedule Showtime</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.tone === "rose"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
              : feedback.tone === "amber"
                ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FFC174]"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-mono opacity-80 hover:opacity-100 whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-4"
        >
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={handleRefresh}
            className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Actions & Date Switcher + View Selector */}
      <section className="rounded-xl border border-[#1E2638] bg-[#111622] px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-stretch rounded-lg border border-[#1E2638] bg-[#161B26] overflow-hidden">
            <button
              type="button"
              onClick={() => handleShiftDate(-1)}
              aria-label="Previous day"
              className="px-2 py-2 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2638] transition"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={openDatePicker}
              aria-label="Choose scheduler date"
              className="px-3 py-2 inline-flex items-center gap-2 border-x border-[#1E2638] text-[#F8FAFC] hover:bg-[#1E2638] transition"
            >
              <Calendar className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span className="text-xs font-medium whitespace-nowrap">
                {formatFriendlyDate(activeDate)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleShiftDate(1)}
              aria-label="Next day"
              className="px-2 py-2 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E2638] transition"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <input
            ref={dateInputRef}
            type="date"
            value={activeDate}
            onChange={(event) => handleDateChange(event.target.value)}
            tabIndex={-1}
            aria-label="Scheduler date"
            className="sr-only"
          />

          <button
            type="button"
            onClick={() => handleDateChange(getTodayKey())}
            className="px-2.5 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] transition whitespace-nowrap"
          >
            Today
          </button>
        </div>

        <div
          role="group"
          aria-label="Scheduler view"
          className="inline-flex items-center gap-1 p-1 rounded-lg border border-[#1E2638] bg-[#0B0E14]/60"
        >
          {VIEWS.map((item) => {
            const Icon = item.icon;
            const isActive = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setView(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition whitespace-nowrap ${
                  isActive
                    ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-semibold shadow-[0_0_16px_-5px_rgba(245,158,11,0.45)]"
                    : "border-transparent text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#161B26]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Real-time Metrics / Operations Pulse Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading && !day}
          label="Scheduled Shows"
          value={kpis.sessionCount}
          delta={
            kpis.collisionCount > 0
              ? `${kpis.collisionCount} Collision`
              : "No Collisions"
          }
          deltaTone={kpis.collisionCount > 0 ? "rose" : "emerald"}
          icon={Clapperboard}
          accent={kpis.collisionCount > 0 ? "rose" : "emerald"}
          metaLeft="Turnaround"
          metaRight={`${turnaroundMinutes}m auto`}
        />

        <KpiCard
          loading={loading && !day}
          label="Occupancy"
          value={
            kpis.occupancyPercent === null
              ? "—"
              : `${kpis.occupancyPercent}%`
          }
          delta={
            kpis.occupancyPercent === null
              ? "Live metrics unavailable"
              : "+12.4% vs lw"
          }
          deltaTone="amber"
          icon={Users}
          accent="amber"
          progress={
            kpis.occupancyPercent === null
              ? undefined
              : { value: kpis.occupancyPercent, tone: "amber" }
          }
          metaLeft="Slots Sold"
          metaRight={
            kpis.bookedSeats === null
              ? "Not provided by API"
              : `${kpis.bookedSeats} of ${kpis.totalCapacity}`
          }
        />

        <KpiCard
          loading={loading && !day}
          label="Day Gross"
          value={kpis.dayGross === null ? "—" : formatCurrency(kpis.dayGross)}
          delta={kpis.dayGross === null ? "Live metrics unavailable" : "Peak IMAX"}
          deltaTone="emerald"
          icon={DollarSign}
          accent="emerald"
          metaLeft="POS Matrix"
          metaRight={syncLabel}
        />

        <KpiCard
          loading={loading && !day}
          label="Sanitization"
          value={
            kpis.sanitizationPercent === null
              ? "—"
              : `${kpis.sanitizationPercent}% OK`
          }
          delta={`${turnaroundMinutes}m Turnaround`}
          deltaTone="sky"
          icon={Sparkles}
          accent="sky"
          progress={{ value: kpis.sanitizationPercent, tone: "emerald" }}
          metaLeft="Housekeeping"
          metaRight="Auto-locked"
        />
      </div>

      {/* Master Interactive Planner */}
      {view === "list" && (
        <SearchFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search feature, hall, or start time (e.g. 17:15)..."
          searchAriaLabel="Search scheduled sessions"
          filters={filterPills}
          activeFilter={statusFilter}
          onFilterChange={setStatusFilter}
          selects={hallFilterSelects}
          actions={
            <span className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
              {filteredSessions.length} of {allSessions.length} sessions
            </span>
          }
        />
      )}

      {/* Master Interactive Planner — Gantt + Session Inspector split */}
      <SplitInspectorLayout
        inspectorWidth={360}
        hideWhenEmpty
        inspectorTitle="Session Inspector"
        inspectorSubtitle={
          selectedSession
            ? `${selectedSession.hall.hallName} · ${selectedSession.hall.tag} · ${selectedSession.session.startTime}–${selectedSession.session.endTime}`
            : "Select a session"
        }
        inspectorBadge={
          selectedSession ? (
            <StatusBadge
              {...getSessionStatusProps(selectedSession.session.status)}
              dot
            />
          ) : null
        }
        onCloseInspector={() => setSelectedSessionId(null)}
        inspector={
          selectedSession ? (
            <SessionInspector
              key={`${activeDate}:${selectedSession.session.id}`}
              session={selectedSession.session}
              hall={selectedSession.hall}
              movie={selectedMovie}
              timelineWindow={timelineWindow}
              collision={selectedHasCollision}
              onUpdateSession={handleUpdateSession}
              onReschedule={handleReschedule}
              onCancelSession={handleCancelSession}
              onRestoreSession={handleRestoreSession}
              onOpenSeatMap={handleOpenSeatMap}
              onOpenForSale={handleOpenForSale}
              canRestoreSession={isMockApi}
              supportsAdvancedControls={isMockApi}
              supportsSeatMap={true}
              mockMode={isMockApi}
            />
          ) : null
        }
      >
        {view === "gantt" && (
          <GanttTimeline
            halls={halls}
            timelineWindow={timelineWindow}
            date={activeDate}
            selectedSessionId={selectedSessionId}
            collisionSessionIds={collisionSessionIds}
            turnaroundMinutes={turnaroundMinutes}
            loading={loading && !day}
            onSelectSession={handleSelectSession}
            onMoveSession={handleMoveSession}
          />
        )}

        {view === "weekly" && (
          <WeeklyGrid
            halls={halls}
            weekHalls={weekHalls}
            weekDays={weekDays}
            date={activeDate}
            selectedSessionId={selectedSessionId}
            onSelectDay={handleDateChange}
            onSelectSession={handleSelectWeekSession}
            timelineWindow={timelineWindow}
            loading={loading && !day}
          />
        )}

        {view === "list" && (
          <SessionListTable
            sessions={filteredSessions}
            timelineWindow={timelineWindow}
            loading={loading && !day}
            selectedSessionId={selectedSessionId}
            collisionSessionIds={collisionSessionIds}
            onSelectSession={handleSelectSession}
          />
        )}
      </SplitInspectorLayout>

      {/* Quick Timeline Actions Footnote */}
      <div className="rounded-xl border border-[#1E2638] bg-[#111622] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono text-[#94A3B8]">
          <Radio
            className="w-3.5 h-3.5 text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span className="whitespace-nowrap">POS Matrix {syncLabel}</span>
          <span className="text-slate-600 hidden sm:inline">•</span>
          <span className="whitespace-nowrap">
            {halls.length} auditoriums · {kpis.timelineSlots} timeline slots
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleToggleTurnaround}
            aria-pressed={turnaroundEnabled}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-medium transition whitespace-nowrap ${
              turnaroundEnabled
                ? "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FFC174]"
                : "border-[#1E2638] bg-[#161B26] text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex w-6 h-3 rounded-full transition-colors ${
                turnaroundEnabled ? "bg-[#F59E0B]" : "bg-[#2A344B]"
              }`}
            >
              <span
                className={`absolute top-0.5 w-2 h-2 rounded-full bg-[#0B0E14] transition-all ${
                  turnaroundEnabled ? "left-3.5" : "left-0.5"
                }`}
              />
            </span>
            Auto-Turnaround (30m)
          </button>

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono whitespace-nowrap ${
              kpis.collisionCount > 0 ? "text-rose-300" : "text-emerald-300"
            }`}
          >
            {kpis.collisionCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {kpis.collisionCount > 0
              ? `${kpis.collisionCount} turnaround conflict${kpis.collisionCount > 1 ? "s" : ""}`
              : "No Collisions"}
          </span>
        </div>
      </div>

      {/* Schedule / Reschedule Showtime Modal */}
      {(scheduleModalOpen || rescheduleTarget) && day && (
        <ScheduleShowtimeModal
          key={
            rescheduleTarget
              ? `reschedule-${rescheduleTarget.session.id}`
              : "schedule"
          }
          day={{ ...day, halls }}
          movies={movies}
          turnaroundMinutes={TURNAROUND_MINUTES}
          mode={rescheduleTarget ? "reschedule" : "create"}
          initialSession={rescheduleTarget?.session || null}
          onClose={closeScheduleModal}
          onCreate={
            rescheduleTarget ? handleRescheduleSubmit : handleCreateShowtime
          }
        />
      )}
    </div>
  );
}
