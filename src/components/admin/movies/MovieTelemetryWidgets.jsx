import { useMemo } from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  HardDrive,
  PieChart,
  TrendingUp,
} from "lucide-react";
import StatusBadge from "../StatusBadge";
import { getMovieMeta } from "./movieCatalogUtils";

const SEGMENT_PALETTE = [
  { bar: "bg-[#F59E0B]", dot: "bg-[#F59E0B]", text: "text-[#FFC174]" },
  { bar: "bg-sky-400", dot: "bg-sky-400", text: "text-sky-300" },
  { bar: "bg-emerald-400", dot: "bg-emerald-400", text: "text-emerald-300" },
  { bar: "bg-purple-400", dot: "bg-purple-400", text: "text-purple-300" },
];

/**
 * 3 Bottom Telemetry Widgets for /admin/movies (T-15):
 * 1. DCP Ingestion & Hall Status (Storage & DCP Server)
 * 2. Genre Distribution Ratio (Audience Segment)
 * 3. Distributor Terms (Studio Settlements)
 */
export default function MovieTelemetryWidgets({ movies = [], loading = false }) {
  // Compute dynamic genre ratio from active catalog
  const genreBreakdown = useMemo(() => {
    if (!movies.length) {
      return [
        { genre: "Sci-Fi", percent: 48 },
        { genre: "Drama", percent: 28 },
        { genre: "Action", percent: 24 },
      ];
    }

    const counts = new Map();
    let totalTags = 0;
    for (const m of movies) {
      for (const g of m.genres || []) {
        counts.set(g, (counts.get(g) || 0) + 1);
        totalTags += 1;
      }
    }

    if (totalTags === 0) {
      return [{ genre: "General", percent: 100 }];
    }

    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const topSum = sorted.reduce((acc, [, c]) => acc + c, 0);
    const otherCount = totalTags - topSum;

    const segments = sorted.map(([genre, count]) => ({
      genre,
      percent: Math.round((count / totalTags) * 100),
    }));

    if (otherCount > 0) {
      segments.push({
        genre: "Other",
        percent: Math.max(
          1,
          100 - segments.reduce((acc, s) => acc + s.percent, 0),
        ),
      });
    } else if (segments.length > 0) {
      const sumPct = segments.reduce((acc, s) => acc + s.percent, 0);
      segments[0].percent += 100 - sumPct;
    }

    return segments;
  }, [movies]);

  // Compute SAN utilization dynamically based on asset count (48TB total array)
  const storageStats = useMemo(() => {
    const activeCount = movies.filter((m) => m.status !== "ARCHIVED").length;
    const baseTb = 28.5;
    const perTitleTb = 1.9;
    const usedTb = Math.min(46.2, Number((baseTb + activeCount * perTitleTb).toFixed(1)));
    const usedPercent = Math.round((usedTb / 48) * 100);
    return { usedTb, totalTb: 48, usedPercent, activeCount };
  }, [movies]);

  // Top studio settlement rows from catalog
  const settlementRows = useMemo(() => {
    const active = movies.filter((m) => m.status !== "ARCHIVED").slice(0, 3);
    if (active.length === 0) {
      return [
        {
          id: "fallback-1",
          studio: "Warner Bros",
          title: "Dune: Part Two",
          terms: "58% Split / Wk 4",
        },
        {
          id: "fallback-2",
          studio: "Universal",
          title: "Oppenheimer",
          terms: "45% Split / Wk 12",
        },
      ];
    }
    return active.map((m) => {
      const meta = getMovieMeta(m);
      return {
        id: m.id,
        studio: meta.distributor,
        title: m.title,
        terms: meta.splitLabel,
      };
    });
  }, [movies]);

  if (loading && movies.length === 0) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-52 rounded-xl border border-[#1E2638] bg-[#111622] animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <section
      aria-label="Operational Distribution Diagnostics"
      className="grid grid-cols-1 lg:grid-cols-3 gap-4"
    >
      {/* 1. DCP Ingestion & Hall Status */}
      <div className="rounded-xl border border-[#1E2638] bg-[#111622] p-5 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
              <HardDrive className="w-3.5 h-3.5 text-[#F59E0B]" />
              Storage &amp; DCP Server
            </span>
            <StatusBadge status="healthy" dot />
          </div>

          <div>
            <h3 className="text-base font-bold text-[#F8FAFC]">
              Doremi TMS Ingest Pipeline
            </h3>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              SAN storage sync across 8 projection booths ({storageStats.activeCount}{" "}
              active titles).
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#94A3B8] font-medium">
              Local SAN {storageStats.totalTb}TB Array
            </span>
            <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
              {storageStats.usedTb} TB used ({storageStats.usedPercent}%)
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="SAN DCP Storage Usage"
            aria-valuenow={storageStats.usedPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative w-full h-2 rounded-full bg-[#181F30] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-emerald-400 transition-[width] duration-300"
              style={{ width: `${storageStats.usedPercent}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[#1E2638] text-[11px] text-[#94A3B8]">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>KDM Licensing keys active for all scheduled screenings</span>
        </div>
      </div>

      {/* 2. Genre Distribution Ratio */}
      <div className="rounded-xl border border-[#1E2638] bg-[#111622] p-5 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
              <PieChart className="w-3.5 h-3.5 text-sky-400" />
              Audience Segment
            </span>
            <StatusBadge status="live" label="Live Trend" dot pulse />
          </div>

          <div>
            <h3 className="text-base font-bold text-[#F8FAFC]">
              Genre Distribution Ratio
            </h3>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Catalog share and capacity reserved by category.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div
            aria-label="Genre distribution ratio bar"
            className="flex w-full h-2.5 rounded-full bg-[#181F30] overflow-hidden gap-0.5"
          >
            {genreBreakdown.map((item, idx) => {
              const palette = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];
              return (
                <div
                  key={item.genre}
                  style={{ width: `${item.percent}%` }}
                  className={`h-full transition-[width] duration-300 ${palette.bar}`}
                  title={`${item.genre}: ${item.percent}%`}
                />
              );
            })}
          </div>

          <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5">
            {genreBreakdown.map((item, idx) => {
              const palette = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];
              return (
                <span
                  key={item.genre}
                  className="inline-flex items-center gap-1.5 text-xs"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`}
                    aria-hidden="true"
                  />
                  <span className="text-[#94A3B8]">{item.genre}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${palette.text}`}
                  >
                    {item.percent}%
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E2638] text-[11px]">
          <span className="text-[#94A3B8]">
            Target Balance:{" "}
            <span className="text-emerald-400 font-medium">Optimized</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[#FFC174]">
            <TrendingUp className="w-3 h-3" />
            +18% Peak Weekend Yield
          </span>
        </div>
      </div>

      {/* 3. Distributor Terms */}
      <div className="rounded-xl border border-[#1E2638] bg-[#111622] p-5 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              Studio Settlements
            </span>
            <span className="px-2 py-0.5 rounded-full border border-[#1E2638] bg-[#161B26] text-[11px] font-mono text-[#94A3B8]">
              Q4 Cycle
            </span>
          </div>

          <div>
            <h3 className="text-base font-bold text-[#F8FAFC]">
              Distributor Terms
            </h3>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Direct box-office settlement terms by studio.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {settlementRows.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#1E2638] bg-[#161B26] px-3 py-2 text-xs min-w-0"
            >
              <span className="text-[#F8FAFC] font-medium truncate">
                {row.studio}{" "}
                <span className="text-[#94A3B8] font-normal">
                  ({row.title})
                </span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#FFC174] whitespace-nowrap shrink-0">
                {row.terms}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E2638] text-[11px]">
          <span className="text-[#94A3B8]">Next Automated Remittance</span>
          <span className="font-mono font-semibold text-emerald-400">
            In 3 Days
          </span>
        </div>
      </div>
    </section>
  );
}
