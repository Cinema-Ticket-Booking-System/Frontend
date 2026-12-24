import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { cinemaService } from "../../../services/cinemaService";
import { calculateOrderTotals } from "../../../utils/pricingCalculator";
import SeatGrid from "../../seats/SeatGrid";
import StatusBadge from "../StatusBadge";
import { formatCurrency } from "./bookingUtils";

const PAYMENT_OPTIONS = [
  { method: "KHQR", gateway: "Bakong KHQR" },
  { method: "CASH", gateway: "POS Drawer" },
];

function parseSeatCodes(rawInput) {
  return Array.from(
    new Set(
      String(rawInput || "")
        .split(/[\s,]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    ),
  );
}

export function ManualSaleModal({
  movies = [],
  availableDates = [],
  onClose,
  onSubmit,
  submitting = false,
}) {
  const [weekDays, setWeekDays] = useState([]);
  const [weekLoading, setWeekLoading] = useState(true);

  // Load the 7-day schedule once; derive dates, movies and sessions that actually exist.
  useEffect(() => {
    let active = true;
    cinemaService
      .getShowtimeWeek()
      .then((res) => {
        if (!active) return;
        const days = Array.isArray(res?.days) ? res.days : [];
        setWeekDays(days);
      })
      .catch(() => { if (active) setWeekDays([]); })
      .finally(() => { if (active) setWeekLoading(false); });
    return () => { active = false; };
  }, []);

  const allShowtimes = useMemo(() => {
    const out = [];
    for (const day of weekDays) {
      for (const hall of day?.halls || []) {
        for (const sess of hall?.sessions || []) {
          out.push({ ...sess, date: sess.date || day.date, hallId: sess.hallId || hall.hallId, hallName: hall.hallName });
        }
      }
    }
    return out;
  }, [weekDays]);

  const dateOptions = useMemo(() => {
    const map = new Map();
    for (const st of allShowtimes) {
      if (st.date && !map.has(st.date)) map.set(st.date, { date: st.date });
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [allShowtimes]);

  const moviesWithShowtimes = useMemo(() => {
    const ids = new Set(allShowtimes.map((st) => String(st.movieId)));
    const fromCatalog = movies.filter((m) => ids.has(String(m.id)));
    if (fromCatalog.length > 0) return fromCatalog;
    const seen = new Map();
    for (const st of allShowtimes) {
      if (!seen.has(String(st.movieId))) seen.set(String(st.movieId), { id: st.movieId, title: st.movieTitle || `Movie ${st.movieId}`, formats: [st.format].filter(Boolean) });
    }
    return Array.from(seen.values());
  }, [allShowtimes, movies]);

  const defaultMovie = useMemo(
    () =>
      moviesWithShowtimes.find((m) => m.status === "NOW_SHOWING") ||
      moviesWithShowtimes[0] || {
        id: "",
        title: "No scheduled titles",
        formats: [],
      },
    [moviesWithShowtimes],
  );

  const [movieId, setMovieId] = useState(defaultMovie.id);
  const [date, setDate] = useState(dateOptions[0]?.date || "");
  const loadingShowtimes = weekLoading;
  const dayShowtimes = useMemo(() => allShowtimes.filter((st) => st.date === date), [allShowtimes, date]);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState("");

  const [seatMap, setSeatMap] = useState(null);
  const [loadingSeats, setLoadingSeats] = useState(false);

  const [seatsInput, setSeatsInput] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_OPTIONS[0].method);
  const [formError, setFormError] = useState("");

  // Keep the selected date valid once the schedule loads.
  useEffect(() => {
    if (dateOptions.length === 0) return;
    if (!dateOptions.some((d) => d.date === date)) {
      setDate(dateOptions[0].date);
    }
  }, [dateOptions, date]);

  // Keep the selected movie valid when the schedule narrows the list.
  useEffect(() => {
    if (moviesWithShowtimes.length === 0) return;
    if (!moviesWithShowtimes.some((m) => String(m.id) === String(movieId))) {
      setMovieId(moviesWithShowtimes[0].id);
    }
  }, [moviesWithShowtimes, movieId]);

  const selectedMovie = useMemo(
    () => movies.find((m) => m.id === movieId) || defaultMovie,
    [movies, movieId, defaultMovie],
  );

  const matchingShowtimes = useMemo(
    () => dayShowtimes.filter((st) => st.movieId === movieId),
    [dayShowtimes, movieId],
  );

  const activeShowtime = useMemo(() => {
    if (matchingShowtimes.length === 0) return null;
    return (
      matchingShowtimes.find((st) => st.id === selectedShowtimeId) ||
      matchingShowtimes.find(
        (st) =>
          String(st.status || "").toLowerCase() !== "sold out" &&
          Number(st.occupancy?.percentage ?? 0) < 100,
      ) ||
      matchingShowtimes[0]
    );
  }, [matchingShowtimes, selectedShowtimeId]);

  const isShowtimeSoldOut = useMemo(() => {
    if (!activeShowtime) return false;
    const statusNorm = String(activeShowtime.status || "").toLowerCase();
    return (
      statusNorm === "sold out" ||
      Number(activeShowtime.occupancy?.percentage ?? 0) >= 100
    );
  }, [activeShowtime]);

  // Fetch live seat map whenever the active showtime changes
  useEffect(() => {
    if (!activeShowtime?.id || isShowtimeSoldOut) {
      return undefined;
    }
    let active = true;
    cinemaService
      .getSeatMap(activeShowtime.id)
      .then((map) => {
        if (!active) return;
        setSeatMap(map);
        setSeatsInput((prev) => {
          const existing = parseSeatCodes(prev);
          if (existing.length > 0) return prev;
          const firstTwo = (map?.seats || [])
            .filter((s) => s.status === "AVAILABLE")
            .slice(0, 2)
            .map((s) => s.id);
          return firstTwo.join(", ");
        });
      })
      .catch(() => {
        if (active) setSeatMap(null);
      })
      .finally(() => {
        if (active) setLoadingSeats(false);
      });

    return () => {
      active = false;
    };
  }, [activeShowtime?.id, isShowtimeSoldOut]);

  const handleDateSelect = (nextDate) => {
    setDate(nextDate);
    setSelectedShowtimeId("");
    setSeatMap(null);
    setSeatsInput("");
    setFormError("");
  };

  const handleMovieSelect = (nextMovieId) => {
    setMovieId(nextMovieId);
    setSelectedShowtimeId("");
    setSeatMap(null);
    setSeatsInput("");
    setFormError("");
  };

  const handleShowtimeSelect = (nextShowtimeId) => {
    const target = matchingShowtimes.find((st) => st.id === nextShowtimeId);
    const soldOut =
      String(target?.status || "").toLowerCase() === "sold out" ||
      Number(target?.occupancy?.percentage ?? 0) >= 100;
    setLoadingSeats(!soldOut);
    setSelectedShowtimeId(nextShowtimeId);
    setSeatMap(null);
    setSeatsInput("");
    setFormError("");
  };

  const seatLookup = useMemo(() => {
    const map = new Map();
    for (const s of seatMap?.seats || []) {
      map.set(s.id, s);
    }
    return map;
  }, [seatMap]);

  const availableSeats = useMemo(() => {
    if (isShowtimeSoldOut) return [];
    return (seatMap?.seats || []).filter((s) => s.status === "AVAILABLE");
  }, [seatMap, isShowtimeSoldOut]);

  const parsedSeats = useMemo(() => parseSeatCodes(seatsInput), [seatsInput]);

  // Real-time conflict & availability detection for staff/scanners
  const seatValidation = useMemo(() => {
    const validSeats = [];
    const conflicts = [];

    for (const code of parsedSeats) {
      const match = seatLookup.get(code);
      if (!match) {
        if (seatMap) {
          conflicts.push({ code, reason: "Not in hall layout" });
        }
      } else if (match.status === "SOLD") {
        conflicts.push({ code, reason: "Already Sold" });
      } else if (match.status === "HELD") {
        conflicts.push({ code, reason: "Currently Held" });
      } else if (match.status === "BLOCKED") {
        conflicts.push({ code, reason: "Blocked / Maintenance" });
      } else {
        validSeats.push(match);
      }
    }

    return { validSeats, conflicts };
  }, [parsedSeats, seatLookup, seatMap]);

  const hasUnavailableOrder =
    !loadingShowtimes &&
    (matchingShowtimes.length === 0 ||
      isShowtimeSoldOut ||
      seatValidation.conflicts.length > 0 ||
      (!loadingSeats && seatMap && availableSeats.length === 0));

  const unavailabilityReason = useMemo(() => {
    if (loadingShowtimes) return "";
    if (matchingShowtimes.length === 0) {
      return `Order unavailable — "${selectedMovie.title}" has no active screenings on ${date}. Choose another film or date.`;
    }
    if (isShowtimeSoldOut || (!loadingSeats && seatMap && availableSeats.length === 0)) {
      return `Showtime Sold Out — ${activeShowtime?.hall} (${activeShowtime?.time}) has 0 available seats left.`;
    }
    if (seatValidation.conflicts.length > 0) {
      const details = seatValidation.conflicts
        .map((c) => `${c.code} (${c.reason})`)
        .join(", ");
      return `Seat conflict detected — ${details}. Pick open seats below.`;
    }
    return "";
  }, [
    loadingShowtimes,
    matchingShowtimes.length,
    selectedMovie.title,
    date,
    isShowtimeSoldOut,
    loadingSeats,
    seatMap,
    availableSeats.length,
    activeShowtime,
    seatValidation.conflicts,
  ]);

  const pricing = useMemo(() => {
    const fallbackPrice = Number(activeShowtime?.price || 16);
    const seatObjects =
      seatValidation.validSeats.length > 0
        ? seatValidation.validSeats
        : parsedSeats.map((id) => ({ id, price: fallbackPrice }));
    const seatSubtotal = seatObjects.reduce((sum, s) => sum + Number(s?.price || fallbackPrice || 0), 0);
    return { ticketCount: seatObjects.length, subtotal: seatSubtotal, total: seatSubtotal };
  }, [seatValidation.validSeats, parsedSeats, activeShowtime?.price]);

  const handleSeatGridClick = (seat) => {
    const code = String(seat?.label || seat?.id || "").trim().toUpperCase();
    if (!code) return;
    setFormError("");
    const current = new Set(parsedSeats);
    if (current.has(code)) current.delete(code);
    else current.add(code);
    setSeatsInput(Array.from(current).join(", "));
  };

  const toggleQuickSeat = (seatId) => {
    setFormError("");
    const current = new Set(parsedSeats);
    if (current.has(seatId)) current.delete(seatId);
    else current.add(seatId);
    setSeatsInput(Array.from(current).join(", "));
  };

  const handleAutoPickSeats = () => {
    setFormError("");
    const picked = availableSeats.slice(0, 2).map((s) => s.id);
    setSeatsInput(picked.join(", "));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (hasUnavailableOrder) {
      setFormError(unavailabilityReason || "Selected order is unavailable.");
      return;
    }
    if (!activeShowtime) {
      setFormError("Select an available screening first.");
      return;
    }
    if (parsedSeats.length === 0) {
      setFormError("Select or enter at least one available seat.");
      return;
    }
    if (!customerName.trim() || !customerEmail.trim()) {
      setFormError("Customer name and email are required.");
      return;
    }
    setFormError("");

    const paymentMeta =
      PAYMENT_OPTIONS.find((p) => p.method === paymentMethod) ||
      PAYMENT_OPTIONS[0];

    try {
      await onSubmit({
        showtimeId: activeShowtime.id,
        seats: parsedSeats,
        source: "POS-BOX-01",
        rejectHeldSeats: true,
        customer: {
          name: customerName.trim(),
          email: customerEmail.trim(),
          phone: customerPhone.trim() || "+1 (555) 019-2026",
        },
        payment: {
          method: paymentMeta.method,
          transactionId: `TXN-POS-${Math.floor(10000 + Math.random() * 89999)}`,
          gateway: paymentMeta.gateway,
        },
      });
    } catch (err) {
      setFormError(err?.message || "Order unavailable — unable to issue pass.");
    }
  };

  const quickOpenSeats = availableSeats.slice(0, 10);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-sale-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2638] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="manual-sale-title"
                className="text-sm font-bold text-[#F8FAFC]"
              >
                Manual Box Office Sale
              </h2>
              <p className="text-[11px] font-mono text-[#94A3B8]">
                POS-BOX-01 • Live inventory & seat conflict guard
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#161B26] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Unavailability / Staff Alert Banner */}
          {(unavailabilityReason || formError) && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-200"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-rose-300">
                  Staff & Scanner Alert
                </p>
                <p className="leading-relaxed">
                  {formError || unavailabilityReason}
                </p>
              </div>
            </div>
          )}

          {/* Film + Date Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[#94A3B8] font-medium">Film Title</span>
              <select
                value={movieId}
                onChange={(e) => handleMovieSelect(e.target.value)}
                className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              >
                {moviesWithShowtimes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                    {m.status === "COMING_SOON" ? " (Coming Soon)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[#94A3B8] font-medium">Screening Date</span>
              <select
                value={date}
                onChange={(e) => handleDateSelect(e.target.value)}
                className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              >
                {dateOptions.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.label} ({d.date})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Live Screening Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#94A3B8] font-medium">
                Available Screenings
              </span>
              {activeShowtime && (
                <StatusBadge
                  status={activeShowtime.status}
                  label={
                    isShowtimeSoldOut
                      ? "Sold Out (0 left)"
                      : `${Math.max(0, (activeShowtime.occupancy?.total || 0) - (activeShowtime.occupancy?.booked || 0))} seats open`
                  }
                  dot
                />
              )}
            </div>

            {loadingShowtimes ? (
              <div className="h-10 rounded-lg bg-[#181F30] animate-pulse" />
            ) : matchingShowtimes.length === 0 ? (
              <div className="rounded-lg border border-[#1E2638] bg-[#0B0E14]/70 px-3 py-2.5 text-xs text-[#94A3B8]">
                No screenings scheduled for this film on {date}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingShowtimes.map((st) => {
                  const soldOut =
                    String(st.status || "").toLowerCase() === "sold out" ||
                    Number(st.occupancy?.percentage ?? 0) >= 100;
                  const isActive = activeShowtime?.id === st.id;
                  const occupancyKnown = Boolean(st.occupancy && Number(st.occupancy.total || 0) > 0);
                  const seatsLeft = occupancyKnown
                    ? Math.max(0, (st.occupancy.total || 0) - (st.occupancy.booked || 0))
                    : null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleShowtimeSelect(st.id)}
                      className={`text-left rounded-lg border px-3 py-2 transition ${
                        isActive
                          ? soldOut
                            ? "border-rose-500/50 bg-rose-500/10"
                            : "border-[#F59E0B] bg-[#F59E0B]/10"
                          : soldOut
                            ? "border-[#1E2638] bg-[#0B0E14]/60 opacity-65 hover:opacity-90"
                            : "border-[#1E2638] bg-[#161B26] hover:border-[#2A344B]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#F8FAFC]">
                          {st.startTime || st.time || "—"}{st.endTime ? " – " + st.endTime : ""} • {st.hallName || st.hall || "Hall"}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            soldOut ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {soldOut ? "SOLD OUT" : seatsLeft === null ? "Check seats" : `${seatsLeft} open`}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] mt-0.5 flex items-center justify-between">
                        <span>{st.format || st.tag || "Standard"}</span>
                        <span className="font-mono">
                          ${Number(st.price || 0).toFixed(2)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Seat Selection + Quick Open Seats */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-[#94A3B8] font-medium">
                  Seats (comma-separated)
                </span>
                <input
                  type="text"
                  disabled={matchingShowtimes.length === 0 || isShowtimeSoldOut}
                  value={seatsInput}
                  onChange={(e) => {
                    setFormError("");
                    setSeatsInput(e.target.value);
                  }}
                  placeholder={isShowtimeSoldOut ? "Sold Out" : "e.g. A1, A2"}
                  className={`w-full rounded-lg border bg-[#161B26] px-3 py-2 text-xs font-mono uppercase text-[#F8FAFC] focus:outline-none disabled:opacity-45 ${
                    seatValidation.conflicts.length > 0
                      ? "border-rose-500/60 focus:border-rose-400"
                      : "border-[#1E2638] focus:border-[#F59E0B]/60"
                  }`}
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-[#94A3B8] font-medium">Payment Tender</span>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
                >
                  {PAYMENT_OPTIONS.map((p) => (
                    <option key={p.method} value={p.method}>
                      {p.method}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!isShowtimeSoldOut && quickOpenSeats.length > 0 && (
              <div className="rounded-lg border border-[#1E2638] bg-[#0B0E14]/60 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      Quick-pick open seats ({availableSeats.length} available)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoPickSeats}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#FFC174] hover:underline"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-pick 2</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {quickOpenSeats.map((s) => {
                    const selected = parsedSeats.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleQuickSeat(s.id)}
                        className={`px-2 py-1 rounded border font-mono text-[11px] transition ${
                          selected
                            ? "border-[#F59E0B] bg-[#F59E0B] text-[#0B0E14] font-bold"
                            : "border-[#232A38] bg-[#161B26] text-[#F8FAFC] hover:border-[#F59E0B]/50"
                        }`}
                      >
                        {s.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {seatMap && !loadingSeats && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#94A3B8] font-medium">Seat Map — click seats to select</span>
                <span className="font-mono text-[10px] text-slate-500">{parsedSeats.length} selected</span>
              </div>
              <div className="rounded-xl border border-[#1E2638] bg-[#0B0E14] p-2 max-h-[280px] overflow-auto">
                <SeatGrid
                  seats={seatMap.seats}
                  matrix={seatMap.matrix}
                  pricingTiers={seatMap.pricingTiers}
                  mode="booking"
                  selectedSeatIds={parsedSeats}
                  onSeatClick={handleSeatGridClick}
                  screenLabel={seatMap.curvedScreenLabel || "SCREEN"}
                />
              </div>
            </div>
          )}

          {/* Customer Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[#94A3B8] font-medium">Customer Name</span>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Jordan Blake"
                className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#94A3B8] font-medium">Email</span>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="j.blake@mail.io"
                className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#94A3B8] font-medium">Phone</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+1 (555) 204-8821"
                className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
              />
            </label>
          </div>

          {/* Live Pricing Summary via calculateOrderTotals */}
          <div className="rounded-xl border border-[#1E2638] bg-[#0B0E14]/80 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#94A3B8]">
              <span>
                {pricing.ticketCount}x {activeShowtime?.format || "Standard"} (
                {parsedSeats.join(", ") || "—"})
              </span>
              <span className="font-mono tabular-nums">
                {formatCurrency(pricing.subtotal)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-[#1E2638] font-semibold text-[#F8FAFC]">
              <span>Order Total</span>
              <span className="font-mono text-[#FFC174] tabular-nums">
                {formatCurrency(pricing.total)} USD
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                hasUnavailableOrder ||
                parsedSeats.length === 0
              }
              className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {submitting
                ? "Issuing Pass..."
                : hasUnavailableOrder
                  ? "Unavailable"
                  : "Issue Ticket & Confirm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RefundConfirmModal({
  booking,
  onClose,
  onConfirm,
  submitting = false,
}) {
  const [reason, setReason] = useState("Customer request at box office");
  if (!booking) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="refund-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2638] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="refund-modal-title"
                className="text-sm font-bold text-[#F8FAFC]"
              >
                Issue Order Refund
              </h2>
              <p className="text-[11px] font-mono text-[#94A3B8]">
                {booking.orderId} • {booking.ticketCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#161B26] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Refunding{" "}
            <span className="font-mono font-semibold text-[#F8FAFC]">
              {booking.orderId}
            </span>{" "}
            for{" "}
            <span className="font-semibold text-[#F8FAFC]">
              {booking.customer?.name}
            </span>{" "}
            will revoke QR pass{" "}
            <span className="font-mono text-[#FFC174]">
              {booking.ticketCode}
            </span>{" "}
            and release seats{" "}
            <span className="font-mono text-[#F8FAFC]">
              {(booking.seats || []).join(", ")}
            </span>{" "}
            back to inventory.
          </p>

          <label className="block space-y-1 text-xs">
            <span className="text-[#94A3B8] font-medium">Refund Reason</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]/60"
            />
          </label>

          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-rose-300">Ledger Reversal Amount</span>
            <span className="font-mono font-bold text-rose-300 tabular-nums">
              -{formatCurrency(booking.pricingBreakdown?.total)} USD
            </span>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
            >
              Keep Order
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => onConfirm(booking, reason)}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-40 transition"
            >
              {submitting ? "Processing..." : "Confirm Refund"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
