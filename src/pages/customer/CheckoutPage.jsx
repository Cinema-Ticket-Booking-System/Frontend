import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Film,
  Loader2,
  Lock,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  User,
  Wallet,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { cinemaService } from "../../services/cinemaService";
import { calculateOrderTotals } from "../../utils/pricingCalculator";

const ACTIVE_HOLD_STORAGE_KEY = "cinelux_active_hold";
const DEFAULT_HOLD_SECONDS = 300;

const MOCK_CARDS = [
  { number: "4242 •••• •••• 4242", expiry: "12 / 28", cvv: "888", brand: "VISA" },
  { number: "5555 •••• •••• 4444", expiry: "09 / 27", cvv: "412", brand: "MC" },
  { number: "3782 •••••• ••001", expiry: "04 / 29", cvv: "9012", brand: "AMEX" },
];

const TIER_LABELS = {
  STANDARD: "Standard Rocker",
  SWEET_SPOT: "Prime Sweet Spot",
  VIP_RECLINER: "VIP Ultra Recliner",
  ADA_ACCESSIBLE: "ADA Accessible",
};

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

function formatCountdown(totalSeconds) {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function readStoredHold() {
  try {
    const raw = sessionStorage.getItem(ACTIVE_HOLD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.seats) || parsed.seats.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveInitialHold(locationState) {
  if (
    !locationState ||
    !locationState.showtimeId ||
    !Array.isArray(locationState.seats) ||
    locationState.seats.length === 0
  ) {
    return readStoredHold();
  }

  const duration = Number(locationState.expiresInSeconds || DEFAULT_HOLD_SECONDS);
  const expiresAt = Date.now() + duration * 1000;
  const holdPayload = {
    holdCode: locationState.holdCode || "",
    showtimeId: locationState.showtimeId,
    seatIds: locationState.seatIds || locationState.seats.map((s) => s.id),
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

  const [holdData, setHoldData] = useState(() => resolveInitialHold(location.state));
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!holdData?.expiresAt) return 0;
    return Math.max(0, Math.ceil((holdData.expiresAt - Date.now()) / 1000));
  });

  const [movieInfo, setMovieInfo] = useState(null);

  // Delivery form state
  const [fullName, setFullName] = useState(user?.name || "Alex Rivera");
  const [email, setEmail] = useState(user?.email || "alex.rivera@cinelux.com");
  const [phone, setPhone] = useState(user?.phone || "+1 (555) 234-8901");
  const [smsOptIn, setSmsOptIn] = useState(true);
  const [formErrors, setFormErrors] = useState({});

  // Payment method state
  const [paymentMethod, setPaymentMethod] = useState("card"); // "card" | "wallet" | "cinepass"
  const [mockCardIndex, setMockCardIndex] = useState(0);
  const [cardHolder, setCardHolder] = useState(user?.name || "Alex Rivera");

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Countdown timer
  useEffect(() => {
    if (!holdData?.expiresAt) return undefined;

    let releasedOnExpire = false;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((holdData.expiresAt - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (remaining === 0 && !releasedOnExpire) {
        releasedOnExpire = true;
        cinemaService
          .releaseSeats(holdData.showtimeId, holdData.seatIds)
          .catch(() => {});
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [holdData?.expiresAt, holdData?.showtimeId, holdData?.seatIds]);

  // Fetch matching movie metadata for Order Summary poster & format
  useEffect(() => {
    let cancelled = false;
    async function loadMovie() {
      try {
        const movies = await cinemaService.getMovies();
        if (cancelled || !Array.isArray(movies)) return;
        const label = String(holdData?.showtimeLabel || "").toLowerCase();
        const match =
          (holdData?.movieId &&
            movies.find((m) => m.id === holdData.movieId)) ||
          movies.find((m) => label.includes(m.title.toLowerCase())) ||
          movies[0];
        setMovieInfo(match || null);
      } catch {
        // Non-blocking decorative metadata
      }
    }
    if (holdData) {
      loadMovie();
    }
    return () => {
      cancelled = true;
    };
  }, [holdData]);

  // Shared pricing calculation (FIX-02 parity with SeatSelectionPage)
  const totals = useMemo(
    () => calculateOrderTotals(holdData?.seats || []),
    [holdData?.seats],
  );

  const cinePassBalance = Number(user?.cinePassBalance ?? 50.0);
  const cinePassCoversTotal = cinePassBalance >= totals.total;
  const activeCard = MOCK_CARDS[mockCardIndex];
  const isExpired = Boolean(holdData) && secondsLeft <= 0;
  const durationSeconds = Number(holdData?.durationSeconds || DEFAULT_HOLD_SECONDS);
  const progressPercent = Math.max(
    0,
    Math.min(100, (secondsLeft / durationSeconds) * 100),
  );

  const handleRegenerateCard = () => {
    setMockCardIndex((prev) => (prev + 1) % MOCK_CARDS.length);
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
      const nextHold = resolveInitialHold({
        holdCode: "#HLD-DEMO",
        showtimeId: session.id,
        seatIds: demoSeats.map((seat) => seat.id),
        expiresInSeconds: DEFAULT_HOLD_SECONDS,
        movieId: seatMap.movieId,
        movieTitle: seatMap.movieTitle,
        hallName: seatMap.hallName,
        showtimeLabel: seatMap.showtimeLabel,
        seats: demoSeats,
      });
      setHoldData(nextHold);
      setSecondsLeft(DEFAULT_HOLD_SECONDS);
    } catch (err) {
      setSubmitError(err?.message || "Unable to load a demo hold.");
    }
  };

  const handleReleaseHold = async () => {
    if (releasing || submitting) return;
    setReleasing(true);
    try {
      if (holdData?.showtimeId && holdData?.seatIds?.length) {
        await cinemaService.releaseSeats(holdData.showtimeId, holdData.seatIds);
      }
    } catch {
      // Proceed back to seat selection even if mock release throws
    }
    try {
      sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
    } catch {
      // Ignore
    }
    const targetShowtime = holdData?.showtimeId;
    navigate(targetShowtime ? `/showtimes/${targetShowtime}/seats` : "/movies");
  };

  const validateForm = () => {
    const errors = {};
    if (!fullName.trim()) errors.fullName = "Primary ticket holder name is required.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address for QR delivery.";
    }
    if (!phone.trim() || phone.trim().length < 7) {
      errors.phone = "Enter a valid mobile number for SMS turnstile passes.";
    }
    if (paymentMethod === "card" && !cardHolder.trim()) {
      errors.cardHolder = "Cardholder name is required.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!holdData || isExpired || submitting) return;
    if (paymentMethod === "cinepass" && !cinePassCoversTotal) {
      setSubmitError("Insufficient CinePass balance for this order.");
      return;
    }
    if (!validateForm()) return;

    setSubmitting(true);
    setSubmitError(null);

    const paymentLabel =
      paymentMethod === "card"
        ? `Simulated ${activeCard.brand} (${activeCard.number.slice(-4)})`
        : paymentMethod === "wallet"
          ? "Apple Pay / Google Wallet (Mock)"
          : "CineLux Student CinePass";

    const gatewayName =
      paymentMethod === "card"
        ? "Mock SSL Gate v4.2"
        : paymentMethod === "wallet"
          ? "Biometric Pass Token"
          : "CinePass Ledger";

    try {
      const booking = await cinemaService.createBooking({
        holdCode: holdData.holdCode,
        showtimeId: holdData.showtimeId,
        seats: holdData.seatIds,
        accountId: user?.id || null,
        accountEmail: user?.email || null,
        customer: {
          name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          smsOptIn,
        },
        payment: {
          method: paymentLabel,
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          gateway: gatewayName,
        },
      });

      try {
        sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
      } catch {
        // Ignore
      }

      navigate("/my-tickets", {
        state: {
          newBooking: booking,
          seatDetails: holdData.seats,
          justConfirmed: true,
        },
      });
    } catch (err) {
      setSubmitError(err?.message || "Payment simulation failed. Please try again.");
      setSubmitting(false);
    }
  };

  // Checkout is tied to a signed-in account so the order lands in that account's tickets
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Empty state if user navigates directly to /checkout without an active hold
  if (!holdData) {
    return (
      <div className="min-h-screen bg-[#0B0E14] px-4 py-16 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#111622] p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
            <Ticket className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-lg font-bold text-slate-100">No Active Seat Hold</h1>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            Select your seats in the auditorium map first to reserve a 5-minute
            checkout hold, or load a sample reservation to preview checkout.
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
            <button
              type="button"
              onClick={handleLoadDemoHold}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#161B26] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-amber-500/40 transition"
            >
              Load Demo Hold
            </button>
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    { num: 1, label: "1. Showtime", status: "done" },
    {
      num: 2,
      label: `2. Seats (${holdData.seatIds.join(", ")})`,
      status: "done",
    },
    { num: 3, label: "3. Payment", status: "active" },
    { num: 4, label: "4. Digital QR", status: "upcoming" },
  ];

  const isTimerUrgent = secondsLeft <= 60;

  return (
    <div className="min-h-screen bg-[#0B0E14] relative overflow-hidden pb-16">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[780px] h-[300px] rounded-full bg-amber-500/5 blur-3xl"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {/* Top Navigation & 4-Step Progress Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <button
            type="button"
            onClick={() => navigate(`/showtimes/${holdData.showtimeId}/seats`)}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-amber-400 transition w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Seat Selection</span>
          </button>

          <nav
            aria-label="Checkout progress"
            className="flex flex-wrap items-center gap-2 text-xs"
          >
            {steps.map((step, index) => (
              <div key={step.num} className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-medium transition ${
                    step.status === "active"
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                      : step.status === "done"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-800 bg-[#111622] text-slate-500"
                  }`}
                >
                  {step.status === "done" && (
                    <Check className="w-3 h-3 text-emerald-400" />
                  )}
                  <span className={step.status === "done" ? "font-mono text-[11px]" : ""}>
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

        {/* Live 5-Min Hold Timer Bar */}
        <section
          aria-live="polite"
          className={`mb-6 rounded-xl border p-4 transition-colors ${
            isExpired
              ? "border-rose-500/40 bg-rose-950/30"
              : isTimerUrgent
                ? "border-rose-500/30 bg-[#161B26]"
                : "border-amber-500/30 bg-[#151A23]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center border ${
                  isExpired || isTimerUrgent
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-400"
                }`}
              >
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-slate-100">
                    {isExpired
                      ? "Seat Hold Expired"
                      : "Seats Temporarily Reserved"}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider border ${
                      isExpired
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {isExpired ? "EXPIRED" : "HOLD ACTIVE"}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {isExpired ? (
                    "Your 5-minute reservation window has elapsed. Please return to the seat map to re-select seats."
                  ) : (
                    <>
                      Held seats{" "}
                      <span className="font-mono font-semibold text-amber-300">
                        {holdData.seatIds.join(", ")}
                      </span>{" "}
                      in {holdData.hallName} will be released to public if timer
                      expires.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 ml-auto">
              <div className="text-right">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  TIME REMAINING
                </p>
                <p
                  className={`text-xl font-mono font-bold tabular-nums ${
                    isExpired || isTimerUrgent ? "text-rose-400" : "text-amber-400"
                  }`}
                >
                  {formatCountdown(secondsLeft)}{" "}
                  <span className="text-xs font-normal text-slate-500">min</span>
                </p>
              </div>
              {isExpired && (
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

          {/* Animated Shrinking Progress Indicator */}
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800/80 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                isExpired || isTimerUrgent ? "bg-rose-500" : "bg-amber-500"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </section>

        {/* Two-Column Checkout Layout */}
        <form
          onSubmit={handleConfirmPayment}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* LEFT COLUMN: Forms & Simulated Gateway Options (~62%) */}
          <div className="lg:col-span-7 space-y-6">
            {/* CARD 1: Delivery Details */}
            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <User className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-100">
                    Ticket Delivery Details
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  {isAuthenticated ? "Verified Profile" : "Guest Checkout"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mb-5">
                Your encrypted boarding QR tickets will be issued instantly to
                this email and telephone.
              </p>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="checkout-fullname"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Full Name (Primary Ticket Holder)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="checkout-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (formErrors.fullName) {
                          setFormErrors((prev) => ({ ...prev, fullName: null }));
                        }
                      }}
                      placeholder="Alex Rivera"
                      className="w-full rounded-lg border border-slate-800 bg-[#161B26] pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
                    />
                  </div>
                  {formErrors.fullName && (
                    <p className="text-[11px] text-rose-400 mt-1">
                      {formErrors.fullName}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="checkout-email"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Email for QR Tickets
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="checkout-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (formErrors.email) {
                            setFormErrors((prev) => ({ ...prev, email: null }));
                          }
                        }}
                        placeholder="alex.rivera@cinelux.com"
                        className="w-full rounded-lg border border-slate-800 bg-[#161B26] pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Passes arrive within 10 seconds of confirmation
                    </p>
                    {formErrors.email && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {formErrors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Mobile Phone (SMS Passes)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="checkout-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (formErrors.phone) {
                            setFormErrors((prev) => ({ ...prev, phone: null }));
                          }
                        }}
                        placeholder="+1 (555) 234-8901"
                        className="w-full rounded-lg border border-slate-800 bg-[#161B26] pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Gate turnstile scan link sent via SMS
                    </p>
                    {formErrors.phone && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {formErrors.phone}
                      </p>
                    )}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={smsOptIn}
                    onChange={(e) => setSmsOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-[#161B26] accent-amber-500"
                  />
                  <span className="text-xs text-slate-400 leading-relaxed">
                    Send live cinema boarding notifications, direct gate links,
                    and Apple/Google Wallet pass additions.
                  </span>
                </label>
              </div>
            </article>

            {/* CARD 2: Simulated Payment Selection */}
            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-100">
                    Payment Simulation Method
                  </h2>
                </div>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-amber-300">
                  NO REAL CHARGE
                </span>
              </div>

              {/* Prototype Sandbox Banner */}
              <div className="mb-5 rounded-xl border border-slate-800 bg-[#161B26] px-4 py-3 flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-200">
                    Demo Mode MVP:
                  </span>{" "}
                  This is a sandbox prototype. No actual banking data or real
                  credit cards are processed. Use pre-filled test credentials to
                  complete the simulated checkout.
                </p>
              </div>

              {/* Radio Options Group */}
              <div className="space-y-3">
                {/* OPTION 1: Simulated Card */}
                <div
                  className={`rounded-xl border transition ${
                    paymentMethod === "card"
                      ? "border-amber-500/50 bg-[#151A23]"
                      : "border-slate-800 bg-[#161B26]/60 hover:border-slate-700"
                  }`}
                >
                  <label className="flex flex-wrap items-center justify-between gap-3 p-4 cursor-pointer">
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="card"
                        checked={paymentMethod === "card"}
                        onChange={() => setPaymentMethod("card")}
                        className="h-4 w-4 accent-amber-500"
                      />
                      <span className="text-sm font-semibold text-slate-100">
                        Simulated Credit / Debit Card
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        VISA
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        MC
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        AMEX
                      </span>
                    </div>
                  </label>

                  {paymentMethod === "card" && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                          TEST CARD PRE-LOADED ({activeCard.brand})
                        </span>
                        <button
                          type="button"
                          onClick={handleRegenerateCard}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-400 hover:text-amber-300 transition"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Regenerate Mock Card
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="card-holder"
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            Cardholder Name
                          </label>
                          <input
                            id="card-holder"
                            type="text"
                            value={cardHolder}
                            onChange={(e) => {
                              setCardHolder(e.target.value);
                              if (formErrors.cardHolder) {
                                setFormErrors((prev) => ({
                                  ...prev,
                                  cardHolder: null,
                                }));
                              }
                            }}
                            className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500/60"
                          />
                          {formErrors.cardHolder && (
                            <p className="text-[11px] text-rose-400 mt-1">
                              {formErrors.cardHolder}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="card-number"
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            Mock Card Number
                          </label>
                          <input
                            id="card-number"
                            type="text"
                            readOnly
                            value={activeCard.number}
                            className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="card-expiry"
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            Expires
                          </label>
                          <input
                            id="card-expiry"
                            type="text"
                            readOnly
                            value={activeCard.expiry}
                            className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="card-cvv"
                            className="block text-[11px] text-slate-400 mb-1"
                          >
                            CVV
                          </label>
                          <input
                            id="card-cvv"
                            type="text"
                            readOnly
                            value={activeCard.cvv}
                            className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* OPTION 2: Apple Pay / Google Wallet */}
                <label
                  className={`flex items-start justify-between gap-3 rounded-xl border p-4 cursor-pointer transition ${
                    paymentMethod === "wallet"
                      ? "border-amber-500/50 bg-[#151A23]"
                      : "border-slate-800 bg-[#161B26]/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="wallet"
                      checked={paymentMethod === "wallet"}
                      onChange={() => setPaymentMethod("wallet")}
                      className="mt-0.5 h-4 w-4 accent-amber-500"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-slate-300" />
                        <span className="text-sm font-semibold text-slate-100">
                          Simulated Apple Pay / Google Wallet
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Bypasses manual forms using simulated device biometric
                        authentication token.
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[10px] font-mono text-slate-300">
                    1-CLICK PASS
                  </span>
                </label>

                {/* OPTION 3: CineLux Student CinePass Credit */}
                <label
                  className={`flex items-start justify-between gap-3 rounded-xl border p-4 cursor-pointer transition ${
                    paymentMethod === "cinepass"
                      ? "border-amber-500/50 bg-[#151A23]"
                      : "border-slate-800 bg-[#161B26]/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cinepass"
                      checked={paymentMethod === "cinepass"}
                      onChange={() => setPaymentMethod("cinepass")}
                      className="mt-0.5 h-4 w-4 accent-amber-500"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-semibold text-slate-100">
                          CineLux Student CinePass Credit
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Current Balance:{" "}
                        <span className="font-mono font-semibold text-slate-200">
                          {formatCurrency(cinePassBalance)} USD
                        </span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-semibold ${
                      cinePassCoversTotal
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    {cinePassCoversTotal
                      ? `Covers ${formatCurrency(totals.total)}`
                      : "Insufficient"}
                  </span>
                </label>
              </div>
            </article>

            {/* CARD 3: Guarantee & Policies */}
            <article className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6">
              <h3 className="text-sm font-bold text-slate-100 mb-3">
                CineLux Guarantee &amp; Entry Terms
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Free cancellation &amp; instant refund up to 45 minutes prior
                    to screening start.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <QrCode className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    High-density QR boarding passes generated instantly without
                    paper or kiosk queue requirements.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    VIP Technology Included: RealD 3D / IMAX Dual Laser
                    projection alignment with calibrated 64-channel Dolby Atmos.
                  </span>
                </li>
              </ul>
            </article>
          </div>

          {/* RIGHT COLUMN: Sticky Order Summary & Direct Actions (~38%) */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-[#111622] p-5 sm:p-6 shadow-2xl">
              {/* Card Header & Hold Reference */}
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
                    HOLD CODE
                  </p>
                  <span className="inline-block mt-0.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-mono font-semibold text-amber-300">
                    {holdData.holdCode}
                  </span>
                </div>
              </div>

              {/* Movie Thumbnail & Showtime Snapshot */}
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
                    {movieInfo?.title || "Selected Feature"}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {(movieInfo?.formats?.slice(0, 2) || ["IMAX Dual Laser"]).map(
                      (fmt) => (
                        <span
                          key={fmt}
                          className="rounded border border-slate-700 bg-[#161B26] px-1.5 py-0.5 text-[10px] font-mono text-slate-300"
                        >
                          {fmt}
                        </span>
                      ),
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-2">
                    {holdData.hallName}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {holdData.showtimeLabel}
                  </p>
                </div>
              </div>

              {/* Allocated Seats Manifest */}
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
                        {formatCurrency(seat.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Itemized Financial Breakdown (FIX-02 shared calculateOrderTotals) */}
              <div className="py-4 space-y-2 text-xs border-b border-slate-800">
                <div className="flex items-center justify-between text-slate-400">
                  <span>
                    Admissions ({totals.ticketCount}x)
                  </span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>IMAX Dual Laser Tech Surcharge</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.imaxSurcharge)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Digital Processing &amp; Gate Service</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.serviceFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>State &amp; Municipal Sales Tax (8.25%)</span>
                  <span className="font-mono text-slate-200">
                    {formatCurrency(totals.tax)}
                  </span>
                </div>
              </div>

              {/* Total Payable */}
              <div className="py-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-100">
                    Total Payable
                  </p>
                  <p className="text-[11px] text-slate-500">
                    All Taxes &amp; Surcharges Included
                  </p>
                </div>
                <p className="text-2xl font-mono font-bold text-amber-400 tabular-nums">
                  {formatCurrency(totals.total)}
                </p>
              </div>

              {submitError && (
                <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Primary CTA Button */}
              <button
                type="submit"
                disabled={isExpired || submitting || (paymentMethod === "cinepass" && !cinePassCoversTotal)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-[#0B0E14] hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-amber-500/10"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Authorizing &amp; Issuing QR…
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Confirm &amp; Simulate Payment
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-center mt-2.5">
                Clicking confirms reservation and issues {totals.ticketCount}{" "}
                Digital QR Pass{totals.ticketCount === 1 ? "" : "es"}.
              </p>

              {/* Release Hold Action */}
              <button
                type="button"
                onClick={handleReleaseHold}
                disabled={submitting || releasing}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#161B26] px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 hover:border-rose-500/30 disabled:opacity-40 transition"
              >
                {releasing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Releasing Held Seats…
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    Cancel Hold and Release Reserved Seats
                  </>
                )}
              </button>

              <p className="mt-4 pt-3 border-t border-slate-800/80 text-center text-[10px] font-mono text-slate-500">
                Mock SSL Gate v4.2 • Instant Authorization
              </p>
            </div>

            {/* Mini Visual Helper / Seat Comfort Detail */}
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-200">
                  Ultra-Plush Heated Recliners
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Selected auditorium rows feature motorized footrests and
                  direct unobstructed IMAX sightlines.
                </p>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
