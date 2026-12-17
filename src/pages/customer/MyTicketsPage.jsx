import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Film,
  Loader2,
  MapPin,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { cinemaService } from "../../services/cinemaService";
import MiniTicketPrintModal from "../../components/admin/bookings/MiniTicketPrintModal";
import {
  getAdmissionSummary,
  getRefundSummary,
  getSeatRefund,
  getSeatValidation,
} from "../../components/admin/bookings/bookingUtils";

const TOKEN_REFRESH_SECONDS = 258; // 04:18 initial cycle matching Figma spec

const TIER_LABELS = {
  STANDARD: "Standard Rocker",
  SWEET_SPOT: "Dolby Prime Sweet Spot",
  VIP_RECLINER: "VIP Recliner",
  ADA_ACCESSIBLE: "ADA Accessible",
};

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

function formatCountdown(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function formatShortDate(dateStr) {
  if (!dateStr) return "Date TBC";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function normalizeStatus(status) {
  return String(status || "CONFIRMED").trim().toUpperCase();
}

function getGateBadgeMeta(booking, seatState = null) {
  const status = normalizeStatus(booking?.status);
  if (seatState?.refunded) {
    return {
      label: "REFUNDED • REVOKED",
      shortLabel: "Seat Refunded",
      pillClass: "border-rose-500/40 bg-rose-500/10 text-rose-300",
      dotClass: "bg-rose-400",
    };
  }
  if (status === "REFUNDED" || status === "CANCELLED") {
    return {
      label: "REFUNDED • REVOKED",
      shortLabel: "Refunded",
      pillClass: "border-rose-500/40 bg-rose-500/10 text-rose-300",
      dotClass: "bg-rose-400",
    };
  }
  if (seatState?.admitted) {
    return {
      label: "CHECKED IN • VERIFIED",
      shortLabel: "Completed",
      pillClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      dotClass: "bg-emerald-400",
    };
  }
  if (status === "CHECKED_IN" || booking?.gateValidation?.validated) {
    return {
      label: "CHECKED IN • VERIFIED",
      shortLabel: "Completed",
      pillClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      dotClass: "bg-emerald-400",
    };
  }
  if (status === "HELD") {
    return {
      label: "HOLD LOCKED • PENDING AUTH",
      shortLabel: "Hold Active",
      pillClass: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      dotClass: "bg-amber-400",
    };
  }
  if (status === "PENDING_PAYMENT") {
    return {
      label: "AWAITING KHQR PAYMENT",
      shortLabel: "Payment Pending",
      pillClass: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      dotClass: "bg-amber-400",
    };
  }
  if (status === "EXPIRED") {
    return {
      label: "BOOKING EXPIRED",
      shortLabel: "Expired",
      pillClass: "border-rose-500/40 bg-rose-500/10 text-rose-300",
      dotClass: "bg-rose-400",
    };
  }
  return {
    label: "CONFIRMED BOARDING PASS",
    shortLabel: "Gates Open",
    pillClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    dotClass: "bg-emerald-400",
  };
}

function inferSeatTier(seatId, seatDetails = []) {
  const detail = seatDetails.find((s) => s.id === seatId);
  if (detail?.tier) return detail.tier;
  const row = String(seatId || "").replace(/\d+/g, "").toUpperCase();
  if (row === "G" || row === "H") return "VIP_RECLINER";
  if (row === "D" || row === "E" || row === "F") return "SWEET_SPOT";
  return "STANDARD";
}

function computeSecurityHash(ticketCode, seatId) {
  const seed = `${ticketCode || "TCK"}-${seatId || "A1"}`;
  let acc = 0;
  for (let i = 0; i < seed.length; i += 1) {
    acc = (acc * 31 + seed.charCodeAt(i)) % 0xfffff;
  }
  return acc.toString(16).toUpperCase().padStart(5, "0");
}

function buildSeatQrPayload(booking, seatId, securityHash) {
  return JSON.stringify({
    orderId: booking.orderId,
    ticketCode: `${booking.ticketCode || "TCK"}-${seatId}`,
    seat: seatId,
    showtimeId: booking.showtimeId || "",
    hall: booking.hall,
    showtime: booking.showtime,
    status: booking.status,
    hash: securityHash,
  });
}

function triggerJsonDownload(filename, payloadObj) {
  const blob = new Blob([JSON.stringify(payloadObj, null, 2)], {
    type: "application/vnd.apple.pkpass+json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportSvgElementToPng(svgEl, filename) {
  if (!svgEl) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const padding = 24;
    const size = 280;
    const canvas = document.createElement("canvas");
    canvas.width = size + padding * 2;
    canvas.height = size + padding * 2;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, padding, padding, size, size);
      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function BoardingPassCard({
  booking,
  seatId,
  seatIndex,
  totalPasses,
  movieMeta,
  seatDetails,
  cancelingOrderId,
  onDownloadWalletPass,
  onCancelSeat,
}) {
  const qrWrapRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState(null);
  const [qrRetryKey, setQrRetryKey] = useState(0);
  const ticketEntry =
    booking.ticketEntries?.find((entry) => entry.seatId === seatId) || null;

  useEffect(() => {
    let active = true;
    async function loadProtectedQr() {
      if (!ticketEntry?.id || ticketEntry.checkedIn) {
        if (active) {
          setQrImageUrl(null);
          setQrLoading(false);
          setQrError(null);
        }
        return;
      }
      if (active) {
        setQrLoading(true);
        setQrError(null);
      }
      try {
        const image = await cinemaService.getTicketQrImage(ticketEntry.id);
        if (active) {
          setQrImageUrl(image || null);
          if (!image) setQrError("Protected QR unavailable.");
        }
      } catch (err) {
        if (active) {
          setQrImageUrl(null);
          setQrError(err?.message || "Protected QR unavailable.");
        }
      } finally {
        if (active) setQrLoading(false);
      }
    }
    loadProtectedQr();
    return () => {
      active = false;
    };
  }, [ticketEntry?.id, ticketEntry?.checkedIn, qrRetryKey]);

  const status = normalizeStatus(booking.status);
  const admission = getAdmissionSummary(booking);
  const seatRefunded =
    admission.refundedSeats.includes(seatId) ||
    status === "REFUNDED" ||
    status === "CANCELLED";
  const seatCheckedIn = admission.admittedSeats.includes(seatId);
  const isRefunded = seatRefunded;
  const seatRefund = getSeatRefund(booking, seatId);
  const canCancelSeat =
    booking.canRefund !== false &&
    !seatRefunded &&
    !seatCheckedIn &&
    !["HELD", "CHECKED_IN", "PENDING_PAYMENT", "EXPIRED"].includes(status);
  const seatValidation =
    getSeatValidation(booking, seatId) ||
    (seatCheckedIn ? booking.gateValidation : null);
  const badge = getGateBadgeMeta(booking, {
    admitted: seatCheckedIn,
    refunded: seatRefunded,
  });
  const tierKey = inferSeatTier(seatId, seatDetails);
  const tierLabel = TIER_LABELS[tierKey] || "Standard Rocker";
  const seatDetail = seatDetails.find((s) => s.id === seatId);
  const perTicketShare =
    seatDetail?.price ??
    Number(booking.pricingBreakdown?.total || 0) / Math.max(1, totalPasses);
  const securityHash = computeSecurityHash(booking.ticketCode, seatId);
  const passTicketId = ticketEntry?.ticketCode
    ? ticketEntry.ticketCode
    : ticketEntry?.id
      ? `Ticket #${ticketEntry.id} • Seat ${seatId}`
      : `${booking.ticketCode || booking.orderId}-${seatId}`;
  const qrPayload = ticketEntry?.ticketCode
    ? ticketEntry.ticketCode
    : buildSeatQrPayload(booking, seatId, securityHash);
  const rowChar = String(seatId || "").replace(/\d+/g, "") || "D";
  const isGuestPass = seatIndex > 0;

  const handleCopyTicketId = async () => {
    try {
      await navigator.clipboard.writeText(passTicketId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadQrPng = () => {
    if (qrImageUrl) {
      const link = document.createElement("a");
      link.href = qrImageUrl;
      link.download = `CineLux-${booking.orderId}-${seatId}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }
    const svgEl = qrWrapRef.current?.querySelector("svg");
    exportSvgElementToPng(svgEl, `CineLux-${booking.orderId}-${seatId}.png`);
  };

  return (
    <article className="print-avoid-break relative rounded-2xl border border-[#232A38] bg-[#151A23] overflow-hidden shadow-2xl">
      {/* Subtle top-left glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-12 w-72 h-36 rounded-full bg-amber-500/8 blur-3xl"
      />

      <div className="relative flex flex-col lg:flex-row">
        {/* LEFT PASS BODY (~68%) */}
        <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-5">
          {/* Top Row Status & Branding */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider ${badge.pillClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                {badge.label}
              </span>
              <span className="text-[11px] font-mono text-[#94A3B8]">
                Pass {String(seatIndex + 1).padStart(2, "0")} of{" "}
                {String(totalPasses).padStart(2, "0")}
                {seatRefunded
                  ? " • Seat refunded"
                  : admission.totalSeats > 1 && admission.partiallyAdmitted
                    ? seatCheckedIn
                      ? " • This seat admitted"
                      : ` • Awaiting scan (${admission.admittedCount}/${admission.totalSeats} in)`
                    : ""}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[#94A3B8]">
              <span>
                Gate Turnstile:{" "}
                <strong className="text-[#F8FAFC]">
                  {seatValidation?.turnstile &&
                  seatValidation.turnstile !== "Pending"
                    ? seatValidation.turnstile
                    : booking.gateValidation?.turnstile &&
                        booking.gateValidation.turnstile !== "Pending"
                      ? booking.gateValidation.turnstile
                      : "Not assigned"}
                </strong>
              </span>
            </div>
          </div>

          {/* Mid Section: Title, Specs & Giant Seat Spotlight */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-1">
            <div className="min-w-0 space-y-1.5">
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#FFC174]">
                CINELUX PREMIUM FORMAT ADMISSION
              </p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#F8FAFC] tracking-tight truncate">
                {booking.movieTitle}
              </h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {booking.format || "Format TBC"} •{" "}
                {movieMeta?.rating || "Rating TBC"} •{" "}
                {movieMeta?.durationMinutes
                  ? `${Math.floor(movieMeta.durationMinutes / 60)}h ${
                      movieMeta.durationMinutes % 60
                    }m`
                  : "Runtime TBC"}{" "}
                    • {booking.audioFormat || "Digital Surround"}
              </p>
            </div>

            {/* Seat Giant Spotlight Badge */}
            <div className="shrink-0 rounded-xl border border-amber-500/35 bg-[#0B0E14]/90 px-4 py-3 text-center sm:min-w-[146px]">
              <p className="text-[9px] font-mono uppercase tracking-[0.16em] text-[#94A3B8]">
                RESERVED POSITION
              </p>
              <p className="text-3xl font-mono font-bold text-[#F59E0B] tracking-tight mt-0.5">
                {seatId}
              </p>
              <p className="text-[10px] text-[#FFC174] font-medium mt-0.5 truncate">
                {tierLabel}
              </p>
            </div>
          </div>

          {/* Bottom Grid Coordinates & Meta */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#232A38]">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                AUDITORIUM
              </p>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                {booking.hall || "Hall TBC"}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                Row {rowChar} Plateau
              </p>
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                SCREENING DATE
              </p>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1">
                {formatShortDate(booking.date)}
              </p>
              <p className="text-[11px] font-mono text-[#FFC174] mt-0.5 truncate">
                {booking.showtime || "Time TBC"}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                TICKET HOLDER
              </p>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                {booking.customer?.name || "Guest"}
                {isGuestPass ? " (Guest)" : ""}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                {isGuestPass ? "Companion Pass" : "Primary Purchaser"}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                TIER TYPE
              </p>
              <p className="text-xs font-semibold text-[#F8FAFC] mt-1 truncate">
                {tierLabel}
              </p>
              <p className="text-[11px] font-mono text-[#56E5A9] mt-0.5">
                {seatDetail?.price
                  ? `Base ${formatCurrency(seatDetail.price)}`
                  : `Share ${formatCurrency(perTicketShare)}`}
              </p>
            </div>
          </div>
        </div>

        {/* PERFORATION DIVIDER WITH SEMICIRCLE NOTCHES */}
        <div className="relative flex lg:flex-col items-center justify-center">
          {/* Top / Left semicircle notch */}
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full bg-[#0B0E14] border border-[#232A38] -ml-2.5 lg:ml-0 lg:-mt-2.5 shrink-0 z-10"
          />
          <div className="flex-1 w-full h-px lg:w-px lg:h-full border-t lg:border-t-0 lg:border-l border-dashed border-[#2A3346]" />
          {/* Bottom / Right semicircle notch */}
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full bg-[#0B0E14] border border-[#232A38] -mr-2.5 lg:mr-0 lg:-mb-2.5 shrink-0 z-10"
          />
        </div>

        {/* RIGHT SCANNABLE QR BOARDING GATE PASS SIDECAR (~32%) */}
        <div className="lg:w-[300px] xl:w-[320px] shrink-0 bg-[#111622]/90 p-5 sm:p-6 flex flex-col items-center justify-between gap-4 text-center">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-[#FFC174]">
              TURNSTILE OPTICAL SCAN
            </p>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Hold against glass reader
            </p>
          </div>

          {/* Pure High Contrast White QR Container */}
          <div className="relative">
            <div
              ref={qrWrapRef}
              className={`rounded-xl bg-white p-3.5 shadow-lg transition ${
                isRefunded ? "opacity-35 grayscale" : ""
              }`}
            >
              {qrImageUrl ? (
                <img
                  src={qrImageUrl}
                  alt={`Protected QR pass for seat ${seatId}`}
                  className="w-[136px] h-[136px] object-contain"
                />
              ) : booking.documentedBackend ? (
                <div className="w-[136px] h-[136px] flex flex-col items-center justify-center gap-1.5 text-center text-[10px] font-mono text-slate-600 px-2">
                  {ticketEntry?.checkedIn ? (
                    <span>Pass already used</span>
                  ) : !ticketEntry ? (
                    <span>Ticket not issued</span>
                  ) : qrLoading ? (
                    <span>Loading protected QR…</span>
                  ) : (
                    <>
                      <span>{qrError || "Protected QR unavailable"}</span>
                      <button
                        type="button"
                        onClick={() => setQrRetryKey((k) => k + 1)}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Retry
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <QRCodeSVG
                  value={qrPayload}
                  size={136}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#0B0E14"
                />
              )}
            </div>
            {isRefunded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="rounded-md border border-rose-500/60 bg-[#0B0E14]/90 px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300">
                  VOIDED
                </span>
              </div>
            )}
          </div>

          {/* Monospace Ticket ID with Copy Action */}
          <div className="w-full space-y-1">
            <button
              type="button"
              onClick={handleCopyTicketId}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232A38] bg-[#161B26] px-3 py-1.5 text-xs font-mono font-semibold text-[#F8FAFC] hover:border-amber-500/40 transition"
            >
              <span className="truncate">{passTicketId}</span>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>
            <p className="text-[10px] font-mono text-slate-500">
              Seat {seatId} • Security Hash #{securityHash}
            </p>
          </div>

          {/* Sidecar Action Utilities */}
          <div className="w-full space-y-2 no-print">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isRefunded}
                onClick={() => onDownloadWalletPass(booking, seatId)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F59E0B] px-2.5 py-2 text-[11px] font-bold text-[#0B0E14] hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>Apple Wallet</span>
              </button>

              <button
                type="button"
                disabled={isRefunded}
                onClick={handleDownloadQrPng}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232A38] bg-[#161B26] px-2.5 py-2 text-[11px] font-medium text-slate-200 hover:border-amber-500/40 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Download className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span>Save QR</span>
              </button>
            </div>

            {canCancelSeat && (
              <button
                type="button"
                disabled={cancelingOrderId === booking.orderId}
                onClick={() => onCancelSeat(booking, seatId)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-transparent px-3 py-1.5 text-[11px] font-medium text-slate-400 hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-40 transition"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel Seat {seatId} (Free 45m prior)</span>
              </button>
            )}

            {seatRefunded && (
              <p className="text-center text-[10px] font-mono text-rose-300/80">
                Refunded
                {seatRefund?.amount
                  ? ` • ${formatCurrency(seatRefund.amount)}`
                  : ""}
                {seatRefund?.timestamp ? ` • ${seatRefund.timestamp}` : ""}
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function MyTicketsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const initialNewBooking = location.state?.newBooking || null;
  const initialSeatDetails = Array.isArray(location.state?.seatDetails)
    ? location.state.seatDetails
    : [];
  const justConfirmed = Boolean(location.state?.justConfirmed && initialNewBooking);

  const [bookings, setBookings] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [activeTab, setActiveTab] = useState("upcoming"); // "upcoming" | "past"
  const [selectedOrderId, setSelectedOrderId] = useState(
    initialNewBooking?.orderId || null,
  );
  const [tokenRefreshSec, setTokenRefreshSec] = useState(TOKEN_REFRESH_SECONDS);
  const [toastMessage, setToastMessage] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(null);
  const [cancelingOrderId, setCancelingOrderId] = useState(null);
  const [receiptBooking, setReceiptBooking] = useState(null);
  const [printBooking, setPrintBooking] = useState(null);

  const showToast = useCallback((msg, tone = "emerald") => {
    setToastMessage({ text: String(msg || ""), tone });
  }, []);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const id = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(id);
  }, [toastMessage]);

  // Dynamic token refresh timer
  useEffect(() => {
    const id = setInterval(() => {
      setTokenRefreshSec((prev) => (prev <= 1 ? 300 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Load the signed-in account's bookings & movies via cinemaService
  useEffect(() => {
    if (!isAuthenticated) return undefined;

    let cancelled = false;
    async function loadPortalData() {
      try {
        const [bookingList, movieList] = await Promise.all([
          cinemaService.getMyBookings(),
          cinemaService.getMovies(),
        ]);
        if (cancelled) return;

        let merged = Array.isArray(bookingList) ? [...bookingList] : [];
        if (
          initialNewBooking &&
          !merged.some((b) => b.orderId === initialNewBooking.orderId)
        ) {
          merged = [initialNewBooking, ...merged];
        }

        setBookings(merged);
        setMovies(Array.isArray(movieList) ? movieList : []);
        setLoadError(null);
      } catch (err) {
        if (cancelled) return;
        setLoadError(err?.message || "Unable to load your tickets.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPortalData();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, initialNewBooking, isAuthenticated, user?.id, user?.email]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  };

  // Tickets belong to the signed-in account (accountId, or owner email fallback)
  const userAccountId = user?.id ? String(user.id) : "";
  const userEmail = String(user?.email || "").trim().toLowerCase();
  const scopedBookings = useMemo(
    () =>
      bookings.filter((b) => {
        if (
          userAccountId &&
          b.accountId &&
          String(b.accountId) === userAccountId
        ) {
          return true;
        }
        const ownerEmail = String(b.accountEmail || b.customer?.email || "")
          .trim()
          .toLowerCase();
        return Boolean(userEmail) && ownerEmail === userEmail;
      }),
    [bookings, userAccountId, userEmail],
  );

  const upcomingBookings = useMemo(
    () =>
      scopedBookings.filter((b) => {
        const st = normalizeStatus(b.status);
        return (
          st === "CONFIRMED" ||
          st === "HELD" ||
          st === "PENDING_PAYMENT"
        );
      }),
    [scopedBookings],
  );

  const pastBookings = useMemo(
    () =>
      scopedBookings.filter((b) => {
        const st = normalizeStatus(b.status);
        return (
          st === "CHECKED_IN" ||
          st === "REFUNDED" ||
          st === "CANCELLED" ||
          st === "EXPIRED"
        );
      }),
    [scopedBookings],
  );

  const activeBooking = useMemo(() => {
    if (upcomingBookings.length === 0) return null;
    if (selectedOrderId) {
      const found = upcomingBookings.find((b) => b.orderId === selectedOrderId);
      if (found) return found;
    }
    return upcomingBookings[0];
  }, [upcomingBookings, selectedOrderId]);

  const confirmedBooking = useMemo(() => {
    if (!initialNewBooking) return null;
    return (
      bookings.find(
        (booking) =>
          booking.orderId === initialNewBooking.orderId ||
          booking.bookingCode === initialNewBooking.bookingCode,
      ) || initialNewBooking
    );
  }, [bookings, initialNewBooking]);

  const activeMovieMeta = useMemo(() => {
    if (!activeBooking || movies.length === 0) return null;
    return (
      movies.find((m) => m.id === activeBooking.movieId) ||
      movies.find(
        (m) =>
          m.title.toLowerCase() ===
          String(activeBooking.movieTitle || "").toLowerCase(),
      ) ||
      null
    );
  }, [activeBooking, movies]);

  const findMovieForBooking = useCallback(
    (booking) =>
      movies.find((m) => m.id === booking?.movieId) ||
      movies.find(
        (m) =>
          m.title.toLowerCase() ===
          String(booking?.movieTitle || "").toLowerCase(),
      ) ||
      null,
    [movies],
  );

  const activeAdmission = activeBooking
    ? getAdmissionSummary(activeBooking)
    : null;
  const activePassCount = activeAdmission?.totalSeats || 0;
  const activeSeatRefunds = activeAdmission ? getRefundSummary(activeBooking) : null;
  const activeCancellableSeats =
    activeBooking && activeBooking.canRefund !== false
      ? activeAdmission.activeSeats.filter(
          (seat) => !activeAdmission.admittedSeats.includes(seat),
        )
      : [];

  const handleDownloadWalletPass = (booking, seatId = null) => {
    const seatsToExport = seatId ? [seatId] : booking.seats || [];
    const suffix = seatId ? `-${seatId}` : "-ALL";
    triggerJsonDownload(`CineLux-${booking.orderId}${suffix}.pkpass.json`, {
      formatVersion: 1,
      passTypeIdentifier: "pass.com.cinelux.boarding",
      organizationName: "CineLux Multiplex Theatres",
      serialNumber: `${booking.ticketCode || booking.orderId}${suffix}`,
      description: `${booking.movieTitle} Boarding Pass`,
      eventTicket: {
        orderId: booking.orderId,
        movieTitle: booking.movieTitle,
        format: booking.format,
        hall: booking.hall,
        date: booking.date,
        showtime: booking.showtime,
        seats: seatsToExport,
        holder: booking.customer?.name || "Guest",
        totalPaid: booking.pricingBreakdown?.total || 0,
      },
    });
    showToast(
      seatId
        ? `Wallet pass downloaded for Seat ${seatId} (${booking.orderId}).`
        : `Wallet bundle downloaded for ${seatsToExport.length} pass${
            seatsToExport.length === 1 ? "" : "es"
          }.`,
    );
  };

  const getCancellableSeats = useCallback(
    (booking) => {
      const admission = getAdmissionSummary(booking);
      const status = normalizeStatus(booking?.status);
      if (
        booking?.canRefund === false ||
        ["REFUNDED", "CANCELLED", "PENDING_PAYMENT", "EXPIRED"].includes(status)
      ) {
        return [];
      }
      return admission.activeSeats.filter(
        (seat) => !admission.admittedSeats.includes(seat),
      );
    },
    [],
  );

  const requestCancelSeat = (booking, seatId) => {
    setConfirmCancel({ booking, seatIds: [seatId] });
  };

  const requestCancelAll = (booking) => {
    const seatIds = getCancellableSeats(booking);
    if (seatIds.length === 0) {
      showToast("No refundable seats remain on this order.", "rose");
      return;
    }
    setConfirmCancel({ booking, seatIds });
  };

  const handleConfirmCancel = async () => {
    if (!confirmCancel || cancelingOrderId) return;
    const { booking, seatIds } = confirmCancel;
    const targetId = booking.orderId;
    if (!seatIds.length) return;
    setCancelingOrderId(targetId);
    try {
      const updated = await cinemaService.refundBooking(
        targetId,
        "Customer self-service cancellation",
        seatIds,
      );
      setBookings((prev) =>
        prev.map((item) => (item.orderId === targetId ? updated : item)),
      );
      setConfirmCancel(null);
      const refund = getRefundSummary(updated);
      const fullyRefunded = normalizeStatus(updated.status) === "REFUNDED";
      showToast(
        fullyRefunded
          ? `Order ${targetId} cancelled. ${seatIds.join(", ")} released & ${formatCurrency(refund.amount)} refunded.`
          : `Seat ${seatIds.join(", ")} cancelled. ${formatCurrency(refund.amount)} refunded — remaining passes stay valid.`,
      );
    } catch (err) {
      showToast(err?.message || "Failed to cancel booking.", "rose");
    } finally {
      setCancelingOrderId(null);
    }
  };

  // Cancellation preview — resolves the refund amount for the selected seats
  const cancelPreview = useMemo(() => {
    if (!confirmCancel) return null;
    const { booking, seatIds } = confirmCancel;
    const admission = getAdmissionSummary(booking);
    const seatRefunds = booking.seatRefunds || {};
    const seatDetails = booking.seatDetails || [];
    const fallbackShare =
      Number(booking.pricingBreakdown?.total || 0) /
      Math.max(1, (booking.seats || []).length);
    const amount = seatIds.reduce((sum, seat) => {
      const refunded = Number(seatRefunds[seat]?.amount || 0);
      if (refunded > 0) return sum + refunded;
      const detail = seatDetails.find((item) => item.id === seat);
      return sum + Number(detail?.price ?? fallbackShare);
    }, 0);
    return {
      booking,
      seatIds,
      amount,
      remainingCount: admission.activeSeats.length - seatIds.length,
      isFullCancel: seatIds.length >= admission.activeSeats.length,
    };
  }, [confirmCancel]);

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="min-h-screen bg-[#0B0E14] relative overflow-hidden pb-16">
      {/* Top Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[820px] h-[320px] rounded-full bg-amber-500/6 blur-3xl no-print"
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 no-print">
          <div
            className={`rounded-xl border bg-[#111622]/95 backdrop-blur px-4 py-3 shadow-2xl flex items-center gap-2.5 text-xs ${
              toastMessage.tone === "rose"
                ? "border-rose-500/40 text-rose-200"
                : "border-emerald-500/40 text-emerald-200"
            }`}
          >
            {toastMessage.tone === "rose" ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      <div
        className={`relative max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6 ${
          printBooking ? "print:hidden" : ""
        }`}
      >
        {/* 1. Header & Navigation Context */}
        <header className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8] no-print">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 hover:text-amber-400 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Movies</span>
            </Link>
            <span className="text-slate-700">/</span>
            <span>Customer Portal</span>
            <span className="text-slate-700">/</span>
            <span className="text-slate-200 font-medium">My Bookings</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F8FAFC] tracking-tight">
                  My Tickets &amp; Digital Passes
                </h1>
                {!loading && !loadError && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-mono font-semibold text-[#56E5A9]">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    {activePassCount > 0
                      ? `${activePassCount} Pass${activePassCount === 1 ? "" : "es"} Active`
                      : `${upcomingBookings.length} Active Order${
                          upcomingBookings.length === 1 ? "" : "s"
                        }`}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#94A3B8] max-w-2xl leading-relaxed">
                Present these single-use encrypted boarding passes directly at
                auditorium turnstile sensors or hand over to theater ushers.
              </p>
            </div>

            {activeBooking && (
              <div className="flex flex-wrap items-center gap-2.5 no-print">
                <button
                  type="button"
                  onClick={() => setPrintBooking(activeBooking)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#232A38] bg-[#151A23] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-500/40 transition"
                >
                  <Printer className="w-4 h-4 text-slate-400" />
                  <span>Print Ticket</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadWalletPass(activeBooking)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-xs font-bold text-[#0B0E14] hover:bg-amber-400 transition shadow-lg shadow-amber-500/10"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Add All to Apple Wallet</span>
                </button>
                {activeCancellableSeats.length > 0 && (
                  <button
                    type="button"
                    disabled={cancelingOrderId === activeBooking.orderId}
                    onClick={() => requestCancelAll(activeBooking)}
                    className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 transition"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>
                      Cancel All{" "}
                      {activeCancellableSeats.length === 1
                        ? "Pass"
                        : `${activeCancellableSeats.length} Passes`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Just Confirmed Banner after Checkout */}
          {justConfirmed && confirmedBooking && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-200">
                    Booking Confirmed —{" "}
                    {confirmedBooking.orderId ||
                      confirmedBooking.bookingCode}
                  </p>
                  <p className="text-[11px] text-emerald-300/80">
                    Encrypted QR passes for{" "}
                    <span className="font-mono font-semibold">
                      {(confirmedBooking.seats || []).join(", ") || "your seats"}
                    </span>{" "}
                    have been issued
                    {confirmedBooking.customer?.email ||
                    user?.email
                      ? ` to ${confirmedBooking.customer?.email || user.email}`
                      : ""}
                    .
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-300">
                {formatCurrency(
                  confirmedBooking.pricingBreakdown?.total ??
                    confirmedBooking.totalAmount,
                  confirmedBooking.currency || "USD",
                )}{" "}
                Paid
              </span>
            </div>
          )}

          {/* Segmented Navigation Tabs & Dynamic Token Refresh */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 no-print">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl border border-[#232A38] bg-[#111622] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("upcoming")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === "upcoming"
                      ? "bg-[#1E2436] text-[#F8FAFC] shadow-sm border border-amber-500/30"
                      : "text-[#94A3B8] hover:text-slate-200"
                  }`}
                >
                  <span>Upcoming Tickets</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                      activeTab === "upcoming"
                        ? "bg-amber-500/20 text-[#FFC174]"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {upcomingBookings.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("past")}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === "past"
                      ? "bg-[#1E2436] text-[#F8FAFC] shadow-sm border border-amber-500/30"
                      : "text-[#94A3B8] hover:text-slate-200"
                  }`}
                >
                  <span>Past &amp; Archive</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                      activeTab === "past"
                        ? "bg-amber-500/20 text-[#FFC174]"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {pastBookings.length}
                  </span>
                </button>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-[#232A38] bg-[#111622] px-3 py-1.5 text-[11px] font-mono text-[#94A3B8] w-fit">
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Encrypted dynamic token refresh:{" "}
                <strong className="text-[#56E5A9] tabular-nums">
                  {formatCountdown(tokenRefreshSec)}
                </strong>
              </span>
            </div>
          </div>
        </header>

        {/* Loading State */}
        {loading && (
          <div className="rounded-2xl border border-[#232A38] bg-[#111622] p-12 flex flex-col items-center justify-center gap-3 text-[#94A3B8]">
            <Loader2 className="w-6 h-6 animate-spin text-[#F59E0B]" />
            <p className="text-sm">Loading your digital boarding passes…</p>
          </div>
        )}

        {/* Error State */}
        {!loading && loadError && (
          <div className="rounded-2xl border border-rose-900/60 bg-rose-950/30 p-8 flex flex-col items-center gap-4 text-center">
            <AlertTriangle className="w-7 h-7 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-rose-200">
                Could not retrieve tickets
              </p>
              <p className="text-xs text-rose-300/80 mt-1">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-800/70 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-900/40 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* UPCOMING TICKETS VIEW */}
        {!loading && !loadError && activeTab === "upcoming" && (
          <div className="space-y-6">
            {upcomingBookings.length === 0 ? (
              <div className="rounded-2xl border border-[#232A38] bg-[#111622] p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
                  <Ticket className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#F8FAFC]">
                    No Upcoming Tickets
                  </h2>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    Pick a movie and reserve your seats to receive instant
                    encrypted QR boarding passes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/movies")}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-xs font-bold text-[#0B0E14] hover:bg-amber-400 transition"
                >
                  Browse Seat Map
                </button>
              </div>
            ) : (
              <>
                {/* Order Switcher when multiple upcoming bookings exist */}
                {upcomingBookings.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mr-1">
                      Select Order:
                    </span>
                    {upcomingBookings.map((order) => {
                      const isSelected =
                        order.orderId === activeBooking?.orderId;
                      const badge = getGateBadgeMeta(order);
                      return (
                        <button
                          key={order.orderId}
                          type="button"
                          onClick={() => setSelectedOrderId(order.orderId)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                            isSelected
                              ? "border-amber-500/60 bg-amber-500/12 text-[#F8FAFC]"
                              : "border-[#232A38] bg-[#151A23] text-[#94A3B8] hover:border-slate-600 hover:text-slate-200"
                          }`}
                        >
                          <span className="font-mono font-semibold text-[#FFC174]">
                            {order.orderId}
                          </span>
                          <span className="truncate max-w-[140px]">
                            {order.movieTitle}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({(order.seats || []).join(", ")})
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2. Active Screening Summary Header Pill Card */}
                {activeBooking && (
                  <section className="rounded-2xl border border-[#232A38] bg-[#151A23] p-4 sm:p-5 shadow-xl">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="w-16 h-24 rounded-xl border border-[#232A38] bg-[#0B0E14] overflow-hidden shrink-0 flex items-center justify-center">
                          {activeMovieMeta?.posterUrl ? (
                            <img
                              src={activeMovieMeta.posterUrl}
                              alt={activeBooking.movieTitle}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Film className="w-6 h-6 text-slate-600" />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase text-[#FFC174]">
                              {activeBooking.format || "Format TBC"}
                            </span>
                            <span className="rounded border border-[#232A38] bg-[#1E2436] px-2 py-0.5 text-[10px] font-mono text-slate-300">
                              {activeBooking.audioFormat || "Digital Surround"}
                            </span>
                            <span className="text-[11px] font-mono text-[#94A3B8]">
                              {activeMovieMeta?.rating || "Rating TBC"} •{" "}
                              {activeMovieMeta?.durationMinutes
                                ? `${Math.floor(
                                    activeMovieMeta.durationMinutes / 60,
                                  )}h ${activeMovieMeta.durationMinutes % 60}m`
                                : "Runtime TBC"}
                            </span>
                          </div>

                          <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                            {activeBooking.movieTitle}
                          </h2>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-amber-400" />
                              {formatShortDate(activeBooking.date)}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono text-slate-200">
                              <Clock className="w-3.5 h-3.5 text-amber-400" />
                              {activeBooking.showtime}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-amber-400" />
                              {activeBooking.hall}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:items-end justify-between gap-2 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-[#232A38]">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider w-fit ${
                            getGateBadgeMeta(activeBooking).pillClass
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              getGateBadgeMeta(activeBooking).dotClass
                            }`}
                          />
                          {getGateBadgeMeta(activeBooking).shortLabel} •{" "}
                          {activeAdmission?.totalSeats || 0} Seat
                          {(activeAdmission?.totalSeats || 0) === 1 ? "" : "s"}{" "}
                          Active
                        </span>

                        <div className="sm:text-right">
                          <p className="text-xs font-mono text-[#94A3B8]">
                            Ref:{" "}
                            <span className="text-[#F8FAFC] font-semibold">
                              {activeBooking.orderId}
                            </span>
                          </p>
                          <p
                            className={`text-sm font-mono font-bold mt-0.5 ${
                              normalizeStatus(activeBooking.status) === "PENDING_PAYMENT"
                                ? "text-amber-300"
                                : "text-[#56E5A9]"
                            }`}
                          >
                            {normalizeStatus(activeBooking.status) === "PENDING_PAYMENT"
                              ? "Amount Due: "
                              : "Total: "}
                            {formatCurrency(
                              activeBooking.pricingBreakdown?.total,
                            )}{" "}
                            {normalizeStatus(activeBooking.status) === "PENDING_PAYMENT"
                              ? "(Payment Pending)"
                              : "(Paid)"}
                          </p>
                          {activeSeatRefunds?.count > 0 && (
                            <p className="text-[11px] font-mono text-rose-300 mt-0.5">
                              Refunded: {formatCurrency(activeSeatRefunds.amount)}{" "}
                              • {activeSeatRefunds.seats.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* 3. Perforated Horizontal Cinema Boarding Pass Tickets */}
                {activeBooking &&
                  (activeBooking.itemsLoadFailed ||
                    activeBooking.ticketsLoadFailed) && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
                      <span>
                        Some booking details (
                        {[
                          activeBooking.itemsLoadFailed && "seat items",
                          activeBooking.ticketsLoadFailed && "issued tickets",
                        ]
                          .filter(Boolean)
                          .join(" and ")}
                        ) could not be loaded from the server.
                      </span>
                      <button
                        type="button"
                        onClick={handleRetry}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 transition"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                {activeBooking &&
                normalizeStatus(activeBooking.status) === "PENDING_PAYMENT" ? (
                  <section className="rounded-2xl border border-amber-500/30 bg-[#151A23] p-6 space-y-3">
                    <div className="flex items-center gap-2.5 text-amber-300">
                      <Clock className="w-5 h-5" />
                      <h3 className="text-base font-bold text-[#F8FAFC]">
                        Awaiting Payment Confirmation
                      </h3>
                    </div>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                      Booking{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {activeBooking.orderId}
                      </span>{" "}
                      is currently <span className="font-mono">PENDING_PAYMENT</span>
                      {(activeBooking.seats || []).length > 0
                        ? ` for seat${activeBooking.seats.length === 1 ? "" : "s"} ${activeBooking.seats.join(", ")}`
                        : ""}
                      . Digital QR boarding passes are issued only after payment
                      is confirmed by the backend.
                    </p>
                    {activeBooking.paymentDeadline && (
                      <p className="text-[11px] font-mono text-slate-400">
                        Payment deadline:{" "}
                        {new Date(activeBooking.paymentDeadline).toLocaleString()}
                      </p>
                    )}
                  </section>
                ) : (
                  activeBooking && (
                    <section className="space-y-5">
                      {(activeBooking.seats || []).map((seatId, idx) => (
                        <BoardingPassCard
                          key={`${activeBooking.orderId}-${seatId}`}
                          booking={activeBooking}
                          seatId={seatId}
                          seatIndex={idx}
                          totalPasses={activeBooking.seats.length}
                          movieMeta={activeMovieMeta}
                          seatDetails={
                            activeBooking.orderId === initialNewBooking?.orderId &&
                            initialSeatDetails.length > 0
                              ? initialSeatDetails
                              : activeBooking.seatDetails || []
                          }
                          cancelingOrderId={cancelingOrderId}
                          onDownloadWalletPass={handleDownloadWalletPass}
                          onCancelSeat={requestCancelSeat}
                        />
                      ))}
                    </section>
                  )
                )}
              </>
            )}

            {/* 4. Cinema Wayfinding & Entry Guidelines (3-Column Bento) */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 no-print">
              <div className="rounded-2xl border border-[#232A38] bg-[#151A23] p-5 space-y-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#F8FAFC]">
                  Turnstile Optical Entry
                </h4>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  Hold your mobile device flat with the QR code centered 3
                  inches over the sensor glass at Gate Turnstile. Keep screen
                  at 80%+ brightness.
                </p>
              </div>

              <div className="rounded-2xl border border-[#232A38] bg-[#151A23] p-5 space-y-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#F8FAFC]">
                  Auditorium Wayfinding
                </h4>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {activeBooking
                    ? `Your seats (${(activeBooking.seats || []).join(
                        ", ",
                      )}) in ${activeBooking.hall} feature unobstructed sightlines and motorized comfort seating.`
                    : "Mid-tier plateau rows feature motorized recliners and direct unobstructed IMAX Dual Laser sightlines."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#232A38] bg-[#151A23] p-5 space-y-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-bold text-[#F8FAFC]">
                  Zero-Fee Cancellation
                </h4>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  Full refunds directly to your original payment method are
                  available up to 45 minutes prior to listed showtime.
                </p>
              </div>
            </section>

            {/* 5. Secondary / Collapsed Past History Preview */}
            {pastBookings.length > 0 && (
              <section className="rounded-2xl border border-[#232A38] bg-[#111622] p-5 space-y-4 no-print">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#F8FAFC]">
                      Past Screening History
                    </h3>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Recent completed gate entries and refunded reservations
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("past")}
                    className="rounded-lg border border-[#232A38] bg-[#151A23] px-3 py-1.5 text-xs font-semibold text-[#FFC174] hover:border-amber-500/40 transition"
                  >
                    View All {pastBookings.length} Past Bookings
                  </button>
                </div>

                <div className="divide-y divide-[#232A38]">
                  {pastBookings.slice(0, 2).map((item) => {
                    const badge = getGateBadgeMeta(item);
                    return (
                      <div
                        key={item.orderId}
                        className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#F8FAFC]">
                              {item.movieTitle}
                            </span>
                            <span className="rounded border border-[#232A38] bg-[#1E2436] px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                              {item.format}
                            </span>
                          </div>
                          <p className="text-xs text-[#94A3B8] mt-1 font-mono">
                            Screened {formatShortDate(item.date)} • {item.hall}{" "}
                            • Seats {(item.seats || []).join(", ")} • Ref:{" "}
                            {item.orderId}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-semibold ${badge.pillClass}`}
                          >
                            {badge.shortLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReceiptBooking(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#161B26] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/40 transition"
                          >
                            <Receipt className="w-3.5 h-3.5 text-amber-400" />
                            <span>View Receipt</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* PAST & ARCHIVE TAB VIEW */}
        {!loading && !loadError && activeTab === "past" && (
          <section className="space-y-4">
            {pastBookings.length === 0 ? (
              <div className="rounded-2xl border border-[#232A38] bg-[#111622] p-10 text-center text-xs text-[#94A3B8]">
                No completed or refunded bookings in your archive yet.
              </div>
            ) : (
              pastBookings.map((item) => {
                const badge = getGateBadgeMeta(item);
                const movieMeta = findMovieForBooking(item);
                return (
                  <article
                    key={item.orderId}
                    className="rounded-2xl border border-[#232A38] bg-[#151A23] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-14 h-20 rounded-xl border border-[#232A38] bg-[#0B0E14] overflow-hidden shrink-0 flex items-center justify-center">
                        {movieMeta?.posterUrl ? (
                          <img
                            src={movieMeta.posterUrl}
                            alt={item.movieTitle}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-5 h-5 text-slate-600" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#F8FAFC] truncate">
                            {item.movieTitle}
                          </h3>
                          <span className="rounded border border-[#232A38] bg-[#1E2436] px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                            {item.format}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-semibold ${badge.pillClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`}
                            />
                            {badge.label}
                          </span>
                        </div>

                        <p className="text-xs text-[#94A3B8] font-mono">
                          {formatShortDate(item.date)} • {item.showtime} •{" "}
                          {item.hall} • Seats {(item.seats || []).join(", ")}
                        </p>

                        <p className="text-[11px] text-slate-500">
                          Order{" "}
                          <span className="font-mono text-slate-300">
                            {item.orderId}
                          </span>{" "}
                          • {item.gateValidation?.turnstile || "Gate Logged"}{" "}
                          {item.gateValidation?.timestamp
                            ? `at ${item.gateValidation.timestamp}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-left md:text-right mr-2">
                        <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Total
                        </p>
                        <p className="text-sm font-mono font-bold text-[#F8FAFC]">
                          {formatCurrency(item.pricingBreakdown?.total)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptBooking(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#232A38] bg-[#161B26] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/40 transition"
                      >
                        <Receipt className="w-3.5 h-3.5 text-amber-400" />
                        <span>View Receipt &amp; QR</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        )}
      </div>

      {/* Cancel Pass / Seat Confirmation Modal */}
      {cancelPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
        >
          <div className="max-w-md w-full rounded-2xl border border-[#232A38] bg-[#111622] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">
                    {cancelPreview.isFullCancel
                      ? "Cancel Booking & Refund?"
                      : cancelPreview.seatIds.length > 1
                        ? "Cancel Selected Passes & Refund?"
                        : "Cancel This Pass & Refund?"}
                  </h3>
                  <p className="text-xs font-mono text-[#94A3B8]">
                    {cancelPreview.booking.orderId} • Seat
                    {cancelPreview.seatIds.length === 1 ? "" : "s"}{" "}
                    {cancelPreview.seatIds.join(", ")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmCancel(null)}
                className="text-slate-500 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#94A3B8] leading-relaxed">
              {cancelPreview.isFullCancel ? (
                <>
                  Cancelling this order will immediately revoke the QR boarding
                  passes for{" "}
                  <strong className="text-slate-200">
                    {cancelPreview.booking.movieTitle}
                  </strong>
                  , release the seats back to the auditorium map, and refund{" "}
                </>
              ) : (
                <>
                  Seat
                  {cancelPreview.seatIds.length === 1 ? " " : "s "}
                  <strong className="text-slate-200">
                    {cancelPreview.seatIds.join(", ")}
                  </strong>{" "}
                  on{" "}
                  <strong className="text-slate-200">
                    {cancelPreview.booking.movieTitle}
                  </strong>{" "}
                  will be revoked and released back to the auditorium map. Your
                  other {cancelPreview.remainingCount} pass
                  {cancelPreview.remainingCount === 1 ? "" : "es"}{" "}
                  {cancelPreview.remainingCount === 1 ? "stays" : "stay"} valid.
                  Refunding{" "}
                </>
              )}
              <strong className="font-mono text-emerald-300">
                {formatCurrency(cancelPreview.amount)}
              </strong>{" "}
              to{" "}
              {cancelPreview.booking.payment?.method || "original method"}.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCancel(null)}
                disabled={Boolean(cancelingOrderId)}
                className="rounded-xl border border-[#232A38] bg-[#161B26] px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                Keep Tickets
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={Boolean(cancelingOrderId)}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {cancelingOrderId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Refunding…
                  </>
                ) : (
                  "Confirm Cancellation"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt & Archived QR Modal */}
      {receiptBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
        >
          <div className="max-w-lg w-full rounded-2xl border border-[#232A38] bg-[#111622] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#232A38]">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                  OFFICIAL ORDER RECEIPT
                </p>
                <h3 className="text-lg font-bold text-[#F8FAFC] mt-0.5">
                  {receiptBooking.movieTitle}
                </h3>
                <p className="text-xs font-mono text-[#94A3B8] mt-0.5">
                  {receiptBooking.orderId} • {receiptBooking.ticketCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptBooking(null)}
                className="rounded-lg border border-[#232A38] bg-[#161B26] p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#232A38] bg-[#151A23] p-3">
                <p className="text-[10px] font-mono uppercase text-slate-500">
                  Screening
                </p>
                <p className="font-semibold text-[#F8FAFC] mt-1">
                  {formatShortDate(receiptBooking.date)} •{" "}
                  {receiptBooking.showtime}
                </p>
                <p className="text-[#94A3B8] mt-0.5">{receiptBooking.hall}</p>
              </div>
              <div className="rounded-xl border border-[#232A38] bg-[#151A23] p-3">
                <p className="text-[10px] font-mono uppercase text-slate-500">
                  Seats &amp; Holder
                </p>
                <p className="font-mono font-semibold text-amber-300 mt-1">
                  {(receiptBooking.seats || []).join(", ")}
                </p>
                <p className="text-[#94A3B8] mt-0.5 truncate">
                  {receiptBooking.customer?.name}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#232A38] bg-[#151A23] p-4 space-y-2 text-xs">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Admissions Subtotal</span>
                <span className="font-mono text-slate-200">
                  {formatCurrency(receiptBooking.pricingBreakdown?.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>IMAX / Format Surcharge</span>
                <span className="font-mono text-slate-200">
                  {formatCurrency(
                    receiptBooking.pricingBreakdown?.imaxSurcharge,
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Digital Processing &amp; Service</span>
                <span className="font-mono text-slate-200">
                  {formatCurrency(receiptBooking.pricingBreakdown?.serviceFee)}
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Tax (8.25%)</span>
                <span className="font-mono text-slate-200">
                  {formatCurrency(receiptBooking.pricingBreakdown?.tax)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#232A38] font-bold text-sm text-[#F8FAFC]">
                <span>Total</span>
                <span className="font-mono text-amber-400">
                  {formatCurrency(receiptBooking.pricingBreakdown?.total)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232A38] bg-[#151A23] p-3.5">
              <div className="space-y-1 text-xs min-w-0">
                <p className="text-[10px] font-mono uppercase text-slate-500">
                  Payment &amp; Gate Log
                </p>
                <p className="text-slate-200 font-medium truncate">
                  {receiptBooking.payment?.method} (
                  {receiptBooking.payment?.transactionId})
                </p>
                <p className="font-mono text-[11px] text-[#94A3B8]">
                  Gate: {receiptBooking.gateValidation?.turnstile || "Pending"}{" "}
                  {receiptBooking.gateValidation?.timestamp || ""}
                </p>
              </div>
              {!receiptBooking.documentedBackend && (
                <div className="rounded-lg bg-white p-2 shrink-0">
                  <QRCodeSVG
                    value={buildSeatQrPayload(
                      receiptBooking,
                      receiptBooking.seats?.[0] || "A1",
                      computeSecurityHash(
                        receiptBooking.ticketCode,
                        receiptBooking.seats?.[0] || "A1",
                      ),
                    )}
                    size={64}
                    bgColor="#FFFFFF"
                    fgColor="#0B0E14"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Mini Thermal / Laser Ticket Print Modal (reused from T-16) */}
      {printBooking && (
        <MiniTicketPrintModal
          booking={printBooking}
          movieMeta={findMovieForBooking(printBooking)}
          onClose={() => setPrintBooking(null)}
        />
      )}
    </div>
  );
}
