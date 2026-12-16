
import hallsData from "../../data/halls.json";
import { hallCapacity } from "../../utils/hallLayout";
import { addDaysToKey, parseClockMinutes, round } from "./utils";
import {
  buildDayResponse,
  formatDayLabel,
  hallLabel,
  hydrateBooking,
  runtimeBookings,
  scheduleDates,
} from "./runtime";

function buildDashboardMetrics(targetDate) {
  const day = buildDayResponse(targetDate);
  const sessions = day.halls.flatMap((hall) =>
    hall.sessions.map((session) => ({ ...session, hall })),
  );
  const dateBookings = runtimeBookings
    .map(hydrateBooking)
    .filter((booking) => booking.date === targetDate);
  const paidBookings = dateBookings.filter((booking) => {
    const status = String(booking.status || "").toUpperCase();
    return status === "CONFIRMED" || status === "CHECKED_IN";
  });
  const checkedInBookings = dateBookings.filter((booking) => {
    const status = String(booking.status || "").toUpperCase();
    return status === "CHECKED_IN" || booking.gateValidation?.validated;
  });

  const bookedSeats = sessions.reduce(
    (sum, session) => sum + session.bookedSeats,
    0,
  );
  const totalSeats = sessions.reduce(
    (sum, session) => sum + session.capacity,
    0,
  );
  const gross = sessions.reduce(
    (sum, session) => sum + session.grossRevenue,
    0,
  );

  const previousDay = buildDayResponse(addDaysToKey(targetDate, -1));
  const previousSessions = previousDay.halls.flatMap((hall) => hall.sessions);
  const previousBooked = previousSessions.reduce(
    (sum, session) => sum + session.bookedSeats,
    0,
  );
  const previousGross = previousSessions.reduce(
    (sum, session) => sum + session.grossRevenue,
    0,
  );

  const deltaPercent =
    previousBooked > 0
      ? round(((bookedSeats - previousBooked) / previousBooked) * 100, 1)
      : 0;
  const peakSession = [...sessions].sort(
    (left, right) => right.occupancyPercent - left.occupancyPercent,
  )[0];
  const averageYield = bookedSeats > 0 ? round(gross / bookedSeats, 2) : 0;
  const gateHealthPercent =
    paidBookings.length > 0
      ? round((checkedInBookings.length / paidBookings.length) * 100, 1)
      : 100;

  return {
    date: targetDate,
    availableDates: scheduleDates().map((date) => ({
      date,
      label: formatDayLabel(date),
    })),
    hallFilters: hallsData.map((hall) => ({
      id: hall.id,
      hallKey: hallLabel(hall),
      label: `${hallLabel(hall)} — ${hall.name}`,
      totalSeats: hallCapacity(hall),
    })),
    systemStatus: {
      online: true,
      node: "HALL-OPERATIONS-PRIME",
      activeHalls: hallsData.filter(
        (hall) => String(hall.status || "").toLowerCase() === "active",
      ).length,
      mode: "Live Operations Active",
      date: targetDate,
    },
    kpis: {
      totalBookings: {
        value: bookedSeats,
        deltaPercent,
        subtext: `${bookedSeats} tickets issued`,
      },
      confirmedSales: {
        value: round(gross, 2),
        currency: "USD",
        deltaAmount:
          previousSessions.length > 0 ? round(gross - previousGross, 2) : 0,
        subtext: `$${averageYield.toFixed(2)} avg yield`,
      },
      occupancyRate: {
        ratePercent:
          totalSeats > 0 ? Math.round((bookedSeats / totalSeats) * 100) : 0,
        capacity: totalSeats,
        peakTime: peakSession?.startTime || "—",
      },
    },
    turnoverAlert: buildTurnoverAlert(
      sessions,
      checkedInBookings,
      gateHealthPercent,
    ),
    showtimesOccupancy: sessions.map((session) => ({
      id: session.id,
      movieId: session.movieId,
      movieTitle: session.movieTitle,
      format: session.tag,
      posterUrl: session.moviePosterUrl,
      hallId: session.hallId,
      hall: session.hallName,
      hallName: session.hall?.name || "",
      time: session.startTime,
      price: session.basePrice,
      occupancy: {
        booked: session.bookedSeats,
        total: session.capacity,
        percentage: session.occupancyPercent,
      },
      status: session.status,
    })),
  };
}

function buildTurnoverAlert(sessions, checkedInBookings, gateHealthPercent) {
  if (sessions.length === 0) return null;
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const upcoming = sessions
    .filter((session) => parseClockMinutes(session.startTime) >= nowMinutes)
    .sort(
      (left, right) =>
        parseClockMinutes(left.startTime) - parseClockMinutes(right.startTime),
    );
  const alertSession =
    upcoming[0] ||
    [...sessions].sort(
      (left, right) =>
        parseClockMinutes(right.startTime) - parseClockMinutes(left.startTime),
    )[0];

  const startMinutes = parseClockMinutes(alertSession.startTime);
  const minutesToStart = startMinutes - nowMinutes;
  const countdownText =
    minutesToStart > 0
      ? `${minutesToStart}m to Reel`
      : minutesToStart === 0
        ? "Reel starting now"
        : "Screening in progress";

  const buckets = [
    { label: "-60m", entries: 0 },
    { label: "-45m", entries: 0 },
    { label: "-30m", entries: 0 },
    { label: "-15m", entries: 0 },
  ];
  let totalEntries = 0;

  for (const booking of checkedInBookings) {
    if (booking.showtimeId !== alertSession.id) continue;
    const seats = (booking.seats || []).length;
    if (seats === 0) continue;
    totalEntries += seats;
    const gateTime = String(booking.gateValidation?.timestamp || "");
    if (!gateTime) {
      buckets[3].entries += seats;
      continue;
    }
    const diff = startMinutes - parseClockMinutes(gateTime);
    if (diff <= 15) buckets[3].entries += seats;
    else if (diff <= 30) buckets[2].entries += seats;
    else if (diff <= 45) buckets[1].entries += seats;
    else buckets[0].entries += seats;
  }

  return {
    movieId: alertSession.movieId,
    movieTitle: alertSession.movieTitle,
    hall: alertSession.hallName,
    status: "Turnover clean completed",
    subtext:
      totalEntries > 0
        ? `${totalEntries} gate validation${totalEntries === 1 ? "" : "s"} logged`
        : "Awaiting gate validations",
    countdownText,
    turnstileFlow: {
      gateHealthPercent,
      totalEntries,
      flowDistribution: buckets.map((bucket) => bucket.entries),
      buckets,
    },
  };
}

export { buildDashboardMetrics };
