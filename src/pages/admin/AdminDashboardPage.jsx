import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpDown,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Ticket,
  Users,
} from "lucide-react";
import { KpiCard, SearchFilterBar, StatusBadge } from "../../components/admin";
import PosterThumbnail from "../../components/admin/movies/PosterThumbnail";
import { cinemaService } from "../../services/cinemaService";

function formatCurrency(value, currency = "USD", decimals = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value || 0));
}

function formatSignedPercent(value) {
  const num = Number(value ?? 0);
  return num >= 0 ? `+${num}%` : `${num}%`;
}

function formatSignedCurrency(value) {
  const num = Number(value ?? 0);
  return num >= 0 ? `+$${num}` : `-$${Math.abs(num)}`;
}

function getOccupancyBarColor(percentage, status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "sold out" || percentage >= 100) return "bg-rose-400";
  if (percentage > 80) return "bg-[#F59E0B]";
  if (percentage >= 60) return "bg-sky-400";
  return "bg-emerald-400";
}

function matchesStatusFilter(row, statusFilter) {
  if (statusFilter === "ALL") return true;
  const percentage = Number(row?.occupancy?.percentage ?? 0);
  const normalized = String(row?.status || "").toLowerCase();
  if (statusFilter === "SOLD_OUT") {
    return normalized === "sold out" || percentage >= 100;
  }
  if (statusFilter === "SELLING_FAST") {
    return percentage > 80 && normalized !== "sold out" && percentage < 100;
  }
  if (statusFilter === "AVAILABLE") {
    return normalized !== "sold out" && percentage <= 80;
  }
  return true;
}

function TurnstileFlowChart({ turnstileFlow }) {
  const buckets = useMemo(() => {
    if (Array.isArray(turnstileFlow?.buckets) && turnstileFlow.buckets.length) {
      return turnstileFlow.buckets;
    }
    return (turnstileFlow?.flowDistribution ?? []).map((entries, idx) => ({
      label: `T${idx + 1}`,
      entries,
    }));
  }, [turnstileFlow]);

  const totalEntries = turnstileFlow?.totalEntries ?? 0;
  const gateHealthPercent = turnstileFlow?.gateHealthPercent ?? 100;
  const maxVal = Math.max(...buckets.map((b) => Number(b.entries || 0)), 1);

  const sparklinePoints = useMemo(() => {
    if (buckets.length === 0) return "";
    const width = 100;
    const height = 32;
    return buckets
      .map((bucket, idx) => {
        const val = Number(bucket.entries || 0);
        const x =
          buckets.length === 1
            ? width / 2
            : (idx / (buckets.length - 1)) * width;
        const y = height - (val / maxVal) * (height - 6) - 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [buckets, maxVal]);

  return (
    <section
      aria-label="Turnstile Flow Telemetry"
      className="rounded-xl border border-[#1E2638] bg-[#111622] p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8] truncate">
            Turnstile Flow
          </span>
          <StatusBadge status="online" label={`${gateHealthPercent}%`} dot />
        </div>
        <span className="text-xs font-mono font-semibold text-[#F8FAFC] whitespace-nowrap tabular-nums">
          {totalEntries} entries
        </span>
      </div>

      {/* Sparkline + Bounded Bar Distribution */}
      <div className="relative flex flex-col gap-2 pt-1">
        {sparklinePoints && (
          <svg
            viewBox="0 0 100 34"
            preserveAspectRatio="none"
            className="w-full h-7 overflow-visible"
            aria-hidden="true"
          >
            <polyline
              fill="none"
              stroke="#56E5A9"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparklinePoints}
            />
          </svg>
        )}

        <div className="grid grid-cols-4 gap-2 items-end h-16 pt-1">
          {buckets.map((bucket) => {
            const value = Number(bucket.entries || 0);
            const heightPercent = Math.max(
              14,
              Math.round((value / maxVal) * 100),
            );
            const isPeak = value === maxVal;
            return (
              <div
                key={bucket.label}
                className="flex flex-col items-center justify-end gap-1 h-full min-w-0"
                title={`${bucket.label}: ${value} entries`}
              >
                <span className="text-[10px] font-mono text-[#94A3B8] tabular-nums leading-none">
                  {value}
                </span>
                <div className="w-full flex-1 bg-[#161B26] border border-[#1E2638] rounded-md overflow-hidden flex items-end p-0.5">
                  <div
                    className={`w-full rounded-sm transition-all duration-300 ${
                      isPeak
                        ? "bg-gradient-to-t from-[#F59E0B] to-[#FFC174]"
                        : "bg-gradient-to-t from-emerald-500/70 to-[#56E5A9]"
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-500 leading-none">
                  {bucket.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Sales & Occupancy Dashboard (/admin/dashboard) — T-14 + FIX-03.
 */
export default function AdminDashboardPage() {
  const navigate = useNavigate();

  const [selectedDate, setSelectedDate] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [hallFilter, setHallFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState({ key: "time", direction: "asc" });

  const [chimeFeedback, setChimeFeedback] = useState(false);

  const handleDateChange = (nextDate) => {
    setLoading(true);
    setError("");
    setSelectedDate(nextDate);
  };

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = selectedDate ? { date: selectedDate } : {};
    cinemaService
      .getDashboardMetrics(params)
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.message || "Unable to load live dashboard occupancy telemetry.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, refreshTick]);

  useEffect(() => {
    if (!chimeFeedback) return undefined;
    const timer = window.setTimeout(() => setChimeFeedback(false), 3000);
    return () => window.clearTimeout(timer);
  }, [chimeFeedback]);

  const dateOptions = useMemo(() => {
    if (
      Array.isArray(dashboard?.availableDates) &&
      dashboard.availableDates.length > 0
    ) {
      return dashboard.availableDates;
    }
    if (dashboard?.date) {
      return [{ date: dashboard.date, label: dashboard.date }];
    }
    return [];
  }, [dashboard]);

  const hallFilterOptions = useMemo(() => {
    const dynamicHalls = (dashboard?.hallFilters || []).map((h) => ({
      id: h.hallKey,
      label: h.label,
    }));
    return [{ id: "ALL", label: "All Auditoriums" }, ...dynamicHalls];
  }, [dashboard]);

  const showtimes = useMemo(
    () => dashboard?.showtimesOccupancy || [],
    [dashboard],
  );

  const statusCounts = useMemo(
    () => ({
      ALL: showtimes.length,
      SELLING_FAST: showtimes.filter((r) =>
        matchesStatusFilter(r, "SELLING_FAST"),
      ).length,
      AVAILABLE: showtimes.filter((r) => matchesStatusFilter(r, "AVAILABLE"))
        .length,
      SOLD_OUT: showtimes.filter((r) => matchesStatusFilter(r, "SOLD_OUT"))
        .length,
    }),
    [showtimes],
  );

  const hallCounts = useMemo(() => {
    const counts = { ALL: showtimes.length };
    for (const row of showtimes) {
      counts[row.hall] = (counts[row.hall] || 0) + 1;
    }
    return counts;
  }, [showtimes]);

  const filteredShowtimes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = showtimes.filter((row) => {
      if (!matchesStatusFilter(row, statusFilter)) return false;
      if (hallFilter !== "ALL" && row.hall !== hallFilter) return false;
      if (!q) return true;
      return (
        row.movieTitle.toLowerCase().includes(q) ||
        row.format.toLowerCase().includes(q) ||
        row.hall.toLowerCase().includes(q) ||
        (row.hallName && row.hallName.toLowerCase().includes(q)) ||
        row.time.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      let cmp;
      if (sortBy.key === "price") {
        cmp = Number(a.price) - Number(b.price);
      } else if (sortBy.key === "occupancy") {
        cmp =
          Number(a.occupancy?.percentage ?? 0) -
          Number(b.occupancy?.percentage ?? 0);
      } else {
        cmp = String(a.time).localeCompare(String(b.time));
      }
      return sortBy.direction === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [showtimes, statusFilter, hallFilter, searchQuery, sortBy]);

  const handleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setHallFilter("ALL");
  };

  const statusFilters = useMemo(
    () => [
      { id: "ALL", label: "All Statuses", count: statusCounts.ALL },
      {
        id: "SELLING_FAST",
        label: "Selling Fast (>80%)",
        count: statusCounts.SELLING_FAST,
      },
      { id: "AVAILABLE", label: "Available", count: statusCounts.AVAILABLE },
      { id: "SOLD_OUT", label: "Sold Out", count: statusCounts.SOLD_OUT },
    ],
    [statusCounts],
  );

  const systemStatus = dashboard?.systemStatus;
  const kpis = dashboard?.kpis;
  const turnoverAlert = dashboard?.turnoverAlert;
  const activeDateValue = selectedDate || dashboard?.date || "";
  const firstHallLabel = dashboard?.hallFilters?.[0]?.hallKey || "Hall 1";

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Command & Action Header */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
                aria-hidden="true"
              />
              {systemStatus?.activeHalls ?? "—"} HALLS ACTIVE
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-[#F59E0B] font-semibold">
              {systemStatus?.online === false ? "Offline" : "Live"}
            </span>
            {systemStatus?.node && (
              <>
                <span className="text-slate-600 hidden sm:inline">•</span>
                <span className="text-[#94A3B8] hidden sm:inline">
                  {systemStatus.node}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#F8FAFC]">
            Sales &amp; Occupancy
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {dateOptions.length > 0 && (
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#1E2638] bg-[#111622] px-3 py-2 text-xs text-[#F8FAFC] focus-within:border-[#F59E0B]/60">
              <Calendar
                className="w-3.5 h-3.5 text-[#F59E0B] shrink-0"
                aria-hidden="true"
              />
              <select
                value={activeDateValue}
                onChange={(e) => handleDateChange(e.target.value)}
                aria-label="Dashboard reporting date"
                className="bg-transparent text-xs font-medium text-[#F8FAFC] focus:outline-none cursor-pointer"
              >
                {dateOptions.map((opt) => (
                  <option
                    key={opt.date}
                    value={opt.date}
                    className="bg-[#111622] text-[#F8FAFC]"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="Refresh occupancy metrics"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#1E2638] bg-[#111622] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#2A344B] disabled:opacity-50 transition"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin text-[#F59E0B]" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => navigate("/admin/showtimes")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-semibold text-xs sm:text-[13px] px-3.5 py-2 shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Showtime</span>
          </button>
        </div>
      </header>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="text-xs sm:text-sm text-rose-300">{error}</div>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium transition self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Section 1: 3 KPI Overview Cards (FIX-03 bounded progress bar) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          loading={loading && !dashboard}
          label="Total Bookings"
          value={kpis ? kpis.totalBookings.value.toLocaleString("en-US") : "—"}
          delta={
            kpis
              ? formatSignedPercent(kpis.totalBookings.deltaPercent)
              : undefined
          }
          subtext={kpis?.totalBookings.subtext}
          icon={Ticket}
          accent="amber"
        />

        <KpiCard
          loading={loading && !dashboard}
          label="Confirmed Sales"
          value={
            kpis
              ? formatCurrency(
                  kpis.confirmedSales.value,
                  kpis.confirmedSales.currency,
                  0,
                )
              : "—"
          }
          delta={
            kpis
              ? formatSignedCurrency(kpis.confirmedSales.deltaAmount)
              : undefined
          }
          subtext={kpis?.confirmedSales.subtext}
          icon={DollarSign}
          accent="emerald"
        />

        <KpiCard
          loading={loading && !dashboard}
          label="Occupancy Rate"
          value={kpis ? `${kpis.occupancyRate.ratePercent}%` : "—"}
          progress={
            kpis
              ? {
                  value: kpis.occupancyRate.ratePercent,
                  max: 100,
                  tone: "sky",
                }
              : null
          }
          metaLeft={kpis ? `Cap: ${kpis.occupancyRate.capacity}` : undefined}
          metaRight={kpis ? `Peak: ${kpis.occupancyRate.peakTime}` : undefined}
          icon={Users}
          accent="sky"
        />
      </div>

      {/* Section 2: Turnover Alert + Turnstile Flow Chart */}
      {loading && !dashboard ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 xl:col-span-8 h-40 rounded-xl border border-[#1E2638] bg-[#111622] animate-pulse" />
          <div className="lg:col-span-5 xl:col-span-4 h-40 rounded-xl border border-[#1E2638] bg-[#111622] animate-pulse" />
        </div>
      ) : (
        turnoverAlert && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Turnover Alert / Next Session Card */}
            <section
              aria-label="Next Session Turnover Alert"
              className="lg:col-span-7 xl:col-span-8 rounded-xl border border-[#1E2638] bg-[#111622] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/15 text-[#FFC174] text-[11px] font-mono font-semibold uppercase tracking-wider">
                    <Activity className="w-3 h-3" aria-hidden="true" />
                    Next Reel Alert
                  </span>
                  <span className="text-xs font-mono text-[#94A3B8]">
                    {turnoverAlert.hall}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#F59E0B]/30 bg-[#161B26] text-[#FFC174] text-xs font-mono font-semibold whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {turnoverAlert.countdownText}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                    {turnoverAlert.movieTitle}
                  </h2>
                  <p className="flex items-center gap-2 text-xs sm:text-[13px] text-[#94A3B8]">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="text-emerald-400 font-medium">
                        {turnoverAlert.status}
                      </span>
                      <span className="mx-1.5 text-slate-600">•</span>
                      <span>{turnoverAlert.subtext}</span>
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => navigate("/admin/bookings")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0E14] font-semibold text-xs px-3 py-2 transition whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Scan Gate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChimeFeedback(true)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium px-3 py-2 transition whitespace-nowrap ${
                      chimeFeedback
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-[#1E2638] bg-[#161B26] text-[#F8FAFC] hover:border-[#2A344B]"
                    }`}
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{chimeFeedback ? "Chime Sent" : "Chime"}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Turnstile Flow Sparkline Widget */}
            <div className="lg:col-span-5 xl:col-span-4">
              <TurnstileFlowChart turnstileFlow={turnoverAlert.turnstileFlow} />
            </div>
          </div>
        )
      )}

      {/* Section 3: Status & Hall Filters Toolbar */}
      <SearchFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Filter by movie title, hall, or session..."
        searchAriaLabel="Filter showtime occupancy rows"
        filters={statusFilters}
        activeFilter={statusFilter}
        onFilterChange={setStatusFilter}
      >
        {/* Hall Selector Pills + Quick Schedule Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-[#1E2638]">
          <div
            role="group"
            aria-label="Auditorium filters"
            className="flex items-center gap-1.5 flex-wrap"
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-slate-500 mr-1">
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              Hall:
            </span>
            {hallFilterOptions.map((hall) => {
              const isActive = hallFilter === hall.id;
              const count = hallCounts[hall.id] ?? 0;
              return (
                <button
                  key={hall.id}
                  type="button"
                  onClick={() => setHallFilter(hall.id)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap border transition ${
                    isActive
                      ? "bg-[#181F30] text-[#FFC174] border-[#F59E0B]/45"
                      : "bg-[#161B26]/60 text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC] hover:border-[#2A344B]"
                  }`}
                >
                  <span>{hall.label}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full leading-none ${
                      isActive
                        ? "bg-[#F59E0B]/20 text-[#FFC174]"
                        : "bg-[#111622] text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => navigate("/admin/showtimes")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FFC174] hover:text-[#F59E0B] transition self-start sm:self-auto whitespace-nowrap"
          >
            <span>Quick Schedule {firstHallLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </SearchFilterBar>

      {/* Section 4: Showtime Occupancy Data Table */}
      <section
        aria-label="Showtime Management Data Table"
        className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#1E2638] bg-[#161B26]/80 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                <th className="py-3 px-4">Movie &amp; Format</th>
                <th className="py-3 px-4">Auditorium</th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort("time")}
                    className="inline-flex items-center gap-1 hover:text-[#F8FAFC] transition uppercase"
                  >
                    <span>Showtime</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort("price")}
                    className="inline-flex items-center gap-1 hover:text-[#F8FAFC] transition uppercase"
                  >
                    <span>Price</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 w-52">
                  <button
                    type="button"
                    onClick={() => handleSort("occupancy")}
                    className="inline-flex items-center gap-1 hover:text-[#F8FAFC] transition uppercase"
                  >
                    <span>Occupancy</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#1E2638]">
              {loading && !dashboard ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-14 rounded-lg bg-[#181F30]" />
                        <div className="space-y-2">
                          <div className="h-3.5 w-36 rounded bg-[#181F30]" />
                          <div className="h-3 w-20 rounded bg-[#181F30]" />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-3.5 w-16 rounded bg-[#181F30]" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-3.5 w-12 rounded bg-[#181F30]" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-3.5 w-14 rounded bg-[#181F30]" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 w-36 rounded bg-[#181F30]" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-5 w-16 rounded-full bg-[#181F30]" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="h-7 w-16 rounded bg-[#181F30] ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredShowtimes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <p className="text-sm font-medium text-[#F8FAFC]">
                        No showtimes match the active filters
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        Try clearing your search query or switching status and
                        auditorium filters.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] text-xs font-medium text-[#FFC174] hover:border-[#F59E0B]/40 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Filters</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredShowtimes.map((row) => {
                  const pct = Math.max(
                    0,
                    Math.min(100, Number(row.occupancy?.percentage ?? 0)),
                  );
                  const barColor = getOccupancyBarColor(pct, row.status);
                  const formats = String(row.format || "")
                    .split(/\s+(?=Atmos)/i)
                    .filter(Boolean);

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#161B26]/70 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <PosterThumbnail
                            src={row.posterUrl}
                            title={row.movieTitle}
                            size="md"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="text-sm font-semibold text-[#F8FAFC] leading-snug">
                              {row.movieTitle}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {formats.map((fmt) => (
                                <span
                                  key={fmt}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#181F30] border border-[#1E2638] text-[10px] font-mono text-[#FFC174] whitespace-nowrap"
                                >
                                  {fmt}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs sm:text-[13px] font-medium text-[#F8FAFC]">
                          {row.hall}
                        </div>
                        {row.hallName && row.hallName !== row.hall && (
                          <div className="text-[11px] text-[#94A3B8]">
                            {row.hallName}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs sm:text-[13px] text-[#F8FAFC] tabular-nums whitespace-nowrap">
                        {row.time}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs sm:text-[13px] text-[#F8FAFC] tabular-nums whitespace-nowrap">
                        {formatCurrency(row.price, "USD", 2)}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-1.5 min-w-[140px]">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                            <span className="text-[#94A3B8]">
                              {row.occupancy?.booked ?? 0} /{" "}
                              {row.occupancy?.total ?? 0}
                            </span>
                            <span className="text-[#F8FAFC] font-semibold">
                              {pct}%
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`${row.movieTitle} occupancy`}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="relative w-full h-1.5 rounded-full bg-[#181F30] overflow-hidden"
                          >
                            <div
                              className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <StatusBadge status={row.status} dot />
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/showtimes/${row.id}/seats`)
                            }
                            title="Inspect Seat Map"
                            aria-label={`Inspect seat map for ${row.movieTitle} at ${row.time}`}
                            className="px-2.5 py-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] hover:border-[#F59E0B]/50 hover:text-[#FFC174] text-xs font-medium text-[#94A3B8] transition"
                          >
                            Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate("/admin/showtimes")}
                            title="Open in Showtimes Scheduler"
                            aria-label={`Schedule ${row.movieTitle} in Showtimes`}
                            className="p-1.5 rounded-lg border border-[#1E2638] bg-[#161B26] hover:border-[#2A344B] hover:text-[#F8FAFC] text-[#94A3B8] transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer / Metadata */}
        <footer className="px-4 py-3 border-t border-[#1E2638] bg-[#161B26]/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#94A3B8]">
          <span className="font-mono">
            {filteredShowtimes.length === showtimes.length
              ? `${showtimes.length} programmed showtimes`
              : `Showing ${filteredShowtimes.length} of ${showtimes.length} programmed showtimes`}
          </span>

          <div className="flex items-center gap-2 font-mono">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                aria-hidden="true"
              />
              Synced
            </span>
            {dashboard?.date && (
              <>
                <span className="text-slate-600">•</span>
                <span>{dashboard.date}</span>
              </>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
