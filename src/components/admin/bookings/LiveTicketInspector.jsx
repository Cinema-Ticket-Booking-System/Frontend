import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  ImageDown,
  Mail,
  Phone,
  Printer,
  RotateCcw,
  ScanLine,
  Send,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Unlock,
} from "lucide-react";
import StatusBadge from "../StatusBadge";
import PosterThumbnail from "../movies/PosterThumbnail";
import {
  buildAuditTrail,
  buildQrPayload,
  formatCurrency,
  formatHoldCountdown,
  formatShortDate,
  getAdmissionSummary,
  normalizeBookingStatus,
  resolveSeatRowSummary,
} from "./bookingUtils";

const TRAIL_DOT_CLASSES = {
  emerald: "bg-emerald-400",
  amber: "bg-[#F59E0B]",
  rose: "bg-rose-400",
  slate: "bg-slate-400",
};

/**
 * Live Ticket Inspector (FIX-04 compliant: single bottom customer/payment summary,
 * perforated boarding pass with poster + qrcode.react scanner target, and gate/refund actions).
 */
export default function LiveTicketInspector({
  booking,
  movieMeta = null,
  holdRemainingSeconds = null,
  actionLoading = false,
  onCheckIn,
  onReleaseHold,
  onRequestRefund,
  onResendPass,
  onPrintTicket,
  onDownloadTicketImage,
  onOpenScanner,
  canScan = true,
}) {
  const qrContainerRef = useRef(null);

  if (!booking) return null;

  const status = normalizeBookingStatus(booking.status);
  const admission = getAdmissionSummary(booking);
  const isRefunded = status === "REFUNDED" || admission.fullyRefunded;
  const isHeld = status === "HELD";
  const isPayable = status === "PENDING_PAYMENT" || status === "EXPIRED";
  const isTicketIssued = status === "CONFIRMED";
  const canRefund = booking.canRefund !== false && !isPayable;
  const isCheckedIn = admission.allAdmitted;
  const isPartiallyCheckedIn = admission.partiallyAdmitted;
  const isPartiallyRefunded = admission.partiallyRefunded;
  const qrPayload = buildQrPayload(booking);
  const auditTrail = buildAuditTrail(booking);
  const seatCount = booking.seats?.length || 0;

  const movieMetaLine = movieMeta
    ? `${movieMeta.rating || "PG-13"} • ${movieMeta.durationMinutes || 150}m`
    : "Digital Feature • Atmos 7.1";

  const effectiveHoldSeconds =
    holdRemainingSeconds !== null
      ? holdRemainingSeconds
      : booking.holdExpiresInSeconds ?? 180;

  return (
    <div className="p-3.5 print:p-0 space-y-3.5 print:space-y-0">
      {/* Cinema Perforated Boarding Pass Card (no duplicate top customer block — FIX-04) */}
      <div className="print-avoid-break relative rounded-2xl border border-[#252E42] bg-[#141A26] overflow-hidden shadow-[0_18px_40px_-15px_rgba(0,0,0,0.75)]">
        {/* Ambient Backlight Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 inset-x-8 h-28 rounded-full bg-[#F59E0B]/18 blur-2xl"
        />

        {/* Pass Top Header Bar */}
        <div className="relative px-4 py-2.5 border-b border-[#1E2638]/90 bg-[#0F141F]/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Ticket className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-[#FFC174] truncate">
              CineLux Premiere Pass
            </span>
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#94A3B8] shrink-0">
            {booking.orderId}
          </span>
        </div>

        {/* Movie Poster & Screening Metadata */}
        <div className="relative p-4 space-y-3.5">
          <div className="flex items-start gap-3">
            <PosterThumbnail
              src={movieMeta?.posterUrl}
              title={booking.movieTitle}
              size="md"
            />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-bold text-[#F8FAFC] leading-snug line-clamp-2">
                  {booking.movieTitle}
                </h3>
              </div>
              <p className="text-xs text-[#94A3B8]">{movieMetaLine}</p>
              <div className="pt-0.5">
                <StatusBadge
                  status={booking.format || "IMAX"}
                  label={booking.format}
                />
              </div>
            </div>
          </div>

          {/* Date / Time / Hall Strip */}
          <div className="grid grid-cols-3 divide-x divide-[#1E2638] rounded-xl border border-[#1E2638] bg-[#0B0E14]/75">
            <div className="px-3 py-2 min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Date
              </p>
              <p className="text-xs font-mono font-semibold text-[#F8FAFC] truncate mt-0.5">
                {formatShortDate(booking.date)}
              </p>
            </div>
            <div className="px-3 py-2 min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Time
              </p>
              <p className="text-xs font-mono font-semibold text-[#F8FAFC] tabular-nums truncate mt-0.5">
                {booking.showtime}
              </p>
            </div>
            <div className="px-3 py-2 min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Hall
              </p>
              <p className="text-xs font-mono font-semibold text-[#FFC174] truncate mt-0.5">
                {booking.hall}
              </p>
            </div>
          </div>

          {/* Allocated Seats */}
          <div className="rounded-xl border border-[#1E2638] bg-[#101520] px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                Allocated Seats ({seatCount})
              </p>
              <p className="text-xs font-mono text-[#F8FAFC] truncate mt-0.5">
                {resolveSeatRowSummary(booking.seats)}
              </p>
            </div>
            <div className="flex items-center gap-1 flex-wrap justify-end shrink-0">
              {(booking.seats || []).map((seat) => {
                const refundedSeat = admission.refundedSeats.includes(seat);
                const admittedSeat = admission.admittedSeats.includes(seat);
                return (
                  <span
                    key={seat}
                    title={
                      refundedSeat
                        ? `Seat ${seat} refunded & released`
                        : admittedSeat
                          ? `Seat ${seat} admitted at the gate`
                          : `Seat ${seat} awaiting gate scan`
                    }
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold ${
                      refundedSeat
                        ? "border-rose-500/40 bg-rose-500/10 text-rose-300 line-through"
                        : admittedSeat
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FFC174]"
                    }`}
                  >
                    {seat}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Seamless Perforated Tear Line */}
        <div className="relative h-5 flex items-center bg-gradient-to-b from-[#141A26] to-[#0D111A]">
          <span
            aria-hidden="true"
            className="absolute -left-2.5 w-5 h-5 rounded-full bg-[#111622] shadow-[inset_-1px_0_0_#252E42]"
          />
          <div className="w-full border-t-2 border-dashed border-[#252E42] mx-4" />
          <span
            aria-hidden="true"
            className="absolute -right-2.5 w-5 h-5 rounded-full bg-[#111622] shadow-[inset_1px_0_0_#252E42]"
          />
        </div>

        {/* Live QR Verification Stub (qrcode.react) */}
        <div className="bg-[#0D111A] px-4 pt-3 pb-4 flex flex-col items-center text-center gap-3">
          {isTicketIssued ? (
          <div className="relative p-2 rounded-2xl border border-[#232A38] bg-[#141A26]">
            {/* Scanner Target Corner Accents */}
            <span
              aria-hidden="true"
              className="absolute top-1 left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-[#F59E0B]/80 rounded-tl-sm"
            />
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-[#F59E0B]/80 rounded-tr-sm"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-[#F59E0B]/80 rounded-bl-sm"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-1 right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-[#F59E0B]/80 rounded-br-sm"
            />

            <div
              ref={qrContainerRef}
              className={`relative rounded-xl p-2.5 bg-white shadow-inner ${
                isRefunded ? "opacity-35 grayscale" : ""
              }`}
            >
              <QRCodeSVG
                value={qrPayload}
                size={124}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0B0E14"
                title={`QR ticket ${booking.ticketCode}`}
              />
            </div>

            {isRefunded && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="-rotate-12 px-2.5 py-1 rounded-md border-2 border-rose-500 bg-[#0B0E14]/90 font-mono text-[11px] font-extrabold tracking-widest text-rose-400">
                  REVOKED
                </span>
              </div>
            )}
          </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#232A38] bg-[#141A26] p-6 text-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">No ticket QR</span>
              <p className="text-[11px] text-slate-500 max-w-[180px]">
                {status === "EXPIRED"
                  ? "Payment expired � no ticket was issued for this booking."
                  : status === "PENDING_PAYMENT"
                    ? "Payment pending � QR will be issued after confirmation."
                    : "Ticket QR is issued only after payment is confirmed."}
              </p>
            </div>
          )}

          <div className="space-y-1.5 w-full">
            <p className="text-xs font-mono font-bold tracking-[0.16em] text-[#F8FAFC]">
              {booking.ticketCode}
            </p>

            {isRefunded ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-rose-500/30 bg-rose-500/10 text-[11px] font-mono text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Revoked at {booking.gateValidation?.timestamp || "Box Office"}
                </span>
              </div>
            ) : isHeld ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[11px] font-mono text-[#FFC174]">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Hold expires in {formatHoldCountdown(effectiveHoldSeconds)}
                </span>
              </div>
            ) : isPartiallyRefunded ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-rose-500/30 bg-rose-500/10 text-[11px] font-mono text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {admission.refundedCount}/{admission.purchasedCount} seats
                  refunded • {admission.totalSeats} still valid
                </span>
              </div>
            ) : isPartiallyCheckedIn ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-mono text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {admission.admittedCount}/{admission.totalSeats} seats admitted •{" "}
                  {booking.gateValidation?.turnstile || "Turnstile A"}
                </span>
              </div>
            ) : isCheckedIn ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-mono text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Gate Validated at {booking.gateValidation?.timestamp || "Gate"} •{" "}
                  {booking.gateValidation?.turnstile || "Turnstile A"}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#1E2638] bg-[#141A26] text-[11px] font-mono text-[#94A3B8]">
                <ScanLine className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Ready for turnstile scan</span>
              </div>
            )}
          </div>
        </div>

        {/* Print-only Compact Ticket Holder & Total Stub */}
        <div className="hidden print:flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#1E2638] bg-[#0B0E14] text-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Ticket Holder
            </p>
            <p className="font-semibold text-[#F8FAFC] truncate">
              {booking.customer?.name || "Guest Checkout"}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Total Paid
            </p>
            <p className="font-mono font-bold text-[#FFC174]">
              {formatCurrency(booking.pricingBreakdown?.total)} USD
            </p>
          </div>
        </div>
      </div>

      {/* Single Clean Bottom Customer & Payment Summary (FIX-04) */}
      <section
        aria-label="Customer and payment summary"
        className="print:hidden rounded-xl border border-[#1E2638] bg-[#161B26] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
            Customer & Payment
          </span>
          <StatusBadge
            status={isRefunded ? "refunded" : isHeld ? "pending_auth" : status === "EXPIRED" ? "cancelled" : status === "PENDING_PAYMENT" ? "pending" : "settled"}
            label={isRefunded ? "Refunded" : isHeld ? "Pending Auth" : status === "EXPIRED" ? "Expired" : status === "PENDING_PAYMENT" ? "Pending Payment" : "Settled"}
          />
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F8FAFC] truncate">
              {booking.customer?.name || "Guest Checkout"}
            </span>
            <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
              {booking.source}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[#94A3B8] truncate">
            <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="truncate">{booking.customer?.email || "—"}</span>
          </div>

          {booking.customer?.phone && (
            <div className="flex items-center gap-1.5 text-[#94A3B8]">
              <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="font-mono text-[11px]">
                {booking.customer.phone}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[#94A3B8] pt-1.5 border-t border-[#1E2638]">
            <CreditCard className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="truncate">
              {booking.payment?.method || "Simulated Card"}
            </span>
            <span className="ml-auto font-mono text-[11px] text-slate-400 shrink-0">
              {booking.payment?.transactionId}
            </span>
          </div>
        </div>

        {/* Totals Breakdown */}
        <div className="border-t border-[#1E2638] pt-2.5 space-y-1 text-xs">
          <div className="flex justify-between text-[#94A3B8]">
            <span>Tickets ({seatCount})</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(booking.pricingBreakdown?.subtotal)}
            </span>
          </div>
          <div className="flex justify-between text-[#94A3B8]">
            <span>Format Surcharge & Fees</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(
                Number(booking.pricingBreakdown?.imaxSurcharge || 0) +
                  Number(booking.pricingBreakdown?.serviceFee || 0),
              )}
            </span>
          </div>
          <div className="flex justify-between text-[#94A3B8]">
            <span>Tax (8.25%)</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(booking.pricingBreakdown?.tax)}
            </span>
          </div>
          <div className="flex justify-between items-baseline pt-1.5 border-t border-[#1E2638] text-[#F8FAFC] font-semibold">
            <span>Total Paid</span>
            <span className="font-mono text-sm text-[#FFC174] tabular-nums">
              {formatCurrency(booking.pricingBreakdown?.total)} USD
            </span>
          </div>
        </div>
      </section>

      {/* Action Buttons */}
      <div className="no-print grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={actionLoading || !isTicketIssued}
          onClick={() => {
            const svgEl = qrContainerRef.current?.querySelector("svg") || null;
            onDownloadTicketImage?.(booking, movieMeta, svgEl);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-xs font-semibold text-[#FFC174] hover:bg-[#F59E0B]/20 disabled:opacity-40 transition"
        >
          <ImageDown className="w-3.5 h-3.5" />
          <span>Save Card PNG</span>
        </button>

        <button
          type="button"
          disabled={actionLoading || !isTicketIssued}
          onClick={() => onPrintTicket?.(booking)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/40 hover:text-[#FFC174] disabled:opacity-40 transition"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Ticket</span>
        </button>

        <button
          type="button"
          disabled={isRefunded || isHeld || !isTicketIssued || actionLoading}
          onClick={() => onResendPass?.(booking)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#F8FAFC] hover:border-[#F59E0B]/40 hover:text-[#FFC174] disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Resend Pass</span>
        </button>

        {isHeld ? (
          <button
            type="button"
            disabled={actionLoading || !isTicketIssued}
            onClick={() => onReleaseHold?.(booking)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-amber-500/35 bg-[#F59E0B]/15 text-xs font-semibold text-[#FFC174] hover:bg-[#F59E0B]/25 disabled:opacity-40 transition"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Release Hold</span>
          </button>
        ) : !isPayable && !isCheckedIn && !isRefunded ? (
          <>
            <button
              type="button"
              disabled={actionLoading || !isTicketIssued}
              onClick={() => onCheckIn?.(booking)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] disabled:opacity-40 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {isPartiallyCheckedIn
                  ? `Admit Remaining (${admission.pendingSeats.length})`
                  : "Validate Gate"}
              </span>
            </button>
            {canRefund && (
              <button
                type="button"
                disabled={actionLoading || !isTicketIssued}
                onClick={() => onRequestRefund?.(booking)}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/25 bg-rose-500/10 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isPartiallyRefunded
                    ? `Refund Remaining (${admission.totalSeats})`
                    : "Issue Refund"}
                </span>
              </button>
            )}
          </>
        ) : canRefund && isRefunded ? (
          <button
            type="button"
            disabled={isRefunded || actionLoading}
            onClick={() => onRequestRefund?.(booking)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Refunded</span>
          </button>
        ) : null}
      </div>

      {/* Security Trail */}
      <section
        aria-label="Security trail"
        className="print:hidden rounded-xl border border-[#1E2638] bg-[#161B26] p-3.5 space-y-2.5"
      >
        <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
          Security Trail
        </p>
        <ul className="space-y-2">
          {auditTrail.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="flex items-center gap-2 text-[#F8FAFC] min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    TRAIL_DOT_CLASSES[item.tone] || TRAIL_DOT_CLASSES.slate
                  }`}
                />
                <span className="truncate">{item.title}</span>
              </span>
              <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
                {item.time}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Gate Scanner Ready Footer (T-17 hook) */}
      <div className="no-print rounded-xl border border-[#1E2638] bg-[#0B0E14]/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F8FAFC] truncate">
              Gate Scanner Ready
            </p>
            <p className="text-[11px] font-mono text-[#94A3B8] truncate">
              Turnstile A, B, C Online
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenScanner?.(booking)}
          disabled={!canScan}
          title={
            canScan
              ? "Open the live gate QR scanner"
              : "Scanner or Admin role required"
          }
          className="px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] text-[11px] font-mono font-medium text-[#FFC174] hover:border-[#F59E0B]/50 disabled:opacity-40 disabled:cursor-not-allowed transition shrink-0"
        >
          Open Camera
        </button>
      </div>
    </div>
  );
}