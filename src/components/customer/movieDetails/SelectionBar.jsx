import { Link } from "react-router-dom";
import { ArrowRight, Ticket, X } from "lucide-react";
import PageContainer from "../PageContainer";
import { formatCurrency, toDateParts } from "./movieDetailsUtils";

/**
 * T-23 floating selection summary bar (Figma section 5) that appears once a
 * showtime slot is picked and hands off to the seat selection screen.
 */
export default function SelectionBar({ selection, dateKey, isToday, onClear }) {
  if (!selection?.session || !selection?.hall) return null;

  const { session, hall } = selection;
  const parts = toDateParts(dateKey);

  return (
    <div
      role="region"
      aria-label="Selected screening summary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1E2436] bg-[#0B0E14]/95 backdrop-blur"
    >
      <PageContainer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
            Selected Screening
          </p>
          <p className="mt-0.5 truncate text-[12px] font-semibold text-[#F8FAFC]">
            <span className="text-[#FFC174]">{hall.tag}</span>
            <span aria-hidden="true" className="text-[#475569]">
              {" "}
              •{" "}
            </span>
            {hall.hallName} — {hall.name}
            <span aria-hidden="true" className="text-[#475569]">
              {" "}
              •{" "}
            </span>
            {isToday ? "Today" : parts.weekday}, {parts.monthDayTitle} at{" "}
            <span className="font-mono text-[#E1E2EB]">{session.startTime}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="font-mono text-[9px] uppercase tracking-wider text-[#64748B]">
              From
            </p>
            <p className="font-mono text-[16px] font-bold leading-none text-[#F8FAFC]">
              {formatCurrency(session.price)}
            </p>
          </div>
          <Link
            to={`/showtimes/${session.id}/seats`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-4 py-2.5 text-[12px] font-semibold text-[#0B0E14] transition hover:bg-[#D97706]"
          >
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            Select Seats
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear selected screening"
            className="rounded-lg border border-[#1E2436] p-2 text-[#94A3B8] transition hover:border-rose-500/40 hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </PageContainer>
    </div>
  );
}
