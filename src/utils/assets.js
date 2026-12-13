const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const BASE = import.meta.env.BASE_URL || "/";

/**
 * Resolves a stored asset path (e.g. `/posters/dune-part-two.jpg`) against the
 * build base so the same JSON works when served from `/`, a sub-path, or a
 * `file://` standalone build. Absolute/remote URLs are returned untouched.
 */
export function assetUrl(path) {
  if (!path || typeof path !== "string") return path || "";
  if (ABSOLUTE_URL.test(path) || SCHEME.test(path)) return path;
  const relative = path.replace(/^\.?\//, "");
  const prefix = BASE.endsWith("/") ? BASE : `${BASE}/`;
  return `${prefix}${relative}`.replace(/([^:])\/{2,}/g, "$1/");
}

export default assetUrl;
