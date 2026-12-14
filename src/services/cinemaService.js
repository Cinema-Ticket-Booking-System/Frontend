import apiClient from "./apiClient";
import { clearSession } from "./authStorage";
import usersData from "../data/users.json";
import moviesData from "../data/movies.json";
import bookingsData from "../data/bookings.json";
import hallsData from "../data/halls.json";
import showtimesData from "../data/showtimes.json";
import { buildSeats, computeHallTotals, hallCapacity } from "../utils/hallLayout";
import { calculateOrderTotals } from "../utils/pricingCalculator";
import { assetUrl } from "../utils/assets";

const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false";

/** Exposed so the auth bootstrap can skip `/users/me` while mocks are active. */
export const isMockApi = USE_MOCK_API;

// Backend roles (ADMIN | STAFF | CUSTOMER) vs UI roles (admin | scanner | customer).
const ROLE_MAP = { ADMIN: "admin", STAFF: "scanner", CUSTOMER: "customer" };

const delay = (result, ms = 150) =>
  new Promise((resolve) => setTimeout(() => resolve(result), ms));

const HOLD_DURATION_SECONDS = 300;
const DEFAULT_TIMELINE_WINDOW = { startHour: 10, endHour: 24, stepMinutes: 30 };

// ---------------------------------------------------------------------------
// Date helpers — the mock box office treats the first published day as "today".
// ---------------------------------------------------------------------------

function addDaysToKey(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDayLabel(dateKey) {
  if (!dateKey) return "";
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  const monthDay = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  if (dateKey === publishedDate) return `Today, ${monthDay}`;
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  return `${weekday}, ${monthDay}`;
}

function parseClockMinutes(value) {
  const [hours, minutes] = String(value || "00:00").split(":").map(Number);
  return (
    (Number.isFinite(hours) ? hours : 0) * 60 +
    (Number.isFinite(minutes) ? minutes : 0)
  );
}

function round(value, decimals = 0) {
  const factor = 10 ** decimals;
  return Math.round(Number(value || 0) * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hashString(value) {
  let hash = 2166136261;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// ---------------------------------------------------------------------------
// Canonical schedule — only facts live in JSON; labels/capacity/occupancy are
// derived here so every screen agrees.
// ---------------------------------------------------------------------------

const publishedDays = (() => {
  if (Array.isArray(showtimesData.days) && showtimesData.days.length > 0) {
    return showtimesData.days.map((day) => ({
      date: day.date,
      halls: (day.halls || []).map((hall) => ({
        hallId: hall.hallId,
        sessions: (hall.sessions || []).map((session) => ({ ...session })),
      })),
    }));
  }
  return [
    {
      date: showtimesData.date,
      halls: (showtimesData.halls || []).map((hall) => ({
        hallId: hall.hallId,
        sessions: (hall.sessions || []).map((session) => ({ ...session })),
      })),
    },
  ];
})();

const publishedDate = publishedDays[0]?.date || showtimesData.date;
const timelineWindow = showtimesData.timelineWindow || {
  ...DEFAULT_TIMELINE_WINDOW,
};

const runtimeSessionRegistry = new Map();
const sessionOverridesById = new Map();
const runtimeSeatInventory = {};

function findHall(hallId) {
  return hallsData.find((hall) => hall.id === hallId) || null;
}

function hallLabel(hall) {
  if (!hall) return "Hall";
  const match = String(hall.code || "").match(/\d+/);
  return match ? `Hall ${Number(match[0])}` : hall.name;
}

function findMovie(movieId) {
  return moviesData.find((movie) => movie.id === movieId) || null;
}

function baseSessionRecords() {
  const list = [];
  for (const day of publishedDays) {
    for (const hall of day.halls || []) {
      for (const session of hall.sessions || []) {
        list.push({ ...session, date: day.date, hallId: hall.hallId });
      }
    }
  }
  for (const session of runtimeSessionRegistry.values()) {
    list.push({ ...session });
  }
  return list;
}

let sessionRecordsCache = null;

function invalidateSessionCache() {
  sessionRecordsCache = null;
}

function getSessionRecords() {
  if (sessionRecordsCache) return sessionRecordsCache;
  sessionRecordsCache = baseSessionRecords().map((session) => {
    const override = sessionOverridesById.get(session.id);
    return override ? { ...session, ...override } : session;
  });
  return sessionRecordsCache;
}

function findSession(sessionId) {
  if (!sessionId) return null;
  return getSessionRecords().find((session) => session.id === sessionId) || null;
}

function sessionIdSet() {
  return new Set(getSessionRecords().map((session) => session.id));
}

// ---------------------------------------------------------------------------
// Deterministic seat inventory — occupancy is a property of the seat map, not
// a duplicated number in the schedule.
// ---------------------------------------------------------------------------

function targetOccupancyPercent(session) {
  if (!session || session.noSales) return 0;
  const startMinutes = parseClockMinutes(session.startTime);
  const base =
    startMinutes < 12 * 60
      ? 52
      : startMinutes < 16 * 60
        ? 70
        : startMinutes < 20 * 60
          ? 90
          : 76;
  const jitter = (hashString(session.id) % 17) - 8;
  let percent = clamp(base + jitter, 20, 100);
  if (startMinutes >= 17 * 60 && hashString(`${session.id}:late`) % 4 === 0) {
    percent = 100;
  }
  return percent;
}

function seatIdsForHall(hall) {
  const rows = hall?.matrix?.rows || [];
  const columns = Number(hall?.matrix?.columns || 0);
  const ids = [];
  for (const row of rows) {
    for (let col = 1; col <= columns; col += 1) ids.push(`${row}${col}`);
  }
  return ids;
}

function createSeededInventory(session) {
  const hall = findHall(session.hallId);
  const capacity = hallCapacity(hall);
  const pool = seatIdsForHall(hall);
  if (pool.length === 0 || capacity === 0) {
    return {
      showtimeId: session.id,
      hallId: session.hallId,
      soldSeats: [],
      heldSeats: [],
      blockedSeats: [],
    };
  }

  let seed = hashString(session.id);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const swapIndex = seed % (index + 1);
    [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
  }
  const soldCount = Math.round((capacity * targetOccupancyPercent(session)) / 100);

  return {
    showtimeId: session.id,
    hallId: session.hallId,
    soldSeats: pool.slice(0, clamp(soldCount, 0, capacity)),
    heldSeats: [],
    blockedSeats: [],
  };
}

function ensureInventory(session) {
  if (!session?.id) return null;
  if (runtimeSeatInventory[session.id]) {
    return runtimeSeatInventory[session.id];
  }
  runtimeSeatInventory[session.id] = createSeededInventory(session);
  return runtimeSeatInventory[session.id];
}

function sessionOccupancy(session) {
  if (!session?.id) {
    return { booked: 0, total: 0, percentage: 0, availableSeats: 0 };
  }
  const hall = findHall(session.hallId);
  const total = hallCapacity(hall);
  const inventory = ensureInventory(session);
  const uniqueSeats = new Set([
    ...(inventory?.soldSeats || []),
    ...(inventory?.heldSeats || []),
    ...(inventory?.blockedSeats || []),
  ]);
  const booked = uniqueSeats.size;
  const percentage =
    total > 0 ? clamp(Math.round((booked / total) * 100), 0, 100) : 0;
  return {
    booked,
    total,
    percentage,
    availableSeats: Math.max(0, total - booked),
  };
}

function deriveSessionStatus(session, percentage) {
  if (session?.statusOverride) return session.statusOverride;
  if (session?.noSales) return "Scheduled";
  if (percentage >= 100) return "Sold Out";
  if (percentage >= 85) return "Filling";
  return "Available";
}

function decorateSession(session) {
  const hall = findHall(session.hallId);
  const movie = findMovie(session.movieId);
  const occupancy = sessionOccupancy(session);
  const basePrice = Number(session.basePrice) || 0;
  return {
    id: session.id,
    date: session.date,
    movieId: session.movieId,
    movieTitle: movie?.title || "Untitled Feature",
    moviePosterUrl: assetUrl(movie?.posterUrl || ""),
    hallId: session.hallId,
    hallName: hallLabel(hall),
    tag: hall?.tag || "Standard",
    capacity: occupancy.total,
    startTime: session.startTime,
    endTime: session.endTime,
    basePrice,
    occupancyPercent: occupancy.percentage,
    bookedSeats: occupancy.booked,
    availableSeats: occupancy.availableSeats,
    status: deriveSessionStatus(session, occupancy.percentage),
    grossRevenue: round(occupancy.booked * basePrice),
    cleaningBufferMinutes: session.cleaningBufferMinutes,
    vipPodReserve: session.vipPodReserve,
  };
}

function buildDayKpis(halls) {
  const sessions = halls.flatMap((hall) => hall.sessions || []);
  const active = sessions.filter(
    (session) => String(session.status || "").toLowerCase() !== "cancelled",
  );
  const totalSeats = active.reduce((sum, session) => sum + session.capacity, 0);
  const bookedSeats = active.reduce(
    (sum, session) => sum + session.bookedSeats,
    0,
  );
  return {
    scheduledShows: active.length,
    collisionStatus: "No Collisions",
    occupancyPercent:
      totalSeats > 0 ? Math.round((bookedSeats / totalSeats) * 100) : 0,
    dayGross: round(
      active.reduce((sum, session) => sum + session.grossRevenue, 0),
    ),
    sanitizationPercent: 100,
  };
}

function buildDayResponse(dateKey) {
  const targetDate = dateKey || publishedDate;
  const records = getSessionRecords().filter(
    (session) => session.date === targetDate,
  );
  const halls = hallsData.map((hall) => {
    const sessions = records
      .filter((session) => session.hallId === hall.id)
      .sort((left, right) => left.startTime.localeCompare(right.startTime))
      .map(decorateSession);
    return {
      hallId: hall.id,
      hallName: hallLabel(hall),
      tag: hall.tag || "Standard",
      capacity: hallCapacity(hall),
      sessions,
    };
  });
  return {
    date: targetDate,
    timelineWindow: { ...timelineWindow },
    kpis: buildDayKpis(halls),
    halls,
  };
}

function scheduleDates() {
  const dates = new Set(publishedDays.map((day) => day.date));
  for (const session of getSessionRecords()) {
    if (session.date) dates.add(session.date);
  }
  return Array.from(dates).sort();
}

function findShowtimeRecord(showtimeId) {
  const session = findSession(showtimeId);
  if (!session) return null;
  const hall = findHall(session.hallId);
  const movie = findMovie(session.movieId);
  const decorated = decorateSession(session);
  return {
    ...decorated,
    format: hall?.tag || "Standard",
    hallLabel: hallLabel(hall),
    hallName: hall?.name || hallLabel(hall),
    price: Number(session.basePrice) || 0,
    movieTitle: movie?.title || decorated.movieTitle,
  };
}

// ---------------------------------------------------------------------------
// Pricing tiers + seat maps
// ---------------------------------------------------------------------------

function buildPricingTiers(hall, basePrice) {
  const hallTiers = hall?.pricingTiers || {};
  const hasStandard = Boolean(hallTiers.STANDARD);
  const hasVip = Boolean(hallTiers.VIP_RECLINER);
  const price = Number(basePrice) || 0;
  const tiers = {};

  if (!hasStandard && hasVip) {
    tiers.VIP_RECLINER = {
      label: hallTiers.VIP_RECLINER.label || "VIP Recliner",
      price,
    };
  } else if (hasStandard && hasVip) {
    tiers.STANDARD = {
      label: hallTiers.STANDARD.label || "Standard",
      price: Number(Math.max(0, price - 1.5).toFixed(2)),
    };
    tiers.SWEET_SPOT = {
      label: hallTiers.SWEET_SPOT?.label || "Sweet Spot",
      price,
    };
    tiers.VIP_RECLINER = {
      label: hallTiers.VIP_RECLINER.label || "VIP Recliner",
      price: Number(
        Math.max(hallTiers.VIP_RECLINER.price || price + 2, price + 2).toFixed(
          2,
        ),
      ),
    };
  } else {
    tiers.STANDARD = {
      label: hallTiers.STANDARD?.label || "Standard",
      price,
    };
  }

  if (hallTiers.ADA_ACCESSIBLE) {
    tiers.ADA_ACCESSIBLE = {
      label: hallTiers.ADA_ACCESSIBLE.label || "ADA Accessible",
      price: tiers.STANDARD?.price ?? price,
    };
  }

  return tiers;
}

function buildSeatMapForShowtime(showtimeId) {
  const record = findShowtimeRecord(showtimeId);
  if (!record) return null;
  const hall = findHall(record.hallId) || hallsData[0];
  const inventory = ensureInventory(findSession(showtimeId));
  const pricingTiers = buildPricingTiers(hall, record.price);
  const layoutOverrides = Object.fromEntries(
    (hall.seats || [])
      .filter((seat) => seat?.id)
      .map((seat) => [
        seat.id,
        { tier: seat.tier, status: seat.status || "AVAILABLE" },
      ]),
  );
  const baseSeats = buildSeats({
    matrix: hall.matrix,
    tiers: pricingTiers,
    overrides: layoutOverrides,
  });
  const soldSet = new Set(inventory?.soldSeats || []);
  const heldSet = new Set(inventory?.heldSeats || []);
  const blockedSet = new Set(inventory?.blockedSeats || []);

  const seats = baseSeats.map((seat) => {
    let status = seat.status === "BLOCKED" ? "BLOCKED" : "AVAILABLE";
    if (blockedSet.has(seat.id)) status = "BLOCKED";
    else if (soldSet.has(seat.id)) status = "SOLD";
    else if (heldSet.has(seat.id)) status = "HELD";
    return { ...seat, status };
  });

  const total = seats.length;
  const bookedCount = seats.filter(
    (seat) => seat.status === "SOLD" || seat.status === "HELD",
  ).length;
  const percentage = total > 0 ? Math.round((bookedCount / total) * 100) : 0;
  const statusTag = percentage >= 100 ? "Sold Out" : `${percentage}% Booked`;
  const dateLabel = formatDayLabel(record.date);

  return {
    showtimeId,
    movieId: record.movieId,
    movieTitle: record.movieTitle,
    hallId: record.hallId,
    hallName: `${record.hallLabel} — ${record.hallName}`,
    showtimeLabel: `${record.movieTitle} (${record.format}) • ${dateLabel} • ${record.startTime} • ${bookedCount}/${total} seats (${statusTag})`,
    curvedScreenLabel: hall.curvedScreenLabel,
    holdDurationSeconds: HOLD_DURATION_SECONDS,
    matrix: hall.matrix,
    pricingTiers,
    seats,
  };
}

// ---------------------------------------------------------------------------
// Bookings — persisted order facts are hydrated with screening metadata and
// shared pricing so the ledger, tickets and checkout never disagree.
// ---------------------------------------------------------------------------

const REGISTERED_USERS_STORAGE_KEY = "cinelux_registered_users";
const USER_ORDERS_STORAGE_KEY = "cinelux_user_orders";

function readRegisteredUsers() {
  try {
    const raw = window.localStorage.getItem(REGISTERED_USERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((user) => user?.email) : [];
  } catch {
    return [];
  }
}

function persistRegisteredUsers() {
  try {
    window.localStorage.setItem(
      REGISTERED_USERS_STORAGE_KEY,
      JSON.stringify(registeredMockUsers),
    );
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
}

const registeredMockUsers = readRegisteredUsers();

function readPersistedUserOrders() {
  try {
    const raw = window.localStorage.getItem(USER_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((order) => order?.orderId) : [];
  } catch {
    return [];
  }
}

function persistUserOrders() {
  try {
    window.localStorage.setItem(
      USER_ORDERS_STORAGE_KEY,
      JSON.stringify(sessionOrders.filter((order) => order.accountId)),
    );
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
}

const knownShowtimeIds = sessionIdSet();
const sessionOrders = readPersistedUserOrders()
  .filter((order) => knownShowtimeIds.has(order.showtimeId))
  .map((order) => ({ ...order }));

const runtimeBookings = bookingsData.map((booking) => ({ ...booking }));
for (const stored of sessionOrders) {
  if (!runtimeBookings.some((booking) => booking.orderId === stored.orderId)) {
    runtimeBookings.push(stored);
  }
}

function applyBookingToInventory(booking) {
  const inventory = runtimeSeatInventory[booking.showtimeId];
  if (!inventory || !Array.isArray(booking.seats)) return;
  const status = String(booking.status || "").toUpperCase();
  const seatSet = new Set(booking.seats);
  const refundedSet = new Set(resolveRefundedSeats(booking));
  const activeSeats = booking.seats.filter((id) => !refundedSet.has(id));

  inventory.heldSeats = inventory.heldSeats.filter((id) => !seatSet.has(id));
  // Refunded / cancelled seats always go back on sale.
  if (refundedSet.size > 0) {
    inventory.soldSeats = inventory.soldSeats.filter(
      (id) => !refundedSet.has(id),
    );
  }

  if (status === "CONFIRMED" || status === "CHECKED_IN") {
    for (const seatId of activeSeats) {
      if (!inventory.soldSeats.includes(seatId)) {
        inventory.soldSeats.push(seatId);
      }
    }
  } else if (status === "HELD") {
    inventory.soldSeats = inventory.soldSeats.filter((id) => !seatSet.has(id));
    for (const seatId of activeSeats) {
      if (!inventory.heldSeats.includes(seatId)) {
        inventory.heldSeats.push(seatId);
      }
    }
  } else if (status === "REFUNDED" || status === "CANCELLED") {
    inventory.soldSeats = inventory.soldSeats.filter((id) => !seatSet.has(id));
  }
}

function initializeSeatInventory() {
  for (const session of getSessionRecords()) {
    ensureInventory(session);
  }
  for (const booking of runtimeBookings) {
    applyBookingToInventory(booking);
  }
}

initializeSeatInventory();

function rememberOrderUpdate(updated) {
  const sessionIndex = sessionOrders.findIndex(
    (order) => order.orderId === updated.orderId,
  );
  if (sessionIndex !== -1) sessionOrders[sessionIndex] = updated;
  persistUserOrders();
  return updated;
}

/**
 * Per-seat gate admissions. Legacy orders that only carry the booking-level
 * `validated` flag are treated as fully admitted.
 */
function resolveAdmittedSeats(booking) {
  const seats = Array.isArray(booking?.seats) ? booking.seats : [];
  const gate = booking?.gateValidation || {};
  const recorded = Array.isArray(gate.checkedInSeats)
    ? gate.checkedInSeats
    : [];
  if (recorded.length > 0) {
    return recorded.filter((seat) => seats.includes(seat));
  }
  const status = String(booking?.status || "").toUpperCase();
  if (gate.validated || status === "CHECKED_IN") return [...seats];
  return [];
}

/**
 * Per-seat refunds. Legacy orders that only flipped the booking-level status to
 * REFUNDED are treated as every seat refunded.
 */
function resolveRefundedSeats(booking) {
  const seats = Array.isArray(booking?.seats) ? booking.seats : [];
  const recorded = Array.isArray(booking?.refundedSeats)
    ? booking.refundedSeats
    : [];
  if (recorded.length > 0) {
    return recorded.filter((seat) => seats.includes(seat));
  }
  const status = String(booking?.status || "").toUpperCase();
  if (status === "REFUNDED" || status === "CANCELLED") return [...seats];
  return [];
}

function hydrateBooking(booking) {
  const record = findShowtimeRecord(booking.showtimeId);
  if (!record) {
    return {
      ...booking,
      date: booking.date || "",
      hall: booking.hall || "",
      showtime: booking.showtime || "",
      movieTitle: booking.movieTitle || "Session unavailable",
      format: booking.format || "",
      seatDetails: Array.isArray(booking.seatDetails) ? booking.seatDetails : [],
      pricingBreakdown:
        booking.pricingBreakdown ||
        calculateOrderTotals(
          (booking.seats || []).map((id) => ({ id, price: 0 })),
        ),
    };
  }

  const hall = findHall(record.hallId) || hallsData[0];
  const pricingTiers = buildPricingTiers(hall, record.price);
  const baseSeats = buildSeats({ matrix: hall.matrix, tiers: pricingTiers });
  const seatLookup = new Map(baseSeats.map((seat) => [seat.id, seat]));
  const seatDetails = (booking.seats || []).map(
    (seatId) =>
      seatLookup.get(seatId) || {
        id: seatId,
        row: String(seatId).replace(/\d+/g, ""),
        col: Number(String(seatId).replace(/\D+/g, "")) || 0,
        tier: "STANDARD",
        price: record.price,
        status: "SOLD",
        accessible: false,
      },
  );

  const movie = findMovie(record.movieId);
  const audioFormat =
    (hall.features || []).find((feature) =>
      /dolby|atmos|surround/i.test(feature),
    ) || "Digital Surround";
  return {
    ...booking,
    movieId: record.movieId,
    movieTitle: record.movieTitle,
    posterUrl: assetUrl(movie?.posterUrl || ""),
    rating: movie?.rating || "",
    durationMinutes: movie?.durationMinutes ?? null,
    format: record.format,
    audioFormat,
    hallId: record.hallId,
    hall: record.hallLabel,
    hallName: record.hallName,
    date: record.date,
    showtime: record.startTime,
    endTime: record.endTime,
    seatDetails,
    pricingBreakdown: calculateOrderTotals(seatDetails),
  };
}

function sanitizeUser(user) {
  const safeUser = { ...user };
  delete safeUser.password;
  delete safeUser.refreshToken;
  return safeUser;
}

function normalizeRole(role) {
  const key = String(role || "").toUpperCase();
  return ROLE_MAP[key] || String(role || "").toLowerCase() || "customer";
}

function mapAuthUser(user = {}) {
  return {
    ...user,
    id: user.id === undefined || user.id === null ? user.id : String(user.id),
    role: normalizeRole(user.role),
  };
}

/** Backend `AuthResponse`/mock session -> the `{ user, token, refreshToken }` shape the app persists. */
function toAuthResult(data = {}) {
  return {
    token: data.accessToken || data.token || null,
    refreshToken: data.refreshToken || null,
    user: mapAuthUser(data.user || {}),
  };
}

function extractApiMessage(error, fallback) {
  return error?.message || fallback;
}

async function loginWithBackend({ email, password }) {
  const { data } = await apiClient.post("/auth/login", { email, password });
  return toAuthResult(data);
}

function enrichMovie(movie) {
  const sessions = getSessionRecords()
    .filter((session) => session.movieId === movie.id)
    .map(decorateSession);
  const halls = new Set(sessions.map((session) => session.hallId));
  const hallNames = Array.from(halls)
    .map((hallId) => hallLabel(findHall(hallId)))
    .sort();
  const avgOccupancyRate =
    sessions.length > 0
      ? round(
          sessions.reduce(
            (sum, session) => sum + session.occupancyPercent,
            0,
          ) / sessions.length,
          1,
        )
      : 0;
  const grossVelocity = round(
    sessions.reduce((sum, session) => sum + session.grossRevenue, 0),
  );

  return {
    ...movie,
    posterUrl: assetUrl(movie.posterUrl),
    hallCount: halls.size,
    hallNames,
    screeningsPerWeek: sessions.length,
    avgOccupancyRate,
    grossVelocity,
    nextScreening:
      [...sessions].sort((left, right) =>
        `${left.date} ${left.startTime}`.localeCompare(
          `${right.date} ${right.startTime}`,
        ),
      )[0] || null,
  };
}

function enrichHall(hall) {
  const totals = computeHallTotals(hall);
  const sessions = getSessionRecords()
    .filter((session) => session.hallId === hall.id)
    .map(decorateSession);
  const totalBooked = sessions.reduce(
    (sum, session) => sum + session.bookedSeats,
    0,
  );
  const totalCapacity = sessions.reduce(
    (sum, session) => sum + session.capacity,
    0,
  );

  return {
    ...hall,
    totalSeats: totals.total,
    bookableSeats: totals.bookable,
    calculatedMaxGross: totals.maxGross,
    utilization:
      totalCapacity > 0 ? round((totalBooked / totalCapacity) * 100, 1) : 0,
  };
}

function normalizeMoviePayload(payload = {}) {
  const title = String(payload.title || "").trim();
  return {
    ...payload,
    title,
    slug:
      payload.slug ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, ""),
    posterUrl: payload.posterUrl || "/posters/dune-part-two.jpg",
    durationMinutes:
      payload.durationMinutes === undefined || payload.durationMinutes === null
        ? null
        : Number(payload.durationMinutes),
    cast: Array.isArray(payload.cast) ? payload.cast : [],
    genres: Array.isArray(payload.genres) ? payload.genres : [],
    formats: Array.isArray(payload.formats) ? payload.formats : [],
    releaseDate: payload.releaseDate || publishedDate,
    distributor: payload.distributor || "CineLux Direct",
    revenueSplitPercent:
      payload.revenueSplitPercent === undefined
        ? null
        : payload.revenueSplitPercent,
    dcpStatus: payload.dcpStatus || "Awaiting DCP",
    runWeeks: Number(payload.runWeeks) || 0,
    status: payload.status || "COMING_SOON",
    synopsis: payload.synopsis || `${title} — synopsis coming soon.`,
  };
}

// ---------------------------------------------------------------------------
// Dashboard — derived from the same schedule + inventory + bookings.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Password recovery — mock reset tokens mirror the 15-minute email link so the
// flow stays testable with `VITE_USE_MOCK_API`.
// ---------------------------------------------------------------------------

const PASSWORD_RESETS_STORAGE_KEY = "cinelux_password_resets";
const PASSWORD_RESET_TTL_SECONDS = 900;

function readPasswordResets() {
  try {
    const raw = window.localStorage.getItem(PASSWORD_RESETS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((entry) => entry?.token && entry?.email)
      : [];
  } catch {
    return [];
  }
}

function persistPasswordResets(resets) {
  try {
    window.localStorage.setItem(
      PASSWORD_RESETS_STORAGE_KEY,
      JSON.stringify(resets),
    );
  } catch {
    // Ignore storage access errors (private mode / quota)
  }
}

function createMockResetToken() {
  const bytes = new Uint8Array(24);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function toPasswordResetResult(data, fallbackMessage) {
  return {
    message: data?.message || fallbackMessage,
    expiresInSeconds:
      data?.expiresInSeconds ??
      data?.expiresIn ??
      PASSWORD_RESET_TTL_SECONDS,
  };
}

// ---------------------------------------------------------------------------
// Public service
// ---------------------------------------------------------------------------

export const cinemaService = {
  // --- Users & Auth ---
  async getUsers() {
    if (USE_MOCK_API) {
      return delay([...usersData, ...registeredMockUsers]);
    }
    const { data } = await apiClient.get("/users");
    return data;
  },

  async login(credentials = {}) {
    if (USE_MOCK_API) {
      const { email, password } = credentials;
      const allUsers = [...usersData, ...registeredMockUsers];
      const matched = allUsers.find(
        (user) =>
          user.email.toLowerCase() ===
            String(email || "")
              .trim()
              .toLowerCase() && (!password || user.password === password),
      );
      if (!matched) {
        return Promise.reject(new Error("Invalid email or password"));
      }
      return delay({
        user: sanitizeUser(matched),
        token: matched.token,
        refreshToken: `mock-refresh-${matched.id}`,
      });
    }
    try {
      const { data } = await apiClient.post("/auth/login", {
        email: String(credentials.email || "").trim(),
        password: credentials.password,
      });
      return toAuthResult(data);
    } catch (error) {
      throw new Error(extractApiMessage(error, "Invalid email or password"), {
        cause: error,
      });
    }
  },

  async logout() {
    if (!USE_MOCK_API) {
      try {
        await apiClient.post("/auth/logout");
      } catch {
        // Sign-out stays local even when the API is unreachable.
      }
    }
    clearSession();
  },

  async fetchMe() {
    if (USE_MOCK_API) return null;
    const { data } = await apiClient.get("/users/me");
    return mapAuthUser(data);
  },

  async register(payload = {}) {
    if (USE_MOCK_API) {
      const name = String(payload.name || "").trim();
      const email = String(payload.email || "")
        .trim()
        .toLowerCase();
      const password = String(payload.password || "");

      if (!name || !email || !password) {
        return Promise.reject(
          new Error("Full name, email, and password are required."),
        );
      }

      const allUsers = [...usersData, ...registeredMockUsers];
      if (allUsers.some((user) => user.email.toLowerCase() === email)) {
        return Promise.reject(
          new Error("An account with this email already exists."),
        );
      }

      const newUser = {
        id: `usr_customer_${Date.now()}`,
        name,
        email,
        password,
        role: "customer",
        phone: payload.phone || "",
        cinePassBalance: 25.0,
        token: `mock-jwt-customer-${Date.now()}`,
      };
      registeredMockUsers.push(newUser);
      persistRegisteredUsers();
      return delay({
        user: sanitizeUser(newUser),
        token: newUser.token,
        refreshToken: `mock-refresh-${newUser.id}`,
      });
    }
    const trimmedEmail = String(payload.email || "")
      .trim()
      .toLowerCase();

    try {
      // `/auth/register` only returns the created user (no token), so sign in
      // straight after to keep the register tab a one-step flow.
      await apiClient.post("/auth/register", {
        name: String(payload.name || "").trim(),
        email: trimmedEmail,
        password: payload.password,
      });
      return await loginWithBackend({
        email: trimmedEmail,
        password: payload.password,
      });
    } catch (error) {
      throw new Error(
        extractApiMessage(
          error,
          "Unable to create your account. Please try again.",
        ),
        { cause: error },
      );
    }
  },

  async forgotPassword({ email } = {}) {
    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();

    if (!normalizedEmail) {
      throw new Error("Please enter your email address.");
    }

    if (USE_MOCK_API) {
      const account = [...usersData, ...registeredMockUsers].find(
        (user) => user.email.toLowerCase() === normalizedEmail,
      );

      let demoResetToken = null;
      if (account) {
        demoResetToken = createMockResetToken();
        const resets = readPasswordResets().filter(
          (entry) => entry.email !== normalizedEmail,
        );
        resets.push({
          token: demoResetToken,
          email: normalizedEmail,
          expiresAt: Date.now() + PASSWORD_RESET_TTL_SECONDS * 1000,
        });
        persistPasswordResets(resets);
      }

      return delay({
        message:
          "If an account exists for that email, a password reset link has been sent.",
        expiresInSeconds: PASSWORD_RESET_TTL_SECONDS,
        demoResetToken,
      });
    }

    try {
      const { data } = await apiClient.post("/auth/forgot-password", {
        email: normalizedEmail,
      });
      return toPasswordResetResult(
        data,
        "If an account exists for that email, a password reset link has been sent.",
      );
    } catch (error) {
      throw new Error(
        extractApiMessage(
          error,
          "We could not send the reset link. Please try again shortly.",
        ),
        { cause: error },
      );
    }
  },

  async resetPassword({ token, newPassword, confirmPassword } = {}) {
    const resetToken = String(token || "").trim();

    if (!resetToken) {
      throw new Error("This reset link is missing its token.");
    }
    if (newPassword !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    if (USE_MOCK_API) {
      const resets = readPasswordResets();
      const entry = resets.find((item) => item.token === resetToken);

      if (!entry) {
        throw new Error(
          "This reset link is invalid or has already been used. Request a new one.",
        );
      }
      if (entry.expiresAt < Date.now()) {
        persistPasswordResets(
          resets.filter((item) => item.token !== resetToken),
        );
        throw new Error(
          "This reset link has expired. Request a new one to continue.",
        );
      }

      const account = [...usersData, ...registeredMockUsers].find(
        (user) => user.email.toLowerCase() === entry.email,
      );
      if (!account) {
        throw new Error("No CineLux account matches this reset link.");
      }

      // Mock-only: the seeded passkey changes for this session so the reset is
      // observable, then reverts on reload to keep the demo roles usable.
      account.password = newPassword;
      if (registeredMockUsers.includes(account)) {
        persistRegisteredUsers();
      }
      persistPasswordResets(
        resets.filter((item) => item.token !== resetToken),
      );

      return delay({
        message:
          "Your password has been updated. Sign in with your new password.",
      });
    }

    try {
      const { data } = await apiClient.post("/auth/reset-password", {
        token: resetToken,
        newPassword,
        confirmPassword,
      });
      return toPasswordResetResult(
        data,
        "Your password has been updated. Sign in with your new password.",
      );
    } catch (error) {
      throw new Error(
        extractApiMessage(
          error,
          "We could not reset your password. Request a new link and try again.",
        ),
        { cause: error },
      );
    }
  },

  // --- Movies ---
  async getMovies(params = {}) {
    if (USE_MOCK_API) {
      const { status, search } = params;
      let list = moviesData.map(enrichMovie);
      if (status && status !== "ALL") {
        list = list.filter((movie) => movie.status === status);
      }
      if (search) {
        const query = search.toLowerCase();
        list = list.filter(
          (movie) =>
            movie.title.toLowerCase().includes(query) ||
            movie.genres.some((genre) => genre.toLowerCase().includes(query)),
        );
      }
      return delay(list);
    }
    const { data } = await apiClient.get("/movies", { params });
    return data;
  },

  async getMovieById(id) {
    if (USE_MOCK_API) {
      const movie = moviesData.find((entry) => entry.id === id);
      return delay(movie ? enrichMovie(movie) : null);
    }
    const { data } = await apiClient.get(`/movies/${id}`);
    return data;
  },

  async createMovie(payload = {}) {
    if (USE_MOCK_API) {
      const movie = normalizeMoviePayload({
        ...payload,
        id: payload.id || `mov_${Date.now()}`,
      });
      moviesData.unshift(movie);
      return delay(enrichMovie(movie));
    }
    const { data } = await apiClient.post("/admin/movies", payload);
    return data;
  },

  async updateMovie(id, payload = {}) {
    if (USE_MOCK_API) {
      const index = moviesData.findIndex((movie) => movie.id === id);
      if (index === -1) {
        return Promise.reject(new Error(`Movie ${id} not found.`));
      }
      moviesData[index] = normalizeMoviePayload({
        ...moviesData[index],
        ...payload,
        id,
      });
      return delay(enrichMovie(moviesData[index]));
    }
    const { data } = await apiClient.put(`/admin/movies/${id}`, payload);
    return data;
  },

  async deleteMovie(id) {
    if (USE_MOCK_API) {
      const index = moviesData.findIndex((movie) => movie.id === id);
      if (index === -1) {
        return Promise.reject(new Error(`Movie ${id} not found.`));
      }
      const [removed] = moviesData.splice(index, 1);
      return delay(removed);
    }
    const { data } = await apiClient.delete(`/admin/movies/${id}`);
    return data;
  },

  async importMovies(list = []) {
    if (USE_MOCK_API) {
      const imported = [];
      for (const payload of list) {
        const existing = moviesData.find(
          (movie) => movie.id === payload.id || movie.slug === payload.slug,
        );
        if (existing) {
          Object.assign(
            existing,
            normalizeMoviePayload({ ...existing, ...payload }),
          );
          imported.push(enrichMovie(existing));
        } else {
          const movie = normalizeMoviePayload(payload);
          moviesData.unshift(movie);
          imported.push(enrichMovie(movie));
        }
      }
      return delay(imported);
    }
    const { data } = await apiClient.post("/admin/movies/import", {
      movies: list,
    });
    return data;
  },

  // --- Admin Dashboard ---
  async getDashboardMetrics(params = {}) {
    if (USE_MOCK_API) {
      return delay(buildDashboardMetrics(params.date || publishedDate));
    }
    const { data } = await apiClient.get("/admin/dashboard/metrics", {
      params,
    });
    return data;
  },

  // --- Auditoriums & Halls ---
  async getHalls() {
    if (USE_MOCK_API) {
      return delay(hallsData.map(enrichHall));
    }
    const { data } = await apiClient.get("/auditoriums");
    return data;
  },

  async updateHallLayout(hallId, layoutPayload) {
    if (USE_MOCK_API) {
      const layout = { ...(layoutPayload || {}) };
      delete layout.totalSeats;
      delete layout.bookableSeats;
      delete layout.calculatedMaxGross;
      delete layout.utilization;
      const index = hallsData.findIndex((hall) => hall.id === hallId);
      const merged =
        index >= 0
          ? { ...hallsData[index], ...layout }
          : { id: hallId, ...layout };
      if (index >= 0) hallsData[index] = merged;
      else hallsData.push(merged);
      return delay(enrichHall(merged));
    }
    const { data } = await apiClient.put(
      `/admin/auditoriums/${hallId}/layout`,
      layoutPayload,
    );
    return data;
  },

  // --- Showtimes & Gantt Scheduler ---
  async getShowtimes(params = {}) {
    if (USE_MOCK_API) {
      return delay(buildDayResponse(params.date || publishedDate));
    }
    const { data } = await apiClient.get("/admin/showtimes", { params });
    return data;
  },

  async getShowtimeWeek(params = {}) {
    if (USE_MOCK_API) {
      const startDate = params.date || publishedDate;
      return delay({
        weekStart: startDate,
        timelineWindow: { ...timelineWindow },
        days: Array.from({ length: 7 }, (_, index) =>
          buildDayResponse(addDaysToKey(startDate, index)),
        ),
      });
    }
    const { data } = await apiClient.get("/admin/showtimes/week", { params });
    return data;
  },

  async createShowtime(payload = {}) {
    if (USE_MOCK_API) {
      const date = payload.date || publishedDate;
      const hallId = payload.hallId || hallsData[0]?.id;
      const hall = findHall(hallId);
      if (!hall) {
        return Promise.reject(new Error("Select a valid auditorium."));
      }
      const id = payload.id || `sess_rt_${Date.now()}`;
      const record = {
        id,
        movieId: payload.movieId,
        date,
        hallId,
        startTime: payload.startTime,
        endTime: payload.endTime,
        basePrice: Number(payload.basePrice) || 0,
        cleaningBufferMinutes: payload.cleaningBufferMinutes,
        vipPodReserve: payload.vipPodReserve,
        noSales: true,
      };
      runtimeSessionRegistry.set(id, record);
      runtimeSeatInventory[id] = createSeededInventory(record);
      invalidateSessionCache();
      return delay(decorateSession(record));
    }
    const { data } = await apiClient.post("/admin/showtimes", payload);
    return data;
  },

  async updateShowtime(showtimeId, patch = {}) {
    if (USE_MOCK_API) {
      const session = findSession(showtimeId);
      if (!session) {
        return Promise.reject(new Error(`Showtime ${showtimeId} not found.`));
      }
      const allowed = [
        "movieId",
        "date",
        "hallId",
        "startTime",
        "endTime",
        "basePrice",
        "status",
        "statusOverride",
        "cleaningBufferMinutes",
        "vipPodReserve",
      ];
      const nextPatch = {};
      for (const key of allowed) {
        if (patch[key] !== undefined) nextPatch[key] = patch[key];
      }
      if (patch.status !== undefined && nextPatch.statusOverride === undefined) {
        nextPatch.statusOverride = patch.status;
      }
      const previous = sessionOverridesById.get(showtimeId) || {};
      sessionOverridesById.set(showtimeId, { ...previous, ...nextPatch });
      if (nextPatch.hallId && nextPatch.hallId !== session.hallId) {
        delete runtimeSeatInventory[showtimeId];
      }
      invalidateSessionCache();
      const updated = findSession(showtimeId);
      ensureInventory(updated);
      return delay(decorateSession(updated));
    }
    const { data } = await apiClient.put(
      `/admin/showtimes/${showtimeId}`,
      patch,
    );
    return data;
  },

  async deleteShowtime(showtimeId) {
    if (USE_MOCK_API) {
      const session = findSession(showtimeId);
      if (!session) {
        return Promise.reject(new Error(`Showtime ${showtimeId} not found.`));
      }
      const previous = sessionOverridesById.get(showtimeId) || {};
      sessionOverridesById.set(showtimeId, {
        ...previous,
        statusOverride: "Cancelled",
      });
      invalidateSessionCache();
      return delay(decorateSession(findSession(showtimeId)));
    }
    const { data } = await apiClient.delete(`/admin/showtimes/${showtimeId}`);
    return data;
  },

  // --- Customer Movie Details & Showtimes ---
  async getMovieShowtimes(movieId, params = {}) {
    if (USE_MOCK_API) {
      const records = getSessionRecords().filter(
        (session) => session.movieId === movieId,
      );
      const dates = scheduleDates().map((date) => ({
        date,
        showCount: records.filter((record) => record.date === date).length,
      }));
      const requestedDate =
        params.date && dates.some((entry) => entry.date === params.date)
          ? params.date
          : dates.find((entry) => entry.showCount > 0)?.date ||
            dates[0]?.date ||
            publishedDate;

      const halls = hallsData
        .map((hall) => {
          const sessions = records
            .filter(
              (record) =>
                record.date === requestedDate && record.hallId === hall.id,
            )
            .sort((left, right) =>
              left.startTime.localeCompare(right.startTime),
            )
            .map((record) => {
              const session = decorateSession(record);
              return {
                id: session.id,
                startTime: session.startTime,
                endTime: session.endTime,
                price: session.basePrice,
                occupancyPercent: session.occupancyPercent,
                capacity: session.capacity,
                availableSeats: session.availableSeats,
                status: session.status,
              };
            });
          if (sessions.length === 0) return null;
          return {
            hallId: hall.id,
            hallName: hallLabel(hall),
            tag: hall.tag || "Standard",
            name: hall.name,
            code: hall.code,
            features: hall.features || [],
            specs: hall.specs || {},
            curvedScreenLabel: hall.curvedScreenLabel || "",
            capacity: hallCapacity(hall),
            sessions,
          };
        })
        .filter(Boolean);

      return delay({ movieId, date: requestedDate, dates, halls });
    }
    const { data } = await apiClient.get(`/movies/${movieId}/showtimes`, {
      params,
    });
    return data;
  },

  // --- Seats & Holds ---
  async getSeatMap(showtimeId) {
    if (USE_MOCK_API) {
      return delay(buildSeatMapForShowtime(showtimeId));
    }
    const { data } = await apiClient.get(`/showtimes/${showtimeId}/seats`);
    return data;
  },

  async holdSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      const session = findSession(showtimeId);
      if (!session) {
        return Promise.reject(new Error("Showtime not found."));
      }
      const inventory = ensureInventory(session);
      const unavailable = seatIds.filter(
        (id) =>
          inventory.soldSeats.includes(id) ||
          inventory.blockedSeats.includes(id),
      );
      if (unavailable.length > 0) {
        return Promise.reject(
          new Error(`Seats no longer available: ${unavailable.join(", ")}`),
        );
      }
      for (const id of seatIds) {
        if (!inventory.heldSeats.includes(id)) inventory.heldSeats.push(id);
      }
      return delay({
        holdCode: `#HLD-${Math.floor(
          80000 + (hashString(`${showtimeId}:${Date.now()}`) % 10000),
        )}`,
        showtimeId,
        seatIds,
        expiresInSeconds: HOLD_DURATION_SECONDS,
      });
    }
    const { data } = await apiClient.post(`/showtimes/${showtimeId}/hold`, {
      seatIds,
    });
    return data;
  },

  async releaseSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      const inventory = runtimeSeatInventory[showtimeId];
      if (inventory && Array.isArray(seatIds) && seatIds.length > 0) {
        const seatSet = new Set(seatIds);
        inventory.heldSeats = inventory.heldSeats.filter(
          (id) => !seatSet.has(id),
        );
      }
      return delay({ showtimeId, seatIds, released: true });
    }
    const { data } = await apiClient.post(`/showtimes/${showtimeId}/release`, {
      seatIds,
    });
    return data;
  },

  // --- Bookings & Checkout ---
  async getBookings(params = {}) {
    if (USE_MOCK_API) {
      let list = runtimeBookings.map(hydrateBooking);
      const accountId = params.accountId
        ? String(params.accountId).trim()
        : "";
      const accountEmail = params.accountEmail
        ? String(params.accountEmail).trim().toLowerCase()
        : "";
      if (accountId || accountEmail) {
        list = list.filter((booking) => {
          if (accountId && String(booking.accountId || "") === accountId) {
            return true;
          }
          const ownerEmail = String(
            booking.accountEmail || booking.customer?.email || "",
          )
            .trim()
            .toLowerCase();
          return Boolean(accountEmail) && ownerEmail === accountEmail;
        });
      }
      if (params.status && params.status !== "ALL") {
        const targetStatus = String(params.status).toUpperCase();
        list = list.filter(
          (booking) =>
            String(booking.status || "").toUpperCase() === targetStatus,
        );
      }
      if (params.date && params.date !== "ALL") {
        list = list.filter((booking) => booking.date === params.date);
      }
      if (params.search) {
        const query = String(params.search).trim().toLowerCase();
        list = list.filter((booking) => {
          const seatMatch = (booking.seats || []).some((seat) =>
            String(seat).toLowerCase().includes(query),
          );
          return (
            String(booking.orderId || "").toLowerCase().includes(query) ||
            String(booking.ticketCode || "").toLowerCase().includes(query) ||
            String(booking.customer?.name || "")
              .toLowerCase()
              .includes(query) ||
            String(booking.customer?.email || "")
              .toLowerCase()
              .includes(query) ||
            String(booking.movieTitle || "").toLowerCase().includes(query) ||
            seatMatch
          );
        });
      }
      return delay(list);
    }
    const { data } = await apiClient.get("/bookings", { params });
    return data;
  },

  async createBooking(payload = {}) {
    if (USE_MOCK_API) {
      const session = findSession(payload.showtimeId);
      if (!session) {
        return Promise.reject(new Error("Showtime not found."));
      }
      const inventory = ensureInventory(session);
      const requestedSeats = Array.isArray(payload.seats) ? payload.seats : [];
      if (requestedSeats.length === 0) {
        return Promise.reject(new Error("Select at least one seat."));
      }

      const soldConflicts = requestedSeats.filter((id) =>
        inventory.soldSeats.includes(id),
      );
      const blockedConflicts = requestedSeats.filter((id) =>
        inventory.blockedSeats.includes(id),
      );
      const checkHeld = payload.rejectHeldSeats || !payload.holdCode;
      const heldConflicts = checkHeld
        ? requestedSeats.filter((id) => inventory.heldSeats.includes(id))
        : [];

      if (
        soldConflicts.length > 0 ||
        blockedConflicts.length > 0 ||
        heldConflicts.length > 0
      ) {
        const parts = [];
        if (soldConflicts.length > 0) {
          parts.push(`Sold: ${soldConflicts.join(", ")}`);
        }
        if (heldConflicts.length > 0) {
          parts.push(`Held: ${heldConflicts.join(", ")}`);
        }
        if (blockedConflicts.length > 0) {
          parts.push(`Blocked: ${blockedConflicts.join(", ")}`);
        }
        return Promise.reject(
          new Error(`Order unavailable — ${parts.join(" • ")}`),
        );
      }

      const randNum = Math.floor(88500 + Math.random() * 900);
      const hall = findHall(session.hallId);
      const hallTag = String(hall?.tag || "").toUpperCase();
      const suffix = hallTag.includes("IMAX")
        ? "IMX"
        : hallTag.includes("VIP")
          ? "VIP"
          : "STD";
      const newOrder = {
        orderId: `BK-${randNum}`,
        holdCode: payload.holdCode || `#HLD-${randNum}`,
        ticketCode: `TCK-${randNum}-${suffix}`,
        showtimeId: session.id,
        seats: requestedSeats,
        source: payload.source || "POS-WEB-01",
        status: "CONFIRMED",
        accountId: payload.accountId || null,
        accountEmail: payload.accountEmail || null,
        customer: payload.customer || {
          name: "Guest Checkout",
          email: "guest@cinelux.com",
          phone: "",
        },
        payment: payload.payment || {
          method: "Simulated Card",
          transactionId: `TXN-${randNum}`,
          gateway: "Stripe",
        },
        gateValidation: {
          validated: false,
          timestamp: "",
          turnstile: "Pending",
          checkedInSeats: [],
          seatValidations: {},
        },
        refundedSeats: [],
        seatRefunds: {},
      };

      applyBookingToInventory(newOrder);
      runtimeBookings.unshift(newOrder);
      if (newOrder.accountId) sessionOrders.push(newOrder);
      persistUserOrders();

      return delay(hydrateBooking(newOrder));
    }
    const { data } = await apiClient.post("/bookings", payload);
    return data;
  },

  async checkInBooking(orderId, turnstile = "Turnstile A", seatId = null) {
    if (USE_MOCK_API) {
      const index = runtimeBookings.findIndex(
        (booking) => booking.orderId === orderId,
      );
      if (index === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }

      const current = runtimeBookings[index];
      const status = String(current.status || "").toUpperCase();
      if (status === "REFUNDED" || status === "CANCELLED") {
        return Promise.reject(
          new Error(`Booking ${orderId} is revoked and cannot be admitted.`),
        );
      }
      if (status === "HELD") {
        return Promise.reject(
          new Error(`Booking ${orderId} is still on hold — payment not captured.`),
        );
      }

      const seats = Array.isArray(current.seats) ? current.seats : [];
      const gate = current.gateValidation || {};
      const admittedSeats = resolveAdmittedSeats(current);
      const refundedSeats = resolveRefundedSeats(current);
      const activeSeats = seats.filter((seat) => !refundedSeats.includes(seat));
      const priorSeatValidations =
        gate.seatValidations && typeof gate.seatValidations === "object"
          ? { ...gate.seatValidations }
          : {};
      const targetSeat = seatId ? String(seatId).trim().toUpperCase() : "";

      if (targetSeat && !seats.includes(targetSeat)) {
        return Promise.reject(
          new Error(`Seat ${targetSeat} is not part of booking ${orderId}.`),
        );
      }
      if (targetSeat && refundedSeats.includes(targetSeat)) {
        return Promise.reject(
          new Error(`Seat ${targetSeat} was refunded — pass revoked.`),
        );
      }
      if (targetSeat && admittedSeats.includes(targetSeat)) {
        const seatStamp = priorSeatValidations[targetSeat];
        return Promise.reject(
          new Error(
            `Seat ${targetSeat} already checked in at ${
              seatStamp?.timestamp || gate.timestamp || "earlier"
            } • ${seatStamp?.turnstile || gate.turnstile || turnstile}.`,
          ),
        );
      }
      if (activeSeats.length === 0) {
        return Promise.reject(
          new Error(`Booking ${orderId} has no valid seats left to admit.`),
        );
      }
      if (
        !targetSeat &&
        activeSeats.every((seat) => admittedSeats.includes(seat))
      ) {
        return Promise.reject(
          new Error(`Booking ${orderId} is already fully checked in.`),
        );
      }

      const seatsToAdmit = targetSeat
        ? [targetSeat]
        : activeSeats.filter((seat) => !admittedSeats.includes(seat));
      if (seatsToAdmit.length === 0) {
        return Promise.reject(
          new Error(`No pending seats remain for booking ${orderId}.`),
        );
      }

      const timestamp = new Date().toTimeString().slice(0, 8);
      const nextAdmitted = [...new Set([...admittedSeats, ...seatsToAdmit])];
      const seatValidations = { ...priorSeatValidations };
      for (const seat of seatsToAdmit) {
        seatValidations[seat] = { timestamp, turnstile };
      }
      const allAdmitted =
        activeSeats.length > 0 &&
        activeSeats.every((seat) => nextAdmitted.includes(seat));

      const updated = {
        ...current,
        status: allAdmitted ? "CHECKED_IN" : "CONFIRMED",
        gateValidation: {
          ...gate,
          validated: allAdmitted,
          timestamp,
          turnstile,
          checkedInSeats: nextAdmitted,
          seatValidations,
        },
      };
      runtimeBookings[index] = updated;
      applyBookingToInventory(updated);
      rememberOrderUpdate(updated);
      return delay(hydrateBooking(updated));
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/verify-qr`,
      { turnstile, seatId: seatId || undefined },
    );
    return data;
  },

  async refundBooking(orderId, reason = "Box office refund", seatIds = null) {
    if (USE_MOCK_API) {
      const index = runtimeBookings.findIndex(
        (booking) => booking.orderId === orderId,
      );
      if (index === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }

      const current = runtimeBookings[index];
      const status = String(current.status || "").toUpperCase();
      const seats = Array.isArray(current.seats) ? current.seats : [];
      if (seats.length === 0) {
        return Promise.reject(new Error(`Booking ${orderId} has no seats.`));
      }

      const refundedSeats = resolveRefundedSeats(current);
      const admittedSeats = resolveAdmittedSeats(current);
      const pendingSeats = seats.filter(
        (seat) => !refundedSeats.includes(seat),
      );
      if (pendingSeats.length === 0) {
        return Promise.reject(
          new Error(`Booking ${orderId} is already fully refunded.`),
        );
      }

      const requested = (
        Array.isArray(seatIds) && seatIds.length > 0 ? seatIds : pendingSeats
      ).map((seat) => String(seat).trim().toUpperCase());

      const unknown = requested.filter((seat) => !seats.includes(seat));
      if (unknown.length > 0) {
        return Promise.reject(
          new Error(`Seat ${unknown.join(", ")} is not part of ${orderId}.`),
        );
      }
      const already = requested.filter((seat) => refundedSeats.includes(seat));
      if (already.length > 0) {
        return Promise.reject(
          new Error(`Seat ${already.join(", ")} is already refunded.`),
        );
      }
      const admitted = requested.filter((seat) => admittedSeats.includes(seat));
      if (admitted.length > 0) {
        return Promise.reject(
          new Error(
            `Seat ${admitted.join(", ")} already entered the auditorium and cannot be refunded.`,
          ),
        );
      }
      if (status === "HELD" && requested.length !== pendingSeats.length) {
        return Promise.reject(
          new Error("Held seats can only be released as a whole order."),
        );
      }

      const seatPrices = new Map(
        hydrateBooking(current).seatDetails.map((seat) => [
          seat.id,
          seat.price,
        ]),
      );
      const timestamp = new Date().toTimeString().slice(0, 8);
      const nextRefunded = [...new Set([...refundedSeats, ...requested])];
      const allRefunded = seats.every((seat) => nextRefunded.includes(seat));
      const priorSeatRefunds =
        current.seatRefunds && typeof current.seatRefunds === "object"
          ? { ...current.seatRefunds }
          : {};
      const seatRefunds = { ...priorSeatRefunds };
      for (const seat of requested) {
        seatRefunds[seat] = {
          timestamp,
          reason,
          amount: seatPrices.get(seat) ?? 0,
        };
      }

      const updated = {
        ...current,
        status: allRefunded ? "REFUNDED" : current.status,
        refundReason: reason,
        refundedSeats: nextRefunded,
        seatRefunds,
        gateValidation: allRefunded
          ? {
              ...(current.gateValidation || {}),
              validated: false,
              timestamp,
              turnstile: "Revoked",
              checkedInSeats: [],
              seatValidations: {},
            }
          : current.gateValidation,
      };

      runtimeBookings[index] = updated;
      applyBookingToInventory(updated);
      rememberOrderUpdate(updated);
      return delay(hydrateBooking(updated));
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/refund`,
      { reason, seatIds: Array.isArray(seatIds) ? seatIds : undefined },
    );
    return data;
  },

  async releaseBookingHold(orderId) {
    if (USE_MOCK_API) {
      const index = runtimeBookings.findIndex(
        (booking) => booking.orderId === orderId,
      );
      if (index === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }
      const timestamp = new Date().toTimeString().slice(0, 8);
      const updated = {
        ...runtimeBookings[index],
        status: "REFUNDED",
        source: "RELEASED",
        refundReason: "Held seats released manually",
        gateValidation: {
          validated: false,
          timestamp,
          turnstile: "Released",
          checkedInSeats: [],
          seatValidations: {},
        },
      };
      runtimeBookings[index] = updated;
      applyBookingToInventory(updated);
      rememberOrderUpdate(updated);
      return delay(hydrateBooking(updated));
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/release`,
    );
    return data;
  },
};
