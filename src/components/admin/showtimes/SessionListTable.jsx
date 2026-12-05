import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Clapperboard } from "lucide-react";
import StatusBadge from "../StatusBadge";
import {
  formatCurrency,
  getSessionGeometry,
  getSessionGross,
  getSessionStatusProps,
} from "./showtimeUtils";

const COLUMNS = [
  { id: "time", label: "Screening", sortable: true, align: "left" },
  { id: "movie", label: "Feature", sortable: true, align: "left" },
  { id: "hall", label: "Hall", sortable: true, align: "left" },
  { id: "occupancy", label: "Occupancy", sortable: true, align: "left" },
  { id: "basePrice", label: "Base Price", sortable: true, align: "right" },
  { id: "gross", label: "Est. Gross", sortable: true, align: "right" },
  { id: "status", label: "State", sortable: false, align: "left" },
];

function SortIcon({ active, direction }) {
  if (!active) {
    return <ArrowUpDown className="w-3 h-3 opacity-50" aria-hidden="true" />;
  }
  return direction === "asc" ? (
    <ArrowUp className="w-3 h-3" aria-hidden="true" />
  ) : (
    <ArrowDown className="w-3 h-3" aria-hidden="true" />
  );
}

export default function SessionListTable({
  sessions = [],
  timelineWindow,
  loading = false,
  selectedSessionId = null,
  collisionSessionIds = [],
  onSelectSession,
}) {
  const [sort, setSort] = useState({ key: "time", direction: "asc" });
  const collisionSet = useMemo(
    () => new Set(collisionSessionIds),
    [collisionSessionIds],
  );

  const sortedSessions = useMemo(() => {
    const rows = sessions.map(({ session, hall }) => ({
      session,
      hall,
      geometry: getSessionGeometry(session, timelineWindow),
      gross: getSessionGross(session, hall.capacity),
    }));

    const valueFor = (row) => {
      switch (sort.key) {
        case "movie":
          return String(row.session.movieTitle || "").toLowerCase();
        case "hall":
          return String(row.hall.hallName || "").toLowerCase();
        case "occupancy":
          return Number(row.session.occupancyPercent) || 0;
        case "basePrice":
          return Number(row.session.basePrice) || 0;
        case "gross":
          return row.gross;
        case "time":
        default:
          return row.geometry.startMinute;
      }
    };

    return rows.sort((a, b) => {
      const aValue = valueFor(a);
      const bValue = valueFor(b);
      if (aValue === bValue) {
        return a.geometry.startMinute - b.geometry.startMinute;
      }
      if (typeof aValue === "string") {
        return sort.direction === "asc"
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue);
      }
      return sort.direction === "asc" ? aValue - bValue : bValue - aValue;
    });
  }, [sessions, sort, timelineWindow]);

  const handleSort = (columnId) => {
    setSort((prev) =>
      prev.key === columnId
        ? { key: columnId, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key: columnId, direction: "asc" },
    );
  };

  return (
    <section className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-[#1E2638] bg-[#151A23]/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/25 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Clapperboard className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Session Ledger
            </h2>
            <p className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
              {sessions.length} scheduled screenings across {new Set(
                sessions.map(({ hall }) => hall.hallId),
              ).size}{" "}
              halls
            </p>
          </div>
        </div>
        <p className="text-[11px] font-mono text-[#94A3B8] whitespace-nowrap">
          Click a column to sort · select a row for details
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#1E2638] bg-[#161B26]/80 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
              {COLUMNS.map((column) => {
                const isActive = sort.key === column.id;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    className={`py-3 px-3 whitespace-nowrap ${
                      column.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column.id)}
                        aria-label={`Sort by ${column.label}`}
                        className={`inline-flex items-center gap-1 transition ${
                          isActive ? "text-[#F59E0B]" : "hover:text-[#F8FAFC]"
                        } ${column.align === "right" ? "flex-row-reverse" : ""}`}
                      >
                        <span>{column.label}</span>
                        <SortIcon active={isActive} direction={sort.direction} />
                      </button>
                    ) : (
                      <span>{column.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#1E2638]">
            {loading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <tr key={index} className="animate-pulse">
                  <td colSpan={COLUMNS.length} className="py-3 px-4">
                    <div className="h-5 rounded bg-[#181F30]" />
                  </td>
                </tr>
              ))
            ) : sortedSessions.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length} className="py-12 px-4 text-center">
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    No sessions match your filters
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    Clear the search or hall filter, or schedule a new showtime.
                  </p>
                </td>
              </tr>
            ) : (
              sortedSessions.map(({ session, hall, geometry, gross }) => {
                const occupancy = Math.max(
                  0,
                  Math.min(100, Number(session.occupancyPercent) || 0),
                );
                const isSelected = selectedSessionId === session.id;

                return (
                  <tr
                    key={`${hall.hallId}-${session.id}`}
                    onClick={() => onSelectSession?.(session, hall)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[#F59E0B]/[0.07] border-l-2 border-l-[#F59E0B]"
                        : "hover:bg-[#161B26]/70"
                    }`}
                  >
                    <td className="py-3 px-3 align-middle whitespace-nowrap">
                      <div className="text-xs font-semibold text-[#F8FAFC] font-mono">
                        {session.startTime} – {session.endTime}
                      </div>
                      <div className="text-[10px] font-mono text-[#94A3B8] mt-0.5">
                        {geometry.durationMinutes}m runtime
                        {collisionSet.has(session.id) && (
                          <span className="text-rose-300"> · turnaround</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle">
                      <div className="text-xs font-medium text-[#F8FAFC] truncate max-w-[220px]">
                        {session.movieTitle}
                      </div>
                      <div className="text-[10px] font-mono text-[#94A3B8] mt-0.5">
                        {session.movieId}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap">
                      <div className="text-xs text-[#F8FAFC]">
                        {hall.hallName}
                      </div>
                      <div className="text-[10px] font-mono text-[#94A3B8] mt-0.5">
                        {hall.tag}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle min-w-[130px]">
                      <div className="flex items-center gap-2">
                        <div className="relative h-1.5 w-20 rounded-full bg-[#181F30] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              occupancy >= 95
                                ? "bg-rose-400"
                                : occupancy >= 80
                                  ? "bg-[#F59E0B]"
                                  : "bg-emerald-400"
                            }`}
                            style={{ width: `${occupancy}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-[#F8FAFC] whitespace-nowrap">
                          {occupancy}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                      <span className="text-xs font-mono text-[#F8FAFC]">
                        {formatCurrency(session.basePrice, 2)}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                      <span className="text-xs font-mono text-emerald-300">
                        {formatCurrency(gross)}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap">
                      <StatusBadge {...getSessionStatusProps(session.status)} dot />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
