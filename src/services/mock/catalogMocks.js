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

export {
  createMockMovie,
  deleteMockMovie,
  getMockHalls,
  getMockMovieById,
  getMockMovies,
  importMockMovies,
  updateMockHallLayout,
  updateMockMovie,
};
