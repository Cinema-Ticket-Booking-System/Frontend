const DELTA_TONE_CLASSES = {
  emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  amber: "bg-[#F59E0B]/15 text-[#FFC174] border-[#F59E0B]/25",
  rose: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  sky: "bg-sky-500/15 text-sky-300 border-sky-500/25",
  slate: "bg-[#181F30] text-[#94A3B8] border-[#1E2638]",
};

const ICON_ACCENT_CLASSES = {
  default: "bg-[#181F30] text-[#94A3B8] border-[#1E2638]",
  amber: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/25",
  emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  rose: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  sky: "bg-sky-500/15 text-sky-400 border-sky-500/25",
};

const PROGRESS_BAR_CLASSES = {
  amber: "bg-[#F59E0B]",
  emerald: "bg-emerald-400",
  sky: "bg-sky-400",
  rose: "bg-rose-400",
};

function resolveDeltaTone(delta, explicitTone) {
  if (explicitTone) return explicitTone;
  const str = String(delta || "").trim();
  if (str.startsWith("-")) return "rose";
  if (str.startsWith("+")) return "emerald";
  return "slate";
}

function normalizeProgress(progress) {
  if (progress === null || progress === undefined) return null;
  if (typeof progress === "number") {
    const clamped = Math.max(0, Math.min(100, progress));
    return { percent: clamped, tone: "amber" };
  }
  if (typeof progress === "object") {
    const max =
      typeof progress.max === "number" && progress.max > 0 ? progress.max : 100;
    const rawValue = typeof progress.value === "number" ? progress.value : 0;
    const clamped = Math.max(0, Math.min(100, (rawValue / max) * 100));
    return {
      percent: clamped,
      tone: progress.tone || "amber",
    };
  }
  return null;
}

/**
 * Operations KPI metric card with bounded horizontal progress bar (FIX-03 safe)
 * and non-wrapping tabular value typography (FIX-05 safe).
 */
export default function KpiCard({
  label,
  value,
  delta,
  deltaTone,
  subtext,
  metaLeft,
  metaRight,
  icon: Icon = null,
  accent = "default",
  progress = null,
  loading = false,
  children = null,
  className = "",
}) {
  const resolvedDeltaTone = resolveDeltaTone(delta, deltaTone);
  const deltaClass =
    DELTA_TONE_CLASSES[resolvedDeltaTone] || DELTA_TONE_CLASSES.slate;
  const iconClass = ICON_ACCENT_CLASSES[accent] || ICON_ACCENT_CLASSES.default;
  const progressInfo = normalizeProgress(progress);

  if (loading) {
    return (
      <div
        className={`rounded-xl border border-[#1E2638] bg-[#111622] p-4 sm:p-5 space-y-3 animate-pulse ${className}`.trim()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="h-3 w-24 rounded bg-[#181F30]" />
          <div className="h-7 w-7 rounded-lg bg-[#181F30]" />
        </div>
        <div className="h-8 w-28 rounded bg-[#181F30]" />
        <div className="h-3 w-36 rounded bg-[#181F30]" />
      </div>
    );
  }

  return (
    <section
      className={`rounded-xl border border-[#1E2638] bg-[#111622] p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0 transition-colors hover:border-[#2A344B] ${className}`.trim()}
    >
      {/* Top Row: Label + Icon */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8] truncate">
          {label}
        </span>

        {Icon && (
          <div
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconClass}`}
            aria-hidden="true"
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {/* Primary Value + Delta Pill */}
      <div className="flex items-baseline justify-between gap-2.5 flex-wrap min-w-0">
        <div className="text-2xl sm:text-[28px] font-bold font-mono tracking-tight text-[#F8FAFC] tabular-nums whitespace-nowrap leading-none">
          {value}
        </div>

        {delta !== undefined && delta !== null && delta !== "" && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-mono font-medium whitespace-nowrap ${deltaClass}`}
          >
            {delta}
          </span>
        )}
      </div>

      {/* Bounded Horizontal Progress Bar (FIX-03: strict relative + overflow-hidden) */}
      {progressInfo && (
        <div
          role="progressbar"
          aria-label={label ? `${label} progress` : "Metric progress"}
          aria-valuenow={Math.round(progressInfo.percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="relative w-full h-1.5 rounded-full bg-[#181F30] overflow-hidden shrink-0"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              PROGRESS_BAR_CLASSES[progressInfo.tone] ||
              PROGRESS_BAR_CLASSES.amber
            }`}
            style={{ width: `${progressInfo.percent}%` }}
          />
        </div>
      )}

      {children}

      {/* Footer Metadata */}
      {(subtext || metaLeft !== undefined || metaRight !== undefined) && (
        <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8] pt-0.5 min-w-0">
          {metaLeft !== undefined || metaRight !== undefined ? (
            <>
              <span className="font-mono text-[11px] truncate">
                {metaLeft}
              </span>
              {metaRight !== undefined && (
                <span className="font-mono text-[11px] text-[#F8FAFC] whitespace-nowrap shrink-0">
                  {metaRight}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-[#94A3B8] truncate">{subtext}</span>
          )}
        </div>
      )}
    </section>
  );
}
