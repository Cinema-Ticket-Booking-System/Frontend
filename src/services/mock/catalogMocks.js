import hallsData from "../../data/halls.json";
import moviesData from "../../data/movies.json";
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

function updateMockHallLayout(hallId, layoutPayload) {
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
  updateMockHallLayout,
  updateMockMovie,
};
