import {
  getAdminShowtimes,
  getAdminShowtimeWeek,
  toDateKey,
} from "./showtimesApi";

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function toClockMinutes(value) {
  const [hours, minutes] = String(value || "00:00").split(":").map(Number);
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

/**
 * Derives the dashboard shape from the documented ADMIN planner endpoints:
 * GET /admin/showtimes?date= (day KPIs + halls/sessions) and
 * GET /admin/showtimes/week?date= (available dates). The backend does not
 * expose a dedicated /admin/dashboard/metrics route.
 */
export function buildLiveDashboardMetrics(day, week) {
  const date = day?.date || toDateKey();
  const halls = Array.isArray(day?.halls) ? day.halls : [];
  const sessions = halls.flatMap((hall) =>
    (hall.sessions || []).map((session) => ({ session, hall })),
  );

  const totalCapacity = sessions.reduce(
    (sum, entry) =>
      sum + Number(entry.session.capacity ?? entry.hall.capacity ?? 0),
    0,
  );
  const bookedSeats = sessions.reduce(
    (sum, entry) => sum + Number(entry.session.bookedSeats ?? 0),
    0,
  );
  const gross = sessions.reduce(
    (sum, entry) => sum + Number(entry.session.grossRevenue ?? 0),
    0,
  );
  const occupancyRate = Number.isFinite(Number(day?.kpis?.occupancyPercent))
    ? Number(day.kpis.occupancyPercent)
    : totalCapacity > 0
      ? Math.round((bookedSeats / totalCapacity) * 100)
      : 0;
  const averageYield = bookedSeats > 0 ? round(gross / bookedSeats, 2) : 0;

  const occupancyRows = sessions.map(({ session, hall }) => {
    const capacity = Number(session.capacity ?? hall.capacity ?? 0);
    const booked = Number(session.bookedSeats ?? 0);
    const percentage = Number.isFinite(Number(session.occupancyPercent))
      ? Number(session.occupancyPercent)
      : capacity > 0
        ? Math.round((booked / capacity) * 100)
        : 0;
    const hallName = hall.hallName || `Hall ${hall.hallId}`;
    return {
      id: String(session.id),
      movieId: session.movieId,
      movieTitle: session.movieTitle || "",
      format: session.tag || hall.tag || "",
      posterUrl: session.moviePosterUrl || "",
      hallId: String(hall.hallId ?? session.hallId ?? ""),
      hall: hallName,
      hallName,
      time: session.startTime,
      price: Number(session.basePrice ?? 0),
      occupancy: { booked, total: capacity, percentage },
      status:
        percentage >= 100
          ? "Sold Out"
          : percentage > 80
            ? "Filling"
            : "Available",
    };
  });

  const peakSession = [...occupancyRows].sort(
    (left, right) =>
      right.occupancy.percentage - left.occupancy.percentage,
  )[0];
  const upcoming =
    [...occupancyRows].sort(
      (left, right) => toClockMinutes(left.time) - toClockMinutes(right.time),
    )[0] || null;

  const availableDates = (week?.days || []).map((entry) => ({
    date: entry.date,
    label: entry.date,
  }));
  if (availableDates.length === 0) {
    availableDates.push({ date, label: date });
  }

  return {
    date,
    availableDates,
    hallFilters: halls.map((hall) => {
      const hallName = hall.hallName || `Hall ${hall.hallId}`;
      return {
        id: String(hall.hallId),
        hallKey: hallName,
        label: hall.tag ? `${hallName} — ${hall.tag}` : hallName,
        totalSeats: Number(hall.capacity ?? 0),
      };
    }),
    systemStatus: {
      online: true,
      node: "CINELUX-API",
      activeHalls: halls.length,
      mode: "Live Operations Active",
      date,
    },
    kpis: {
      totalBookings: {
        value: bookedSeats,
        deltaPercent: 0,
        subtext: `${bookedSeats} tickets issued`,
      },
      confirmedSales: {
        value: round(gross, 2),
        currency: "USD",
        deltaAmount: 0,
        subtext: `$${averageYield.toFixed(2)} avg yield`,
      },
      occupancyRate: {
        ratePercent: occupancyRate,
        capacity: totalCapacity,
        peakTime: peakSession?.time || "—",
      },
    },
    turnoverAlert: upcoming
      ? {
          movieId: upcoming.movieId,
          movieTitle: upcoming.movieTitle,
          hall: upcoming.hall,
          status: "Live schedule data",
          subtext:
            "Gate validation telemetry is not exposed by the documented API.",
          countdownText: `Starts ${upcoming.time}`,
          turnstileFlow: {
            gateHealthPercent: 100,
            totalEntries: 0,
            flowDistribution: [0, 0, 0, 0],
            buckets: [
              { label: "-60m", entries: 0 },
              { label: "-45m", entries: 0 },
              { label: "-30m", entries: 0 },
              { label: "-15m", entries: 0 },
            ],
          },
        }
      : null,
    showtimesOccupancy: occupancyRows,
  };
}

export async function getDashboardMetrics(params = {}) {
  const date = params.date || toDateKey();
  const [day, week] = await Promise.all([
    getAdminShowtimes({ date }),
    getAdminShowtimeWeek({ date }).catch(() => null),
  ]);
  return buildLiveDashboardMetrics(day, week);
}
