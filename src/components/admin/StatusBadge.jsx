const STATUS_TONE_MAP = {
  confirmed: "emerald",
  checked_in: "emerald",
  "checked-in": "emerald",
  active: "emerald",
  healthy: "emerald",
  online: "emerald",
  verified: "emerald",
  verified_pass: "emerald",
  available: "emerald",
  now_showing: "emerald",
  on_time: "emerald",
  no_collisions: "emerald",
  ok: "emerald",
  settled: "emerald",
  valid: "emerald",

  held: "amber",
  pending: "amber",
  pending_auth: "amber",
  filling: "amber",
  selling_fast: "amber",
  coming_soon: "amber",
  pre_sale: "amber",
  presale: "amber",
  "pre-sale": "amber",
  scheduled: "amber",
  auto_synced: "amber",
  "auto-synced": "amber",

  sold_out: "rose",
  refunded: "rose",
  cancelled: "rose",
  canceled: "rose",
  revoked: "rose",
  blocked: "rose",
  maintenance: "rose",
  collision: "rose",
  error: "rose",
  expired: "rose",
  offline: "rose",

  imax: "sky",
  vip: "sky",
  atmos: "sky",
  "70mm": "sky",
  info: "sky",
  live: "emerald",

  archived: "slate",
  vaulted: "slate",
  inactive: "slate",
  draft: "slate",
};

const LABEL_OVERRIDES = {
  NOW_SHOWING: "Now Showing",
  COMING_SOON: "Coming Soon",
  CHECKED_IN: "Checked In",
  SOLD_OUT: "Sold Out",
  SELLING_FAST: "Selling Fast",
  PRE_SALE: "Pre-Sale",
  PENDING_AUTH: "Pending Auth",
  NO_COLLISIONS: "No Collisions",
  VERIFIED_PASS: "Verified Pass",
  AUTO_SYNCED: "Auto-Synced",
  ON_TIME: "On Time",
};

const TONE_CLASSES = {
  emerald: {
    pill: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    dot: "bg-emerald-400",
  },
  amber: {
    pill: "bg-[#F59E0B]/15 text-[#FFC174] border-[#F59E0B]/30",
    dot: "bg-[#F59E0B]",
  },
  rose: {
    pill: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    dot: "bg-rose-400",
  },
  sky: {
    pill: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dot: "bg-sky-400",
  },
  slate: {
    pill: "bg-slate-500/15 text-[#94A3B8] border-slate-500/30",
    dot: "bg-slate-400",
  },
};

const SIZE_CLASSES = {
  xs: "px-2 py-0.5 text-[11px] gap-1.5",
  sm: "px-2.5 py-1 text-xs gap-1.5",
};

function normalizeStatusKey(status) {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function formatStatusLabel(status) {
  if (!status) return "Unknown";
  const raw = String(status).trim();
  const upperKey = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (LABEL_OVERRIDES[upperKey]) return LABEL_OVERRIDES[upperKey];
  if (raw.includes("_")) {
    return raw
      .split("_")
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return raw;
}

/**
 * High-contrast status pill for CineLux admin tables, KPIs, and inspectors.
 */
export default function StatusBadge({
  status = "",
  label,
  variant,
  tone,
  dot = false,
  pulse = false,
  icon: Icon = null,
  size = "xs",
  className = "",
}) {
  const normalized = normalizeStatusKey(status);
  const resolvedTone =
    variant || tone || STATUS_TONE_MAP[normalized] || "slate";
  const palette = TONE_CLASSES[resolvedTone] || TONE_CLASSES.slate;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.xs;
  const displayLabel = label ?? formatStatusLabel(status);

  return (
    <span
      className={`inline-flex items-center rounded-full border font-mono font-medium tracking-wide whitespace-nowrap leading-none ${sizeClass} ${palette.pill} ${className}`.trim()}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot} ${
            pulse ? "animate-pulse" : ""
          }`.trim()}
        />
      )}
      {Icon && <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />}
      <span>{displayLabel}</span>
    </span>
  );
}
