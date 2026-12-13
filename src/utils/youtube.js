const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
  "www.youtu.be",
]);
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * Shared YouTube link helpers: movies store a trailer link (never a file), so
 * customers can play it inline and admins can import one when creating a movie.
 */
export function youtubeVideoId(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (YOUTUBE_ID_PATTERN.test(raw)) return raw;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  if (host.endsWith("youtu.be")) {
    return YOUTUBE_ID_PATTERN.test(parts[0] || "") ? parts[0] : null;
  }

  const queryId = url.searchParams.get("v");
  if (queryId && YOUTUBE_ID_PATTERN.test(queryId)) return queryId;

  const markerIndex = parts.findIndex(
    (part) => part === "embed" || part === "shorts" || part === "live",
  );
  const pathId = markerIndex >= 0 ? parts[markerIndex + 1] : null;
  return pathId && YOUTUBE_ID_PATTERN.test(pathId) ? pathId : null;
}

export function isYouTubeTrailerUrl(value) {
  return Boolean(youtubeVideoId(value));
}

export function youtubeEmbedUrl(value, { autoplay = true } = {}) {
  const id = youtubeVideoId(value);
  if (!id) return null;
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  if (autoplay) params.set("autoplay", "1");
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

export function youtubeSearchUrl(title) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${title || "movie"} official trailer`,
  )}`;
}
