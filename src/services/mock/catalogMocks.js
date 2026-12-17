import hallsData from "../../data/halls.json";
import moviesData from "../../data/movies.json";
import { makeRows } from "../../utils/hallLayout";
import { enrichHall, enrichMovie, normalizeMoviePayload } from "./catalog";
import { delay } from "./utils";

function getMockMovies({ status, search } = {}) {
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

function getMockMovieById(id) {
  const movie = moviesData.find((entry) => entry.id === id);
  return delay(movie ? enrichMovie(movie) : null);
}

function createMockMovie(payload = {}) {
  const movie = normalizeMoviePayload({
    ...payload,
    id: payload.id || `mov_${Date.now()}`,
  });
  moviesData.unshift(movie);
  return delay(enrichMovie(movie));
}

function updateMockMovie(id, payload = {}) {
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

function deleteMockMovie(id) {
  const index = moviesData.findIndex((movie) => movie.id === id);
  if (index === -1) {
    return Promise.reject(new Error(`Movie ${id} not found.`));
  }
  const [removed] = moviesData.splice(index, 1);
  return delay(removed);
}

function importMockMovies(list = []) {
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

const mockGenres = (() => {
  const names = [];
  for (const movie of moviesData) {
    for (const genre of movie.genres || []) {
      if (!names.includes(genre)) names.push(genre);
    }
  }
  return names.map((name, index) => ({
    id: index + 1,
    name,
    description: "",
  }));
})();

const mockClassifications = [
  { id: 1, code: "G", name: "General Audiences", description: "" },
  { id: 2, code: "PG", name: "Parental Guidance Suggested", description: "" },
  { id: 3, code: "PG-13", name: "Parents Strongly Cautioned", description: "" },
  { id: 4, code: "R", name: "Restricted", description: "" },
  { id: 5, code: "NC-17", name: "Adults Only", description: "" },
];

function getMockGenres() {
  return delay(mockGenres.map((genre) => ({ ...genre })));
}

function createMockGenre(payload = {}) {
  const name = String(payload.name || "").trim();
  if (!name) return Promise.reject(new Error("Genre name is required."));
  const existing = mockGenres.find(
    (genre) => genre.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    return Promise.reject(new Error("A genre with that name already exists."));
  }
  const created = {
    id: Math.max(0, ...mockGenres.map((genre) => Number(genre.id) || 0)) + 1,
    name,
    description: String(payload.description || "").trim(),
  };
  mockGenres.push(created);
  return delay({ ...created });
}

function getMockClassifications() {
  return delay(mockClassifications.map((item) => ({ ...item })));
}

function createMockClassification(payload = {}) {
  const code = String(payload.code || "").trim();
  const name = String(payload.name || "").trim();
  if (!code || !name) {
    return Promise.reject(
      new Error("Classification code and name are required."),
    );
  }
  const existing = mockClassifications.find(
    (item) =>
      item.code.toLowerCase() === code.toLowerCase() ||
      item.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    return Promise.reject(
      new Error("A classification with that code or name already exists."),
    );
  }
  const created = {
    id:
      Math.max(0, ...mockClassifications.map((item) => Number(item.id) || 0)) +
      1,
    code,
    name,
    description: String(payload.description || "").trim(),
  };
  mockClassifications.push(created);
  return delay({ ...created });
}

function getMockHalls() {
  return delay(hallsData.map(enrichHall));
}

const MOCK_TIER_DEFAULTS = {
  STANDARD: { label: "Standard", price: 12 },
  SWEET_SPOT: { label: "Sweet Spot", price: 15 },
  VIP_RECLINER: { label: "VIP Recliner", price: 18 },
  ADA_ACCESSIBLE: { label: "ADA Accessible", price: 12 },
};

const MOCK_STATUS_LABELS = {
  ACTIVE: "Active",
  MAINTENANCE: "Maintenance",
  CLOSED: "Closed",
};

function parseSpecNumber(spec, fallback) {
  const match = String(spec ?? "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : fallback;
}

function roundMoney(value) {
  return Number((Number(value) || 0).toFixed(2));
}

function clampInteger(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function normalizeMockTiers(tiers, fallback) {
  if (!tiers || typeof tiers !== "object") return fallback;
  const next = {};
  for (const key of Object.keys(MOCK_TIER_DEFAULTS)) {
    const meta = tiers[key];
    if (!meta) continue;
    next[key] = {
      label: String(meta.label || MOCK_TIER_DEFAULTS[key].label).trim(),
      price: Math.max(0, roundMoney(meta.price)),
    };
  }
  return Object.keys(next).length > 0 ? next : fallback;
}

function nextMockHallId() {
  let max = 0;
  hallsData.forEach((hall) => {
    const match = String(hall.id || "").match(/(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  });
  return `hall_${String(max + 1).padStart(2, "0")}`;
}

function validSeatIds(matrix) {
  const ids = new Set();
  (matrix?.rows || []).forEach((row) => {
    for (let col = 1; col <= (Number(matrix?.columns) || 0); col += 1) {
      ids.add(`${row}${col}`);
    }
  });
  return ids;
}

/**
 * Builds the stored hall layout from the documented AuditoriumRequest fields
 * (same payload live POST/PUT /auditoriums receives) merged over `existing`.
 */
function buildMockHall(payload, existing) {
  const name = String(payload.name ?? existing?.name ?? "").trim();
  if (!name) {
    throw new Error("Auditorium name is required.");
  }
  if (name.length > 50) {
    throw new Error("Auditorium name must be 50 characters or fewer.");
  }
  if (!/[a-z0-9]/i.test(name)) {
    throw new Error("Auditorium name must contain at least one letter or number.");
  }
  const code = String(payload.code ?? existing?.code ?? "").trim();
  if (code.length > 20) {
    throw new Error("Auditorium code must be 20 characters or fewer.");
  }
  const tag = String(payload.tag ?? existing?.tag ?? "Standard").trim().slice(0, 50);
  const curvedScreenLabel = String(
    payload.curvedScreenLabel ?? existing?.curvedScreenLabel ?? "",
  )
    .trim()
    .slice(0, 100);
  const features = (
    Array.isArray(payload.features)
      ? payload.features
      : existing?.features || []
  )
    .map((feature) => String(feature).trim())
    .filter(Boolean)
    .slice(0, 12);

  const existingRows = existing?.matrix?.rows?.length || 0;
  const existingColumns = Number(existing?.matrix?.columns) || 0;
  const rowCount = clampInteger(
    payload.rowCount ?? existingRows,
    1,
    12,
    existingRows || 8,
  );
  const columnCount = clampInteger(
    payload.columnCount ?? existingColumns,
    1,
    24,
    existingColumns || 16,
  );
  const aisleAfterColumn = clampInteger(
    payload.aisleAfterColumn ??
      existing?.matrix?.aisleAfterColumn ??
      Math.floor(columnCount / 2),
    1,
    Math.max(1, columnCount - 1),
    Math.floor(columnCount / 2),
  );
  const matrix = {
    rows: makeRows(rowCount),
    columns: columnCount,
    aisleAfterColumn,
  };

  const seatSpacingMm = clampInteger(
    payload.seatSpacingMm ??
      existing?.seatSpacingMm ??
      parseSpecNumber(existing?.specs?.spacing, 1000),
    100,
    5000,
    existing?.seatSpacingMm || 1000,
  );
  const aisleWidthMm = clampInteger(
    payload.aisleWidthMm ??
      existing?.aisleWidthMm ??
      parseSpecNumber(existing?.specs?.aisle, 1200),
    100,
    5000,
    existing?.aisleWidthMm || 1200,
  );
  const rawIncline = Number(
    payload.inclineDegrees ??
      existing?.inclineDegrees ??
      parseSpecNumber(existing?.specs?.incline, 15),
  );
  const inclineDegrees = Number.isFinite(rawIncline)
    ? Number(Math.min(45, Math.max(0, rawIncline)).toFixed(1))
    : 15;

  const fallbackTiers =
    existing?.pricingTiers ||
    normalizeMockTiers(payload.pricingTiers, {
      STANDARD: { ...MOCK_TIER_DEFAULTS.STANDARD },
      ADA_ACCESSIBLE: { ...MOCK_TIER_DEFAULTS.ADA_ACCESSIBLE },
    });
  const pricingTiers = normalizeMockTiers(payload.pricingTiers, fallbackTiers);

  const statusKey = String(payload.status ?? existing?.status ?? "ACTIVE")
    .trim()
    .toUpperCase();
  const status = MOCK_STATUS_LABELS[statusKey] || existing?.status || "Active";

  const ids = validSeatIds(matrix);
  const seats = (existing?.seats || []).filter((seat) => ids.has(seat?.id));

  const id =
    existing?.id ||
    String(payload.id || "").trim() ||
    nextMockHallId();
  const resolvedCode =
    code || existing?.code || `HALL ${String(id.match(/(\d+)$/)?.[1] || id).padStart(2, "0")}`;

  return {
    id,
    name,
    code: resolvedCode,
    tag: tag || "Standard",
    status,
    features,
    curvedScreenLabel: curvedScreenLabel || `${name.toUpperCase()} SCREEN`,
    seatSpacingMm,
    aisleWidthMm,
    inclineDegrees,
    specs: {
      spacing: `${seatSpacingMm} mm`,
      aisle: `${aisleWidthMm} mm`,
      incline: `${inclineDegrees}° Rake`,
    },
    pricingTiers,
    matrix,
    seats,
  };
}

function createMockHall(payload = {}) {
  const name = String(payload.name || "").trim();
  const code = String(payload.code || "").trim();
  if (
    name &&
    hallsData.some(
      (hall) => String(hall.name || "").trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    return Promise.reject(new Error(`An auditorium named "${name}" already exists.`));
  }
  if (
    code &&
    hallsData.some(
      (hall) => String(hall.code || "").trim().toLowerCase() === code.toLowerCase(),
    )
  ) {
    return Promise.reject(new Error(`Auditorium code "${code}" is already in use.`));
  }
  try {
    const hall = buildMockHall(payload, null);
    hallsData.push(hall);
    return delay(enrichHall(hall));
  } catch (err) {
    return Promise.reject(err);
  }
}

function updateMockHall(hallId, payload = {}) {
  const index = hallsData.findIndex(
    (hall) => String(hall.id) === String(hallId),
  );
  if (index === -1) {
    return Promise.reject(new Error(`Auditorium ${hallId} not found.`));
  }
  const existing = hallsData[index];
  const name = String(payload.name ?? existing.name ?? "").trim();
  const code = String(payload.code ?? existing.code ?? "").trim();
  const duplicateName = hallsData.some(
    (hall, hallIndex) =>
      hallIndex !== index &&
      String(hall.name || "").trim().toLowerCase() === name.toLowerCase(),
  );
  if (name && duplicateName) {
    return Promise.reject(new Error(`An auditorium named "${name}" already exists.`));
  }
  const duplicateCode = hallsData.some(
    (hall, hallIndex) =>
      hallIndex !== index &&
      code &&
      String(hall.code || "").trim().toLowerCase() === code.toLowerCase(),
  );
  if (duplicateCode) {
    return Promise.reject(new Error(`Auditorium code "${code}" is already in use.`));
  }
  try {
    const merged = buildMockHall(payload, { ...existing, id: existing.id });
    hallsData[index] = merged;
    return delay(enrichHall(merged));
  } catch (err) {
    return Promise.reject(err);
  }
}

function updateMockHallLayout(hallId, layoutPayload) {
  const layout = { ...(layoutPayload || {}) };
  delete layout.totalSeats;
  delete layout.bookableSeats;
  delete layout.calculatedMaxGross;
  delete layout.utilization;
  const index = hallsData.findIndex(
    (hall) => String(hall.id) === String(hallId),
  );
  const merged =
    index >= 0
      ? { ...hallsData[index], ...layout }
      : { id: String(hallId), ...layout };
  if (index >= 0) hallsData[index] = merged;
  else hallsData.push(merged);
  return delay(enrichHall(merged));
}

function getMockGenre(genreId) {
  const found = mockGenres.find(
    (genre) => String(genre.id) === String(genreId),
  );
  if (!found) return Promise.reject(new Error(`Genre ${genreId} not found.`));
  return delay({ ...found });
}

function updateMockGenre(genreId, payload = {}) {
  const found = mockGenres.find(
    (genre) => String(genre.id) === String(genreId),
  );
  if (!found) return Promise.reject(new Error(`Genre ${genreId} not found.`));
  const name = String(payload.name ?? found.name).trim();
  if (!name) return Promise.reject(new Error("Genre name is required."));
  const duplicate = mockGenres.find(
    (genre) =>
      genre.id !== found.id &&
      genre.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    return Promise.reject(new Error("A genre with that name already exists."));
  }
  found.name = name;
  found.description = String(payload.description ?? "").trim();
  return delay({ ...found });
}

function deleteMockGenre(genreId) {
  const index = mockGenres.findIndex(
    (genre) => String(genre.id) === String(genreId),
  );
  if (index === -1) {
    return Promise.reject(new Error(`Genre ${genreId} not found.`));
  }
  mockGenres.splice(index, 1);
  return delay(null);
}

function getMockClassification(classificationId) {
  const found = mockClassifications.find(
    (item) => String(item.id) === String(classificationId),
  );
  if (!found) {
    return Promise.reject(
      new Error(`Classification ${classificationId} not found.`),
    );
  }
  return delay({ ...found });
}

function updateMockClassification(classificationId, payload = {}) {
  const found = mockClassifications.find(
    (item) => String(item.id) === String(classificationId),
  );
  if (!found) {
    return Promise.reject(
      new Error(`Classification ${classificationId} not found.`),
    );
  }
  const code = String(payload.code ?? found.code).trim();
  const name = String(payload.name ?? found.name).trim();
  if (!code || !name) {
    return Promise.reject(
      new Error("Classification code and name are required."),
    );
  }
  const duplicate = mockClassifications.find(
    (item) =>
      item.id !== found.id &&
      (item.code.toLowerCase() === code.toLowerCase() ||
        item.name.toLowerCase() === name.toLowerCase()),
  );
  if (duplicate) {
    return Promise.reject(
      new Error("A classification with that code or name already exists."),
    );
  }
  found.code = code;
  found.name = name;
  found.description = String(payload.description ?? "").trim();
  return delay({ ...found });
}

function deleteMockClassification(classificationId) {
  const index = mockClassifications.findIndex(
    (item) => String(item.id) === String(classificationId),
  );
  if (index === -1) {
    return Promise.reject(
      new Error(`Classification ${classificationId} not found.`),
    );
  }
  mockClassifications.splice(index, 1);
  return delay(null);
}

export {
  createMockClassification,
  createMockGenre,
  createMockHall,
  createMockMovie,
  deleteMockClassification,
  deleteMockGenre,
  deleteMockMovie,
  getMockClassifications,
  getMockGenre,
  getMockGenres,
  getMockHalls,
  getMockMovieById,
  getMockMovies,
  getMockClassification,
  importMockMovies,
  updateMockClassification,
  updateMockGenre,
  updateMockHall,
  updateMockHallLayout,
  updateMockMovie,
};
