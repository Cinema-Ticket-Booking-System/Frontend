import apiClient from "../apiClient";
import { toLong } from "./helpers";
import * as classificationsApi from "./classificationsApi";
import * as genresApi from "./genresApi";
import {
  mapApiMovie,
  toApiMovieRequest,
  toApiMovieStatus,
} from "./movieMappers";

function buildListParams(params = {}) {
  const query = {
    page: params.page ?? 0,
    size: params.size ?? 100,
  };
  if (params.sort !== undefined) query.sort = params.sort;
  if (params.status && params.status !== "ALL") {
    query.status = toApiMovieStatus(params.status);
  }
  const keyword = params.keyword ?? params.search;
  if (keyword) query.keyword = String(keyword).trim();
  if (params.classificationId !== undefined && params.classificationId !== null) {
    query.classificationId = toLong(params.classificationId);
  }
  if (params.genreId !== undefined && params.genreId !== null) {
    query.genreId = toLong(params.genreId);
  }
  return query;
}

export async function getMovies(params = {}) {
  const query = buildListParams(params);
  const { data } = await apiClient.get("/movies", { params: query });

  if (Array.isArray(data)) return data.map(mapApiMovie);

  const content = Array.isArray(data?.content) ? data.content : [];
  const movies = content.map(mapApiMovie);
  const totalPages = Number(data?.totalPages || 0);
  const canFetchMorePages =
    params.page === undefined && params.size === undefined && totalPages > 1;

  if (canFetchMorePages) {
    for (let page = 1; page < totalPages; page += 1) {
      const response = await apiClient.get("/movies", {
        params: { ...query, page },
      });
      const nextContent = Array.isArray(response.data?.content)
        ? response.data.content
        : [];
      movies.push(...nextContent.map(mapApiMovie));
    }
  }

  return movies;
}

export async function getMovieById(id) {
  try {
    const { data } = await apiClient.get(`/movies/${toLong(id)}`);
    return mapApiMovie(data);
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}

export async function createMovie(payload = {}) {
  const { data } = await apiClient.post(
    "/movies",
    toApiMovieRequest(payload),
  );
  return mapApiMovie(data);
}

export async function updateMovieStatus(id, status) {
  const { data } = await apiClient.patch(`/movies/${toLong(id)}/status`, {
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
    `/movies/${toLong(id)}`,
    toApiMovieRequest(payload),
  );
  return mapApiMovie(data);
}

export async function deleteMovie(id) {
  await apiClient.delete(`/movies/${toLong(id)}`);
  return null;
}

export async function importMovies(list = []) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const [genres, classifications] = await Promise.all([
    genresApi.getGenres(),
    classificationsApi.getClassifications(),
  ]);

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

  const created = [];
  for (const [index, item] of list.entries()) {
    const title = item?.title || `item ${index + 1}`;
    const genreIds =
      Array.isArray(item?.genreIds) && item.genreIds.length > 0
        ? item.genreIds
        : (item?.genres || [])
            .map((name) =>
              genreIdsByName.get(String(name).trim().toLowerCase()),
            )
            .filter((id) => id !== undefined);

    if (genreIds.length === 0) {
      throw new Error(
        `Bulk import "${title}" needs at least one existing genre.`,
      );
    }

    const classificationId =
      item?.classificationId ??
      classificationIdsByLabel.get(
        String(item?.rating || "").trim().toLowerCase(),
      );
    if (classificationId === undefined || classificationId === null) {
      throw new Error(
        `Bulk import "${title}" needs an existing classification.`,
      );
    }

    created.push(
      await createMovie({
        ...item,
        genreIds,
        classificationId,
      }),
    );
  }

  return created;
}
