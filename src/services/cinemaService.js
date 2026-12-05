import apiClient from "./apiClient";
import usersData from "../data/users.json";
import moviesData from "../data/movies.json";
import seatsData from "../data/seats.json";
import bookingsData from "../data/bookings.json";
import dashboardData from "../data/dashboard.json";
import hallsData from "../data/halls.json";
import showtimesData from "../data/showtimes.json";
import seatInventoryData from "../data/seatInventory.json";

const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false";

const delay = (result, ms = 150) =>
  new Promise((resolve) => setTimeout(() => resolve(result), ms));

// Registered accounts survive reloads/logout so returning customers keep access
const REGISTERED_USERS_STORAGE_KEY = "cinelux_registered_users";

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

const USER_ORDERS_STORAGE_KEY = "cinelux_user_orders";

function readPersistedUserOrders() {
  try {
    const raw = window.localStorage.getItem(USER_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((order) => order?.orderId)
      : [];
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

function rememberOrderUpdate(updated) {
  const sessionIdx = sessionOrders.findIndex(
    (order) => order.orderId === updated.orderId,
  );
  if (sessionIdx !== -1) sessionOrders[sessionIdx] = updated;
  persistUserOrders();
  return updated;
}

// In-memory normalized seat inventory & bookings synced from JSON contracts
const runtimeBookings = bookingsData.map((b) => ({ ...b }));
const sessionOrders = readPersistedUserOrders().map((order) => ({ ...order }));
for (const stored of sessionOrders) {
  if (!runtimeBookings.some((b) => b.orderId === stored.orderId)) {
    runtimeBookings.push(stored);
  }
}
const runtimeSeatInventory = (() => {
  const store = {};
  for (const [showtimeId, entry] of Object.entries(seatInventoryData)) {
    store[showtimeId] = {
      ...entry,
      soldSeats: [...(entry.soldSeats || [])],
      heldSeats: [...(entry.heldSeats || [])],
      blockedSeats: [...(entry.blockedSeats || [])],
    };
  }
  for (const booking of runtimeBookings) {
    const inv = booking.showtimeId ? store[booking.showtimeId] : null;
    if (!inv || !Array.isArray(booking.seats)) continue;
    const status = String(booking.status || "").toUpperCase();
    if (status === "CONFIRMED" || status === "CHECKED_IN") {
      for (const seatId of booking.seats) {
        if (!inv.soldSeats.includes(seatId)) inv.soldSeats.push(seatId);
        inv.heldSeats = inv.heldSeats.filter((id) => id !== seatId);
      }
    } else if (status === "HELD") {
      for (const seatId of booking.seats) {
        if (!inv.soldSeats.includes(seatId) && !inv.heldSeats.includes(seatId)) {
          inv.heldSeats.push(seatId);
        }
      }
    }
  }
  return store;
})();

function sanitizeUser(user) {
  const safeUser = { ...user };
  delete safeUser.password;
  return safeUser;
}

// --- Customer movie details: rolling 7-day showing horizon ---
const SCHEDULE_HORIZON_DAYS = 7;

// showtimes.json publishes an explicit multi-day schedule (`days`, oldest first).
// Legacy single-day payloads (date/kpis/halls at the root) normalise to one day.
const publishedDays = (() => {
  if (Array.isArray(showtimesData.days) && showtimesData.days.length > 0) {
    return showtimesData.days;
  }
  return [
    {
      date: showtimesData.date,
      kpis: showtimesData.kpis,
      halls: showtimesData.halls,
    },
  ];
})();

const publishedDate = publishedDays[0].date;
const scheduleWindow = showtimesData.timelineWindow || {
  startHour: 10,
  endHour: 24,
  stepMinutes: 30,
};

const EMPTY_DAY_KPIS = {
  scheduledShows: 0,
  collisionStatus: "No Collisions",
  occupancyPercent: 0,
  dayGross: 0,
  sanitizationPercent: 100,
};

function getDaySchedule(dateKey) {
  return publishedDays.find((entry) => entry.date === dateKey) || null;
}

function getWeekStartKey(dateKey) {
  const date = new Date(`${dateKey}T00:00:00`);
  const mondayOffset = (date.getDay() + 6) % 7;
  return addDaysToKey(dateKey, -mondayOffset);
}

// Normalises a date into the ShowtimeDay contract; unscheduled dates still expose
// the auditorium shells so the scheduler renders an empty operating day.
function buildDayResponse(dateKey) {
  const scheduled = getDaySchedule(dateKey);
  const templateHalls = publishedDays[0]?.halls || [];
  const hallIds = new Set(templateHalls.map((hall) => hall.hallId));
  const extraHalls = (scheduled?.halls || []).filter(
    (hall) => !hallIds.has(hall.hallId),
  );

  return {
    date: dateKey,
    timelineWindow: { ...scheduleWindow },
    kpis: scheduled?.kpis ? { ...scheduled.kpis } : { ...EMPTY_DAY_KPIS },
    halls: [...templateHalls, ...extraHalls].map((hall) => {
      const match = (scheduled?.halls || []).find(
        (entry) => entry.hallId === hall.hallId,
      );
      return {
        ...hall,
        sessions: match ? [...(match.sessions || [])] : [],
      };
    }),
  };
}

function addDaysToKey(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function hallCapacity(hall) {
  const rows = hall?.matrix?.rows?.length || 0;
  const columns = Number(hall?.matrix?.columns || 0);
  if (rows && columns) return rows * columns;
  return Number(hall?.totalSeats || 0);
}

function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const movieShowtimeIndex = (() => {
  const index = new Map();
  publishedDays.forEach((dayEntry, dayOffset) => {
    for (const hallEntry of dayEntry.halls || []) {
      const hall = hallsData.find((h) => h.id === hallEntry.hallId);
      const capacity = hallCapacity(hall) || Number(hallEntry.capacity || 0);
      for (const session of hallEntry.sessions || []) {
        index.set(session.id, {
          id: session.id,
          movieId: session.movieId,
          movieTitle: session.movieTitle,
          hallId: hallEntry.hallId,
          hallName: hallEntry.hallName,
          hallLabel: hallEntry.hallName,
          format: hallEntry.tag,
          date: dayEntry.date,
          time: session.startTime,
          endTime: session.endTime,
          price: Number(session.basePrice || 0),
          occupancyPercent: Number(session.occupancyPercent || 0),
          capacity,
          status: session.status,
          dayOffset,
        });
      }
    }
  });
  return index;
})();

function createSeededInventory(record) {
  const hall = hallsData.find((h) => h.id === record.hallId);
  const matrix = hall?.matrix || seatsData.matrix;
  const rows = matrix?.rows || [];
  const columns = Number(matrix?.columns || 0);
  const totalSeats = rows.length * columns;
  if (!totalSeats) {
    return {
      movieId: record.movieId,
      movieTitle: record.movieTitle,
      hallId: record.hallId,
      date: record.date,
      time: record.time,
      soldSeats: [],
      heldSeats: [],
      blockedSeats: [],
    };
  }

  const pool = [];
  for (const row of rows) {
    for (let col = 1; col <= columns; col += 1) pool.push(`${row}${col}`);
  }
  let seed = hashString(record.id);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const swapIndex = seed % (index + 1);
    [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
  }
  const soldCount = Math.min(
    totalSeats,
    Math.max(0, Math.round((totalSeats * record.occupancyPercent) / 100)),
  );

  return {
    movieId: record.movieId,
    movieTitle: record.movieTitle,
    hallId: record.hallId,
    date: record.date,
    time: record.time,
    soldSeats: pool.slice(0, soldCount),
    heldSeats: [],
    blockedSeats: [],
  };
}

function ensureSessionInventory(record) {
  if (!record?.id) return null;
  if (runtimeSeatInventory[record.id]) return runtimeSeatInventory[record.id];
  // Sessions inside the published day keep their declared inventory; only the
  // rolling horizon days are seeded so cards and seat maps agree.
  if (!record.dayOffset) return null;
  const inventory = createSeededInventory(record);
  runtimeSeatInventory[record.id] = inventory;
  return inventory;
}

function findShowtimeRecord(showtimeId) {
  if (!showtimeId) return null;

  const dashDefaultMatch = (dashboardData.showtimesOccupancy || []).find(
    (item) => item.id === showtimeId,
  );
  if (dashDefaultMatch) {
    return {
      id: dashDefaultMatch.id,
      movieTitle: dashDefaultMatch.movieTitle,
      format: dashDefaultMatch.format,
      hallId: dashDefaultMatch.hallId,
      hallLabel: dashDefaultMatch.hall,
      date: dashboardData.systemStatus.date,
      time: dashDefaultMatch.time,
      price: dashDefaultMatch.price,
      booked: dashDefaultMatch.occupancy?.booked,
      percentage: dashDefaultMatch.occupancy?.percentage ?? 0,
      status: dashDefaultMatch.status,
    };
  }

  const snapshots = dashboardData.snapshotsByDate || {};
  for (const [dateKey, snap] of Object.entries(snapshots)) {
    const match = (snap?.showtimesOccupancy || []).find(
      (item) => item.id === showtimeId,
    );
    if (match) {
      return {
        id: match.id,
        movieTitle: match.movieTitle,
        format: match.format,
        hallId: match.hallId,
        hallLabel: match.hall,
        date: dateKey,
        time: match.time,
        price: match.price,
        booked: match.occupancy?.booked,
        percentage: match.occupancy?.percentage ?? 0,
        status: match.status,
      };
    }
  }

  for (const dayEntry of publishedDays) {
    for (const hallEntry of dayEntry.halls || []) {
      const sess = (hallEntry.sessions || []).find((s) => s.id === showtimeId);
      if (sess) {
        return {
          id: sess.id,
          movieId: sess.movieId,
          movieTitle: sess.movieTitle,
          format: hallEntry.tag,
          hallId: hallEntry.hallId,
          hallLabel: hallEntry.hallName,
          date: dayEntry.date,
          time: sess.startTime,
          price: sess.basePrice,
          booked: null,
          percentage: sess.occupancyPercent ?? 0,
          occupancyPercent: Number(sess.occupancyPercent || 0),
          status: sess.status,
          dayOffset: publishedDays.indexOf(dayEntry),
        };
      }
    }
  }

  const scheduleMatch = movieShowtimeIndex.get(showtimeId);
  if (scheduleMatch) {
    return {
      id: scheduleMatch.id,
      movieTitle: scheduleMatch.movieTitle,
      format: scheduleMatch.format,
      hallId: scheduleMatch.hallId,
      hallLabel: scheduleMatch.hallLabel,
      date: scheduleMatch.date,
      time: scheduleMatch.time,
      price: scheduleMatch.price,
      booked: null,
      percentage: scheduleMatch.occupancyPercent,
      status: scheduleMatch.status,
    };
  }

  return null;
}

function resolveTierForRow(rowLabel, hallPricingTiers) {
  const hasStandard = Boolean(hallPricingTiers?.STANDARD);
  const hasVip = Boolean(hallPricingTiers?.VIP_RECLINER);
  if (!hasStandard && hasVip) return "VIP_RECLINER";
  if (hasStandard && hasVip) {
    if (rowLabel === "G" || rowLabel === "H") return "VIP_RECLINER";
    if (rowLabel === "D" || rowLabel === "E" || rowLabel === "F") {
      return "SWEET_SPOT";
    }
    return "STANDARD";
  }
  return "STANDARD";
}

function buildSeatMapForShowtime(showtimeId) {
  const record = findShowtimeRecord(showtimeId);
  const inv = runtimeSeatInventory[showtimeId] || ensureSessionInventory(record);
  if (!inv && !record) return null;

  const hallId = record?.hallId || inv?.hallId;
  const hall = hallsData.find((h) => h.id === hallId) || hallsData[0];
  const matrix = hall?.matrix || seatsData.matrix;
  const rows = matrix.rows || [];
  const columns = Number(matrix.columns || 12);
  const totalSeats = rows.length * columns;

  const basePrice = Number(record?.price || 14.5);
  const hallTiers = hall?.pricingTiers || {};
  const pricingTiers = {};

  if (!hallTiers.STANDARD && hallTiers.VIP_RECLINER) {
    pricingTiers.VIP_RECLINER = {
      label: hallTiers.VIP_RECLINER.label || "VIP Ultra Recliner",
      price: basePrice,
    };
  } else if (hallTiers.STANDARD && hallTiers.VIP_RECLINER) {
    pricingTiers.STANDARD = {
      label: hallTiers.STANDARD.label || "Standard",
      price: Number((basePrice - 1.5).toFixed(2)),
    };
    pricingTiers.SWEET_SPOT = {
      label: "Sweet Spot",
      price: basePrice,
    };
    pricingTiers.VIP_RECLINER = {
      label: hallTiers.VIP_RECLINER.label || "VIP Recliner",
      price: Number(
        Math.max(
          hallTiers.VIP_RECLINER.price || basePrice + 2,
          basePrice + 2,
        ).toFixed(2),
      ),
    };
  } else {
    pricingTiers.STANDARD = {
      label: hallTiers.STANDARD?.label || "Standard",
      price: basePrice,
    };
  }

  const soldSet = new Set(inv?.soldSeats || []);
  const heldSet = new Set(inv?.heldSeats || []);
  const blockedSet = new Set(inv?.blockedSeats || []);

  const seats = [];
  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const rowLabel = rows[rIdx];
    const tier = resolveTierForRow(rowLabel, hallTiers);
    const tierPrice = pricingTiers[tier]?.price ?? basePrice;
    for (let col = 1; col <= columns; col += 1) {
      const id = `${rowLabel}${col}`;
      const accessible =
        rowLabel === "C" &&
        (col === 1 || col === columns) &&
        Boolean(hallTiers.ADA_ACCESSIBLE);
      let status = "AVAILABLE";
      if (blockedSet.has(id)) status = "BLOCKED";
      else if (soldSet.has(id)) status = "SOLD";
      else if (heldSet.has(id)) status = "HELD";

      seats.push({
        id,
        row: rowLabel,
        col,
        tier,
        price: tierPrice,
        status,
        accessible,
      });
    }
  }

  const bookedCount = seats.filter(
    (s) => s.status === "SOLD" || s.status === "HELD",
  ).length;
  const pct = totalSeats > 0 ? Math.round((bookedCount / totalSeats) * 100) : 0;
  const movieTitle = record?.movieTitle || inv?.movieTitle || "Showtime";
  const formatTag = record?.format ? ` (${record.format})` : "";
  const dateText = record?.date || inv?.date ? `${record?.date || inv?.date} • ` : "";
  const timeText = record?.time || inv?.time || "";
  const statusTag = pct >= 100 ? "Sold Out" : `${pct}% Booked`;

  return {
    showtimeId,
    movieId: inv?.movieId || null,
    movieTitle,
    hallId: hall?.id || hallId,
    hallName: `${record?.hallLabel || hall?.code || "Hall"} — ${hall?.name || "Cinema Hall"}`,
    showtimeLabel: `${movieTitle}${formatTag} • ${dateText}${timeText} • ${bookedCount}/${totalSeats} seats (${statusTag})`,
    curvedScreenLabel: hall?.curvedScreenLabel,
    holdDurationSeconds: seatsData.holdDurationSeconds,
    matrix,
    pricingTiers,
    seats,
  };
}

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
        (u) =>
          u.email.toLowerCase() ===
            String(email || "")
              .trim()
              .toLowerCase() &&
          (!password || u.password === password),
      );
      if (!matched) {
        return Promise.reject(new Error("Invalid email or password"));
      }
      return delay({ user: sanitizeUser(matched), token: matched.token });
    }
    const { data } = await apiClient.post("/auth/login", credentials);
    return data;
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
      const exists = allUsers.some((u) => u.email.toLowerCase() === email);
      if (exists) {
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
      return delay({ user: sanitizeUser(newUser), token: newUser.token });
    }
    const { data } = await apiClient.post("/auth/register", payload);
    return data;
  },

  // --- Movies ---
  async getMovies(params = {}) {
    if (USE_MOCK_API) {
      const { status, search } = params;
      let list = [...moviesData];
      if (status && status !== "ALL") {
        list = list.filter((m) => m.status === status);
      }
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.genres.some((g) => g.toLowerCase().includes(q)),
        );
      }
      return delay(list);
    }
    const { data } = await apiClient.get("/movies", { params });
    return data;
  },

  async getMovieById(id) {
    if (USE_MOCK_API) {
      return delay(moviesData.find((m) => m.id === id) || null);
    }
    const { data } = await apiClient.get(`/movies/${id}`);
    return data;
  },

  // --- Admin Dashboard ---
  async getDashboardMetrics(params = {}) {
    if (USE_MOCK_API) {
      const targetDate = params.date || dashboardData.systemStatus.date;
      const snapshot = dashboardData.snapshotsByDate?.[targetDate] || {};
      const activeHalls = hallsData.filter(
        (h) => String(h.status || "").toLowerCase() === "active",
      );
      const totalFacilityCapacity = hallsData.reduce(
        (sum, h) => sum + Number(h.totalSeats || 0),
        0,
      );
      const hallFilters = hallsData.map((h) => {
        const hallNumMatch = String(h.code || "").match(/\d+/);
        const hallKey = hallNumMatch
          ? `Hall ${Number(hallNumMatch[0])}`
          : h.name;
        return {
          id: h.id,
          hallKey,
          label: `${hallKey} — ${h.name}`,
          totalSeats: h.totalSeats,
        };
      });

      const baseKpis = snapshot.kpis || dashboardData.kpis;
      const rawShowtimes =
        snapshot.showtimesOccupancy || dashboardData.showtimesOccupancy;

      const enrichedShowtimes = rawShowtimes.map((row) => {
        const movie = moviesData.find((m) => m.id === row.movieId);
        const hall = hallsData.find((h) => h.id === row.hallId);
        const inv = runtimeSeatInventory[row.id];
        const total = hall?.matrix
          ? hall.matrix.rows.length * hall.matrix.columns
          : Number(row.occupancy?.total || 0);
        const booked = inv
          ? inv.soldSeats.length + inv.heldSeats.length
          : Number(row.occupancy?.booked || 0);
        const percentage = total > 0 ? Math.round((booked / total) * 100) : 0;
        let status = row.status;
        if (percentage >= 100) status = "Sold Out";
        else if (percentage >= 85 || status === "Sold Out") status = "Filling";

        return {
          ...row,
          movieTitle: row.movieTitle || movie?.title || "Untitled",
          posterUrl: movie?.posterUrl || row.posterUrl,
          hallName: hall?.name || row.hall,
          occupancy: { booked, total, percentage },
          status,
        };
      });

      const showtimeIdsForDate = new Set(enrichedShowtimes.map((r) => r.id));
      const newOrdersForDate = sessionOrders.filter((o) =>
        showtimeIdsForDate.has(o.showtimeId),
      );
      const extraSales = newOrdersForDate.reduce(
        (sum, o) => sum + Number(o.pricingBreakdown?.total || 0),
        0,
      );
      const totalShowtimeBooked = enrichedShowtimes.reduce(
        (sum, r) => sum + Number(r.occupancy?.booked || 0),
        0,
      );
      const totalShowtimeSeats = enrichedShowtimes.reduce(
        (sum, r) => sum + Number(r.occupancy?.total || 0),
        0,
      );

      return delay({
        date: targetDate,
        availableDates: dashboardData.availableDates || [
          {
            date: dashboardData.systemStatus.date,
            label: dashboardData.systemStatus.date,
          },
        ],
        hallFilters,
        systemStatus: {
          ...dashboardData.systemStatus,
          ...(snapshot.systemStatus || {}),
          activeHalls:
            activeHalls.length || dashboardData.systemStatus.activeHalls,
          date: targetDate,
        },
        kpis: {
          ...baseKpis,
          totalBookings: {
            ...baseKpis.totalBookings,
            value: baseKpis.totalBookings.value + newOrdersForDate.length,
          },
          confirmedSales: {
            ...baseKpis.confirmedSales,
            value: Number(
              (baseKpis.confirmedSales.value + extraSales).toFixed(2),
            ),
          },
          occupancyRate: {
            ...baseKpis.occupancyRate,
            ratePercent:
              newOrdersForDate.length > 0 && totalShowtimeSeats > 0
                ? Math.round((totalShowtimeBooked / totalShowtimeSeats) * 100)
                : baseKpis.occupancyRate.ratePercent,
            capacity:
              baseKpis.occupancyRate?.capacity || totalFacilityCapacity,
          },
        },
        turnoverAlert: snapshot.turnoverAlert || dashboardData.turnoverAlert,
        showtimesOccupancy: enrichedShowtimes,
      });
    }
    const { data } = await apiClient.get("/admin/dashboard/metrics", {
      params,
    });
    return data;
  },

  // --- Auditoriums & Halls ---
  async getHalls() {
    if (USE_MOCK_API) {
      return delay([...hallsData]);
    }
    const { data } = await apiClient.get("/admin/auditoriums");
    return data;
  },

  async updateHallLayout(hallId, layoutPayload) {
    if (USE_MOCK_API) {
      const index = hallsData.findIndex((h) => h.id === hallId);
      const merged =
        index >= 0
          ? { ...hallsData[index], ...layoutPayload }
          : { id: hallId, ...layoutPayload };
      // Keep the mock store in sync so getHalls() reflects saved layouts.
      if (index >= 0) hallsData[index] = merged;
      else hallsData.push(merged);
      return delay({ ...merged });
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
      const weekStart = getWeekStartKey(params.date || publishedDate);
      return delay({
        weekStart,
        timelineWindow: { ...scheduleWindow },
        days: Array.from({ length: SCHEDULE_HORIZON_DAYS }, (_, index) =>
          buildDayResponse(addDaysToKey(weekStart, index)),
        ),
      });
    }
    const { data } = await apiClient.get("/admin/showtimes/week", { params });
    return data;
  },

  async createShowtime(payload) {
    if (USE_MOCK_API) {
      return delay({
        id: `sess_${Date.now()}`,
        ...payload,
      });
    }
    const { data } = await apiClient.post("/admin/showtimes", payload);
    return data;
  },

  // --- Customer Movie Details & Showtimes ---
  async getMovieShowtimes(movieId, params = {}) {
    if (USE_MOCK_API) {
      const records = [...movieShowtimeIndex.values()].filter(
        (record) => record.movieId === movieId,
      );
      const dates = publishedDays.map((entry) => ({
        date: entry.date,
        showCount: records.filter((record) => record.date === entry.date).length,
      }));
      const requestedDate =
        params.date && dates.some((entry) => entry.date === params.date)
          ? params.date
          : dates.find((entry) => entry.showCount > 0)?.date || dates[0].date;

      const halls = [];
      for (const hallEntry of buildDayResponse(requestedDate).halls) {
        const hall = hallsData.find((h) => h.id === hallEntry.hallId) || null;
        const sessions = records
          .filter(
            (record) =>
              record.date === requestedDate &&
              record.hallId === hallEntry.hallId,
          )
          .sort((a, b) => a.time.localeCompare(b.time))
          .map((record) => {
            const inventory = ensureSessionInventory(record);
            const booked = inventory
              ? inventory.soldSeats.length +
                inventory.heldSeats.length +
                inventory.blockedSeats.length
              : 0;
            return {
              id: record.id,
              startTime: record.time,
              endTime: record.endTime,
              price: record.price,
              occupancyPercent: record.occupancyPercent,
              capacity: record.capacity,
              availableSeats: Math.max(0, record.capacity - booked),
            };
          });

        if (sessions.length === 0) continue;

        halls.push({
          hallId: hallEntry.hallId,
          hallName: hallEntry.hallName,
          tag: hallEntry.tag,
          name: hall?.name || hallEntry.hallName,
          code: hall?.code || hallEntry.hallId,
          features: hall?.features || [],
          specs: hall?.specs || {},
          curvedScreenLabel: hall?.curvedScreenLabel || "",
          capacity: hallCapacity(hall) || Number(hallEntry.capacity || 0),
          sessions,
        });
      }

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
      if (showtimeId && showtimeId !== seatsData.showtimeId) {
        const dynamicSeatMap = buildSeatMapForShowtime(showtimeId);
        if (dynamicSeatMap) {
          return delay(dynamicSeatMap);
        }
      }
      return delay({
        ...seatsData,
        showtimeId: showtimeId || seatsData.showtimeId,
      });
    }
    const { data } = await apiClient.get(`/showtimes/${showtimeId}/seats`);
    return data;
  },

  async holdSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      const inv = runtimeSeatInventory[showtimeId];
      if (inv) {
        const unavailable = seatIds.filter(
          (id) =>
            inv.soldSeats.includes(id) || inv.blockedSeats.includes(id),
        );
        if (unavailable.length > 0) {
          return Promise.reject(
            new Error(
              `Seats no longer available: ${unavailable.join(", ")}`,
            ),
          );
        }
        for (const id of seatIds) {
          if (!inv.heldSeats.includes(id)) inv.heldSeats.push(id);
        }
      }
      return delay({
        holdCode: "#HLD-84920",
        showtimeId,
        seatIds,
        expiresInSeconds: 300,
      });
    }
    const { data } = await apiClient.post(`/showtimes/${showtimeId}/hold`, {
      seatIds,
    });
    return data;
  },

  async releaseSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      const inv = runtimeSeatInventory[showtimeId];
      if (inv && Array.isArray(seatIds) && seatIds.length > 0) {
        const seatSet = new Set(seatIds);
        inv.heldSeats = inv.heldSeats.filter((id) => !seatSet.has(id));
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
      let list = runtimeBookings.map((b) => ({ ...b }));
      const accountId = params.accountId
        ? String(params.accountId).trim()
        : "";
      const accountEmail = params.accountEmail
        ? String(params.accountEmail).trim().toLowerCase()
        : "";
      if (accountId || accountEmail) {
        list = list.filter((b) => {
          if (accountId && String(b.accountId || "") === accountId) {
            return true;
          }
          const ownerEmail = String(b.accountEmail || b.customer?.email || "")
            .trim()
            .toLowerCase();
          return Boolean(accountEmail) && ownerEmail === accountEmail;
        });
      }
      if (params.status && params.status !== "ALL") {
        const targetStatus = String(params.status).toUpperCase();
        list = list.filter(
          (b) => String(b.status || "").toUpperCase() === targetStatus,
        );
      }
      if (params.date && params.date !== "ALL") {
        list = list.filter((b) => b.date === params.date);
      }
      if (params.search) {
        const q = String(params.search).trim().toLowerCase();
        list = list.filter((b) => {
          const seatMatch = (b.seats || []).some((s) =>
            String(s).toLowerCase().includes(q),
          );
          return (
            String(b.orderId || "").toLowerCase().includes(q) ||
            String(b.ticketCode || "").toLowerCase().includes(q) ||
            String(b.customer?.name || "").toLowerCase().includes(q) ||
            String(b.customer?.email || "").toLowerCase().includes(q) ||
            String(b.movieTitle || "").toLowerCase().includes(q) ||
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
      const inv = payload.showtimeId
        ? runtimeSeatInventory[payload.showtimeId]
        : null;
      const requestedSeats = Array.isArray(payload.seats) ? payload.seats : [];

      if (inv && requestedSeats.length > 0) {
        const soldConflicts = requestedSeats.filter((id) =>
          inv.soldSeats.includes(id),
        );
        const blockedConflicts = requestedSeats.filter((id) =>
          inv.blockedSeats.includes(id),
        );
        const checkHeld = payload.rejectHeldSeats || !payload.holdCode;
        const heldConflicts = checkHeld
          ? requestedSeats.filter((id) => inv.heldSeats.includes(id))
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
      }

      const randNum = Math.floor(88500 + Math.random() * 900);
      const newOrder = {
        orderId: `BK-${randNum}`,
        holdCode: payload.holdCode || `#HLD-${randNum}`,
        ticketCode: `TCK-${randNum}-IMX`,
        date: payload.date || dashboardData.systemStatus.date,
        source: payload.source || "POS-WEB-01",
        status: "CONFIRMED",
        gateValidation: {
          validated: false,
          timestamp: "",
          turnstile: "Pending",
        },
        ...payload,
        accountId: payload.accountId || null,
        accountEmail: payload.accountEmail || null,
      };
      runtimeBookings.unshift(newOrder);
      sessionOrders.push(newOrder);
      persistUserOrders();

      if (inv && Array.isArray(newOrder.seats)) {
        for (const seatId of newOrder.seats) {
          inv.heldSeats = inv.heldSeats.filter((id) => id !== seatId);
          if (!inv.soldSeats.includes(seatId)) inv.soldSeats.push(seatId);
        }
      }

      return delay({ ...newOrder });
    }
    const { data } = await apiClient.post("/bookings", payload);
    return data;
  },

  async checkInBooking(orderId, turnstile = "Turnstile A") {
    if (USE_MOCK_API) {
      const idx = runtimeBookings.findIndex((b) => b.orderId === orderId);
      if (idx === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      const existing = runtimeBookings[idx];
      const updated = {
        ...existing,
        status: "CHECKED_IN",
        gateValidation: {
          validated: true,
          timestamp,
          turnstile,
        },
      };
      runtimeBookings[idx] = updated;

      const inv = updated.showtimeId
        ? runtimeSeatInventory[updated.showtimeId]
        : null;
      if (inv && Array.isArray(updated.seats)) {
        for (const seatId of updated.seats) {
          inv.heldSeats = inv.heldSeats.filter((id) => id !== seatId);
          if (!inv.soldSeats.includes(seatId)) inv.soldSeats.push(seatId);
        }
      }

      rememberOrderUpdate(updated);
      return delay({ ...updated });
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/verify-qr`,
      { turnstile },
    );
    return data;
  },

  async refundBooking(orderId, reason = "Box office refund") {
    if (USE_MOCK_API) {
      const idx = runtimeBookings.findIndex((b) => b.orderId === orderId);
      if (idx === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      const existing = runtimeBookings[idx];
      const updated = {
        ...existing,
        status: "REFUNDED",
        refundReason: reason,
        gateValidation: {
          validated: false,
          timestamp,
          turnstile: "Revoked",
        },
      };
      runtimeBookings[idx] = updated;

      const inv = updated.showtimeId
        ? runtimeSeatInventory[updated.showtimeId]
        : null;
      if (inv && Array.isArray(updated.seats)) {
        const seatSet = new Set(updated.seats);
        inv.soldSeats = inv.soldSeats.filter((id) => !seatSet.has(id));
        inv.heldSeats = inv.heldSeats.filter((id) => !seatSet.has(id));
      }

      rememberOrderUpdate(updated);
      return delay({ ...updated });
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/refund`,
      { reason },
    );
    return data;
  },

  async releaseBookingHold(orderId) {
    if (USE_MOCK_API) {
      const idx = runtimeBookings.findIndex((b) => b.orderId === orderId);
      if (idx === -1) {
        return Promise.reject(new Error(`Booking ${orderId} not found.`));
      }
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      const existing = runtimeBookings[idx];
      const updated = {
        ...existing,
        status: "REFUNDED",
        source: "RELEASED",
        refundReason: "Held seats released manually",
        gateValidation: {
          validated: false,
          timestamp,
          turnstile: "Released",
        },
      };
      runtimeBookings[idx] = updated;

      const inv = updated.showtimeId
        ? runtimeSeatInventory[updated.showtimeId]
        : null;
      if (inv && Array.isArray(updated.seats)) {
        const seatSet = new Set(updated.seats);
        inv.heldSeats = inv.heldSeats.filter((id) => !seatSet.has(id));
      }

      rememberOrderUpdate(updated);
      return delay({ ...updated });
    }
    const { data } = await apiClient.post(
      `/admin/bookings/${orderId}/release`,
    );
    return data;
  },
};
