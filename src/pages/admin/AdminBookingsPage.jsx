import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Ticket,
  Unlock,
} from "lucide-react";
import {
  KpiCard,
  SearchFilterBar,
  SplitInspectorLayout,
  StatusBadge,
} from "../../components/admin";
import { cinemaService, isMockApi } from "../../services/cinemaService";
import { useAuth } from "../../context/useAuth";
import LiveTicketInspector from "../../components/admin/bookings/LiveTicketInspector";
import GateScannerModal from "../../components/admin/bookings/GateScannerModal";
import {
  ManualSaleModal,
  RefundConfirmModal,
} from "../../components/admin/bookings/BookingActionModals";
import MiniTicketPrintModal from "../../components/admin/bookings/MiniTicketPrintModal";
import {
  downloadTicketCardPng,
  exportBookingsToCsv,
  formatCurrency,
  formatHoldCountdown,
  getAdmissionSummary,
  getInitials,
  getInspectorBadgeProps,
  normalizeBookingStatus,
} from "../../components/admin/bookings/bookingUtils";

const PAGE_SIZE = 6;

/**
 * Admin Bookings & Orders Ledger (/admin/bookings) — T-16 & FIX-04.
 */
export default function AdminBookingsPage() {
  const outletContext = useOutletContext() || {};
  const globalSearch = outletContext.searchQuery || "";
  const { user, role } = useAuth();
  const canScanGate = role === "admin" || role === "scanner";

  const [bookings, setBookings] = useState([]);
  const [movies, setMovies] = useState([]);
  const [availableDates, setAvailableDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  // Inspector stays closed until an operator explicitly picks an order row.
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const [elapsedHoldSeconds, setElapsedHoldSeconds] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [printTicketTarget, setPrintTicketTarget] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerSeedId, setScannerSeedId] = useState(null);
  const [gateAuditLog, setGateAuditLog] = useState([]);
  const [feedback, setFeedback] = useState(null);

  const showToast = useCallback((message, tone = "emerald") => {
    setFeedback({ message, tone });
  }, []);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      cinemaService.getBookings(),
      cinemaService.getMovies().catch(() => []),
      cinemaService.getDashboardMetrics().catch(() => null),
    ])
      .then(([bookingsRes, moviesRes, dashRes]) => {
        if (!active) return;
        const list = Array.isArray(bookingsRes) ? bookingsRes : [];
        setBookings(list);
        setMovies(Array.isArray(moviesRes) ? moviesRes : []);
        setAvailableDates(
          Array.isArray(dashRes?.availableDates) ? dashRes.availableDates : [],
        );
        setSelectedOrderId((prev) =>
          prev && list.some((b) => b.orderId === prev) ? prev : null,
        );
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load bookings ledger.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  // Live 1-second tick for active hold countdown display
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedHoldSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const effectiveSearch = (searchQuery || globalSearch).trim().toLowerCase();

  // Base list scoped by date & search (used to keep filter pill counts accurate)
  const searchAndDateScoped = useMemo(() => {
    return bookings.filter((b) => {
      if (dateFilter !== "ALL" && b.date !== dateFilter) return false;
      if (!effectiveSearch) return true;
      const seatHit = (b.seats || []).some((s) =>
        String(s).toLowerCase().includes(effectiveSearch),
      );
      return (
        String(b.orderId || "").toLowerCase().includes(effectiveSearch) ||
        String(b.ticketCode || "").toLowerCase().includes(effectiveSearch) ||
        String(b.customer?.name || "").toLowerCase().includes(effectiveSearch) ||
        String(b.customer?.email || "").toLowerCase().includes(effectiveSearch) ||
        String(b.movieTitle || "").toLowerCase().includes(effectiveSearch) ||
        String(b.hall || "").toLowerCase().includes(effectiveSearch) ||
        seatHit
      );
    });
  }, [bookings, dateFilter, effectiveSearch]);

  const statusCounts = useMemo(() => {
    let confirmed = 0;
    let pendingPayment = 0;
    let held = 0;
    let checkedIn = 0;
    let refunded = 0;
    for (const b of searchAndDateScoped) {
      const s = normalizeBookingStatus(b.status);
      if (s === "CONFIRMED") confirmed += 1;
      else if (s === "PENDING_PAYMENT") pendingPayment += 1;
      else if (s === "HELD") held += 1;
      else if (s === "CHECKED_IN") checkedIn += 1;
      else if (s === "REFUNDED" || s === "CANCELLED" || s === "EXPIRED") {
        refunded += 1;
      }
    }
    return {
      ALL: searchAndDateScoped.length,
      CONFIRMED: confirmed,
      PENDING_PAYMENT: pendingPayment,
      HELD: held,
      CHECKED_IN: checkedIn,
      REFUNDED: refunded,
    };
  }, [searchAndDateScoped]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === "ALL") return searchAndDateScoped;
    if (statusFilter === "REFUNDED") {
      return searchAndDateScoped.filter((b) => {
        const s = normalizeBookingStatus(b.status);
        return s === "REFUNDED" || s === "CANCELLED" || s === "EXPIRED";
      });
    }
    return searchAndDateScoped.filter(
      (b) => normalizeBookingStatus(b.status) === statusFilter,
    );
  }, [searchAndDateScoped, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const pagedBookings = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBookings.slice(start, start + PAGE_SIZE);
  }, [filteredBookings, safePage]);

  const activeBooking = useMemo(() => {
    if (!selectedOrderId) return null;
    return (
      filteredBookings.find((b) => b.orderId === selectedOrderId) || null
    );
  }, [filteredBookings, selectedOrderId]);

  const activeMovieMeta = useMemo(() => {
    if (!activeBooking) return null;
    return (
      movies.find(
        (m) =>
          m.id === activeBooking.movieId || m.title === activeBooking.movieTitle,
      ) || null
    );
  }, [activeBooking, movies]);

  // Live KPI metrics derived from current bookings ledger
  const kpis = useMemo(() => {
    const activeOrders = bookings.filter((b) => {
      const s = normalizeBookingStatus(b.status);
      return s === "CONFIRMED" || s === "CHECKED_IN";
    });
    const heldOrders = bookings.filter((b) => {
      const s = normalizeBookingStatus(b.status);
      return s === "HELD" || s === "PENDING_PAYMENT";
    });
    const checkedInOrders = bookings.filter(
      (b) =>
        normalizeBookingStatus(b.status) === "CHECKED_IN" ||
        Boolean(b.gateValidation?.validated),
    );
    const refundedOrders = bookings.filter((b) => {
      const s = normalizeBookingStatus(b.status);
      return s === "REFUNDED" || s === "CANCELLED" || s === "EXPIRED";
    });

    const grossRevenue = activeOrders.reduce(
      (sum, b) => sum + Number(b.pricingBreakdown?.total || 0),
      0,
    );
    const heldSeatCount = heldOrders.reduce(
      (sum, b) => sum + (b.seats?.length || 0),
      0,
    );
    const earliestHoldSec = heldOrders.reduce((min, b) => {
      const rem = Math.max(0, (b.holdExpiresInSeconds ?? 180) - elapsedHoldSeconds);
      return min === null ? rem : Math.min(min, rem);
    }, null);

    const checkInRate =
      activeOrders.length > 0
        ? Math.round((checkedInOrders.length / activeOrders.length) * 100)
        : 0;
    const remainingGate = Math.max(0, activeOrders.length - checkedInOrders.length);
    const refundTotal = refundedOrders.reduce(
      (sum, b) => sum + Number(b.pricingBreakdown?.total || 0),
      0,
    );
    const refundPct =
      bookings.length > 0
        ? ((refundedOrders.length / bookings.length) * 100).toFixed(1)
        : "0.0";

    return {
      confirmedCount: activeOrders.length,
      grossRevenue,
      heldCount: heldOrders.length,
      heldSeatCount,
      earliestHoldLabel:
        earliestHoldSec !== null ? formatHoldCountdown(earliestHoldSec) : "None",
      checkedInCount: checkedInOrders.length,
      checkInRate,
      remainingGate,
      refundedCount: refundedOrders.length,
      refundPct,
      refundTotal,
    };
  }, [bookings, elapsedHoldSeconds]);

  const filterPills = useMemo(
    () => [
      { id: "ALL", label: "All", count: statusCounts.ALL },
      { id: "CONFIRMED", label: "Confirmed", count: statusCounts.CONFIRMED },
      {
        id: "PENDING_PAYMENT",
        label: "Pending Payment",
        count: statusCounts.PENDING_PAYMENT,
      },
      { id: "HELD", label: "Held", count: statusCounts.HELD },
      { id: "CHECKED_IN", label: "Checked-in", count: statusCounts.CHECKED_IN },
      {
        id: "REFUNDED",
        label: "Cancelled / Refunded",
        count: statusCounts.REFUNDED,
      },
    ],
    [statusCounts],
  );

  const dateSelectOptions = useMemo(() => {
    const base = [{ value: "ALL", label: "All Dates" }];
    for (const d of availableDates) {
      base.push({ value: d.date, label: d.label });
    }
    return base;
  }, [availableDates]);

  const handleFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    setCurrentPage(1);
  };

  const handleDateChange = (nextDate) => {
    setDateFilter(nextDate);
    setCurrentPage(1);
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const syncUpdatedBooking = (updated) => {
    setBookings((prev) =>
      prev.map((item) =>
        item.orderId === updated.orderId ? { ...item, ...updated } : item,
      ),
    );
    setSelectedOrderId(updated.orderId);
  };

  // Mock/API mutations return the raw record, so merge over the hydrated row
  // to keep movie/hall/showtime fields rendered in the inspector.
  const admitBooking = async (
    booking,
    turnstile = "Scanner",
    seatId = null,
    scannedCode = null,
  ) => {
    if (!booking && scannedCode) {
      await cinemaService.checkInTicket(scannedCode);
      return null;
    }
    const ticketEntries = Array.isArray(booking.ticketEntries)
      ? booking.ticketEntries
      : [];
    if (ticketEntries.length > 0 && booking.documentedBackend) {
      const targets = ticketEntries.filter((entry) =>
        seatId
          ? entry.seatId === seatId && !entry.checkedIn
          : !entry.checkedIn,
      );
      if (targets.length === 0) return booking;
      const checkedAt = new Map();
      for (const target of targets) {
        const ticketCode = scannedCode || target.ticketCode;
        if (!ticketCode) {
          throw new Error(
            "Scan the protected ticket QR code to check in this ticket.",
          );
        }
        const response = await cinemaService.checkInTicket(ticketCode);
        checkedAt.set(target.id, response.checkedInAt || new Date().toISOString());
      }
      const clock = (iso) => {
        const date = new Date(iso);
        return Number.isNaN(date.getTime())
          ? String(iso || "").slice(11, 19)
          : date.toTimeString().slice(0, 8);
      };
      const nextEntries = ticketEntries.map((entry) =>
        checkedAt.has(entry.id)
          ? { ...entry, checkedIn: true, checkedInAt: checkedAt.get(entry.id) }
          : entry,
      );
      const seatValidations = { ...(booking.gateValidation?.seatValidations || {}) };
      for (const target of targets) {
        const stamp = checkedAt.get(target.id);
        seatValidations[target.seatId] = {
          timestamp: clock(stamp),
          turnstile,
        };
      }
      const checkedInSeats = nextEntries
        .filter((entry) => entry.checkedIn)
        .map((entry) => entry.seatId);
      const allChecked =
        nextEntries.length > 0 && nextEntries.every((entry) => entry.checkedIn);
      const lastCheckedAt = [...checkedAt.values()].sort().at(-1);
      const updated = {
        ...booking,
        ticketEntries: nextEntries,
        status: allChecked
          ? "CHECKED_IN"
          : booking.backendStatus || booking.status,
        gateValidation: {
          ...booking.gateValidation,
          validated: allChecked,
          timestamp: clock(lastCheckedAt),
          turnstile,
          checkedInSeats,
          seatValidations,
        },
      };
      syncUpdatedBooking(updated);
      return updated;
    }
    const updated = await cinemaService.checkInBooking(
      booking.orderId,
      turnstile,
      seatId,
    );
    syncUpdatedBooking(updated);
    return updated;
  };

  const handleCheckIn = async (booking) => {
    if (!isMockApi) {
      showToast("Use the QR Scanner to check in — ticket codes are only in the QR.", "amber");
      return;
    }
    const st = normalizeBookingStatus(booking?.status);
    if (st !== "CONFIRMED") {
      showToast("Ticket not issued - booking is " + st + ".", "rose");
      return;
    }
    setActionLoading(true);
    try {
      const updated = await admitBooking(booking, "Scanner");
      const admission = getAdmissionSummary(updated);
      showToast(
        admission.totalSeats > 1
          ? `${updated.orderId} checked in — ${admission.admittedCount}/${admission.totalSeats} seats checked in.`
          : `${updated.orderId} checked in.`,
      );
    } catch (err) {
      showToast(err?.message || "Check-in failed.", "rose");
    } finally {
      setActionLoading(false);
    }
  };

  const logGateScan = useCallback((entry) => {
    setGateAuditLog((prev) =>
      [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          time: new Date().toTimeString().slice(0, 8),
        },
        ...prev,
      ].slice(0, 10),
    );
  }, []);

  const handleGateAdmit = async (
    booking,
    turnstile,
    seatId = null,
    scannedCode = null,
  ) => {
    try {
      const updated = await admitBooking(
        booking,
        turnstile,
        seatId,
        scannedCode,
      );
      if (!updated) {
        showToast(`${scannedCode} checked in.`);
        return null;
      }
      const admission = getAdmissionSummary(updated);
      const verifiedCode =
        scannedCode ||
        updated.ticketEntries?.find(
          (entry) => entry.seatId === seatId && entry.checkedIn,
        )?.ticketCode ||
        updated.ticketCode ||
        updated.orderId;
      showToast(
        seatId
          ? `Seat ${seatId} on ${verifiedCode} checked in (${admission.admittedCount}/${admission.totalSeats}).`
          : `${verifiedCode} checked in — ${admission.admittedCount}/${admission.totalSeats} seats.`,
      );
      return updated;
    } catch (err) {
      showToast(err?.message || "Check-in failed.", "rose");
      throw err;
    }
  };

  const handleReleaseHold = async (booking) => {
    setActionLoading(true);
    try {
      if (!isMockApi && booking?.holdGroupId) {
        await cinemaService.releaseHoldGroup(booking.holdGroupId);
        setBookings((prev) =>
          prev.filter((item) => item.orderId !== booking.orderId),
        );
        if (selectedOrderId === booking.orderId) {
          setSelectedOrderId(null);
        }
        showToast(`Released held seats for ${booking.orderId}.`, "amber");
        return;
      }
      const updated = await cinemaService.releaseBookingHold(booking.orderId);
      syncUpdatedBooking(updated);
      showToast(`Released held seats for ${updated.orderId}.`, "amber");
    } catch (err) {
      showToast(err?.message || "Failed to release hold.", "rose");
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmRefund = async (booking, reason) => {
    setActionLoading(true);
    try {
      const updated = await cinemaService.refundBooking(booking.orderId, reason);
      syncUpdatedBooking(updated);
      setRefundTarget(null);
      showToast(`Refunded ${updated.orderId} and released seats.`, "rose");
    } catch (err) {
      showToast(err?.message || "Refund failed.", "rose");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateManualBooking = async (payload) => {
    setActionLoading(true);
    try {
      const created = await cinemaService.createPosBooking(payload);
      setBookings((prev) => [created, ...prev]);
      setSelectedOrderId(created.orderId);
      setStatusFilter("ALL");
      setDateFilter("ALL");
      setCurrentPage(1);
      setShowManualModal(false);
      showToast(`Created manual order ${created.orderId}.`);
    } catch (err) {
      showToast(err?.message || "Failed to create manual order.", "rose");
      throw err;
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendPass = (booking) => {
    showToast(
      `Digital QR pass ${booking.ticketCode} resent to ${booking.customer?.email}.`,
    );
  };

  const handleExportCsv = () => {
    exportBookingsToCsv(filteredBookings);
    showToast(`Exported ${filteredBookings.length} orders to CSV.`);
  };

  const handlePrintTicket = () => {
    if (!activeBooking) {
      showToast("Select a booking row to print its ticket.", "amber");
      return;
    }
    setPrintTicketTarget(activeBooking);
  };

  const handleDownloadTicketImage = async (booking, movieMeta, qrSvgEl) => {
    const ok = await downloadTicketCardPng(booking, movieMeta, qrSvgEl);
    if (ok) {
      showToast(`Saved ticket image card ${booking.ticketCode}.png`);
    } else {
      showToast("Unable to render ticket PNG card.", "rose");
    }
  };

  const handleOpenScanner = (booking) => {
    if (!canScanGate) {
      showToast("Ticket scanning requires the Scanner or Admin role.", "rose");
      return;
    }
    const target = booking || activeBooking;
    setScannerSeedId(target?.orderId || null);
    setScannerOpen(true);
  };

  const activeBadge = getInspectorBadgeProps(activeBooking);
  const activeHoldRemaining =
    activeBooking && normalizeBookingStatus(activeBooking.status) === "HELD"
      ? Math.max(
          0,
          (activeBooking.holdExpiresInSeconds ?? 180) - elapsedHoldSeconds,
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            Box Office Management / Reconciliation & Entry
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
            Bookings & Ticket Orders
          </h1>
        </div>

        <div className="no-print flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] disabled:opacity-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredBookings.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#F8FAFC] hover:border-[#2A344B] disabled:opacity-40 transition"
          >
            <Download className="w-3.5 h-3.5 text-[#94A3B8]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrintTicket}
            title={
              activeBooking
                ? `Print ticket ${activeBooking.ticketCode}`
                : "Select an order row to print its ticket"
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#F8FAFC] hover:border-[#2A344B] transition"
          >
            <Printer className="w-3.5 h-3.5 text-[#94A3B8]" />
            <span>Print Ticket</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenScanner()}
            disabled={!canScanGate}
            title={
              canScanGate
                ? "Open the live QR scanner"
                : "Scanner or Admin role required"
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>QR Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] shadow-[0_0_18px_-5px_rgba(245,158,11,0.55)] transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Manual Box Office Sale</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          role="status"
          className={`print:hidden rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.tone === "rose"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
              : feedback.tone === "amber"
                ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FFC174]"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-mono opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live-mode scope notice */}
      {!isMockApi && !error && (
        <div className="print:hidden rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200/90 flex items-center justify-between gap-3">
          <span>
            Live mode: showing all bookings (<code>/bookings/me</code>) and
            active seat holds (<code>/seat-holds/me</code>) for the signed-in
            account. An all-users admin ledger endpoint is not yet exposed by
            the backend.
          </span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-4">
          <p className="text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={handleRefresh}
            className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 text-xs font-medium text-rose-200 hover:bg-rose-500/25 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          loading={loading}
          label="Confirmed Revenue"
          value={kpis.confirmedCount}
          delta="+14.2%"
          deltaTone="emerald"
          icon={Ticket}
          accent="amber"
          metaLeft="Gross Ledger"
          metaRight={formatCurrency(kpis.grossRevenue)}
        />

        <KpiCard
          loading={loading}
          label="Pending Holds"
          value={kpis.heldCount}
          delta={`${kpis.heldSeatCount} seats`}
          deltaTone="amber"
          icon={Clock}
          accent="amber"
          metaLeft="Next Expiry"
          metaRight={kpis.earliestHoldLabel}
        />

        <KpiCard
          loading={loading}
          label="Ticket Check-In"
          value={kpis.checkedInCount}
          delta={`${kpis.checkInRate}%`}
          deltaTone="emerald"
          icon={QrCode}
          accent="emerald"
          progress={{ value: kpis.checkInRate, tone: "emerald" }}
          metaLeft="Remaining"
          metaRight={`${kpis.remainingGate} orders`}
        />

        <KpiCard
          loading={loading}
          label="Cancelled / Refund"
          value={kpis.refundedCount}
          delta={`${kpis.refundPct}%`}
          deltaTone="rose"
          icon={RotateCcw}
          accent="rose"
          metaLeft="Ledger Impact"
          metaRight={`-${formatCurrency(kpis.refundTotal)}`}
        />
      </div>

      {/* Main Ledger + Live Ticket Inspector (SplitInspectorLayout) */}
      <SplitInspectorLayout
        inspectorWidth={356}
        hideWhenEmpty
        stickyInspector={false}
        className={printTicketTarget ? "print:hidden" : ""}
        mainClassName="print:hidden"
        inspectorClassName="print:w-full print:max-w-[430px] print:mx-auto print:border-0 print:bg-transparent print:overflow-visible"
        inspectorHeaderClassName="print:hidden"
        inspectorTitle="Live Ticket Inspector"
        inspectorSubtitle={
          activeBooking
            ? `${activeBooking.orderId} • ${activeBooking.holdCode}`
            : "Select an order"
        }
        onCloseInspector={() => setSelectedOrderId(null)}
        inspectorBadge={
          activeBooking ? (
            <StatusBadge
              status={activeBadge.status}
              label={activeBadge.label}
              dot
            />
          ) : null
        }
        inspector={
          activeBooking ? (
            <LiveTicketInspector
              booking={activeBooking}
              movieMeta={activeMovieMeta}
              holdRemainingSeconds={activeHoldRemaining}
              actionLoading={actionLoading}
              onCheckIn={handleCheckIn}
              onReleaseHold={handleReleaseHold}
              onRequestRefund={setRefundTarget}
              onResendPass={handleResendPass}
              onPrintTicket={handlePrintTicket}
              onDownloadTicketImage={handleDownloadTicketImage}
              onOpenScanner={handleOpenScanner}
              canScan={canScanGate}
            />
          ) : null
        }
      >
        {/* Filter & Search Toolbar */}
        <SearchFilterBar
          searchValue={searchQuery}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search BK-ID, name, email, seat (e.g. D5)..."
          searchAriaLabel="Search bookings ledger"
          filters={filterPills}
          activeFilter={statusFilter}
          onFilterChange={handleFilterChange}
          selects={[
            {
              id: "booking-date",
              label: "Date",
              value: dateFilter,
              onChange: handleDateChange,
              options: dateSelectOptions,
            },
          ]}
          actions={
            <span className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
              {filteredBookings.length} order
              {filteredBookings.length === 1 ? "" : "s"}
            </span>
          }
        />

        {/* Orders Data Table Card */}
        <div className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E2638] bg-[#161B26]/80 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                  <th className="py-3 pl-4 pr-2 whitespace-nowrap">Order</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Customer</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Screening</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Seats</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Total</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">State</th>
                  <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                    Check-In
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2638]">
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td colSpan={7} className="py-4 px-4">
                        <div className="h-5 rounded bg-[#181F30]" />
                      </td>
                    </tr>
                  ))
                ) : pagedBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center">
                      <p className="text-sm font-medium text-[#F8FAFC]">
                        No orders match your filters
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-1">
                        Try clearing the search query or switching status tabs.
                      </p>
                    </td>
                  </tr>
                ) : (
                  pagedBookings.map((booking) => {
                    const isSelected = activeBooking?.orderId === booking.orderId;
                    const status = normalizeBookingStatus(booking.status);
                    const isHeld = status === "HELD";
                    const isConfirmed = status === "CONFIRMED";
                    const admission = getAdmissionSummary(booking);
                    const isCheckedIn = admission.allAdmitted;
                    const fullyRefunded =
                      status === "REFUNDED" || admission.fullyRefunded;
                    const rowHoldRem = isHeld
                      ? Math.max(
                          0,
                          (booking.holdExpiresInSeconds ?? 180) -
                            elapsedHoldSeconds,
                        )
                      : null;

                    return (
                      <tr
                        key={booking.orderId}
                        onClick={() => setSelectedOrderId(booking.orderId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#F59E0B]/[0.07] border-l-2 border-l-[#F59E0B]"
                            : "hover:bg-[#161B26]/70"
                        }`}
                      >
                        {/* Order ID */}
                        <td className="py-3 pl-4 pr-2 align-middle whitespace-nowrap">
                          <div className="font-mono text-xs font-bold text-[#F8FAFC]">
                            {booking.orderId}
                          </div>
                          <div className="font-mono text-[10px] text-[#94A3B8] mt-0.5">
                            {booking.source}
                          </div>
                        </td>

                        {/* Customer Profile */}
                        <td className="py-3 px-2.5 align-middle">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-[#181F30] border border-[#232A38] flex items-center justify-center text-[10px] font-mono font-bold text-[#FFC174] shrink-0">
                              {getInitials(booking.customer?.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#F8FAFC] truncate max-w-[130px]">
                                {booking.customer?.name}
                              </div>
                              <div className="text-[11px] text-[#94A3B8] truncate max-w-[130px]">
                                {booking.customer?.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Film, Format, Hall & Showtime */}
                        <td className="py-3 px-2.5 align-middle">
                          <div className="text-xs font-medium text-[#F8FAFC] truncate max-w-[155px]">
                            {booking.movieTitle}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[#181F30] border border-[#232A38] font-mono text-[10px] text-sky-300 whitespace-nowrap">
                              {booking.format}
                            </span>
                            <span className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
                              {booking.hall} • {booking.showtime}
                            </span>
                          </div>
                        </td>

                        {/* Seats */}
                        <td className="py-3 px-2.5 align-middle">
                          <div className="flex items-center gap-1 flex-wrap max-w-[84px]">
                            {(booking.seats || []).map((seat) => {
                              const refundedSeat =
                                admission.refundedSeats.includes(seat);
                              const admittedSeat =
                                admission.admittedSeats.includes(seat);
                              return (
                                <span
                                  key={seat}
                                  title={
                                    refundedSeat
                                      ? `Seat ${seat} refunded & released`
                                      : admittedSeat
                                        ? `Seat ${seat} admitted`
                                        : `Seat ${seat} pending check-in`
                                  }
                                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                                    refundedSeat
                                      ? "border-rose-500/40 bg-rose-500/10 text-rose-300 line-through"
                                      : admittedSeat
                                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                                        : "border-[#232A38] bg-[#161B26] text-[#F8FAFC]"
                                  }`}
                                >
                                  {seat}
                                </span>
                              );
                            })}
                          </div>
                        </td>

                        {/* Total */}
                        <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums">
                            {formatCurrency(booking.pricingBreakdown?.total)}
                          </div>
                          <div className="text-[10px] text-[#94A3B8] mt-0.5 truncate max-w-[92px]">
                            {booking.payment?.method}
                          </div>
                        </td>

                        {/* State */}
                        <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={booking.status} dot />
                            {admission.partiallyAdmitted && (
                              <span className="font-mono text-[10px] text-emerald-300">
                                {admission.admittedCount}/{admission.totalSeats} admitted
                              </span>
                            )}
                            {admission.partiallyRefunded && (
                              <span className="font-mono text-[10px] text-rose-300">
                                {admission.refundedCount}/{admission.purchasedCount} refunded
                              </span>
                            )}
                            {isHeld && rowHoldRem !== null && (
                              <span className="font-mono text-[10px] text-[#FFC174] tabular-nums">
                                Exp: {formatHoldCountdown(rowHoldRem)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Check-In Action */}
                        <td
                          className="py-3 pl-2 pr-4 align-middle text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {fullyRefunded ? (
                            <button
                              type="button"
                              onClick={() => setSelectedOrderId(booking.orderId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1E2638] bg-[#161B26] text-[11px] font-mono text-[#94A3B8] hover:text-[#F8FAFC] transition"
                            >
                              Audit
                            </button>
                          ) : isHeld ? (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleReleaseHold(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-[#F59E0B]/10 text-[11px] font-mono font-medium text-[#FFC174] hover:bg-[#F59E0B]/20 disabled:opacity-40 transition"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>Release</span>
                            </button>
                          ) : isCheckedIn ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>
                                {booking.gateValidation?.turnstile || "Checked In"}
                              </span>
                            </span>
                          ) : !isConfirmed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                              <span>{status === "EXPIRED" ? "Expired" : status === "PENDING_PAYMENT" ? "Awaiting payment" : status}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={actionLoading || !isMockApi}
                              title={!isMockApi ? "Use the QR Scanner to check in — ticket codes are only in the QR" : "Quick check-in"}
                              onClick={() => handleCheckIn(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-[11px] font-mono font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 transition"
                            >
                              {admission.partiallyAdmitted
                                ? `In Remaining (${admission.pendingSeats.length})`
                                : (!isMockApi ? "Use Scanner" : "Quick In")}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination & Ledger Hash Footer */}
          <div className="px-4 py-3 border-t border-[#1E2638] bg-[#161B26]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#94A3B8]">
            <div className="flex items-center gap-2 font-mono text-[11px] flex-wrap">
              <span>
                Showing{" "}
                {filteredBookings.length === 0
                  ? 0
                  : (safePage - 1) * PAGE_SIZE + 1}{" "}
                -{" "}
                {Math.min(safePage * PAGE_SIZE, filteredBookings.length)} of{" "}
                {filteredBookings.length} entries
              </span>
              <span aria-hidden="true">•</span>
              <span className="text-slate-500">Ledger Hash: 0x9d4a...f72b</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="p-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                const active = pageNum === safePage;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg font-mono text-[11px] border transition ${
                      active
                        ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-bold"
                        : "bg-[#111622] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="p-1.5 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40 transition"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </SplitInspectorLayout>

      {/* Modals */}
      {showManualModal && (
        <ManualSaleModal
          movies={movies}
          availableDates={availableDates}
          submitting={actionLoading}
          onClose={() => setShowManualModal(false)}
          onSubmit={handleCreateManualBooking}
        />
      )}

      {refundTarget && (
        <RefundConfirmModal
          booking={refundTarget}
          submitting={actionLoading}
          onClose={() => setRefundTarget(null)}
          onConfirm={handleConfirmRefund}
        />
      )}

      {printTicketTarget && (
        <MiniTicketPrintModal
          booking={printTicketTarget}
          movieMeta={activeMovieMeta}
          onClose={() => setPrintTicketTarget(null)}
        />
      )}

      {scannerOpen && (
        <GateScannerModal
          bookings={bookings}
          initialBooking={
            bookings.find((item) => item.orderId === scannerSeedId) ||
            activeBooking ||
            null
          }
          role={role}
          checkerName={user?.name || "Scanner"}
          auditLog={gateAuditLog}
          onAdmit={handleGateAdmit}
          onLogScan={logGateScan}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}