import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer, X } from "lucide-react";
import {
  buildQrPayload,
  formatCurrency,
  formatShortDate,
  getAdmissionSummary,
  normalizeBookingStatus,
} from "./bookingUtils";

const PAPER_SIZES = [
  { id: "80mm", label: "80mm POS / Laser", widthClass: "w-[302px]", qrSize: 132 },
  { id: "58mm", label: "58mm Mini Thermal", widthClass: "w-[220px]", qrSize: 108 },
];

/**
 * Monochrome black-on-white thermal / laser mini-printer ticket stub preview & print sheet.
 */
export default function MiniTicketPrintModal({ booking, movieMeta = null, onClose }) {
  const [paperSize, setPaperSize] = useState("80mm");
  if (!booking) return null;

  const activePaper =
    PAPER_SIZES.find((p) => p.id === paperSize) || PAPER_SIZES[0];
  const status = normalizeBookingStatus(booking.status);
  const admission = getAdmissionSummary(booking);
  const isRefunded = status === "REFUNDED" || admission.fullyRefunded;
  const isHeld = status === "HELD";
  const isCheckedIn = admission.allAdmitted;
  const isPartiallyCheckedIn = admission.partiallyAdmitted;
  const isPartiallyRefunded = admission.partiallyRefunded;
  const qrPayload = buildQrPayload(booking);
  const seats = booking.seats || [];

  const handlePrint = () => {
    window.print?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mini-print-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:static print:inset-auto print:bg-white print:p-0 print:block"
    >
      <div className="w-full max-w-md max-h-[92vh] flex flex-col rounded-2xl border border-[#1E2638] bg-[#111622] shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:border-0 print:bg-white print:shadow-none print:rounded-none">
        {/* Modal Header (Hidden on Print) */}
        <div className="print:hidden px-5 py-3.5 border-b border-[#1E2638] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="mini-print-title"
                className="text-sm font-bold text-[#F8FAFC]"
              >
                Mini Printer / Laser Ticket
              </h2>
              <p className="text-[11px] font-mono text-[#94A3B8]">
                High-contrast B&amp;W receipt stub • {booking.orderId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F8FAFC] hover:bg-[#161B26] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Paper Width Switcher (Hidden on Print) */}
        <div className="print:hidden px-5 py-2.5 border-b border-[#1E2638] bg-[#0B0E14]/60 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-[#94A3B8]">
            Paper Width
          </span>
          <div className="flex items-center gap-1.5">
            {PAPER_SIZES.map((p) => {
              const active = paperSize === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPaperSize(p.id)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${
                    active
                      ? "bg-[#F59E0B] text-[#0B0E14] border-[#F59E0B] font-bold"
                      : "bg-[#161B26] text-[#94A3B8] border-[#1E2638] hover:text-[#F8FAFC]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Printable Crisp Black-on-White Thermal / Laser Receipt Sheet */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#0B0E14] flex justify-center print:overflow-visible print:p-0 print:bg-white">
          <div
            className={`${activePaper.widthClass} bg-white text-black font-mono px-4 py-5 rounded-sm shadow-lg border border-slate-300 print:border-0 print:shadow-none print:px-2 print:py-2 print:mx-auto`}
          >
            {/* Brand Header */}
            <div className="text-center border-b-2 border-dashed border-black pb-3 space-y-0.5">
              <div className="text-base font-extrabold tracking-[0.2em] uppercase">
                CINELUX CINEMAS
              </div>
              <div className="text-[10px] tracking-[0.14em] uppercase">
                ★ ADMIT {seats.length || 1} • BOX OFFICE TICKET ★
              </div>
              <div className="text-[10px] pt-1 flex items-center justify-between">
                <span>ORD: {booking.orderId}</span>
                <span>{booking.source}</span>
              </div>
            </div>

            {/* Movie & Screening Details */}
            <div className="py-3 border-b-2 border-dashed border-black space-y-2">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-neutral-600">
                  FEATURE FILM
                </div>
                <div className="text-sm font-extrabold uppercase leading-tight">
                  {booking.movieTitle}
                </div>
                <div className="text-[10px] mt-0.5">
                  {booking.format}
                  {movieMeta?.rating ? ` • ${movieMeta.rating}` : ""}
                  {movieMeta?.durationMinutes
                    ? ` • ${movieMeta.durationMinutes}m`
                    : ""}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1 border border-black p-1.5 text-center">
                <div>
                  <div className="text-[8px] uppercase">DATE</div>
                  <div className="text-[11px] font-bold">
                    {formatShortDate(booking.date)}
                  </div>
                </div>
                <div className="border-x border-black">
                  <div className="text-[8px] uppercase">TIME</div>
                  <div className="text-[11px] font-bold">{booking.showtime}</div>
                </div>
                <div>
                  <div className="text-[8px] uppercase">HALL</div>
                  <div className="text-[11px] font-bold">{booking.hall}</div>
                </div>
              </div>

              {/* Bold Seat Block */}
              <div className="border-2 border-black p-2 text-center">
                <div className="text-[9px] uppercase tracking-widest">
                  ALLOCATED SEAT{seats.length === 1 ? "" : "S"} ({seats.length})
                </div>
                <div className="text-base font-extrabold tracking-widest mt-0.5">
                  {seats.join("  ")}
                </div>
              </div>
            </div>

            {/* High-Contrast Monochrome QR Code */}
            <div className="py-3.5 border-b-2 border-dashed border-black flex flex-col items-center text-center gap-2">
              <div className="relative p-1 bg-white">
                <QRCodeSVG
                  value={qrPayload}
                  size={activePaper.qrSize}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#000000"
                  title={`Thermal QR ${booking.ticketCode}`}
                />
              </div>

              <div className="text-xs font-extrabold tracking-[0.14em]">
                {booking.ticketCode}
              </div>

              <div className="text-[10px] font-bold uppercase border border-black px-2 py-0.5">
                {isRefunded
                  ? "VOID / REFUNDED"
                  : isHeld
                    ? "HOLD LOCKED — UNPAID"
                    : isCheckedIn
                      ? `GATE CLEARED (${booking.gateValidation?.turnstile || "GATE"})`
                      : isPartiallyCheckedIn
                        ? `PARTIAL ADMIT ${admission.admittedCount}/${admission.totalSeats}`
                        : isPartiallyRefunded
                          ? `PARTIAL REFUND ${admission.refundedCount}/${admission.purchasedCount}`
                          : "VALID • SCAN AT TURNSTILE"}
              </div>
            </div>

            {/* Customer & Totals */}
            <div className="py-3 border-b-2 border-dashed border-black text-[10px] space-y-1">
              <div className="flex justify-between gap-2">
                <span>HOLDER:</span>
                <span className="font-bold text-right truncate">
                  {booking.customer?.name || "Guest"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>TENDER:</span>
                <span className="text-right truncate">
                  {booking.payment?.method || "Card"}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-dotted border-black text-xs font-extrabold">
                <span>TOTAL PAID:</span>
                <span>{formatCurrency(booking.pricingBreakdown?.total)} USD</span>
              </div>
            </div>

            {/* Cut Line Footer */}
            <div className="pt-3 text-center text-[9px] space-y-1">
              <div>PLEASE ARRIVE 15 MIN BEFORE SHOWTIME</div>
              <div className="tracking-widest">--- ✂ CUT / TEAR HERE ✂ ---</div>
            </div>
          </div>
        </div>

        {/* Footer Buttons (Hidden on Print) */}
        <div className="print:hidden px-5 py-3.5 border-t border-[#1E2638] bg-[#161B26] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#1E2638] bg-[#111622] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] text-[#0B0E14] text-xs font-semibold hover:bg-[#D97706] transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print ({paperSize})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
