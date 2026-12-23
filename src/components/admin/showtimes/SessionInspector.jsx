import { useState } from "react";
import {
  AlertTriangle,
  Armchair,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock3,
  DollarSign,
  Popcorn,
  RotateCcw,
  Ticket,
  Users,
  X,
} from "lucide-react";
import {
  TURNAROUND_MINUTES,
  formatCurrency,
  getSessionGeometry,
  getSessionGross,
  normalizeSessionStatus,
} from "./showtimeUtils";

const DEFAULT_VIP_PODS = 8;
const FNB_YIELD_RATIO = 0.162;

const TILE_TONES = {
  emerald: { value: "text-emerald-300", bar: "bg-emerald-400" },
  amber: { value: "text-[#FFC174]", bar: "bg-[#F59E0B]" },
  sky: { value: "text-sky-300", bar: "bg-sky-400" },
  slate: { value: "text-[#F8FAFC]", bar: "bg-slate-400" },
};

function getBookedSeats(session, capacity) {
  const occupancy = Math.max(
    0,
    Math.min(100, Number(session?.occupancyPercent) || 0),
  );
  return Math.round((Number(capacity) || 0) * (occupancy / 100));
}

function getFnbYield(session, gross) {
  if (Number.isFinite(Number(session?.foodAndBeverageYield))) {
    return Number(session.foodAndBeverageYield);
  }
  return Math.round(gross * FNB_YIELD_RATIO);
}

function MetricTile({ label, value, meta, progress, tone = "slate", icon: Icon }) {
  const palette = TILE_TONES[tone] || TILE_TONES.slate;
  return (
    <div className="rounded-lg border border-[#1E2638] bg-[#0B0E14]/60 px-3 py-2.5 min-w-0">
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[9px] font-mono font-semibold uppercase tracking-[0.12em] text-slate-500 truncate">
          {label}
        </span>
        {Icon && (
          <Icon className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
        )}
      </div>
      <p
        className={`mt-1 text-sm font-bold tabular-nums whitespace-nowrap ${palette.value}`}
      >
        {value}
      </p>
      {Number.isFinite(progress) && (
        <span
          aria-hidden="true"
          className="mt-1.5 block h-1 rounded-full bg-[#1E2638] overflow-hidden"
        >
          <span
            className={`block h-full rounded-full ${palette.bar}`}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </span>
      )}
      {meta && (
        <p className="mt-1 text-[10px] font-mono text-[#94A3B8] truncate">
          {meta}
        </p>
      )}
    </div>
  );
}

function ControlToggle({ id, label, description, checked, disabled, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1E2638] bg-[#0B0E14]/60 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-[#F8FAFC] truncate">
          {label}
        </p>
        <p className="text-[10px] font-mono text-[#94A3B8] truncate mt-0.5">
          {description}
        </p>
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]/70 ${
          checked
            ? "border-[#F59E0B]/60 bg-[#F59E0B]/80"
            : "border-[#2A344B] bg-[#1E2638]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute h-3.5 w-3.5 rounded-full transition-all ${
            checked ? "left-[18px] bg-[#0B0E14]" : "left-0.5 bg-[#94A3B8]"
          }`}
        />
      </button>
    </div>
  );
}

/**
 * Right-hand Session Inspector (T-27): occupancy/revenue metrics, editable base
 * price, VIP pod reserve and cleaning buffer controls, and the session action deck.
 */
export default function SessionInspector({
  session,
  hall,
  movie = null,
  timelineWindow = {},
  collision = false,
  onUpdateSession,
  onReschedule,
  onCancelSession,
  onRestoreSession,
  onOpenSeatMap,
  onOpenForSale,
  canRestoreSession = true,
  supportsAdvancedControls = true,
  supportsSeatMap = true,
  mockMode = true,
}) {
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  const [priceError, setPriceError] = useState("");
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  if (!session || !hall) return null;

  const status = normalizeSessionStatus(session.status);
  const cancelled = status === "CANCELLED";
  const capacity = Number(hall.capacity) || 0;
  const metricsAvailable = !session.availabilityUnknown;
  const bookedSeats = metricsAvailable ? getBookedSeats(session, capacity) : null;
  const occupancy = metricsAvailable
    ? Math.max(0, Math.min(100, Number(session.occupancyPercent) || 0))
    : null;
  const gross = metricsAvailable ? getSessionGross(session, capacity) : null;
  const fnbYield = metricsAvailable ? getFnbYield(session, gross) : null;
  const geometry = getSessionGeometry(session, timelineWindow);
  const vipPods = Number.isFinite(Number(session.vipPodReserve))
    ? Number(session.vipPodReserve)
    : DEFAULT_VIP_PODS;
  const hasBuffer = Number.isFinite(Number(session.cleaningBufferMinutes));
  const bufferMinutes = hasBuffer
    ? Number(session.cleaningBufferMinutes)
    : TURNAROUND_MINUTES;
  const fnbPerSeat =
    bookedSeats > 0 ? fnbYield / bookedSeats : Number(session.basePrice) || 0;

  const startEditingPrice = () => {
    setPriceDraft((Number(session.basePrice) || 0).toFixed(2));
    setPriceError("");
    setEditingPrice(true);
  };

  const commitPrice = async () => {
    const next = Number(priceDraft);
    if (!Number.isFinite(next) || next <= 0) {
      setPriceError("Enter a base price greater than $0.");
      return;
    }
    const rounded = Math.round(next * 100) / 100;
    const updated = await onUpdateSession?.(session.id, {
      basePrice: rounded,
    });
    if (updated === false) return;
    setEditingPrice(false);
    setPriceError("");
  };

  return (
    <div className="p-3.5 space-y-3.5">
      {/* Film Visual Card Header */}
      <div className="relative rounded-xl border border-[#252E42] bg-[#141A26] overflow-hidden">
        {movie?.posterUrl && !posterFailed && (
          <img
            src={movie.posterUrl}
            alt=""
            aria-hidden="true"
            onError={() => setPosterFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-top opacity-35"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#111622] via-[#111622]/85 to-[#111622]/30"
        />
        <div className="relative p-3 space-y-1">
          <p className="text-[9px] font-mono font-semibold uppercase tracking-[0.16em] text-[#FFC174]">
            Now Programming
          </p>
          <h3 className="text-[15px] font-bold text-[#F8FAFC] leading-snug line-clamp-2">
            {session.movieTitle}
          </h3>
          <p className="text-[10px] font-mono text-[#94A3B8] truncate">
            {movie?.rating || "PG-13"} · {movie?.durationMinutes || 150}m ·{" "}
            {hall.hallName} ({hall.tag})
          </p>
          <div className="flex items-center gap-1.5 pt-1 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#2A344B] bg-[#0B0E14]/80 px-2 py-0.5 text-[10px] font-mono text-[#CBD5E1]">
              <Clock3 className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
              {session.startTime}–{session.endTime} ({geometry.durationMinutes}m)
            </span>
          </div>
        </div>
      </div>

      {/* Session Health Banners */}
      {cancelled && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 flex items-start gap-2">
          <X className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-rose-200">
              Session cancelled
            </p>
            <p className="text-[10px] font-mono text-rose-300/80">
              Seats released · refunds queue in the Bookings ledger
            </p>
          </div>
        </div>
      )}

      {collision && !cancelled && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 flex items-start gap-2">
          <AlertTriangle
            className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="text-[11px] text-rose-200">
            Turnaround conflict with the previous session in this auditorium.
          </p>
        </div>
      )}

      {/* Key Performance Metrics Grid */}
      <div className="grid grid-cols-2 gap-2">
        <MetricTile
          label="Seats Sold"
          value={metricsAvailable ? `${bookedSeats}/${capacity}` : "—"}
          meta={
            metricsAvailable
              ? `${Math.max(0, capacity - bookedSeats)} bookable left`
              : "Live sales data unavailable"
          }
          progress={occupancy}
          tone="slate"
          icon={Users}
        />
        <MetricTile
          label="Occupancy"
          value={metricsAvailable ? `${occupancy}%` : "—"}
          meta={
            metricsAvailable
              ? occupancy >= 100
                ? "Sold out"
                : "Live seat map"
              : "Not provided by API"
          }
          progress={occupancy}
          tone="amber"
          icon={Ticket}
        />
        <MetricTile
          label="Gross Revenue"
          value={metricsAvailable ? formatCurrency(gross) : "—"}
          meta={metricsAvailable ? `+${formatCurrency(fnbYield)} F&B` : "Not provided by API"}
          tone="emerald"
          icon={DollarSign}
        />
        <MetricTile
          label="F&B Yield"
          value={metricsAvailable ? formatCurrency(fnbYield) : "—"}
          meta={
            metricsAvailable
              ? `avg ${formatCurrency(fnbPerSeat, 2)} / seat`
              : "Not provided by API"
          }
          tone="sky"
          icon={Popcorn}
        />
      </div>

      {/* Session Controls */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            Session Controls
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
            {mockMode ? "Auto-synced" : "Live API"}
          </span>
        </div>

        {/* Editable Base Price */}
        <div className="rounded-lg border border-[#1E2638] bg-[#0B0E14]/60 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              id="session-base-price-label"
              className="text-[11px] font-semibold text-[#F8FAFC]"
            >
              Base Price
            </span>
            {!editingPrice && (
              <button
                type="button"
                onClick={startEditingPrice}
                disabled={cancelled}
                className="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-[#FFC174] hover:text-[#F59E0B] disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                Edit
              </button>
            )}
          </div>

          {editingPrice ? (
            <div className="mt-2 space-y-2">
              <div className="relative">
                <DollarSign
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  id="session-base-price"
                  type="number"
                  aria-labelledby="session-base-price-label"
                  min="0.5"
                  step="0.25"
                  inputMode="decimal"
                  value={priceDraft}
                  onChange={(event) => {
                    setPriceDraft(event.target.value);
                    setPriceError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitPrice();
                    }
                    if (event.key === "Escape") {
                      setEditingPrice(false);
                      setPriceError("");
                    }
                  }}
                  aria-invalid={Boolean(priceError)}
                  aria-describedby={priceError ? "session-price-error" : undefined}
                  className="w-full rounded-lg border border-[#2A344B] bg-[#161B26] pl-7 pr-2 py-1.5 text-xs font-mono text-[#F8FAFC] tabular-nums focus:border-[#F59E0B] focus:outline-none focus:ring-1 focus:ring-[#F59E0B]/50"
                />
              </div>
              {priceError && (
                <p
                  id="session-price-error"
                  role="alert"
                  className="text-[10px] font-mono text-rose-300"
                >
                  {priceError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={commitPrice}
                  className="flex-1 rounded-lg bg-[#F59E0B] px-2 py-1.5 text-[11px] font-semibold text-[#0B0E14] hover:bg-[#D97706] transition"
                >
                  Save price
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPrice(false);
                    setPriceError("");
                  }}
                  className="flex-1 rounded-lg border border-[#2A344B] bg-[#161B26] px-2 py-1.5 text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm font-mono font-bold text-[#F8FAFC] tabular-nums">
              {formatCurrency(session.basePrice, 2)}
              <span className="ml-1.5 text-[10px] font-mono font-normal text-[#94A3B8]">
                per ticket
              </span>
            </p>
          )}
        </div>

        <ControlToggle
          id="session-vip-pods"
          label="VIP Pod Reserve"
          description={
            !supportsAdvancedControls
              ? "Not supported by live API"
              : vipPods > 0
                ? `${vipPods} pods held`
                : "Pods released to general sale"
          }
          checked={vipPods > 0}
          disabled={cancelled || !supportsAdvancedControls}
          onChange={(next) =>
            onUpdateSession?.(session.id, {
              vipPodReserve: next ? DEFAULT_VIP_PODS : 0,
            })
          }
        />

        <ControlToggle
          id="session-cleaning-buffer"
          label="Cleaning Buffer"
          description={
            !supportsAdvancedControls
              ? "Backend uses a fixed 15m buffer"
              : bufferMinutes > 0
                ? `${bufferMinutes}m lock before next slot`
                : "Buffer unlocked"
          }
          checked={bufferMinutes > 0}
          disabled={cancelled || !supportsAdvancedControls}
          onChange={(next) =>
            onUpdateSession?.(session.id, {
              cleaningBufferMinutes: next ? TURNAROUND_MINUTES : 0,
            })
          }
        />
      </section>

      {/* Critical / Safety Operations Action Deck */}
      <section className="space-y-2">
        <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
          Operations
        </h3>
        {String(session.status || "").trim().toLowerCase() === "scheduled" && (
          <button
            type="button"
            onClick={() => onOpenForSale?.(session.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
          >
            Open for Booking (On Sale)
          </button>
        )}


        <button
          type="button"
          onClick={() => onOpenSeatMap?.(session)}
          disabled={!supportsSeatMap}
          title={!supportsSeatMap ? "Live seat-map API is not available." : undefined}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-2 text-xs font-semibold text-[#0B0E14] hover:bg-[#D97706] shadow-[0_0_16px_-6px_rgba(245,158,11,0.6)] transition disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Armchair className="w-3.5 h-3.5" aria-hidden="true" />
          {supportsSeatMap
            ? "Open Interactive Hall Seating Map"
            : "Live Seat Map Unavailable"}
        </button>

        {cancelled && canRestoreSession ? (
          <button
            type="button"
            onClick={() => onRestoreSession?.(session.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Restore Session
          </button>
        ) : cancelled ? (
          <p className="rounded-lg border border-[#1E2638] bg-[#0B0E14]/60 px-3 py-2 text-[10px] text-[#94A3B8]">
            Cancelled showtimes cannot be restored by the live API.
          </p>
        ) : confirmingCancel ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 space-y-2">
            <p className="text-[11px] text-rose-200">
              {mockMode
                ? "Cancel this session and release its seats to the refund queue?"
                : "Cancel this showtime? Process any booking refunds separately."}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmingCancel(false);
                  onCancelSession?.(session.id);
                }}
                className="flex-1 rounded-lg bg-rose-500 px-2 py-1.5 text-[11px] font-semibold text-[#0B0E14] hover:bg-rose-400 transition"
              >
                Cancel session
              </button>
              <button
                type="button"
                onClick={() => setConfirmingCancel(false)}
                className="flex-1 rounded-lg border border-[#2A344B] bg-[#161B26] px-2 py-1.5 text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
              >
                Keep session
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onReschedule?.(session)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2A344B] bg-[#161B26] px-2 py-2 text-[11px] font-medium text-[#F8FAFC] hover:border-[#3A4763] transition"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#94A3B8]" aria-hidden="true" />
              Reschedule
            </button>
            <button
              type="button"
              onClick={() => setConfirmingCancel(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-2 py-2 text-[11px] font-medium text-rose-300 hover:bg-rose-500/15 transition"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              {mockMode ? "Cancel & Refund" : "Cancel Session"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
