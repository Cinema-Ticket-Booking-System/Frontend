export const TURNAROUND_MINUTES = 30;

export function parseClockMinutes(value) {
  const [hours, minutes] = String(value || "00:00")
    .split(":")
    .map(Number);
  return (
    (Number.isFinite(hours) ? hours : 0) * 60 +
    (Number.isFinite(minutes) ? minutes : 0)
  );
}

export function formatMinutes(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function getWindowBounds(window = {}) {
  const startHour = Number.isFinite(window.startHour) ? window.startHour : 10;
  const endHour = Number.isFinite(window.endHour) ? window.endHour : 24;
  const startMinute = startHour * 60;
  const endMinute = endHour * 60;
  return {
    startHour,
    endHour,
    startMinute,
    endMinute,
    totalMinutes: Math.max(60, endMinute - startMinute),
  };
}

// Timeline minutes treat post-midnight clocks (00:00) as the next day.
export function toTimelineMinutes(value, startMinute) {
  const raw = parseClockMinutes(value);
  return raw < startMinute ? raw + 1440 : raw;
}

export function getSessionGeometry(session, window) {
  const { startMinute, endMinute, totalMinutes } = getWindowBounds(window);
  const rawStart = toTimelineMinutes(session?.startTime, startMinute);
  const rawEnd = toTimelineMinutes(session?.endTime, startMinute);
  const start = Math.min(Math.max(rawStart, startMinute), endMinute - 1);
  const end = Math.min(Math.max(rawEnd, start + 1), endMinute);
  const durationMinutes = Math.max(1, end - start);

  return {
    startMinute: start,
    endMinute: end,
    durationMinutes,
    leftPercent: ((start - startMinute) / totalMinutes) * 100,
    widthPercent: (durationMinutes / totalMinutes) * 100,
  };
}

const SESSION_STATUS_LABELS = {
  AVAILABLE: "Available",
  FILLING: "Filling",
  SOLD_OUT: "Sold Out",
  SCHEDULED: "Scheduled",
  CANCELLED: "Cancelled",
};

export function getSessionBufferMinutes(
  session,
  fallback = TURNAROUND_MINUTES,
) {
  const value = Number(session?.cleaningBufferMinutes);
  return Number.isFinite(value) ? Math.max(0, value) : fallback;
}

export function getSessionStatusProps(status) {
  const key = normalizeSessionStatus(status);
  return {
    status: status || "Available",
    label: SESSION_STATUS_LABELS[key] || status,
    tone: key === "SCHEDULED" ? "sky" : undefined,
  };
}

export function getSessionGross(session, hallCapacity = 0) {
  if (Number.isFinite(session?.grossRevenue)) return session.grossRevenue;
  const seats = Math.round(
    (hallCapacity * (session?.occupancyPercent ?? 0)) / 100,
  );
  return Math.round(seats * (session?.basePrice ?? 0));
}

export function normalizeSessionStatus(status) {
  return String(status || "Available")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

export function findCollisions(
  halls = [],
  window,
  turnaroundMinutes = TURNAROUND_MINUTES,
) {
  const collisions = [];
  for (const hall of halls) {
    const ordered = (hall.sessions || [])
      .filter(
        (session) => normalizeSessionStatus(session.status) !== "CANCELLED",
      )
      .map((session) => ({
        session,
        ...getSessionGeometry(session, window),
      }))
      .sort((a, b) => a.startMinute - b.startMinute);

    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1];
      const current = ordered[index];
      const gapMinutes = current.startMinute - previous.endMinute;
      const requiredMinutes = getSessionBufferMinutes(
        previous.session,
        turnaroundMinutes,
      );
      if (gapMinutes < requiredMinutes) {
        collisions.push({
          hallId: hall.hallId,
          sessionId: current.session.id,
          conflictSessionId: previous.session.id,
          gapMinutes,
          requiredMinutes,
        });
      }
    }
  }
  return collisions;
}

export function findSessionConflicts(
  sessions = [],
  candidate,
  window,
  turnaroundMinutes = TURNAROUND_MINUTES,
  candidateBufferMinutes = turnaroundMinutes,
) {
  if (!candidate) return [];
  const { startMinute } = getWindowBounds(window);
  const candidateStart = toTimelineMinutes(candidate.startTime, startMinute);
  const candidateEnd = toTimelineMinutes(candidate.endTime, startMinute);
  const candidateBuffer = Math.max(
    0,
    Number(candidateBufferMinutes) || 0,
  );

  return sessions
    .filter((session) => normalizeSessionStatus(session.status) !== "CANCELLED")
    .filter((session) => {
      const geometry = getSessionGeometry(session, window);
      const buffer = getSessionBufferMinutes(session, turnaroundMinutes);
      // The earlier screening owns the turnaround gap before the later one.
      if (geometry.endMinute <= candidateStart) {
        return candidateStart < geometry.endMinute + buffer;
      }
      if (geometry.startMinute >= candidateEnd) {
        return candidateEnd + candidateBuffer > geometry.startMinute;
      }
      return true;
    });
}

export function formatCurrency(value, fractionDigits = 0) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function toDateKey(date) {
  const value = date instanceof Date ? date : new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate(),
  ).padStart(2, "0")}`;
}

export function dateKeyToDate(key) {
  const parsed = new Date(`${key}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function addDaysToKey(key, days) {
  const date = dateKeyToDate(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function getTodayKey() {
  return toDateKey(new Date());
}

export function formatFriendlyDate(key) {
  const date = dateKeyToDate(key);
  const label = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (toDateKey(date) === getTodayKey()) {
    return `Today, ${label.replace(/^[A-Za-z]{3}, /, "")}`;
  }
  return label;
}

export function getWeekDays(key) {
  const date = dateKeyToDate(key);
  const mondayOffset = (date.getDay() + 6) % 7;
  const monday = new Date(date);
  monday.setDate(date.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return toDateKey(day);
  });
}

export function formatWeekRange(days = []) {
  if (days.length === 0) return "";
  const first = dateKeyToDate(days[0]);
  const last = dateKeyToDate(days[days.length - 1]);
  const firstLabel = first.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const lastLabel = last.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${firstLabel} – ${lastLabel}`;
}

export function suggestStartTime(
  sessions = [],
  window,
  turnaroundMinutes = TURNAROUND_MINUTES,
) {
  const { startMinute, endMinute } = getWindowBounds(window);
  const ordered = sessions
    .map((session) => getSessionGeometry(session, window))
    .sort((a, b) => a.startMinute - b.startMinute);
  const last = ordered[ordered.length - 1];
  if (!last) return formatMinutes(startMinute);
  const next = Math.ceil((last.endMinute + turnaroundMinutes) / 15) * 15;
  if (next >= endMinute - 60) return formatMinutes(startMinute);
  return formatMinutes(next);
}

export function suggestBasePrice(sessions = [], fallback = 12.5) {
  const ordered = [...sessions].sort(
    (a, b) => parseClockMinutes(a.startTime) - parseClockMinutes(b.startTime),
  );
  const latest = ordered[ordered.length - 1];
  return Number.isFinite(latest?.basePrice) ? latest.basePrice : fallback;
}

export function formatSyncAge(seconds) {
  const value = Math.max(0, Math.floor(seconds));
  if (value < 5) return "synced just now";
  if (value < 60) return `synced ${value}s ago`;
  return `synced ${Math.floor(value / 60)}m ago`;
}
