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

export const DEFAULT_MOVIE_META = {
  mov_dune_p2: {
    hallLabel: "3 Halls",
    hallDetail: "Hall 1, 3, 5",
    screeningsPerWeek: 18,
    runLabel: "Week 4 of run",
    distributor: "Warner Bros",
    splitLabel: "58% Split / Wk 4",
    dcpStatus: "Ingested",
  },
  mov_oppenheimer: {
    hallLabel: "2 Halls",
    hallDetail: "Grand 1, Hall 4",
    screeningsPerWeek: 12,
    runLabel: "Final 2 Weeks",
    distributor: "Universal",
    splitLabel: "45% Split / Wk 12",
    dcpStatus: "Ingested",
  },
  mov_furiosa: {
    hallLabel: "Allocating",
    hallDetail: "Est. 3 Halls",
    screeningsPerWeek: 0,
    runLabel: "Presale Window Open",
    distributor: "Warner Bros",
    splitLabel: "52% Split / Presale",
    dcpStatus: "KDM Pending",
  },
};

export const SAMPLE_IMPORT_CATALOG = [
  {
    id: "mov_spiderverse_2",
    title: "Spider-Man: Across the Spider-Verse",
    slug: "spider-man-across-the-spider-verse",
    posterUrl: "/posters/spider-verse.jpg",
    durationMinutes: 140,
    director: "Kemp Powers, Joaquim Dos Santos",
    rating: "PG",
    rottenTomatoesScore: 96,
    genres: ["Animation", "Action", "Family"],
    formats: ["Dolby Atmos", "Standard 2D"],
    status: "NOW_SHOWING",
    releaseDate: "2024-06-02",
    grossVelocity: 61220,
    avgOccupancyRate: 71.0,
    synopsis:
      "Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.",
    hallLabel: "2 Halls",
    hallDetail: "Hall 2, 6",
    screeningsPerWeek: 10,
    runLabel: "Matinee Prime",
    distributor: "Sony Pictures",
    splitLabel: "50% Split / Wk 3",
    dcpStatus: "Ingested",
  },
  {
    id: "mov_interstellar_10yr",
    title: "Interstellar (Special Edition)",
    slug: "interstellar-special-edition",
    posterUrl: "/posters/interstellar.jpg",
    durationMinutes: 169,
    director: "Christopher Nolan",
    rating: "PG-13",
    rottenTomatoesScore: 92,
    genres: ["Sci-Fi", "Drama"],
    formats: ["IMAX Dual Laser", "70mm"],
    status: "NOW_SHOWING",
    releaseDate: "2024-12-06",
    grossVelocity: 38900,
    avgOccupancyRate: 99.1,
    synopsis:
      "10th Anniversary IMAX 70mm re-release following a team of explorers traveling through a wormhole in space to ensure humanity's survival.",
    hallLabel: "1 Hall",
    hallDetail: "IMAX Dome",
    screeningsPerWeek: 4,
    runLabel: "7 Days Remaining",
    distributor: "Paramount",
    splitLabel: "60% Split / Event",
    dcpStatus: "Ingested",
  },
  {
    id: "mov_deadpool_wolverine",
    title: "Deadpool & Wolverine",
    slug: "deadpool-and-wolverine",
    posterUrl: "/posters/deadpool-wolverine.jpg",
    durationMinutes: 127,
    director: "Shawn Levy",
    rating: "R",
    rottenTomatoesScore: 88,
    genres: ["Action", "Comedy"],
    formats: ["IMAX", "Dolby Atmos", "4DX"],
    status: "COMING_SOON",
    releaseDate: "2024-07-26",
    grossVelocity: 14380,
    avgOccupancyRate: 0,
    synopsis:
      "Wolverine is recovering from his injuries when he crosses paths with the loudmouth Deadpool. They team up to defeat a common enemy.",
    hallLabel: "Pending Lock",
    hallDetail: "Showtimes unlock Jun 15",
    screeningsPerWeek: 0,
    runLabel: "Teaser campaign live",
    distributor: "Disney / Marvel",
    splitLabel: "55% Split / Lock",
    dcpStatus: "Media Loaded",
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
  const preset = DEFAULT_MOVIE_META[movie?.id] || {};
  const isArchived = movie?.status === "ARCHIVED";
  const isComingSoon = movie?.status === "COMING_SOON";
  return {
    hallLabel:
      movie?.hallLabel ||
      preset.hallLabel ||
      (isArchived ? "Vaulted" : isComingSoon ? "Allocating" : "2 Halls"),
    hallDetail:
      movie?.hallDetail ||
      preset.hallDetail ||
      (isArchived ? "Offline SAN" : isComingSoon ? "Est. Halls" : "Hall 1, 2"),
    screeningsPerWeek:
      movie?.screeningsPerWeek ??
      preset.screeningsPerWeek ??
      (isArchived || isComingSoon ? 0 : 12),
    runLabel:
      movie?.runLabel ||
      preset.runLabel ||
      (isArchived
        ? "Vaulted Asset"
        : isComingSoon
          ? "Presale Window"
          : "Active Run"),
    distributor: movie?.distributor || preset.distributor || "CineLux Direct",
    splitLabel:
      movie?.splitLabel ||
      preset.splitLabel ||
      (isArchived ? "Settled" : "50% Split / Std"),
    dcpStatus:
      movie?.dcpStatus ||
      preset.dcpStatus ||
      (isArchived ? "Archived" : "Ingested"),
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
