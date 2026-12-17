import apiClient from "../apiClient";
import { toLong } from "./helpers";
import * as classificationsApi from "./classificationsApi";
import * as genresApi from "./genresApi";
import {
  mapApiMovie,
  toApiMovieRequest,
  toApiMovieStatus,
} from "./movieMappers";

function buildCatalogParams(params = {}) {
  const query = {};
  if (params.status && params.status !== "ALL") {
    query.status = toApiMovieStatus(params.status);
  }
  const keyword = params.keyword ?? params.search;
  if (keyword) query.search = String(keyword).trim();
  return query;
}

// GET /catalog/movies (public) only accepts status + search; the other UI
// filters are applied client-side below so they stay functional.
export async function getMovies(params = {}) {
  const { data } = await apiClient.get("/catalog/movies", {
    params: buildCatalogParams(params),
  });
  let movies = (Array.isArray(data) ? data : []).map(mapApiMovie);

  if (params.classificationId !== undefined && params.classificationId !== null) {
    const target = String(params.classificationId);
    movies = movies.filter(
      (movie) =>
        movie.classificationId !== null &&
        String(movie.classificationId) === target,
    );
  }

  if (params.genreId !== undefined && params.genreId !== null) {
    try {
      const genres = await genresApi.getGenres();
      const genre = genres.find(
        (item) => String(item.id) === String(params.genreId),
      );
      if (genre) {
        const target = genre.name.toLowerCase();
        movies = movies.filter((movie) =>
          movie.genres.some((name) => name.toLowerCase() === target),
        );
      }
    } catch {
      // Genre lookup is a best-effort enhancement for this client-side filter.
    }
  }

  return movies;
}

export async function getMovieById(id) {
  try {
    const { data } = await apiClient.get(`/catalog/movies/${toLong(id)}`);
    return mapApiMovie(data);
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}

export async function createMovie(payload = {}) {
  const { data } = await apiClient.post(
    "/admin/movies",
    toApiMovieRequest(payload),
  );
  return mapApiMovie(data);
}

export async function updateMovieStatus(id, status) {
  const { data } = await apiClient.put(`/admin/movies/${toLong(id)}`, {
    status: toApiMovieStatus(status),
  });
  return mapApiMovie(data);
}

export async function updateMovie(id, payload = {}) {
  const keys = Object.keys(payload || {}).filter(
    (key) => payload[key] !== undefined,
  );
  if (keys.length === 1 && keys[0] === "status") {
    return updateMovieStatus(id, payload.status);
  }
  const { data } = await apiClient.put(
    `/admin/movies/${toLong(id)}`,
    toApiMovieRequest(payload),
  );
  return mapApiMovie(data);
}

export async function deleteMovie(id) {
  const { data } = await apiClient.delete(`/admin/movies/${toLong(id)}`);
  return data ? mapApiMovie(data) : null;
}

/**
 * POST /admin/movies/import — single bulk upsert `{ movies: [...] }`.
 * The documented endpoint matches existing rows by numeric id or slug.
 */
export async function importMovies(list = []) {
  if (!Array.isArray(list) || list.length === 0) return [];

  let genres = [];
  let classifications = [];
  try {
    [genres, classifications] = await Promise.all([
      genresApi.getGenres(),
      classificationsApi.getClassifications(),
    ]);
  } catch {
    // Lookups are best-effort; the import items still carry genres/rating.
  }

  const genreIdsByName = new Map(
    genres.map((genre) => [String(genre.name).toLowerCase(), genre.id]),
  );
  const classificationIdsByLabel = new Map();
  for (const classification of classifications) {
    if (classification.code) {
      classificationIdsByLabel.set(
        String(classification.code).toLowerCase(),
        classification.id,
      );
    }
    if (classification.name) {
      classificationIdsByLabel.set(
        String(classification.name).toLowerCase(),
        classification.id,
      );
    }
  }

  const movies = list.map((item) => {
    const genreIds =
      Array.isArray(item?.genreIds) && item.genreIds.length > 0
        ? item.genreIds
        : (item?.genres || [])
            .map((name) =>
              genreIdsByName.get(String(name).trim().toLowerCase()),
            )
            .filter((id) => id !== undefined);
    const matchedClassificationId =
      item?.classificationId ??
      classificationIdsByLabel.get(
        String(item?.rating || "").trim().toLowerCase(),
      );

    const mapped = toApiMovieRequest({
      ...item,
      ...(genreIds.length > 0 ? { genreIds } : {}),
      ...(matchedClassificationId !== undefined &&
      matchedClassificationId !== null
        ? { classificationId: matchedClassificationId }
        : {}),
    });

    if (item?.id !== undefined && /^\d+$/.test(String(item.id).trim())) {
      mapped.id = Number(String(item.id).trim());
    }
    if (item?.slug) mapped.slug = String(item.slug).trim();
    return mapped;
  });

  const { data } = await apiClient.post("/admin/movies/import", { movies });
  return (Array.isArray(data) ? data : []).map(mapApiMovie);
}
