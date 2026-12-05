export const RATING_OPTIONS = ["G", "PG", "PG-13", "R", "NC-17"];

export const STATUS_OPTIONS = [
  { value: "NOW_SHOWING", label: "Now Showing" },
  { value: "COMING_SOON", label: "Coming Soon" },
  { value: "ARCHIVED", label: "Archived" },
];

export const FORMAT_OPTIONS = [
  "IMAX Dual Laser",
  "IMAX",
  "Dolby Atmos",
  "70mm",
  "4DX",
  "Standard 2D",
];

export const GENRE_OPTIONS = [
  "Sci-Fi",
  "Action",
  "Adventure",
  "Drama",
  "Biography",
  "Historical",
  "Animation",
  "Family",
  "Comedy",
  "Thriller",
];

export const SAMPLE_IMPORT_CATALOG = [
  {
    id: "mov_import_furiosa",
    title: "Furiosa: A Mad Max Saga",
    slug: "furiosa-a-mad-max-saga",
    posterUrl: "/posters/furiosa.jpg",
    durationMinutes: 148,
    director: "George Miller",
    rating: "R",
    rottenTomatoesScore: 90,
    genres: ["Action", "Adventure", "Sci-Fi"],
    formats: ["IMAX", "Dolby Atmos", "Standard 2D"],
    status: "NOW_SHOWING",
    releaseDate: "2024-05-24",
    synopsis:
      "Young Furiosa is snatched from the Green Place of Many Mothers and must survive the Wasteland while forging a path home.",
    distributor: "Warner Bros",
    revenueSplitPercent: 52,
    dcpStatus: "Ingested",
    runWeeks: 2,
  },
  {
    id: "mov_import_lotr",
    title: "The Lord of the Rings: The Hunt for Gollum",
    slug: "the-lord-of-the-rings-the-hunt-for-gollum",
    posterUrl: "/posters/the-lord-of-the-rings-the-hunt-for-gollum.jpg",
    durationMinutes: 192,
    director: "Andy Serkis",
    rating: "PG-13",
    rottenTomatoesScore: 85,
    genres: ["Action", "Adventure", "Fantasy"],
    formats: ["IMAX", "Dolby Atmos", "Standard 2D"],
    status: "COMING_SOON",
    releaseDate: "2027-12-17",
    synopsis:
      "Gandalf sends Aragorn on a perilous quest to track down Gollum before the One Ring's location reaches Sauron.",
    distributor: "Warner Bros / New Line",
    revenueSplitPercent: null,
    dcpStatus: "Awaiting DCP",
    runWeeks: 0,
  },
  {
    id: "mov_import_man_of_tomorrow",
    title: "Man of Tomorrow",
    slug: "man-of-tomorrow",
    posterUrl: "/posters/man-of-tomorrow.jpg",
    durationMinutes: 150,
    director: "James Gunn",
    rating: "PG-13",
    rottenTomatoesScore: 88,
    genres: ["Action", "Adventure", "Sci-Fi"],
    formats: ["IMAX", "Dolby Atmos", "3D", "Standard 2D"],
    status: "COMING_SOON",
    releaseDate: "2027-07-09",
    synopsis:
      "Superman joins forces with DC heroes to confront the superintelligent alien threat Brainiac.",
    distributor: "DC Studios",
    revenueSplitPercent: null,
    dcpStatus: "Awaiting DCP",
    runWeeks: 0,
  },
];

export function formatCurrency(value, decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value || 0));
}

export function formatCompactCurrency(value) {
  const num = Number(value || 0);
  if (num >= 1000) {
    return `$${(num / 1000).toFixed(1)}k`;
  }
  return formatCurrency(num, 0);
}

export function slugifyTitle(title) {
  return String(title || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getMovieMeta(movie) {
  const isArchived = movie?.status === "ARCHIVED";
  const isComingSoon = movie?.status === "COMING_SOON";
  const hallCount = Number(movie?.hallCount || 0);
  const hallNames = Array.isArray(movie?.hallNames) ? movie.hallNames : [];
  const screeningsPerWeek = Number(movie?.screeningsPerWeek || 0);
  const split =
    movie?.revenueSplitPercent === null ||
    movie?.revenueSplitPercent === undefined
      ? "Split TBC"
      : `${movie.revenueSplitPercent}% Split`;
  const runWeeks = Number(movie?.runWeeks || 0);

  return {
    hallLabel:
      hallCount > 0
        ? `${hallCount} Hall${hallCount === 1 ? "" : "s"}`
        : isArchived
          ? "Vaulted"
          : isComingSoon
            ? "Allocating"
            : "No Screens",
    hallDetail:
      hallNames.length > 0
        ? hallNames.join(", ")
        : isArchived
          ? "Offline SAN"
          : isComingSoon
            ? "Presale window"
            : "Not scheduled",
    screeningsPerWeek,
    runLabel:
      isArchived
        ? "Vaulted Asset"
        : isComingSoon
          ? "Presale Window"
          : runWeeks > 0
            ? `Week ${runWeeks} of run`
            : "Active Run",
    distributor: movie?.distributor || "CineLux Direct",
    splitLabel: isArchived ? "Settled" : runWeeks > 0 ? `${split} / Wk ${runWeeks}` : split,
    dcpStatus: movie?.dcpStatus || (isArchived ? "Archived" : "Awaiting DCP"),
  };
}

export function getPrimaryFormatBadge(formats = []) {
  const joined = formats.join(" ").toLowerCase();
  if (joined.includes("imax")) return "IMAX";
  if (joined.includes("70mm")) return "70MM";
  if (joined.includes("4dx")) return "4DX";
  if (joined.includes("atmos")) return "ATMOS";
  return formats[0] || "2D";
}
