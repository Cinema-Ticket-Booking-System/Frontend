const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const MONTH_DAY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const MONTH_DAY_TITLE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export const ALL_FORMATS = "ALL";

export function formatCurrency(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

export function toDateParts(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return { weekday: "", monthDay: "", monthDayTitle: "", full: "" };
  }
  return {
    weekday: WEEKDAY_FORMATTER.format(date).toUpperCase(),
    monthDay: MONTH_DAY_FORMATTER.format(date).toUpperCase(),
    monthDayTitle: MONTH_DAY_TITLE_FORMATTER.format(date),
    full: FULL_DATE_FORMATTER.format(date),
  };
}

export function availabilityInfo(availableSeats) {
  if (
    availableSeats === null ||
    availableSeats === undefined ||
    availableSeats === ""
  ) {
    return {
      key: "unknown",
      label: "Seat availability unavailable",
      text: "text-[#94A3B8]",
      dot: "bg-[#64748B]",
    };
  }
  const seats = Math.max(0, Number(availableSeats || 0));
  if (seats <= 0) {
    return {
      key: "sold-out",
      label: "Sold Out",
      text: "text-[#FB7185]",
      dot: "bg-[#FB7185]",
    };
  }
  if (seats < 10) {
    return {
      key: "filling-fast",
      label: `${seats} seat${seats === 1 ? "" : "s"} left`,
      text: "text-[#FFC174]",
      dot: "bg-[#F59E0B]",
    };
  }
  return {
    key: "available",
    label: `${seats} seats available`,
    text: "text-[#56E5A9]",
    dot: "bg-[#30C88F]",
  };
}

export function pricingPhase(startTime) {
  const [hours, minutes] = String(startTime || "00:00")
    .split(":")
    .map(Number);
  const clock =
    (Number.isFinite(hours) ? hours : 0) * 60 +
    (Number.isFinite(minutes) ? minutes : 0);
  if (clock < 12 * 60) return "Matinee Pricing";
  if (clock < 16 * 60) return "Standard Afternoon";
  if (clock < 19 * 60) return "Prime Time • Peak";
  if (clock < 21 * 60) return "Evening Screening";
  return "Late Night Screening";
}

export function hallFlavour(hall) {
  const tag = String(hall?.tag || "").toLowerCase();
  if (tag.includes("imax")) return "PREMIUM FLAGSHIP";
  if (tag.includes("vip")) return "FIRST CLASS VIP";
  return "MAIN AUDITORIUM";
}

export function formatReleaseYear(releaseDate) {
  const date = new Date(`${releaseDate}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "" : String(date.getUTCFullYear());
}

export function formatRuntime(minutes) {
  const value = Number(minutes || 0);
  return value > 0 ? `${value} MIN` : "";
}

export function scoreLabel(score) {
  const value = Number(score);
  return Number.isFinite(value) && value > 0 ? (value / 10).toFixed(1) : null;
}

export function fanCountLabel(score) {
  const value = Number(score);
  if (!Number.isFinite(value) || value <= 0) return "";
  return `${Math.round(value * 0.52)}k verified fans`;
}

export { youtubeVideoId, youtubeEmbedUrl, youtubeSearchUrl } from "../../../utils/youtube";
