import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  X,
} from "lucide-react";
import StatusBadge from "../StatusBadge";
import PosterThumbnail from "../movies/PosterThumbnail";
import { isMockApi } from "../../../services/cinemaService";

const DOCUMENTED_TICKET_CODE_PATTERN = /^TKT-[A-Za-z0-9_-]{43}$/;
import {
  formatShortDate,
  getAdmissionSummary,
  normalizeBookingStatus,
} from "./bookingUtils";

const SCAN_ROLES = ["admin", "scanner"];

const TURNSTILES = ["Turnstile A", "Turnstile B", "Turnstile C"];

const CAMERA_STATUS = {
  idle: { label: "Camera standby", dot: "bg-slate-400" },
  requesting: { label: "Opening camera…", dot: "bg-[#F59E0B] animate-pulse" },
  scanning: { label: "Auto-focus active", dot: "bg-emerald-400 animate-pulse" },
  blocked: { label: "Camera offline", dot: "bg-rose-400" },
};

const RESULT_META = {
  processing: {
    bar: "bg-[#F59E0B]",
    badgeTone: "amber",
    badgeLabel: "Validating",
    title: "VALIDATING TICKET…",
    icon: ScanLine,
    iconClass:
      "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]",
    titleClass: "text-[#FFC174]",
  },
  admitted: {
    bar: "bg-emerald-400",
    badgeTone: "emerald",
    badgeLabel: "Checked In",
    title: "CHECKED IN — ADMIT ENTRY",
    icon: ShieldCheck,
    iconClass:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-400",
    titleClass: "text-emerald-300",
  },
  rejected: {
    bar: "bg-rose-500",
    badgeTone: "rose",
    badgeLabel: "Rejected",
    title: "TICKET REJECTED",
    icon: ShieldAlert,
    iconClass: "border-rose-500/40 bg-rose-500/15 text-rose-400",
    titleClass: "text-rose-300",
  },
};

const AUDIT_DOT = {
  admitted: "bg-emerald-400",
  rejected: "bg-rose-400",
};

function timeStamp() {
  return new Date().toTimeString().slice(0, 8);
}

function shortHallLabel(hall) {
  const value = String(hall || "").trim();
  if (!value) return "Hall 1";
  return value.split("—")[0].trim() || value;
}

function resolveBooking(rawCode, bookings) {
  const code = String(rawCode || "").trim();
  if (!code) return { booking: null, displayCode: "", seat: "" };

  const candidates = [code];
  let parsedSeat = "";
  if (code.startsWith("{")) {
    try {
      const parsed = JSON.parse(code);
      if (parsed?.seat) parsedSeat = String(parsed.seat).trim().toUpperCase();
      [parsed.ticketCode, parsed.orderId, parsed.holdCode]
        .filter(Boolean)
        .forEach((value) => candidates.push(String(value)));
    } catch {
      // Raw QR payload that is not JSON still falls back to a plain code lookup.
    }
  }

  const targets = candidates.map((value) => value.trim().toLowerCase());
  let booking = null;
  let seat = parsedSeat;

  // Documented per-seat tickets carry their own TKT-… credential.
  for (const item of bookings) {
    const matchedTicket = (item.ticketEntries || []).find(
      (entry) =>
        entry.ticketCode &&
        targets.includes(String(entry.ticketCode).trim().toLowerCase()),
    );
    if (matchedTicket) {
      booking = item;
      seat = matchedTicket.seatId || "";
      break;
    }
  }

  if (!booking) {
    booking =
      bookings.find((item) =>
        [item.ticketCode, item.orderId, item.holdCode]
          .filter(Boolean)
          .some((value) => targets.includes(String(value).trim().toLowerCase())),
      ) || null;
  }

  // Per-seat pass IDs look like "<ticketCode>-<seat>" (e.g. TCK-88420-VIP-C4).
  if (!booking) {
    const normalized = code.toUpperCase();
    const seatMatch = bookings.find((item) =>
      (item.seats || []).some(
        (itemSeat) =>
          normalized ===
          `${String(item.ticketCode || "").toUpperCase()}-${String(itemSeat).toUpperCase()}`,
      ),
    );
    if (seatMatch) {
      booking = seatMatch;
      seat =
        (seatMatch.seats || []).find(
          (itemSeat) =>
            normalized ===
            `${String(seatMatch.ticketCode || "").toUpperCase()}-${String(itemSeat).toUpperCase()}`,
        ) || "";
    }
  }

  if (!seat && booking) {
    const normalized = code.toUpperCase();
    seat =
      (booking.seats || []).find((item) =>
        normalized.endsWith(`-${String(item).toUpperCase()}`),
      ) || "";
  }

  return {
    booking,
    displayCode: code.startsWith("{") ? candidates[1] || code : code,
    seat,
  };
}

function DetailField({ label, value, accent = false, className = "" }) {
  return (
    <div className={`min-w-0 rounded-lg border border-[#1E2638] bg-[#0B0E14]/70 px-2.5 py-1.5 ${className}`}>
      <dt className="text-[9px] font-mono uppercase tracking-[0.14em] text-slate-500">
        {label}
      </dt>
      <dd
        className={`mt-0.5 font-mono text-[11px] truncate ${
          accent ? "font-bold text-[#FFC174]" : "text-[#F8FAFC]"
        }`}
      >
        {value || "—"}
      </dd>
    </div>
  );
}

/**
 * T-17 Staff Gate Check-In Scanner — live camera QR viewfinder, manual ticket
 * lookup, high-contrast validation card and session gate audit trail.
 */
export default function GateScannerModal({
  bookings = [],
  initialBooking = null,
  role = "admin",
  checkerName = "Gate Staff",
  auditLog = [],
  onAdmit,
  onLogScan,
  onClose,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const detectorRef = useRef(null);
  const scanTimerRef = useRef(null);
  const requestIdRef = useRef(0);
  const admittingRef = useRef(false);
  const scanHandlerRef = useRef(null);

  const [turnstile, setTurnstile] = useState(TURNSTILES[0]);
  const [cameraState, setCameraState] = useState("idle");
  const [cameraError, setCameraError] = useState("");
  const [codeInput, setCodeInput] = useState(initialBooking?.ticketCode || "");
  const [result, setResult] = useState(null);
  const resultRef = useRef(null);

  const canScan = SCAN_ROLES.includes(String(role || "").toLowerCase());
  const isAdmitting = result?.outcome === "processing";
  const isStreaming = cameraState === "scanning";
  const cameraStatus = CAMERA_STATUS[cameraState] || CAMERA_STATUS.idle;
  const gateLabel = `GATE ${turnstile.replace("Turnstile ", "")}`;
  const hallLabel = shortHallLabel(initialBooking?.hall);
  const viewfinderHint =
    cameraState === "requesting"
      ? "Starting camera…"
      : cameraState === "blocked"
        ? "Camera unavailable"
        : "Tap to Scan";

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    detectorRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    const requestId = requestIdRef.current;
    let timeoutId = null;
    setCameraError("");
    setCameraState("requesting");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera API unavailable in this browser.");
      }

      const DetectorCtor = window.BarcodeDetector;

      const cameraRequest = navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      cameraRequest
        .then((lateStream) => {
          if (requestIdRef.current !== requestId) {
            lateStream.getTracks().forEach((track) => track.stop());
          }
        })
        .catch(() => {});

      const stream = await Promise.race([
        cameraRequest,
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            const timeoutErr = new Error(
              "Camera did not respond — enter the ticket code below.",
            );
            timeoutErr.name = "TimeoutError";
            reject(timeoutErr);
          }, 12000);
        }),
      ]);
      window.clearTimeout(timeoutId);

      if (requestIdRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay guard: the muted inline stream resumes on the next frame.
        }
      }

      let detector = null;
      if (DetectorCtor) {
        try {
          detector = new DetectorCtor({ formats: ["qr_code"] });
        } catch {
          detector = new DetectorCtor();
        }
      }
      detectorRef.current = detector;

      const decodeFrame = async (videoEl) => {
        if (detector) {
          const codes = await detector.detect(videoEl);
          return codes?.[0]?.rawValue || null;
        }
        const frameWidth = videoEl.videoWidth;
        const frameHeight = videoEl.videoHeight;
        if (!frameWidth || !frameHeight) return null;

        const scale = Math.min(1, 640 / frameWidth);
        const canvas =
          canvasRef.current || (canvasRef.current = document.createElement("canvas"));
        canvas.width = Math.round(frameWidth * scale);
        canvas.height = Math.round(frameHeight * scale);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return null;
        context.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(frame.data, canvas.width, canvas.height, {
          inversionAttempts: "dontInvert",
        });
        return decoded?.data || null;
      };

      setCameraState("scanning");

      scanTimerRef.current = window.setInterval(async () => {
        if (requestIdRef.current !== requestId) return;
        const videoEl = videoRef.current;
        if (!videoEl || videoEl.readyState < 2) return;
        try {
          const raw = await decodeFrame(videoEl);
          if (requestIdRef.current !== requestId) return;
          if (!raw) return;
          stopCamera();
          scanHandlerRef.current?.(raw, "camera");
        } catch {
          // Transient decode failures are expected while the frame settles.
        }
      }, 400);
    } catch (err) {
      window.clearTimeout(timeoutId);
      if (requestIdRef.current !== requestId) return;
      setCameraState("blocked");
      const denied =
        err?.name === "NotAllowedError" || err?.name === "SecurityError";
      setCameraError(
        denied
          ? "Camera permission denied — enter the ticket code below."
          : err?.message || "Camera unavailable — use manual lookup.",
      );
    }
  }, [stopCamera]);

  const toggleCamera = () => {
    if (cameraState === "requesting") {
      stopCamera();
      setCameraState("idle");
      setCameraError("Camera request cancelled — use manual lookup if needed.");
      return;
    }
    if (isStreaming) {
      stopCamera();
      setCameraState("idle");
      return;
    }
    startCamera();
  };

  const handleScanValue = useCallback(
    async (rawValue, source = "manual") => {
      const raw = String(rawValue || "").trim();
      if (!raw || admittingRef.current) return;

      const { booking, displayCode, seat } = resolveBooking(raw, bookings);
      const scannedTicketCode = DOCUMENTED_TICKET_CODE_PATTERN.test(raw)
        ? raw
        : null;
      const liveUnmatchedTicket =
        !booking && !isMockApi && Boolean(scannedTicketCode);
      const resolvedCode = scannedTicketCode
        ? scannedTicketCode
        : booking?.documentedBackend
          ? booking.ticketCode || displayCode
          : booking?.ticketCode || displayCode;
      setCodeInput(resolvedCode);

      if (!booking && !liveUnmatchedTicket) {
        const reason = "No ticket matches this code in the ledger.";
        setResult({ outcome: "rejected", booking: null, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      if (liveUnmatchedTicket) {
        admittingRef.current = true;
        setResult({
          outcome: "processing",
          booking: null,
          code: resolvedCode,
          source,
          seatId: "",
        });
        try {
          await onAdmit?.(null, turnstile, null, scannedTicketCode);
          setResult({
            outcome: "admitted",
            booking: null,
            code: resolvedCode,
            source,
            seatId: "",
          });
          onLogScan?.({
            outcome: "admitted",
            code: resolvedCode,
            reason: `${turnstile} unlatched at ${timeStamp()} • Verified by backend`,
            turnstile,
            source,
          });
        } catch (err) {
          const reason = err?.message || "Gate validation failed.";
          setResult({ outcome: "rejected", booking: null, code: resolvedCode, reason, source });
          onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        } finally {
          admittingRef.current = false;
        }
        return;
      }

      const status = normalizeBookingStatus(booking.status);
      if (status === "REFUNDED" || status === "CANCELLED") {
        const reason = "Ticket revoked — refund on file.";
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }
      if (status === "EXPIRED") {
        const reason = "Booking expired — payment was not completed in time.";
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }
      if (status === "PENDING_PAYMENT" || status === "HELD") {
        const reason = "Payment not captured — booking is not confirmed.";
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      const bookingSeats = Array.isArray(booking.seats) ? booking.seats : [];
      const admission = getAdmissionSummary(booking);
      const seatId = seat ? String(seat).trim().toUpperCase() : "";

      if (seatId && !bookingSeats.includes(seatId)) {
        const reason = `Seat ${seatId} is not part of order ${booking.orderId}.`;
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      if (seatId && admission.refundedSeats.includes(seatId)) {
        const reason = `Seat ${seatId} was refunded — pass revoked.`;
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      if (seatId && admission.admittedSeats.includes(seatId)) {
        const seatStamp = booking.gateValidation?.seatValidations?.[seatId];
        const stamp = seatStamp?.timestamp || booking.gateValidation?.timestamp || "earlier";
        const gate = seatStamp?.turnstile || booking.gateValidation?.turnstile || turnstile;
        const reason = `Seat ${seatId} already checked in at ${stamp} • ${gate}.`;
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      if (!seatId && admission.allAdmitted) {
        const stamp = booking.gateValidation?.timestamp || "earlier";
        const gate = booking.gateValidation?.turnstile || turnstile;
        const reason = `All ${admission.totalSeats} seat${
          admission.totalSeats === 1 ? "" : "s"
        } already checked in at ${stamp} • ${gate}.`;
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
        return;
      }

      admittingRef.current = true;
      setResult({ outcome: "processing", booking, code: resolvedCode, source, seatId });
      try {
        const updated = await onAdmit?.(
          booking,
          turnstile,
          seatId || null,
          scannedTicketCode,
        );
        setResult({
          outcome: "admitted",
          booking: updated
            ? booking
              ? { ...booking, ...updated }
              : updated
            : booking,
          code: resolvedCode,
          source,
          seatId,
        });
        onLogScan?.({
          outcome: "admitted",
          code: resolvedCode,
          reason: `${turnstile} unlatched at ${timeStamp()}${
            seatId ? ` • Seat ${seatId}` : " • All remaining seats"
          }`,
          turnstile,
          source,
        });
      } catch (err) {
        const reason = err?.message || "Gate validation failed.";
        setResult({ outcome: "rejected", booking, code: resolvedCode, reason, source });
        onLogScan?.({ outcome: "rejected", code: resolvedCode, reason, turnstile, source });
      } finally {
        admittingRef.current = false;
      }
    },
    [bookings, onAdmit, onLogScan, turnstile],
  );

  useEffect(() => {
    scanHandlerRef.current = handleScanValue;
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    if (!result) return;
    resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [result]);

  const handleManualSubmit = (event) => {
    event.preventDefault();
    if (!codeInput.trim() || isAdmitting) return;
    handleScanValue(codeInput, "manual");
  };

  const handlePreviewRejected = () => {
    const revoked = bookings.find((item) => {
      const status = normalizeBookingStatus(item.status);
      return status === "REFUNDED" || status === "CANCELLED";
    });
    setResult({
      outcome: "rejected",
      booking: revoked || initialBooking || bookings[0] || null,
      code: revoked?.ticketCode || initialBooking?.ticketCode || "TCK-00000-XX",
      reason: "Preview sample — ticket revoked, entry denied.",
      source: "preview",
    });
  };

  const meta = result ? RESULT_META[result.outcome] : null;
  const ResultIcon = meta?.icon;
  const resultAdmission = result?.booking
    ? getAdmissionSummary(result.booking)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gate-scanner-title"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-[430px] max-h-[94vh] sm:max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#1E2638] bg-[#0B0E14] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] overflow-hidden">
        {/* Header — Back, Live Scanner identity, Close */}
        <div className="shrink-0 border-b border-[#1E2638] bg-[#0F141F] px-3.5 py-3 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to bookings ledger"
            className="p-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex-1">
            <h2
              id="gate-scanner-title"
              className="text-[13px] font-mono font-bold uppercase tracking-[0.16em] text-[#F8FAFC]"
            >
              Live Scanner
            </h2>
            <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#94A3B8] truncate">
              {gateLabel} • {hallLabel}
            </p>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#1E2638] bg-[#111622] px-2 py-1 text-[10px] font-mono text-[#94A3B8] shrink-0">
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${cameraStatus.dot}`} />
            {cameraStatus.label}
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#161B26] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5">
          {!canScan ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-1.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-rose-200">
                <CameraOff className="w-4 h-4 shrink-0" />
                Gate scanning restricted
              </p>
              <p className="text-[11px] text-rose-300/90 leading-relaxed">
                Only Gate Scanner and Admin roles can admit tickets. Your current
                role does not have turnstile access.
              </p>
            </div>
          ) : null}

          {/* Staff Camera QR Viewfinder */}
          <section className="rounded-2xl border border-[#1E2638] bg-[#0F141F] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#1E2638]">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                <Camera className="w-3.5 h-3.5 text-[#F59E0B]" />
                Staff Camera
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#94A3B8]">
                <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${cameraStatus.dot}`} />
                {cameraStatus.label}
              </span>
            </div>

            <div className="relative aspect-[4/3] bg-[#070A10] overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-[0.16] [background-image:linear-gradient(#1E2638_1px,transparent_1px),linear-gradient(90deg,#1E2638_1px,transparent_1px)] [background-size:26px_26px]"
              />
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                  isStreaming ? "opacity-90" : "opacity-0"
                }`}
              />

              {/* Corner target brackets (Cinema Gold) */}
              <span aria-hidden="true" className="absolute left-4 top-4 w-7 h-7 rounded-tl-md border-l-2 border-t-2 border-[#F59E0B]" />
              <span aria-hidden="true" className="absolute right-4 top-4 w-7 h-7 rounded-tr-md border-r-2 border-t-2 border-[#F59E0B]" />
              <span aria-hidden="true" className="absolute bottom-4 left-4 w-7 h-7 rounded-bl-md border-b-2 border-l-2 border-[#F59E0B]" />
              <span aria-hidden="true" className="absolute bottom-4 right-4 w-7 h-7 rounded-br-md border-b-2 border-r-2 border-[#F59E0B]" />

              {/* Horizontal scanning laser line */}
              {isStreaming && (
                <span
                  aria-hidden="true"
                  className="gate-scan-line absolute left-4 right-4 h-0.5 rounded-full bg-gradient-to-r from-transparent via-[#F59E0B] to-transparent shadow-[0_0_14px_2px_rgba(245,158,11,0.55)]"
                />
              )}

              {!isStreaming && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
                  <div className="w-14 h-14 rounded-2xl border border-dashed border-[#F59E0B]/45 bg-[#0B0E14]/70 flex items-center justify-center text-[#F59E0B]">
                    <QrCode className="w-7 h-7" />
                  </div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    {viewfinderHint}
                  </p>
                  <p className="text-[10px] font-mono text-slate-500 leading-relaxed">
                    Align the QR pass inside the gold brackets
                  </p>
                </div>
              )}
            </div>

            <div className="p-3 space-y-2">
              <button
                type="button"
                disabled={!canScan || isAdmitting}
                onClick={toggleCamera}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#F59E0B] text-[#0B0E14] text-xs font-bold uppercase tracking-[0.12em] hover:bg-[#D97706] disabled:opacity-45 disabled:cursor-not-allowed transition"
              >
                {isStreaming || cameraState === "requesting" ? (
                  <>
                    <CameraOff className="w-4 h-4" />
                    <span>Stop Camera</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="w-4 h-4" />
                    <span>Scan QR</span>
                  </>
                )}
              </button>
              {cameraError && (
                <p className="text-[10px] font-mono text-[#FFC174] leading-relaxed">
                  {cameraError}
                </p>
              )}
            </div>
          </section>

          {/* Manual Ticket Lookup */}
          <form
            onSubmit={handleManualSubmit}
            className="rounded-2xl border border-[#1E2638] bg-[#111622] p-3 space-y-2"
          >
            <label
              htmlFor="gate-ticket-code"
              className="block text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]"
            >
              Manual Ticket Lookup
            </label>
            <div className="flex items-center gap-2">
              <input
                id="gate-ticket-code"
                type="text"
                value={codeInput}
                onChange={(event) => setCodeInput(event.target.value)}
                placeholder="TKT-…"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-lg border border-[#1E2638] bg-[#0B0E14] px-3 py-2 font-mono text-xs text-[#F8FAFC] placeholder:text-slate-600 focus:border-[#F59E0B]/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canScan || !codeInput.trim() || isAdmitting}
                className="px-3 py-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-xs font-semibold text-[#FFC174] hover:bg-[#F59E0B]/25 disabled:opacity-40 disabled:cursor-not-allowed transition shrink-0"
              >
                Validate
              </button>
            </div>
            <p className="text-[10px] font-mono text-slate-500">
              Accepts a ticket code, order ID, or raw QR payload.
            </p>
          </form>

          {/* High-Contrast Validation Status Card */}
          {result && meta ? (
            <section
              ref={resultRef}
              aria-live="polite"
              className="gate-result-in rounded-2xl border border-[#1E2638] bg-[#111622] overflow-hidden"
            >
              <div aria-hidden="true" className={`h-1.5 w-full ${meta.bar}`} />
              <div className="p-3.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.iconClass}`}>
                    <ResultIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[11px] font-mono font-bold uppercase tracking-[0.12em] ${meta.titleClass}`}>
                      {meta.title}
                    </p>
                    <p className="text-[10px] font-mono text-[#94A3B8] truncate mt-0.5">
                      {result.source === "camera" ? "Camera scan" : result.source === "preview" ? "Preview mode" : "Manual lookup"} • {result.code || "—"}
                    </p>
                  </div>
                  <StatusBadge
                    status={result.outcome}
                    tone={meta.badgeTone}
                    label={meta.badgeLabel}
                    dot
                    pulse={result.outcome === "processing"}
                  />
                </div>

                {result.booking && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#1E2638] bg-[#0B0E14]/70 p-2.5">
                    <PosterThumbnail
                      src={result.booking.posterUrl}
                      title={result.booking.movieTitle}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {result.booking.movieTitle}
                      </p>
                      <p className="text-[10px] font-mono text-[#94A3B8] truncate mt-0.5">
                        {result.booking.customer?.name || "Guest Checkout"}
                        {result.booking.format ? ` • ${result.booking.format}` : ""}
                      </p>
                    </div>
                  </div>
                )}

                {result.reason && (
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-rose-300">
                    {result.reason}
                  </p>
                )}

                {result.booking && (
                  <dl className="grid grid-cols-2 gap-2">
                    <DetailField label="Movie" value={result.booking.movieTitle} />
                    <DetailField
                      label="Showtime"
                      value={`${formatShortDate(result.booking.date)} • ${result.booking.showtime || "—"}`}
                    />
                    <DetailField label="Auditorium" value={result.booking.hall} />
                    <DetailField
                      label="Seat"
                      value={
                        result.seatId
                          ? `${result.seatId} • ${resultAdmission?.admittedCount || 0}/${resultAdmission?.totalSeats || 0} admitted`
                          : (result.booking.seats || []).join(", ")
                      }
                      accent
                    />
                    <DetailField
                      label="Ticket ID"
                      value={result.code || result.booking.ticketCode}
                      className="col-span-2"
                    />
                  </dl>
                )}

                {isAdmitting && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#FFC174]">
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    Unlocking {turnstile}…
                  </p>
                )}
              </div>

              {/* Prominent Seat & Ticket ID Footer */}
              <div className="border-t border-[#1E2638] bg-[#0B0E14]/70 px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[9px] font-mono uppercase tracking-[0.14em] text-slate-500">
                  Seat & Ticket
                </span>
                <span className="font-mono text-[11px] font-bold text-[#FFC174] truncate">
                  {result.seatId
                    ? `${result.seatId} • `
                    : `${(result.booking?.seats || []).join(" • ")} • `}
                  {result.code || result.booking?.ticketCode}
                </span>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-[#1E2638] bg-[#111622]/60 p-3.5 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                <Ticket className="w-3.5 h-3.5 text-slate-500" />
                Validation Status
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Scan a gate pass or validate a ticket code to see the live
                admission decision here.
              </p>
              <button
                type="button"
                onClick={handlePreviewRejected}
                className="text-[10px] font-mono text-[#FFC174]/80 hover:text-[#FFC174] underline underline-offset-2 transition"
              >
                Preview: Rejected
              </button>
            </section>
          )}

          {/* Gate Audit Trail */}
          <section className="rounded-xl border border-[#1E2638] bg-[#111622] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                Gate Audit Trail
              </p>
              <span className="text-[10px] font-mono text-slate-500">
                {auditLog.length} event{auditLog.length === 1 ? "" : "s"}
              </span>
            </div>
            {auditLog.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No gate scans logged in this session yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {auditLog.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-2">
                    <span className="flex items-start gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                          AUDIT_DOT[entry.outcome] || "bg-slate-400"
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block font-mono text-[11px] text-[#F8FAFC] truncate">
                          {entry.code}
                        </span>
                        <span className="block text-[10px] font-mono text-slate-500 truncate">
                          {entry.reason || entry.turnstile}
                        </span>
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-[#94A3B8] shrink-0 tabular-nums">
                      {entry.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Gate / Turnstile Selector */}
          <div className="rounded-xl border border-[#1E2638] bg-[#0B0E14]/70 px-3 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
              Turnstile
            </span>
            <div className="flex items-center gap-1.5">
              {TURNSTILES.map((gate) => {
                const active = gate === turnstile;
                return (
                  <button
                    key={gate}
                    type="button"
                    disabled={isAdmitting}
                    onClick={() => setTurnstile(gate)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition disabled:opacity-40 ${
                      active
                        ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-bold"
                        : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {gate.replace("Turnstile ", "")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Ticket Checker Footer */}
        <div className="shrink-0 border-t border-[#1E2638] bg-[#0F141F] px-3.5 py-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-slate-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Ticket Checker
          </span>
          <span className="text-[10px] font-mono text-[#94A3B8] truncate">
            {checkerName} • {gateLabel}
          </span>
        </div>
      </div>
    </div>
  );
}
