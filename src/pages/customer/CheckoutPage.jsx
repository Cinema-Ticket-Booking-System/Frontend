import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Film,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  XCircle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "../../context/useAuth";
import { cinemaService, isMockApi } from "../../services/cinemaService";
import { calculateOrderTotals } from "../../utils/pricingCalculator";

const ACTIVE_HOLD_STORAGE_KEY = "cinelux_active_hold";
const ACTIVE_PAYMENT_STORAGE_KEY = "cinelux_pending_payment";
const DEFAULT_HOLD_SECONDS = 300;
const PAYMENT_POLL_MS = 5000;
const MAX_PAYMENT_POLL_ATTEMPTS = 24;

const TIER_LABELS = {
  STANDARD: "Standard Rocker",
  SWEET_SPOT: "Prime Sweet Spot",
  VIP_RECLINER: "VIP Ultra Recliner",
  ADA_ACCESSIBLE: "ADA Accessible",
};

function formatCurrency(value, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(Number(value || 0));
  } catch {
    return String(Number(value || 0).toFixed(2));
  }
}

function formatCountdown(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return mins + ":" + secs;
}

function makeIdempotencyKey(bookingId) {
  const random =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  return ("pay-bk" + bookingId + "-" + random).slice(0, 100);
}

function readStoredPending(holdGroupId) {
  try {
    const raw = sessionStorage.getItem(ACTIVE_PAYMENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.booking) return null;
    if (holdGroupId && parsed.holdGroupId && parsed.holdGroupId !== holdGroupId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveInitialHold(locationState, fallbackHold = null) {
  if (
    !locationState ||
    !locationState.holdGroupId ||
    !Array.isArray(locationState.seats) ||
    locationState.seats.length === 0
  ) {
    return fallbackHold;
  }

  const duration = Number(locationState.expiresInSeconds || DEFAULT_HOLD_SECONDS);
  const expiresAt = locationState.expiresAt
    ? new Date(locationState.expiresAt).getTime()
    : Date.now() + duration * 1000;
  const holdPayload = {
    holdGroupId: locationState.holdGroupId,
    backendShowtimeId: locationState.backendShowtimeId ?? locationState.showtimeId,
    showtimeId: locationState.showtimeId,
    seatIds: locationState.seatIds || locationState.seats.map((seat) => seat.id),
    movieId: locationState.movieId || null,
    movieTitle: locationState.movieTitle || null,
    hallName: locationState.hallName || "",
    showtimeLabel: locationState.showtimeLabel || "",
    seats: locationState.seats,
    durationSeconds: duration,
    expiresAt,
  };
  try {
    sessionStorage.setItem(ACTIVE_HOLD_STORAGE_KEY, JSON.stringify(holdPayload));
  } catch {
    // Ignore storage quota errors
  }
  return holdPayload;
}

export default function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [holdData, setHoldData] = useState(() =>
    resolveInitialHold(location.state),
  );
  const [pending, setPending] = useState(() =>
    readStoredPending(resolveInitialHold(location.state)?.holdGroupId),
  );
  const [paymentStatus, setPaymentStatus] = useState(
    () => pending?.payment?.status || "PENDING",
  );
  const [verificationNote, setVerificationNote] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [movieInfo, setMovieInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const releasedHoldRef = useRef(false);
  const verifyingInFlightRef = useRef(false);
  const navigatedOnSuccessRef = useRef(false);

  const activeBooking = pending?.booking || null;
  const activePayment = pending?.payment || null;
  const activePaymentId = activePayment?.paymentId || null;

  const deadlineCandidates = [
    holdData?.expiresAt,
    activePayment?.expiresAt,
    activeBooking?.paymentDeadline,
  ]
    .map((value) => (value ? new Date(value).getTime() : NaN))
    .filter((value) => Number.isFinite(value) && value > 0);
  const deadlineAt = deadlineCandidates.length
    ? Math.min.apply(null, deadlineCandidates)
    : 0;

  const secondsLeft = deadlineAt
    ? Math.max(0, Math.ceil((deadlineAt - now) / 1000))
    : 0;
  const isExpired = Boolean(holdData) && deadlineAt > 0 && secondsLeft <= 0;
  const durationSeconds = Number(
    activeBooking
      ? Math.max(
          60,
          Math.ceil(
            (deadlineAt - new Date(activeBooking.createdAt || now).getTime()) / 1000,
          ),
        )
      : holdData?.durationSeconds || DEFAULT_HOLD_SECONDS,
  );
  const progressPercent = Math.max(
    0,
    Math.min(100, (secondsLeft / Math.max(1, durationSeconds)) * 100),
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!holdData?.holdGroupId || activeBooking || !isExpired) return;
    if (releasedHoldRef.current) return;
    releasedHoldRef.current = true;
    cinemaService.releaseHoldGroup(holdData.holdGroupId).catch(() => {});
  }, [holdData?.holdGroupId, activeBooking, isExpired]);

  useEffect(() => {
    let cancelled = false;
    async function loadMovie() {
      try {
        const movies = await cinemaService.getMovies();
        if (cancelled || !Array.isArray(movies)) return;
        const label = String(holdData?.showtimeLabel || "").toLowerCase();
        const match =
          (holdData?.movieId &&
            movies.find((movie) => movie.id === holdData.movieId)) ||
          movies.find((movie) => label.includes(movie.title.toLowerCase())) ||
          movies[0];
        setMovieInfo(match || null);
      } catch {
        // Decorative metadata only.
      }
    }
    if (holdData) loadMovie();
    return () => {
      cancelled = true;
    };
  }, [holdData]);

  const totals = useMemo(
    () => calculateOrderTotals(holdData?.seats || []),
    [holdData?.seats],
  );

  const creditedName = user?.name || activeBooking?.customer?.name || "Guest";
  const creditedEmail = user?.email || activeBooking?.customer?.email || "";
  const displayCurrency = activeBooking?.currency || "USD";
  const displayTotal = activeBooking
    ? Number(activeBooking.totalAmount || 0)
    : totals.total;
  const isTimerUrgent = secondsLeft <= 60;

  const persistPending = useCallback((nextPending) => {
    setPending(nextPending);
    try {
      if (nextPending?.booking) {
        sessionStorage.setItem(
          ACTIVE_PAYMENT_STORAGE_KEY,
          JSON.stringify(nextPending),
        );
      } else {
        sessionStorage.removeItem(ACTIVE_PAYMENT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors.
    }
  }, []);

  const clearCheckoutStorage = useCallback(() => {
    try {
      sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
      sessionStorage.removeItem(ACTIVE_PAYMENT_STORAGE_KEY);
    } catch {
      // Ignore.
    }
  }, []);

  const handlePaymentVerified = useCallback(
    (booking, result) => {
      if (navigatedOnSuccessRef.current) return;
      navigatedOnSuccessRef.current = true;
      setPaymentStatus(result.paymentStatus);
      clearCheckoutStorage();
      const bookingCode = booking.bookingCode || String(booking.id);
      navigate("/my-tickets", {
        replace: true,
        state: {
          justConfirmed: true,
          newBooking: {
            orderId: bookingCode,
            bookingCode,
            pricingBreakdown: { total: booking.totalAmount },
            status: result.bookingStatus || "CONFIRMED",
          },
          bookingCode,
        },
      });
    },
    [clearCheckoutStorage, navigate],
  );

  const handleStartPayment = async () => {
    if (!holdData || isExpired || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      let booking = activeBooking;
      let idempotencyKey = pending?.idempotencyKey;
      if (!booking) {
        booking = await cinemaService.createBooking({
          holdGroupId: holdData.holdGroupId,
        });
        idempotencyKey = makeIdempotencyKey(booking.id);
        persistPending({
          holdGroupId: holdData.holdGroupId,
          booking,
          idempotencyKey,
          payment: null,
        });
      } else if (!idempotencyKey) {
        idempotencyKey = makeIdempotencyKey(booking.id);
        persistPending({
          holdGroupId: holdData.holdGroupId,
          booking,
          idempotencyKey,
          payment: activePayment,
        });
      }

      const PAYABLE = new Set(["PENDING_PAYMENT", "PENDING", "HELD", "AWAITING_PAYMENT"]);
      const checkBooking = async (b) => {
        const fresh = await cinemaService.getMyBooking(b.id);
        const freshStatus = String(fresh?.status || b?.status || "").toUpperCase();
        const merged = fresh ? { ...b, ...fresh } : b;
        if (fresh) {
          booking = merged;
          persistPending({
            holdGroupId: holdData.holdGroupId,
            booking,
            idempotencyKey,
            payment: activePayment,
          });
        }
        if (freshStatus && !PAYABLE.has(freshStatus)) {
          const reason = freshStatus === "CONFIRMED"
            ? "This booking is already paid and confirmed."
            : freshStatus === "EXPIRED"
              ? "This booking has expired. Please select your seats again."
              : "This booking is no longer awaiting payment (" + freshStatus + ").";
          throw new Error(reason);
        }
        const deadline = merged?.paymentDeadline ? new Date(merged.paymentDeadline).getTime() : 0;
        if (deadline > 0 && deadline <= Date.now()) {
          throw new Error("This booking has expired. Please select your seats again.");
        }
        return merged;
      };

      // 1) Refresh the booking status/deadline from the backend before charging.
      try {
        booking = await checkBooking(booking);
      } catch (refreshErr) {
        const msg = String(refreshErr?.message || "");
        if (msg.startsWith("This booking")) throw refreshErr;
      }

      // 2) Reuse any existing payment for this booking instead of creating a duplicate.
      let existingPayment = null;
      try {
        const existing = await cinemaService.getPaymentsForBooking(booking.id);
        const list = Array.isArray(existing) ? existing : [];
        existingPayment = list.find((p) => String(p.status || "").toUpperCase() === "SUCCESS") || list.find((p) => String(p.status || "").toUpperCase() === "PENDING") || list[0] || null;
      } catch {
        existingPayment = null;
      }

      let payment = existingPayment;
      if (!payment) {
        try {
          payment = await cinemaService.createPayment({
            bookingId: booking.id,
            paymentMethod: "BAKONG_KHQR",
            idempotencyKey,
          });
        } catch (createErr) {
          if (Number(createErr?.status) === 409) {
            try {
              booking = await checkBooking(booking);
            } catch (statusErr) {
              if (String(statusErr?.message || "").startsWith("This booking")) throw statusErr;
            }
            try {
              const again = await cinemaService.getPaymentsForBooking(booking.id);
              const list = Array.isArray(again) ? again : [];
              payment = list.find((p) => String(p.status || "").toUpperCase() === "SUCCESS") || list.find((p) => String(p.status || "").toUpperCase() === "PENDING") || list[0] || null;
            } catch {
              payment = null;
            }
          }
          if (!payment) {
            if (Number(createErr?.status) === 409) {
              const st = String(booking?.status || "").toUpperCase();
              const dl = booking?.paymentDeadline ? new Date(booking.paymentDeadline).getTime() : 0;
              if (st === "PENDING_PAYMENT" && dl > Date.now()) {
                throw new Error("Your seat reservation has expired. Please select seats again to create a new booking.");
              }
            }
            throw createErr;
          }
        }
      }

      persistPending({
        holdGroupId: holdData.holdGroupId,
        booking,
        idempotencyKey,
        payment,
      });
      setPaymentStatus(payment.status || "PENDING");
      setVerificationNote("");
      setNow(Date.now());
    } catch (err) {
      setSubmitError(
        err?.message || "Unable to create the booking or generate a KHQR payment.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = useCallback(
    async ({ silent = false } = {}) => {
      if (!activePayment || !activeBooking || verifyingInFlightRef.current) {
        return { stopPolling: false };
      }
      verifyingInFlightRef.current = true;
      if (!silent) setVerifying(true);
      if (!silent) setSubmitError(null);
      try {
        const result = await cinemaService.verifyPayment(activePayment.paymentId);
        const nextStatus = String(result.paymentStatus || "PENDING").toUpperCase();
        setPaymentStatus(nextStatus);
        if (nextStatus === "SUCCESS" || nextStatus === "SUCCESS_LATE") {
          persistPending({
            ...pending,
            booking: {
              ...activeBooking,
              status: result.bookingStatus || "CONFIRMED",
            },
            payment: { ...activePayment, status: nextStatus },
          });
          handlePaymentVerified(activeBooking, result);
          return { stopPolling: true };
        }
        if (["FAILED", "EXPIRED", "REFUNDED"].includes(nextStatus)) {
          setSubmitError(result.message || "Payment " + nextStatus.toLowerCase() + ".");
          persistPending({
            ...pending,
            payment: { ...activePayment, status: nextStatus },
          });
          return { stopPolling: true };
        }
        setVerificationNote(
          result.message || "Payment is not confirmed yet. Waiting for Bakong…",
        );
        return { stopPolling: false };
      } catch (err) {
        if (err?.status === 401 || err?.status === 403) {
          if (!silent) {
            setSubmitError(err?.message || "Session expired. Please sign in again.");
          }
          return { stopPolling: true };
        }
        if (!silent) {
          setSubmitError(err?.message || "Unable to verify the payment.");
        }
        return { stopPolling: false };
      } finally {
        verifyingInFlightRef.current = false;
        if (!silent) setVerifying(false);
      }
    },
    [
      activeBooking,
      activePayment,
      pending,
      persistPending,
      handlePaymentVerified,
    ],
  );

  useEffect(() => {
    // Live mode polls verify until Bakong confirms; mock settles only on the
    // explicit "Verify Payment Status" click so the simulated callback is clear.
    if (isMockApi || !activePaymentId || paymentStatus !== "PENDING" || isExpired) {
      return undefined;
    }
    let cancelled = false;
    let timerId = null;
    let attempts = 0;

    const scheduleNext = () => {
      if (cancelled || attempts >= MAX_PAYMENT_POLL_ATTEMPTS) return;
      timerId = setTimeout(poll, PAYMENT_POLL_MS);
    };

    const poll = async () => {
      if (cancelled) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        scheduleNext();
        return;
      }
      attempts += 1;
      const outcome = await handleVerifyPayment({ silent: true });
      if (!cancelled && !outcome?.stopPolling) {
        scheduleNext();
      }
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [activePaymentId, paymentStatus, isExpired, handleVerifyPayment]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!activePayment) {
      handleStartPayment();
    } else {
      handleVerifyPayment();
    }
  };

  const handleReleaseHold = async () => {
    if (releasing || submitting) return;
    setReleasing(true);
    try {
      if (holdData?.holdGroupId && !activeBooking && !releasedHoldRef.current) {
        releasedHoldRef.current = true;
        await cinemaService.releaseHoldGroup(holdData.holdGroupId);
      }
    } catch {
      // Navigating back stays available even if the hold already expired.
    }
    clearCheckoutStorage();
    const targetShowtime = holdData?.showtimeId;
    navigate(
      targetShowtime ? "/showtimes/" + targetShowtime + "/seats" : "/movies",
    );
  };

  const handleLoadDemoHold = async () => {
    setSubmitError(null);
    try {
      const day = await cinemaService.getShowtimes();
      const session = (day?.halls || [])
        .flatMap((hall) => hall.sessions || [])
        .find((entry) => entry.availableSeats >= 2);
      if (!session) {
        setSubmitError("No screening currently has two open seats.");
        return;
      }
      const seatMap = await cinemaService.getSeatMap(session.id);
      const demoSeats = (seatMap?.seats || [])
        .filter((seat) => seat.status === "AVAILABLE")
        .slice(0, 2);
      if (demoSeats.length < 2) {
        setSubmitError("No screening currently has two open seats.");
        return;
      }
      const holds = await cinemaService.holdSeats(
        session.id,
        demoSeats.map((seat) => seat.id),
      );
      const firstHold = holds?.[0];
      if (!firstHold?.holdGroupId) {
        throw new Error("Unable to create a simulated seat hold.");
      }
      const nextHold = resolveInitialHold({
        holdGroupId: firstHold.holdGroupId,
        backendShowtimeId: firstHold.showtimeId,
        showtimeId: session.id,
        seatIds: demoSeats.map((seat) => seat.id),
        expiresAt: firstHold.expiresAt,
        expiresInSeconds: DEFAULT_HOLD_SECONDS,
        movieId: seatMap.movieId,
        movieTitle: seatMap.movieTitle,
        hallName: seatMap.hallName,
        showtimeLabel: seatMap.showtimeLabel,
        seats: demoSeats,
      });
      try {
        sessionStorage.removeItem(ACTIVE_PAYMENT_STORAGE_KEY);
      } catch {
        // Ignore.
      }
      setPending(null);
      setHoldData(nextHold);
      setPaymentStatus("PENDING");
      setVerificationNote("");
      releasedHoldRef.current = false;
      setNow(Date.now());
    } catch (err) {
      setSubmitError(err?.message || "Unable to load a demo hold.");
    }
  };

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!holdData) {
    return (
      <div className="min-h-screen bg-[#0B0E14] px-4 py-16 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#111622] p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
            <Ticket className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-lg font-bold text-slate-100">No Active Seat Hold</h1>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Select your seats in the auditorium map first to create a seat-hold
            group, or load a sample hold to preview the KHQR checkout flow.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigate("/movies")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-[#0B0E14] hover:bg-amber-400 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Select Seats
            </button>
            {isMockApi && (
              <button
                type="button"
                onClick={handleLoadDemoHold}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#161B26] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-amber-500/40 transition"
              >
                Load Demo Hold
              </button>
            )}
          </div>
          {submitError && <p className="mt-4 text-xs text-rose-300">{submitError}</p>}
        </div>
      </div>
    );
  }

  const paymentConfirmed =
    paymentStatus === "SUCCESS" || paymentStatus === "SUCCESS_LATE";
  const hasPayment = Boolean(activePayment);
  const steps = [
    { num: 1, label: "1. Showtime", status: "done" },
    {
      num: 2,
      label: "2. Seats (" + (holdData.seatIds || []).join(", ") + ")",
      status: "done",
    },
    {
      num: 3,
      label: "3. KHQR Payment",
      status: paymentConfirmed ? "done" : "active",
    },
    {
      num: 4,
      label: "4. Digital Tickets",
      status: paymentConfirmed ? "active" : "upcoming",
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0E14] relative overflow-hidden pb-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[780px] h-[300px] rounded-full bg-amber-500/5 blur-3xl"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <button
            type="button"
            onClick={handleReleaseHold}
            disabled={releasing || submitting}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-amber-400 disabled:opacity-50 transition w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {releasing ? "Releasing Seats…" : "Back to Seat Selection"}
            </span>
          </button>

          <nav
            aria-label="Checkout progress"
            className="flex flex-wrap items-center gap-2 text-xs"
          >
            {steps.map((step, index) => (
              <div key={step.num} className="flex items-center gap-2">
                <span
                  className={
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-medium transition " +
                    (step.status === "active"
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                      : step.status === "done"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-800 bg-[#111622] text-slate-500")
                  }
                >
                  {step.status === "done" && (
                    <Check className="w-3 h-3 text-emerald-400" />
                  )}
                  <span
                    className={step.status === "done" ? "font-mono text-[11px]" : ""}
                  >
                    {step.label}
                  </span>
                </span>
                {index < steps.length - 1 && (
                  <span className="text-slate-700 select-none">/</span>
                )}
              </div>
            ))}
          </nav>
        </div>

        <section
          aria-live="polite"
          className={
            "mb-6 rounded-xl border p-4 transition-colors " +
            (isExpired
              ? "border-rose-500/40 bg-rose-950/30"
              : isTimerUrgent
                ? "border-rose-500/30 bg-[#161B26]"
                : "border-amber-500/30 bg-[#151A23]")
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={
                  "mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center border " +
                  (isExpired || isTimerUrgent
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-400")
                }
              >
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-slate-100">
                    {isExpired
                      ? activeBooking
                        ? "Payment Window Expired"
                        : "Seat Hold Expired"
                      : activeBooking
                        ? "Complete KHQR Payment"
                        : "Seats Temporarily Reserved"}
                  </h2>
                  <span
                    className={
                      "px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider border " +
                      (isExpired
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300")
                    }
                  >
                    {isExpired
                      ? "EXPIRED"
                      : activeBooking
                        ? "PAYMENT PENDING"
                        : "HOLD ACTIVE"}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {isExpired ? (
                    activeBooking ? (
                      "The payment deadline for this booking has elapsed. Return to the seat map to create a new reservation."
                    ) : (
                      "Your reservation window has elapsed. Please return to the seat map to re-select seats."
                    )
                  ) : activeBooking ? (
                    <>
                      Booking{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {activeBooking.bookingCode}
                      </span>{" "}
                      is waiting for payment of{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {formatCurrency(displayTotal, displayCurrency)}
                      </span>{" "}
                      before the deadline.
                    </>
                  ) : (
                    <>
                      Hold group{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {String(holdData.holdGroupId).slice(0, 8)}…
                      </span>{" "}
                      reserves seats{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {(holdData.seatIds || []).join(", ")}
                      </span>{" "}
                      in {holdData.hallName}.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 ml-auto">
              <div className="text-right">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  {activeBooking ? "PAYMENT TIME REMAINING" : "HOLD TIME REMAINING"}
                </p>
                <p
                  className={
                    "text-xl font-mono font-bold tabular-nums " +
                    (isExpired || isTimerUrgent ? "text-rose-400" : "text-amber-400")
                  }
                >
                  {formatCountdown(secondsLeft)}{" "}
                  <span className="text-xs font-normal text-slate-500">min</span>
                </p>
              </div>
              {isExpired && !activeBooking && (
                <button
                  type="button"
                  onClick={handleReleaseHold}
                  className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-400 transition"
                >
                  Re-select Seats
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800/80 overflow-hidden">
            <div
              className={
                "h-full rounded-full transition-all duration-1000 ease-linear " +
                (isExpired || isTimerUrgent ? "bg-rose-500" : "bg-amber-500")
              }
              style={{ width: progressPercent + "%" }}
            />
          </div>
        </section>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-7 space-y-6">
            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-100">Verified Account</h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Signed In
                </span>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                The booking and issued tickets are tied to your authenticated
                CineLux account.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-800 bg-[#161B26] px-3 py-2.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Ticket Holder
                  </p>
                  <p className="text-sm font-semibold text-slate-100 mt-0.5 truncate">
                    {creditedName}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#161B26] px-3 py-2.5">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Ticket Delivery Email
                  </p>
                  <p className="text-sm font-semibold text-slate-100 mt-0.5 truncate">
                    {creditedEmail || "—"}
                  </p>
                </div>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-100">
                    Bakong KHQR Payment
                  </h2>
                </div>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
                  {isMockApi ? "MOCK KHQR" : "BAKONG KHQR"}
                </span>
              </div>

              {!hasPayment && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-[#161B26] px-4 py-3 flex items-start gap-3">
                    <Smartphone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-400 leading-relaxed">
                      CineLux uses Bakong KHQR. Confirm your reservation first,
                      then scan the generated KHQR with any Cambodian banking app
                      or Bakong to pay{" "}
                      <span className="font-mono font-semibold text-slate-200">
                        {formatCurrency(displayTotal, displayCurrency)}
                      </span>
                      .
                    </p>
                  </div>
                  <ol className="space-y-2.5 text-xs text-slate-400">
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/15 text-[10px] font-bold text-amber-300 shrink-0">
                        1
                      </span>
                      <span>Create the booking from your active seat-hold group.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/15 text-[10px] font-bold text-amber-300 shrink-0">
                        2
                      </span>
                      <span>Scan the KHQR code in your banking app.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/15 text-[10px] font-bold text-amber-300 shrink-0">
                        3
                      </span>
                      <span>
                        We verify the payment with the backend and issue your
                        digital tickets.
                      </span>
                    </li>
                  </ol>
                  {isMockApi && (
                    <p className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
                      Mock mode: no real money moves. Clicking verify once
                      simulates a successful Bakong callback.
                    </p>
                  )}
                </div>
              )}

              {hasPayment && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-400">Payment Reference</p>
                      <p className="font-mono text-sm font-semibold text-slate-100">
                        PAY-{activePayment.paymentId} • Booking{" "}
                        {activeBooking.bookingCode}
                      </p>
                    </div>
                    <span
                      className={
                        "rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-semibold " +
                        (paymentConfirmed
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : ["FAILED", "EXPIRED", "REFUNDED"].includes(paymentStatus)
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-300")
                      }
                    >
                      {paymentStatus}
                    </span>
                  </div>

                  {!paymentConfirmed &&
                    !isExpired &&
                    !["FAILED", "EXPIRED", "REFUNDED"].includes(paymentStatus) && (
                      <div className="rounded-2xl border border-slate-800 bg-[#0B0E14] p-5 flex flex-col items-center gap-3">
                        {activePayment.qrImageBase64 ? (
                          <img
                            src={activePayment.qrImageBase64}
                            alt={
                              "Bakong KHQR for booking " + activeBooking.bookingCode
                            }
                            className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl bg-white p-2 object-contain"
                          />
                        ) : activePayment.qrString ? (
                          <div className="rounded-xl bg-white p-3">
                            <QRCodeSVG
                              value={activePayment.qrString}
                              size={224}
                              level="M"
                              bgColor="#FFFFFF"
                              fgColor="#0B0E14"
                            />
                          </div>
                        ) : (
                          <div className="w-56 h-56 rounded-xl border border-slate-800 bg-[#111622] flex items-center justify-center p-4 text-center text-xs text-slate-400">
                            QR image unavailable for this payment attempt.
                          </div>
                        )}
                        <p className="text-center text-xs text-slate-400">
                          Scan with Bakong or a KHQR-supported banking app to pay{" "}
                          <span className="font-mono font-semibold text-amber-300">
                            {formatCurrency(
                              activePayment.amount,
                              activePayment.currency || "USD",
                            )}
                          </span>
                          .
                        </p>
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono text-slate-500">
                          <span className="truncate">MD5: {activePayment.md5}</span>
                          <span className="sm:text-right">
                            Expires:{" "}
                            {new Date(activePayment.expiresAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleVerifyPayment()}
                          disabled={verifying}
                          className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 transition"
                        >
                          {verifying ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking
                              payment…
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" /> Verify Payment
                              Status
                            </>
                          )}
                        </button>
                        {verificationNote && (
                          <p className="text-[11px] text-amber-200/80 text-center">
                            {verificationNote}
                          </p>
                        )}
                      </div>
                    )}

                  {paymentConfirmed && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center gap-2 text-xs text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Payment confirmed — opening your digital tickets…
                    </div>
                  )}
                </div>
              )}
            </article>

            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <h3 className="text-sm font-bold text-slate-100 mb-3">
                CineLux Entry Terms
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Your seats are held for a limited time before payment. Complete
                    the KHQR payment before the countdown ends.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <QrCode className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    One protected QR ticket is issued per seat after payment
                    confirmation. Check-in opens 30 minutes before showtime.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Present each digital ticket at the auditorium turnstile.
                    Tickets are single-use.
                  </span>
                </li>
              </ul>
            </article>
          </div>

          <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                    SESSION INVOICE
                  </p>
                  <h2 className="text-base font-bold text-slate-100 mt-0.5">
                    Booking Summary
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    {activeBooking ? "BOOKING CODE" : "HOLD GROUP"}
                  </p>
                  <span className="inline-block mt-0.5 max-w-[150px] truncate rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-mono font-semibold text-amber-300">
                    {activeBooking
                      ? activeBooking.bookingCode
                      : String(holdData.holdGroupId).slice(0, 8) + "…"}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3.5 py-4 border-b border-slate-800">
                <div className="w-16 h-24 rounded-lg border border-slate-800 bg-[#161B26] overflow-hidden shrink-0 flex items-center justify-center">
                  {movieInfo?.posterUrl ? (
                    <img
                      src={movieInfo.posterUrl}
                      alt={movieInfo.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-6 h-6 text-slate-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-100 truncate">
                    {movieInfo?.title || holdData.movieTitle || "Selected Feature"}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {(movieInfo?.formats?.slice(0, 2) || ["Standard"]).map((fmt) => (
                      <span
                        key={fmt}
                        className="rounded border border-slate-700 bg-[#161B26] px-1.5 py-0.5 text-[10px] font-mono text-slate-300"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-300 mt-2">{holdData.hallName}</p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {holdData.showtimeLabel}
                  </p>
                </div>
              </div>

              <div className="py-4 border-b border-slate-800">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-2.5">
                  <span>SELECTED SEATS ({holdData.seats.length})</span>
                  <span>RATE</span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {holdData.seats.map((seat) => (
                    <div
                      key={seat.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#161B26] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-7 rounded bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-xs font-mono font-bold text-amber-300 shrink-0">
                          {seat.id}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-200 truncate">
                            Row {seat.row}, Seat {seat.col}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {TIER_LABELS[seat.tier] || seat.tier}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-200 shrink-0">
                        {formatCurrency(seat.price, displayCurrency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="py-4 space-y-2 text-xs border-b border-slate-800">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Admissions ({totals.ticketCount}x)</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.subtotal, displayCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Format Surcharge</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.imaxSurcharge, displayCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Digital Processing &amp; Gate Service</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.serviceFee, displayCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>State &amp; Municipal Sales Tax (8.25%)</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.tax, displayCurrency)}
                  </span>
                </div>
                <p className="pt-1 text-[10px] font-mono text-slate-500">
                  {activeBooking
                    ? "Server amount due is authoritative."
                    : "Estimated total before booking creation."}
                </p>
              </div>

              <div className="py-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    {activeBooking ? "Amount Due" : "Estimated Total"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {activeBooking
                      ? "From the booking response"
                      : "Taxes & surcharges included"}
                  </p>
                </div>
                <p className="text-2xl font-mono font-bold text-amber-400 tabular-nums">
                  {formatCurrency(displayTotal, displayCurrency)}
                </p>
              </div>

              {submitError && (
                <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {!paymentConfirmed && (
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    verifying ||
                    isExpired ||
                    ["FAILED", "EXPIRED", "REFUNDED"].includes(paymentStatus)
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-[#0B0E14] hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-amber-500/10"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Creating Booking
                      &amp; KHQR…
                    </>
                  ) : verifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Verifying
                      Payment…
                    </>
                  ) : hasPayment ? (
                    <>
                      <RefreshCw className="w-4 h-4" /> Verify Payment Status
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" /> Create Booking &amp; Generate KHQR
                    </>
                  )}
                </button>
              )}

              <p className="text-[11px] text-slate-500 text-center mt-2.5">
                {hasPayment
                  ? "After payment succeeds, " +
                    totals.ticketCount +
                    " protected QR ticket" +
                    (totals.ticketCount === 1 ? "" : "s") +
                    " will be issued."
                  : "Creating the booking starts your payment deadline and reserves the held seats."}
              </p>

              {!activeBooking && (
                <button
                  type="button"
                  onClick={handleReleaseHold}
                  disabled={submitting || releasing}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#161B26] px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 hover:border-rose-500/30 disabled:opacity-40 transition"
                >
                  {releasing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Releasing Seat
                      Hold…
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" /> Cancel Hold and Release
                      Reserved Seats
                    </>
                  )}
                </button>
              )}

              <p className="mt-4 pt-3 border-t border-slate-800/80 text-center text-[10px] font-mono text-slate-500">
                {isMockApi
                  ? "Mock KHQR flow • Simulated Bakong confirmation"
                  : "Bakong KHQR • Verified through CineLux API"}
              </p>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}