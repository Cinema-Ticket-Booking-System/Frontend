
/**
 * Shared in-memory state and derived data for the mock cinema backend:
 * published schedule, seat inventory, persisted orders and API-shaped IDs.
 */
import { readStoredSession } from "../authStorage";
import { documentedMockBackend } from "../documentedMockBackend";
import moviesData from "../../data/movies.json";
import bookingsData from "../../data/bookings.json";
import hallsData from "../../data/halls.json";
import showtimesData from "../../data/showtimes.json";
import { buildSeats, hallCapacity } from "../../utils/hallLayout";
import { calculateOrderTotals } from "../../utils/pricingCalculator";
import { assetUrl } from "../../utils/assets";
import { clamp, hashString, parseClockMinutes, round } from "./utils";

const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false";

const HOLD_DURATION_SECONDS = 300;
const DEFAULT_TIMELINE_WINDOW = { startHour: 10, endHour: 24, stepMinutes: 30 };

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

function syncDocumentedMockSeatState(session) {
  if (!USE_MOCK_API || !session?.id) return;
  const inventory = runtimeSeatInventory[session.id];
  if (!inventory) return;
  let backendShowtimeId;
  try {
    backendShowtimeId = mockShowtimeIdToNumber(session.id);
  } catch {
    return;
  }
  const heldLabels = documentedMockBackend
    .getActiveHoldSeatIdsSync(backendShowtimeId)
    .map((seatId) => mockSeatNumberToLabel(backendShowtimeId, seatId));
  const bookedLabels = documentedMockBackend
    .getBookedSeatIdsSync(backendShowtimeId)
    .map((seatId) => mockSeatNumberToLabel(backendShowtimeId, seatId));

  const previouslyAdded = new Set(inventory.documentedSoldAdded || []);
  inventory.soldSeats = inventory.soldSeats.filter(
    (id) => !previouslyAdded.has(id),
  );
  const added = [];
  for (const label of bookedLabels) {
    if (!inventory.soldSeats.includes(label)) {
      inventory.soldSeats.push(label);
      added.push(label);
    }
  }
  inventory.documentedSoldAdded = added;

  const legacyHeld = new Set();
  for (const booking of runtimeBookings) {
    if (
      booking.showtimeId === session.id &&
      String(booking.status || "").toUpperCase() === "HELD"
    ) {
      for (const seatId of booking.seats || []) legacyHeld.add(seatId);
    }
  }
  inventory.heldSeats = Array.from(new Set([...legacyHeld, ...heldLabels])).filter(
    (seatId) => !inventory.soldSeats.includes(seatId),
  );
}

function ensureInventory(session) {
  if (!session?.id) return null;
  if (!runtimeSeatInventory[session.id]) {
    runtimeSeatInventory[session.id] = createSeededInventory(session);
  }
  syncDocumentedMockSeatState(session);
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

// ---------------------------------------------------------------------------
// Documented backend adapter — mock mode emits the same Spring DTO shapes as
// the live API for holds, bookings, KHQR payments, tickets and check-in.
// ---------------------------------------------------------------------------

const MOCK_USER_NUMBER_HINTS = {
  usr_customer_01: 101,
  usr_customer_02: 102,
  usr_scanner_01: 201,
  usr_admin_01: 301,
};

const BACKEND_ROLE_BY_UI_ROLE = {
  admin: "ADMIN",
  scanner: "STAFF",
  customer: "CUSTOMER",
};

function mockNumericUserId(userId) {
  if (typeof userId === "number" && Number.isFinite(userId)) return userId;
  const key = String(userId || "");
  if (MOCK_USER_NUMBER_HINTS[key]) return MOCK_USER_NUMBER_HINTS[key];
  if (/^\d+$/.test(key)) return Number(key);
  return 10000 + (hashString(key) % 80000);
}

function currentViewer() {
  return readStoredSession()?.user || null;
}

function getMockActor() {
  const session = readStoredSession();
  if (!session?.token || !session?.user) {
    const error = new Error("Authentication is required.");
    error.status = 401;
    error.isApiError = true;
    throw error;
  }
  const uiRole = String(session.user.role || "customer").toLowerCase();
  return {
    userId: mockNumericUserId(session.user.id),
    role: BACKEND_ROLE_BY_UI_ROLE[uiRole] || String(session.user.role || "").toUpperCase(),
    user: session.user,
  };
}

function mockShowtimeIdToNumber(showtimeId) {
  if (typeof showtimeId === "number" && Number.isFinite(showtimeId)) {
    if (showtimeId >= 1000) return showtimeId;
    const found = getSessionRecords().find(
      (session) => Number(session.id) === showtimeId,
    );
    if (found) return showtimeId;
  }
  const key = String(showtimeId ?? "");
  const records = getSessionRecords();
  const index = records.findIndex((session) => String(session.id) === key);
  if (index >= 0) return 1000 + index;
  const numeric = Number(key);
  if (Number.isFinite(numeric)) return numeric;
  const error = new Error(`Showtime ${key} not found.`);
  error.status = 404;
  error.isApiError = true;
  throw error;
}

function mockShowtimeNumberToId(showtimeNumber) {
  const number = Number(showtimeNumber);
  const records = getSessionRecords();
  if (Number.isFinite(number) && number >= 1000) {
    const candidate = records[number - 1000];
    if (candidate) return candidate.id;
  }
  const direct = records.find((session) => String(session.id) === String(showtimeNumber));
  return direct?.id ?? String(showtimeNumber);
}

function mockSeatLabelsForShowtime(showtimeNumber) {
  // Uses raw session records only: this runs inside ensureInventory, so it
  // must not call findShowtimeRecord/decorateSession (which needs inventory).
  const sessionId = mockShowtimeNumberToId(showtimeNumber);
  const session = getSessionRecords().find((entry) => entry.id === sessionId);
  const hall = session ? findHall(session.hallId) : null;
  return seatIdsForHall(hall);
}

function mockSeatLabelToNumber(showtimeId, seatLabel) {
  const labels = mockSeatLabelsForShowtime(mockShowtimeIdToNumber(showtimeId));
  const index = labels.indexOf(String(seatLabel));
  if (index >= 0) return index + 1;
  const numeric = Number(seatLabel);
  return Number.isFinite(numeric) ? numeric : hashString(`${showtimeId}:${seatLabel}`) + 100000;
}

function mockSeatNumberToLabel(showtimeNumber, seatNumber) {
  const labels = mockSeatLabelsForShowtime(showtimeNumber);
  const index = Number(seatNumber) - 1;
  return labels[index] || String(seatNumber);
}

export {
  HOLD_DURATION_SECONDS,
  publishedDate,
  timelineWindow,
  runtimeSessionRegistry,
  sessionOverridesById,
  runtimeSeatInventory,
  findHall,
  hallLabel,
  findMovie,
  getSessionRecords,
  invalidateSessionCache,
  findSession,
  createSeededInventory,
  ensureInventory,
  decorateSession,
  buildDayResponse,
  scheduleDates,
  findShowtimeRecord,
  formatDayLabel,
  buildSeatMapForShowtime,
  registeredMockUsers,
  persistRegisteredUsers,
  sessionOrders,
  persistUserOrders,
  runtimeBookings,
  applyBookingToInventory,
  hydrateBooking,
  resolveAdmittedSeats,
  resolveRefundedSeats,
  rememberOrderUpdate,
  mockNumericUserId,
  currentViewer,
  getMockActor,
  mockShowtimeIdToNumber,
  mockShowtimeNumberToId,
  mockSeatLabelToNumber,
  mockSeatNumberToLabel,
};
